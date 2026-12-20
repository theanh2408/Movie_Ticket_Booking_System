using System.Data;
using Backend.Constants;
using Backend.Data;
using Backend.DTOs;
using Backend.Models;
using Backend.Options;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Backend.Services;

public interface ISeatHoldService
{
    /// <summary>
    /// Luồng B (Bấm "Tiếp tục" bước 2 -> 3): Giữ ghế 10 phút với Serializable + UPDLOCK + Idempotency-Key.
    /// Tạo Booking (Pending) + UPDATE Showtime_Seat (Available -> Held) + Ticket tạm.
    /// </summary>
    Task<PaymentAttemptResponse> HoldSeatsAsync(
        int userId,
        CreatePaymentAttemptRequest request,
        Guid idempotencyKey,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Luồng D (Quay lại bước 2 từ bước 3): Nhả ghế giữ chỗ (idempotent, khóa UPDLOCK trên Booking).
    /// </summary>
    Task<ReleaseBookingResult> ReleaseBookingAsync(
        int userId,
        int customerId,
        int bookingId,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Admin hủy đơn Pending và nhả ghế giữ chỗ (tái sử dụng cùng logic khóa UPDLOCK như luồng khách hàng, bỏ qua kiểm tra chủ sở hữu).
    /// </summary>
    Task<ReleaseBookingResult> ReleaseBookingByAdminAsync(
        int bookingId,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Lazy Expiration: giải phóng mọi đơn Pending đã quá 10 phút giữ ghế.
    /// </summary>
    Task<int> ExpireStaleBookingsAsync(
        DateTime utcNow,
        CancellationToken cancellationToken = default);
}

public class SeatHoldService : ISeatHoldService
{
    private readonly ApplicationDbContext _context;
    private readonly IMemoryCache _cache;
    private readonly int _bookingCutoffMinutes;
    private readonly bool _orphanRuleEnabled;
    private readonly int _orphanRuleWaiveWhenAvailableSeatsAtMost;
    private readonly ILogger<SeatHoldService>? _logger;

    public SeatHoldService(
        ApplicationDbContext context,
        IMemoryCache cache,
        IOptions<BookingOptions>? bookingOptions = null,
        ILogger<SeatHoldService>? logger = null)
    {
        _context = context;
        _cache = cache;
        var opts = bookingOptions?.Value;
        _bookingCutoffMinutes = opts?.BookingCutoffMinutes
            ?? BookingOptions.DefaultBookingCutoffMinutes;
        _orphanRuleEnabled = opts?.OrphanRuleEnabled
            ?? BookingOptions.DefaultOrphanRuleEnabled;
        _orphanRuleWaiveWhenAvailableSeatsAtMost = opts?.OrphanRuleWaiveWhenAvailableSeatsAtMost
            ?? BookingOptions.DefaultOrphanRuleWaiveWhenAvailableSeatsAtMost;
        _logger = logger;
    }

    public async Task<int> ExpireStaleBookingsAsync(
        DateTime utcNow,
        CancellationToken cancellationToken = default)
    {
        var expiredBookings = await _context.Bookings
            .Include(b => b.Payments)
            .Include(b => b.Tickets)
                .ThenInclude(t => t.ShowtimeSeat)
            .Where(b => (b.Status == BookingStatus.Pending || b.Status == "PENDING") && b.ExpiredAt <= utcNow)
            .ToListAsync(cancellationToken);

        if (expiredBookings.Count == 0)
            return 0;

        foreach (var expiredBooking in expiredBookings)
        {
            // 1. Lấy danh sách ghế từ Ticket trước và trả về Available (chỉ khi đang Held)
            var heldSeats = expiredBooking.Tickets
                .Select(t => t.ShowtimeSeat)
                .Where(s => s != null && string.Equals(s.Status?.Trim(), ShowtimeSeatStatus.Held, StringComparison.OrdinalIgnoreCase))
                .ToList();

            foreach (var seat in heldSeats)
            {
                seat!.Status = ShowtimeSeatStatus.Available;
            }

            // 2. XÓA Ticket tạm để giải phóng unique index UQ_Ticket_ShowtimeSeat
            if (expiredBooking.Tickets.Count > 0)
            {
                _context.Tickets.RemoveRange(expiredBooking.Tickets);
            }

            // 3. Đổi Payment Pending (nếu có từ cổng thanh toán thật) sang Failed
            foreach (var pendingPayment in expiredBooking.Payments.Where(p =>
                         string.Equals(p.PaymentStatus?.Trim(), PaymentStatusValues.Pending, StringComparison.OrdinalIgnoreCase)))
            {
                pendingPayment.PaymentStatus = PaymentStatusValues.Failed;
                pendingPayment.PaymentDate ??= utcNow;
            }

            // 4. Đánh dấu Booking hết hạn
            expiredBooking.Status = BookingStatus.Expired;
        }

        try
        {
            await _context.SaveChangesAsync(cancellationToken);
            return expiredBookings.Count;
        }
        catch (DbUpdateConcurrencyException)
        {
            foreach (var expiredBooking in expiredBookings)
            {
                foreach (var ticket in expiredBooking.Tickets)
                {
                    if (ticket.ShowtimeSeat != null)
                        _context.Entry(ticket.ShowtimeSeat).State = EntityState.Detached;
                    _context.Entry(ticket).State = EntityState.Detached;
                }

                foreach (var payment in expiredBooking.Payments)
                    _context.Entry(payment).State = EntityState.Detached;

                _context.Entry(expiredBooking).State = EntityState.Detached;
            }

            return 0;
        }
    }

    public async Task<PaymentAttemptResponse> HoldSeatsAsync(
        int userId,
        CreatePaymentAttemptRequest request,
        Guid idempotencyKey,
        CancellationToken cancellationToken = default)
    {
        if (request.SeatIds.Count is < 1 or > 8 ||
            request.SeatIds.Any(id => id <= 0) ||
            request.SeatIds.Distinct().Count() != request.SeatIds.Count)
        {
            throw new ArgumentException("Danh sách ghế không hợp lệ hoặc bị trùng (tối đa 8 ghế).");
        }

        var cacheKey = $"idempotency:{userId}:{idempotencyKey}";
        if (_cache.TryGetValue<int>(cacheKey, out var existingId))
        {
            return await GetHoldResponseAsync(existingId, cancellationToken);
        }

        await using var transaction = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        try
        {
            var now = DateTime.UtcNow;
            var isActive = await _context.Accounts
                .AsNoTracking()
                .AnyAsync(a => a.UserId == userId && (a.Status == null || a.Status == AccountStatus.Active), cancellationToken);
            if (!isActive)
                throw new InvalidOperationException("Tài khoản không hoạt động hoặc đã bị khóa.");

            var customer = await _context.Customers
                .FirstOrDefaultAsync(c => c.UserId == userId, cancellationToken)
                ?? throw new InvalidOperationException("Tài khoản chưa có hồ sơ khách hàng.");

            await ExpireStaleBookingsAsync(now, cancellationToken);

            var showtime = await _context.Showtimes
                .AsNoTracking()
                .Include(s => s.Movie)
                .Include(s => s.Room)
                    .ThenInclude(r => r!.Cinema)
                .FirstOrDefaultAsync(s => s.ShowtimeId == request.ShowtimeId, cancellationToken);

            if (showtime == null)
                throw new KeyNotFoundException("Không tìm thấy suất chiếu.");

            if (showtime.Movie == null || MovieStatus.Normalize(showtime.Movie.Status) != MovieStatus.NowShowing)
                throw new InvalidOperationException("Phim hiện không còn mở đặt vé.");

            if (showtime.Room?.Cinema == null || CinemaStatus.Normalize(showtime.Room.Cinema.Status) != CinemaStatus.Opened)
                throw new InvalidOperationException("Rạp chiếu hiện tạm không mở cửa.");

            if (RoomStatus.Normalize(showtime.Room.Status) != RoomStatus.Active)
                throw new InvalidOperationException("Phòng chiếu hiện không khả dụng.");

            if (ShowtimeStatus.Normalize(showtime.Status) != ShowtimeStatus.Active)
                throw new InvalidOperationException("Suất chiếu không còn hoạt động.");

            var nowVn = VietnamTime.Now;
            if (!VietnamTime.IsShowtimeOpenForBooking(showtime.Date, showtime.StartHour, _bookingCutoffMinutes, nowVn))
                throw new InvalidOperationException(
                    $"Suất chiếu đã đóng đặt vé, chỉ nhận đặt vé trước giờ chiếu ít nhất {_bookingCutoffMinutes} phút.");

            // Tải toàn bộ ghế suất chiếu kèm UPDLOCK để:
            // (1) tránh deadlock S->X khi 2 khách bấm "Tiếp tục" đồng thời,
            // (2) kiểm tra tồn tại/Available (409) và kiểm tra luật chống ghế lẻ (422) trên trạng thái DB nhất quán
            var allShowtimeSeats = await _context.ShowtimeSeats
                .FromSqlInterpolated($"SELECT * FROM dbo.Showtime_Seat WITH (UPDLOCK, ROWLOCK) WHERE ShowtimeID = {request.ShowtimeId}")
                .AsNoTracking()
                .Include(s => s.Seat)
                .ToListAsync(cancellationToken);

            var requestedSeatIdSet = new HashSet<int>(request.SeatIds);
            var seats = allShowtimeSeats
                .Where(s => s.SeatId.HasValue && requestedSeatIdSet.Contains(s.SeatId.Value))
                .ToList();

            if (seats.Count != request.SeatIds.Count)
                throw new ArgumentException("Một hoặc nhiều ghế không thuộc suất chiếu này.");

            if (seats.Any(s => s.Price is null or <= 0))
                throw new InvalidOperationException("Giá ghế không hợp lệ.");

            // Lớp kiểm tra 2: đối chiếu Ticket + Booking để lấy trạng thái thực tế (Booked / Held / Available) cho toàn suất
            var allShowtimeSeatIds = allShowtimeSeats.Select(s => s.ShowtimeSeatId).ToList();
            var activeTickets = await _context.Tickets
                .AsNoTracking()
                .Where(t => t.ShowtimeSeatId.HasValue && allShowtimeSeatIds.Contains(t.ShowtimeSeatId.Value))
                .Where(t =>
                    (t.Status != TicketStatus.Cancelled &&
                     t.Status != "CANCELLED" &&
                     t.Booking != null &&
                     (t.Booking.Status == BookingStatus.Confirmed || t.Booking.Status == "PAID")) ||
                    ((t.Status == TicketStatus.Unused || t.Status == "HELD") &&
                     t.Booking != null &&
                     (t.Booking.Status == BookingStatus.Pending || t.Booking.Status == "PENDING") &&
                     t.Booking.ExpiredAt > now))
                .Select(t => new
                {
                    ShowtimeSeatId = t.ShowtimeSeatId!.Value,
                    IsBooked = t.Status != TicketStatus.Cancelled &&
                               t.Status != "CANCELLED" &&
                               t.Booking != null &&
                               (t.Booking.Status == BookingStatus.Confirmed || t.Booking.Status == "PAID")
                })
                .ToListAsync(cancellationToken);

            var bookedShowtimeSeatIds = new HashSet<int>();
            var heldShowtimeSeatIds = new HashSet<int>();
            foreach (var ticket in activeTickets)
            {
                if (ticket.IsBooked)
                    bookedShowtimeSeatIds.Add(ticket.ShowtimeSeatId);
                else
                    heldShowtimeSeatIds.Add(ticket.ShowtimeSeatId);
            }

            string ResolveEffectiveSeatStatus(ShowtimeSeat s)
            {
                var raw = s.Status?.Trim();
                if (string.Equals(raw, ShowtimeSeatStatus.Booked, StringComparison.OrdinalIgnoreCase) ||
                    bookedShowtimeSeatIds.Contains(s.ShowtimeSeatId))
                {
                    return ShowtimeSeatStatus.Booked;
                }

                if (string.Equals(raw, ShowtimeSeatStatus.Held, StringComparison.OrdinalIgnoreCase) ||
                    heldShowtimeSeatIds.Contains(s.ShowtimeSeatId))
                {
                    return ShowtimeSeatStatus.Held;
                }

                if (string.Equals(raw, ShowtimeSeatStatus.Disabled, StringComparison.OrdinalIgnoreCase))
                {
                    return ShowtimeSeatStatus.Disabled;
                }

                return ShowtimeSeatStatus.Available;
            }

            // Ưu tiên kiểm tra 409 Conflict trước 422 ORPHAN_SEAT
            var unavailableSeats = seats
                .Where(s => ResolveEffectiveSeatStatus(s) != ShowtimeSeatStatus.Available)
                .ToList();

            if (unavailableSeats.Count > 0)
            {
                await transaction.RollbackAsync(cancellationToken);
                throw BuildSeatConflictException(unavailableSeats);
            }

            // Kiểm tra luật chống ghế lẻ (422 ORPHAN_SEAT) trước khi tạo Booking / UPDATE Showtime_Seat
            if (_orphanRuleEnabled)
            {
                var totalAvailableBeforeSelection = allShowtimeSeats.Count(s =>
                    s.Seat != null &&
                    s.Price is > 0 &&
                    ResolveEffectiveSeatStatus(s) == ShowtimeSeatStatus.Available);

                if (totalAvailableBeforeSelection > _orphanRuleWaiveWhenAvailableSeatsAtMost)
                {
                    var relevantRows = new HashSet<string>(
                        seats
                            .Where(s => s.Seat != null)
                            .Select(s => (s.Seat!.Row ?? string.Empty).Trim()),
                        StringComparer.Ordinal);

                    var relevantSeatCells = allShowtimeSeats
                        .Where(s =>
                            s.SeatId.HasValue &&
                            s.Seat != null &&
                            relevantRows.Contains((s.Seat.Row ?? string.Empty).Trim()))
                        .Select(s => new SeatCell(
                            s.SeatId!.Value,
                            s.Seat!.Row ?? string.Empty,
                            s.Seat!.Column ?? string.Empty,
                            ResolveEffectiveSeatStatus(s),
                            s.Price ?? 0m))
                        .ToList();

                    var orphanResult = OrphanSeatValidator.FindOrphanSeats(relevantSeatCells, request.SeatIds);

                    foreach (var skipped in orphanResult.SkippedRows)
                    {
                        _logger?.LogWarning(
                            "OrphanSeatValidator bỏ qua hàng '{Row}' của suất chiếu {ShowtimeId} do {Reason}.",
                            skipped.Row,
                            request.ShowtimeId,
                            skipped.Reason);
                    }

                    if (orphanResult.Orphans.Count > 0)
                    {
                        await transaction.RollbackAsync(cancellationToken);
                        throw new OrphanSeatException(
                            OrphanSeatValidator.FormatOrphanMessage(orphanResult.Orphans),
                            orphanResult.Orphans);
                    }
                }
            }

            // Tạo Booking (Pending, ExpiredAt = now + 10 phút)
            var subTotal = seats.Sum(s => s.Price!.Value);
            var booking = new Booking
            {
                CustomerId = customer.CustomerId,
                CreatedDate = now,
                ExpiredAt = now.AddMinutes(10),
                SubTotal = subTotal,
                DiscountAmount = 0m,
                TotalAmount = subTotal,
                Status = BookingStatus.Pending
            };

            _context.Bookings.Add(booking);
            await _context.SaveChangesAsync(cancellationToken);

            // Chốt chặn chính: UPDATE có điều kiện Showtime_Seat (ai bấm "Tiếp tục" trước thì được giữ)
            var rowsAffected = await _context.ShowtimeSeats
                .Where(s =>
                    s.ShowtimeId == request.ShowtimeId &&
                    s.SeatId.HasValue &&
                    request.SeatIds.Contains(s.SeatId.Value) &&
                    s.Status != null &&
                    s.Status.ToUpper() == "AVAILABLE" &&
                    s.Price > 0)
                .ExecuteUpdateAsync(
                    setters => setters.SetProperty(s => s.Status, ShowtimeSeatStatus.Held),
                    cancellationToken);

            if (rowsAffected != request.SeatIds.Count)
            {
                var currentNonAvailable = await _context.ShowtimeSeats
                    .AsNoTracking()
                    .Include(s => s.Seat)
                    .Where(s =>
                        s.ShowtimeId == request.ShowtimeId &&
                        s.SeatId.HasValue &&
                        request.SeatIds.Contains(s.SeatId.Value) &&
                        (s.Status == null || s.Status.ToUpper() != "AVAILABLE"))
                    .ToListAsync(cancellationToken);

                await transaction.RollbackAsync(cancellationToken);
                throw BuildSeatConflictException(currentNonAvailable.Count > 0 ? currentNonAvailable : seats);
            }

            // Tạo Ticket tạm (Unused, Barcode = NULL) làm liên kết Booking <-> Showtime_Seat
            _context.Tickets.AddRange(seats.Select(s => new Ticket
            {
                BookingId = booking.BookingId,
                ShowtimeSeatId = s.ShowtimeSeatId,
                Price = s.Price,
                Status = TicketStatus.Unused,
                Barcode = null
            }));

            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            _cache.Set(cacheKey, booking.BookingId, TimeSpan.FromMinutes(15));

            return ToHoldResponse(booking, request.ShowtimeId, request.SeatIds);
        }
        catch (DbUpdateException ex) when (ex.InnerException is SqlException sqlEx && sqlEx.Number is 1205 or 2601 or 2627)
        {
            await transaction.RollbackAsync(cancellationToken);
            var conflicted = await FindConflictedSeatsAsync(request.ShowtimeId, request.SeatIds, cancellationToken);
            throw BuildSeatConflictException(conflicted);
        }
        catch (SqlException sqlEx) when (sqlEx.Number is 1205 or 2601 or 2627)
        {
            await transaction.RollbackAsync(cancellationToken);
            var conflicted = await FindConflictedSeatsAsync(request.ShowtimeId, request.SeatIds, cancellationToken);
            throw BuildSeatConflictException(conflicted);
        }
    }

    public Task<ReleaseBookingResult> ReleaseBookingAsync(
        int userId,
        int customerId,
        int bookingId,
        CancellationToken cancellationToken = default) =>
        ReleaseBookingCoreAsync(bookingId, customerId, userId, cancellationToken);

    public Task<ReleaseBookingResult> ReleaseBookingByAdminAsync(
        int bookingId,
        CancellationToken cancellationToken = default) =>
        ReleaseBookingCoreAsync(bookingId, customerId: null, ownerUserId: null, cancellationToken);

    private async Task<ReleaseBookingResult> ReleaseBookingCoreAsync(
        int bookingId,
        int? customerId,
        int? ownerUserId,
        CancellationToken cancellationToken)
    {
        await using var transaction = await _context.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, cancellationToken);

        var booking = customerId.HasValue
            ? await _context.Bookings
                .FromSqlInterpolated($"SELECT * FROM dbo.Booking WITH (UPDLOCK, ROWLOCK) WHERE BookingID = {bookingId} AND CustomerID = {customerId.Value}")
                .FirstOrDefaultAsync(cancellationToken)
            : await _context.Bookings
                .FromSqlInterpolated($"SELECT * FROM dbo.Booking WITH (UPDLOCK, ROWLOCK) WHERE BookingID = {bookingId}")
                .FirstOrDefaultAsync(cancellationToken);

        if (booking == null)
            throw new KeyNotFoundException("Không tìm thấy đơn đặt vé.");

        if (ownerUserId.HasValue && customerId.HasValue)
        {
            var ownsCustomer = await _context.Customers
                .AsNoTracking()
                .AnyAsync(c => c.CustomerId == customerId.Value && c.UserId == ownerUserId.Value, cancellationToken);

            if (!ownsCustomer)
                throw new UnauthorizedAccessException("Bạn không có quyền thao tác trên đơn đặt vé này.");
        }

        if (string.Equals(booking.Status, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(booking.Status, "PAID", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Đơn đặt vé đã thanh toán thành công, không thể nhả ghế.");
        }

        if (string.Equals(booking.Status, BookingStatus.Cancelled, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(booking.Status, BookingStatus.Expired, StringComparison.OrdinalIgnoreCase))
        {
            await transaction.CommitAsync(cancellationToken);
            return new ReleaseBookingResult(booking.BookingId, booking.Status!, false, new List<int>());
        }

        if (!string.Equals(booking.Status, BookingStatus.Pending, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Trạng thái đơn đặt vé không hợp lệ để nhả ghế.");
        }

        // Lấy danh sách Showtime_SeatID từ các Ticket tạm trước khi xóa Ticket
        var tickets = await _context.Tickets
            .Include(t => t.ShowtimeSeat)
            .Where(t => t.BookingId == bookingId)
            .ToListAsync(cancellationToken);

        var releasedSeatIds = new List<int>();
        foreach (var ticket in tickets)
        {
            if (ticket.ShowtimeSeat != null &&
                string.Equals(ticket.ShowtimeSeat.Status?.Trim(), ShowtimeSeatStatus.Held, StringComparison.OrdinalIgnoreCase))
            {
                ticket.ShowtimeSeat.Status = ShowtimeSeatStatus.Available;
                if (ticket.ShowtimeSeat.SeatId.HasValue)
                    releasedSeatIds.Add(ticket.ShowtimeSeat.SeatId.Value);
            }
        }

        if (tickets.Count > 0)
        {
            _context.Tickets.RemoveRange(tickets);
        }

        var pendingPayments = await _context.Payments
            .Where(p => p.BookingId == bookingId &&
                        p.PaymentStatus != null &&
                        p.PaymentStatus.ToUpper() == "PENDING")
            .ToListAsync(cancellationToken);
        var utcNow = DateTime.UtcNow;
        foreach (var pendingPayment in pendingPayments)
        {
            pendingPayment.PaymentStatus = PaymentStatusValues.Failed;
            pendingPayment.PaymentDate ??= utcNow;
        }

        var targetStatus = booking.ExpiredAt.HasValue && booking.ExpiredAt.Value <= utcNow
            ? BookingStatus.Expired
            : BookingStatus.Cancelled;

        booking.Status = targetStatus;
        booking.DiscountAmount = 0m;
        booking.TotalAmount = booking.SubTotal;

        try
        {
            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return new ReleaseBookingResult(booking.BookingId, targetStatus, true, releasedSeatIds);
        }
        catch (DbUpdateConcurrencyException)
        {
            await transaction.RollbackAsync(cancellationToken);
            var latestQuery = _context.Bookings
                .AsNoTracking()
                .Where(b => b.BookingId == bookingId);
            if (customerId.HasValue)
                latestQuery = latestQuery.Where(b => b.CustomerId == customerId.Value);

            var latestStatus = await latestQuery
                .Select(b => b.Status)
                .FirstOrDefaultAsync(cancellationToken);

            if (string.Equals(latestStatus, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) ||
                string.Equals(latestStatus, "PAID", StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("Đơn đặt vé đã thanh toán thành công, không thể nhả ghế.");
            }

            return new ReleaseBookingResult(
                bookingId,
                latestStatus ?? BookingStatus.Expired,
                false,
                new List<int>());
        }
    }

    private async Task<List<ShowtimeSeat>> FindConflictedSeatsAsync(
        int showtimeId,
        List<int> seatIds,
        CancellationToken cancellationToken)
    {
        var nonAvailable = await _context.ShowtimeSeats
            .AsNoTracking()
            .Include(s => s.Seat)
            .Where(s =>
                s.ShowtimeId == showtimeId &&
                s.SeatId.HasValue &&
                seatIds.Contains(s.SeatId.Value) &&
                (s.Status == null || s.Status.ToUpper() != "AVAILABLE"))
            .ToListAsync(cancellationToken);

        if (nonAvailable.Count > 0)
            return nonAvailable;

        return await _context.ShowtimeSeats
            .AsNoTracking()
            .Include(s => s.Seat)
            .Where(s => s.ShowtimeId == showtimeId && s.SeatId.HasValue && seatIds.Contains(s.SeatId.Value))
            .ToListAsync(cancellationToken);
    }

    private static SeatHoldConflictException BuildSeatConflictException(List<ShowtimeSeat> conflictedSeats)
    {
        var ids = conflictedSeats
            .Where(s => s.SeatId.HasValue)
            .Select(s => s.SeatId!.Value)
            .Distinct()
            .ToList();

        var numbers = conflictedSeats
            .Where(s => s.Seat != null)
            .Select(s => $"{s.Seat!.Row?.Trim()}{s.Seat.Column?.Trim()}")
            .Where(n => !string.IsNullOrWhiteSpace(n))
            .Distinct()
            .OrderBy(n => n)
            .ToList();

        var message = numbers.Count > 0
            ? $"Ghế {string.Join(", ", numbers)} đã được người khác giữ hoặc đặt. Vui lòng chọn lại ghế."
            : "Một hoặc nhiều ghế bạn chọn đã được người khác giữ hoặc đặt. Vui lòng chọn lại ghế.";

        return new SeatHoldConflictException(message, ids, numbers);
    }

    private async Task<PaymentAttemptResponse> GetHoldResponseAsync(int bookingId, CancellationToken cancellationToken = default)
    {
        var booking = await _context.Bookings
            .AsNoTracking()
            .Include(b => b.Payments)
            .Include(b => b.Invoice)
            .Include(b => b.BookingQRs)
            .Include(b => b.VoucherUsages)
                .ThenInclude(u => u.Voucher)
            .Include(b => b.Tickets)
                .ThenInclude(t => t.ShowtimeSeat)
            .FirstOrDefaultAsync(b => b.BookingId == bookingId, cancellationToken)
            ?? throw new KeyNotFoundException("Không tìm thấy đơn đặt vé.");

        var isConfirmed = string.Equals(booking.Status, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) ||
                          string.Equals(booking.Status, "PAID", StringComparison.OrdinalIgnoreCase);

        var latestPayment = booking.Payments
            .OrderByDescending(p => p.PaymentDate)
            .ThenByDescending(p => p.PaymentId)
            .FirstOrDefault();

        var response = ToHoldResponse(
            booking,
            booking.Tickets.FirstOrDefault()?.ShowtimeSeat?.ShowtimeId ?? 0,
            booking.Tickets.Where(t => t.ShowtimeSeat?.SeatId != null).Select(t => t.ShowtimeSeat!.SeatId!.Value).ToList());

        response.PaymentStatus = latestPayment?.PaymentStatus;
        response.PaymentMethod = latestPayment?.PaymentMethod;
        response.TransactionNo = latestPayment?.TransactionNo;
        response.PromoCode = booking.VoucherUsages.Select(u => u.Voucher?.Code).FirstOrDefault(c => !string.IsNullOrWhiteSpace(c));
        response.InvoiceId = booking.Invoice?.InvoiceId;
        response.QrToken = isConfirmed
            ? booking.BookingQRs.Where(q => q.Status == "Active").Select(q => q.Token).FirstOrDefault()
            : null;
        response.Barcodes = isConfirmed
            ? booking.Tickets.Where(t => !string.IsNullOrWhiteSpace(t.Barcode)).Select(t => t.Barcode!).ToList()
            : new List<string>();
        return response;
    }

    private static PaymentAttemptResponse ToHoldResponse(Booking booking, int showtimeId, List<int> seatIds) => new()
    {
        PaymentAttemptId = booking.BookingId,
        ShowtimeId = showtimeId,
        SeatIds = seatIds,
        SubTotal = booking.SubTotal ?? booking.TotalAmount ?? 0m,
        DiscountAmount = booking.DiscountAmount ?? 0m,
        Amount = booking.TotalAmount ?? 0m,
        Status = booking.Status ?? BookingStatus.Pending,
        ExpiresAt = booking.ExpiredAt ?? DateTime.UtcNow,
        RemainingSeconds = string.Equals(booking.Status, BookingStatus.Pending, StringComparison.OrdinalIgnoreCase) && booking.ExpiredAt.HasValue
            ? Math.Max(0, (int)Math.Ceiling((booking.ExpiredAt.Value - DateTime.UtcNow).TotalSeconds))
            : 0
    };
}
