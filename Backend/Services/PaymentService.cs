using System.Data;
using Backend.Common;
using Backend.Constants;
using Backend.Data;
using Backend.DTOs;
using Backend.Models;
using Backend.Options;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

namespace Backend.Services;

public sealed class SeatHoldConflictException : InvalidOperationException
{
    public List<int> ConflictedSeatIds { get; }
    public List<string> ConflictedSeatNumbers { get; }

    public SeatHoldConflictException(
        string message,
        List<int>? conflictedSeatIds = null,
        List<string>? conflictedSeatNumbers = null)
        : base(message)
    {
        ConflictedSeatIds = conflictedSeatIds ?? new List<int>();
        ConflictedSeatNumbers = conflictedSeatNumbers ?? new List<string>();
    }
}

public sealed class BookingExpiredException : InvalidOperationException
{
    public int BookingId { get; }

    public BookingExpiredException(string message, int bookingId) : base(message)
    {
        BookingId = bookingId;
    }
}

public sealed class BookingCancelledException : InvalidOperationException
{
    public int BookingId { get; }

    public BookingCancelledException(string message, int bookingId) : base(message)
    {
        BookingId = bookingId;
    }
}

public sealed class PaymentFailedException : InvalidOperationException
{
    public int BookingId { get; }
    public string BookingStatus { get; }
    public string? PaymentStatus { get; }

    public PaymentFailedException(
        string message,
        int bookingId,
        string bookingStatus,
        string? paymentStatus)
        : base(message)
    {
        BookingId = bookingId;
        BookingStatus = bookingStatus;
        PaymentStatus = paymentStatus;
    }
}

public sealed record ReleaseBookingResult(
    int BookingId,
    string Status,
    bool Released,
    List<int> ReleasedSeatIds);

public sealed record PromotionValidationResult(
    bool IsValid,
    int StatusCode,
    string? ErrorMessage,
    Promotion? Promotion,
    decimal DiscountAmount,
    decimal TotalAmount);

public class PaymentService
{
    private readonly ApplicationDbContext _context;
    private readonly IMemoryCache _cache;
    private readonly int _bookingCutoffMinutes;
    private readonly bool _orphanRuleEnabled;
    private readonly int _orphanRuleWaiveWhenAvailableSeatsAtMost;
    private readonly ILogger<PaymentService>? _logger;

    public PaymentService(
        ApplicationDbContext context,
        IMemoryCache cache,
        IOptions<BookingOptions>? bookingOptions = null,
        ILogger<PaymentService>? logger = null)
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

    public static async Task<bool> IsAccountActiveAsync(
        ApplicationDbContext context,
        int userId,
        CancellationToken cancellationToken = default)
    {
        var connection = context.Database.GetDbConnection();
        var shouldClose = connection.State != ConnectionState.Open;
        if (shouldClose)
        {
            await connection.OpenAsync(cancellationToken);
        }

        try
        {
            var currentTx = context.Database.CurrentTransaction?.GetDbTransaction();

            await using var cmd = connection.CreateCommand();
            cmd.Transaction = currentTx;
            cmd.CommandText = """
                SELECT CASE WHEN EXISTS (
                    SELECT 1 FROM dbo.Account
                    WHERE UserID = @UserId
                      AND Status = @ActiveStatus
                ) THEN 1 ELSE 0 END;
                """;

            var pUser = cmd.CreateParameter();
            pUser.ParameterName = "@UserId";
            pUser.Value = userId;
            cmd.Parameters.Add(pUser);

            var pStatus = cmd.CreateParameter();
            pStatus.ParameterName = "@ActiveStatus";
            pStatus.Value = AccountStatus.Active;
            cmd.Parameters.Add(pStatus);

            var result = await cmd.ExecuteScalarAsync(cancellationToken);
            return Convert.ToInt32(result) == 1;
        }
        finally
        {
            if (shouldClose)
            {
                await connection.CloseAsync();
            }
        }
    }

    public static bool IsShowtimeStarted(Showtime? showtime, DateTime localNow)
    {
        if (showtime?.Date == null || showtime.StartHour == null)
            return false;

        var start = showtime.Date.Value.ToDateTime(showtime.StartHour.Value);
        return localNow >= start;
    }

    public static bool IsShowtimeEnded(Showtime? showtime, DateTime localNow)
    {
        if (showtime?.Date == null || showtime.StartHour == null)
            return false;

        var start = showtime.Date.Value.ToDateTime(showtime.StartHour.Value);
        var durationMinutes = showtime.Movie?.Duration is > 0 ? showtime.Movie.Duration.Value : 120;
        return localNow > start.AddMinutes(durationMinutes);
    }

    /// <summary>
    /// Lazy Expiration: giải phóng mọi đơn Pending đã quá 10 phút giữ ghế.
    /// Thứ tự bắt buộc: lấy danh sách ghế từ Ticket trước -> đổi Showtime_Seat về Available -> XÓA Ticket (+ Booking_Promotion) -> Booking = Expired.
    /// </summary>
    public static async Task<int> ExpireStaleBookingsAsync(
        ApplicationDbContext context,
        DateTime utcNow,
        CancellationToken cancellationToken = default)
    {
        var expiredBookings = await context.Bookings
            .Include(b => b.Payments)
            .Include(b => b.BookingPromotions)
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

            // 2. XÓA Ticket tạm và Booking_Promotion (nếu có) để giải phóng unique index UQ_Ticket_ShowtimeSeat
            if (expiredBooking.Tickets.Count > 0)
            {
                context.Tickets.RemoveRange(expiredBooking.Tickets);
            }

            if (expiredBooking.BookingPromotions.Count > 0)
            {
                context.BookingPromotions.RemoveRange(expiredBooking.BookingPromotions);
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
            await context.SaveChangesAsync(cancellationToken);
            return expiredBookings.Count;
        }
        catch (DbUpdateConcurrencyException)
        {
            // Trường hợp biên: 2 request cùng giải phóng 1 đơn hết hạn tại cùng thời điểm.
            // Tách các entity đã bị xử lý bởi request khác để không làm bẩn ChangeTracker và tránh lỗi 500.
            foreach (var expiredBooking in expiredBookings)
            {
                foreach (var ticket in expiredBooking.Tickets)
                {
                    if (ticket.ShowtimeSeat != null)
                        context.Entry(ticket.ShowtimeSeat).State = EntityState.Detached;
                    context.Entry(ticket).State = EntityState.Detached;
                }

                foreach (var bp in expiredBooking.BookingPromotions)
                    context.Entry(bp).State = EntityState.Detached;

                foreach (var payment in expiredBooking.Payments)
                    context.Entry(payment).State = EntityState.Detached;

                context.Entry(expiredBooking).State = EntityState.Detached;
            }

            return 0;
        }
    }

    public static async Task<int> ExpirePastUnusedTicketsAsync(
        ApplicationDbContext context,
        int? customerId = null,
        int? bookingId = null,
        CancellationToken cancellationToken = default)
    {
        // Chỉ xét các vé thuộc đơn đã thanh toán thành công (Booking.Status = Confirmed)
        var query = context.Tickets
            .Include(t => t.Booking)
            .Include(t => t.ShowtimeSeat)
                .ThenInclude(ss => ss!.Showtime)
                    .ThenInclude(s => s!.Movie)
            .Where(t => (t.Status == TicketStatus.Unused || t.Status == "VALID") &&
                        t.Booking != null &&
                        (t.Booking.Status == BookingStatus.Confirmed || t.Booking.Status == "PAID"));

        if (customerId.HasValue)
            query = query.Where(t => t.Booking!.CustomerId == customerId.Value);

        if (bookingId.HasValue)
            query = query.Where(t => t.BookingId == bookingId.Value);

        var candidateTickets = await query.ToListAsync(cancellationToken);
        var localNow = AppClock.LocalNow;
        var updated = 0;

        foreach (var ticket in candidateTickets)
        {
            if (IsShowtimeEnded(ticket.ShowtimeSeat?.Showtime, localNow))
            {
                ticket.Status = TicketStatus.Expired;
                updated++;
            }
        }

        if (updated > 0)
        {
            await context.SaveChangesAsync(cancellationToken);
        }

        return updated;
    }

    /// <summary>
    /// Validate mã khuyến mãi và tính số tiền giảm (dùng chung cho /promotion/preview và /pay).
    /// KHÔNG ghi DB. Chỉ đếm lượt dùng trên các Booking đã Confirmed.
    /// </summary>
    public static async Task<PromotionValidationResult> ValidatePromotionAsync(
        ApplicationDbContext context,
        int customerId,
        string? rawCode,
        decimal subtotal,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(rawCode))
            return new(false, 400, "Vui lòng nhập mã khuyến mãi.", null, 0m, subtotal);

        var trimmed = rawCode.Trim();
        var upperCode = trimmed.ToUpperInvariant();

        var promotion = await context.Promotions
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Code != null && p.Code.ToUpper() == upperCode, cancellationToken);

        if (promotion == null)
            return new(false, 400, $"Mã khuyến mãi \"{trimmed}\" không tồn tại.", null, 0m, subtotal);

        if (!string.Equals(promotion.Status?.Trim(), "Active", StringComparison.OrdinalIgnoreCase))
            return new(false, 400, "Mã khuyến mãi hiện không khả dụng.", null, 0m, subtotal);

        var utcNow = AppClock.UtcNow;
        if (promotion.StartDate.HasValue && promotion.StartDate.Value > utcNow)
            return new(false, 400, "Mã khuyến mãi chưa đến thời gian áp dụng.", null, 0m, subtotal);

        if (promotion.EndDate.HasValue && promotion.EndDate.Value < utcNow)
            return new(false, 400, "Mã khuyến mãi đã hết hạn sử dụng.", null, 0m, subtotal);

        if (!promotion.DiscountValue.HasValue || promotion.DiscountValue <= 0)
            return new(false, 400, "Giá trị mã khuyến mãi không hợp lệ.", null, 0m, subtotal);

        if (promotion.MinOrderAmount.HasValue && subtotal < promotion.MinOrderAmount.Value)
            return new(false, 400, $"Đơn hàng tối thiểu để dùng mã là {promotion.MinOrderAmount.Value:N0}đ.", null, 0m, subtotal);

        // Chỉ tính lượt dùng trên các Booking đã Confirmed
        var usedCount = await context.BookingPromotions.CountAsync(
            bp => bp.PromotionId == promotion.PromotionId &&
                  bp.Booking != null &&
                  (bp.Booking.Status == BookingStatus.Confirmed || bp.Booking.Status == "PAID"),
            cancellationToken);

        if (promotion.UsageLimit.HasValue && usedCount >= promotion.UsageLimit.Value)
            return new(false, 409, "Mã khuyến mãi đã hết lượt sử dụng.", null, 0m, subtotal);

        if (promotion.UsagePerCustomer.HasValue)
        {
            var customerUsedCount = await context.BookingPromotions.CountAsync(
                bp => bp.PromotionId == promotion.PromotionId &&
                      bp.Booking != null &&
                      bp.Booking.CustomerId == customerId &&
                      (bp.Booking.Status == BookingStatus.Confirmed || bp.Booking.Status == "PAID"),
                cancellationToken);

            if (customerUsedCount >= promotion.UsagePerCustomer.Value)
                return new(false, 409, "Bạn đã sử dụng mã khuyến mãi quá số lần cho phép.", null, 0m, subtotal);
        }

        decimal discount;
        try
        {
            discount = CalculateDiscount(promotion, subtotal);
        }
        catch (ArgumentException ex)
        {
            return new(false, 400, ex.Message, null, 0m, subtotal);
        }

        var totalAmount = Math.Max(0m, subtotal - discount);
        return new(true, 200, null, promotion, discount, totalAmount);
    }

    public static decimal CalculateDiscount(Promotion promotion, decimal subtotal)
    {
        var type = promotion.DiscountType?.Trim().ToUpperInvariant();
        var value = promotion.DiscountValue!.Value;
        decimal discount = type is "PERCENT" or "PERCENTAGE" or "PERCENT_DISCOUNT"
            ? Math.Round(subtotal * value / 100m, 0, MidpointRounding.AwayFromZero)
            : type is "FIXED" or "AMOUNT" or "FIXED_AMOUNT"
                ? value
                : throw new ArgumentException("Loại khuyến mãi không được hỗ trợ.");

        if (promotion.MaxDiscountAmount.HasValue && promotion.MaxDiscountAmount.Value > 0)
            discount = Math.Min(discount, promotion.MaxDiscountAmount.Value);

        return Math.Min(Math.Max(0m, discount), subtotal);
    }

    /// <summary>
    /// Luồng B (Bấm "Tiếp tục" bước 2 -> 3): Giữ ghế 10 phút.
    /// Tạo Booking (Pending) + UPDATE Showtime_Seat có điều kiện (Available -> Held) + tạo Ticket tạm (Unused, Barcode = NULL).
    /// KHÔNG tạo Payment, BookingQR, Invoice, Invoice_Detail.
    /// </summary>
    public async Task<PaymentAttemptResponse> CreateAttemptAsync(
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
            return await GetResponseAsync(existingId, cancellationToken);
        }

        await using var transaction = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        try
        {
            var now = DateTime.UtcNow;
            if (!await IsAccountActiveAsync(_context, userId, cancellationToken))
                throw new InvalidOperationException("Tài khoản không hoạt động hoặc đã bị khóa.");

            var customer = await _context.Customers
                .FirstOrDefaultAsync(c => c.UserId == userId, cancellationToken)
                ?? throw new InvalidOperationException("Tài khoản chưa có hồ sơ khách hàng.");

            await ExpireStaleBookingsAsync(_context, now, cancellationToken);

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
            // KHÔNG tạo Payment, BookingQR, Invoice, Invoice_Detail ở bước này.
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

            return ToResponse(booking, request.ShowtimeId, request.SeatIds);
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

    /// <summary>
    /// Luồng D (Quay lại bước 2 từ bước 3): Nhả ghế ngay lập tức (idempotent).
    /// Khóa dòng Booking (UPDLOCK). Nếu Pending -> Showtime_Seat (Held -> Available), XÓA Ticket, Booking -> Cancelled.
    /// Đã Cancelled/Expired -> 200 (không làm gì). Đã Confirmed -> 409 (tuyệt đối không xóa Ticket).
    /// </summary>
    public async Task<ReleaseBookingResult> ReleaseBookingAsync(
        int userId,
        int customerId,
        int bookingId,
        CancellationToken cancellationToken = default)
    {
        await using var transaction = await _context.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, cancellationToken);

        var booking = await _context.Bookings
            .FromSqlInterpolated($"SELECT * FROM dbo.Booking WITH (UPDLOCK, ROWLOCK) WHERE BookingID = {bookingId} AND CustomerID = {customerId}")
            .FirstOrDefaultAsync(cancellationToken);

        if (booking == null)
            throw new KeyNotFoundException("Không tìm thấy đơn đặt vé.");

        var ownsCustomer = await _context.Customers
            .AsNoTracking()
            .AnyAsync(c => c.CustomerId == customerId && c.UserId == userId, cancellationToken);

        if (!ownsCustomer)
            throw new UnauthorizedAccessException("Bạn không có quyền thao tác trên đơn đặt vé này.");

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

        var promotions = await _context.BookingPromotions
            .Where(bp => bp.BookingId == bookingId)
            .ToListAsync(cancellationToken);
        if (promotions.Count > 0)
        {
            _context.BookingPromotions.RemoveRange(promotions);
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
            // Trường hợp biên: đơn vừa được tác vụ hết hạn/request song song xử lý cùng thời điểm -> giữ idempotent 200 OK
            await transaction.RollbackAsync(cancellationToken);
            var latestStatus = await _context.Bookings
                .AsNoTracking()
                .Where(b => b.BookingId == bookingId && b.CustomerId == customerId)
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

    /// <summary>
    /// Luồng E (Bước 3 -> 4: "Xác nhận & Thanh toán"):
    /// Lúc này mới tạo Payment, ghi Booking_Promotion, và (nếu SUCCESS) cấp Barcode, tạo BookingQR (Active), Invoice (Issued) + Invoice_Detail.
    /// Nếu FAILED: tạo Payment (Failed), Booking -> Cancelled, Showtime_Seat -> Available, XÓA Ticket & Booking_Promotion.
    /// </summary>
    public async Task<PaymentAttemptResponse> PayBookingAsync(
        int userId,
        int customerId,
        int bookingId,
        PayBookingRequest request,
        CancellationToken cancellationToken = default)
    {
        var paymentMethod = request.PaymentMethod?.Trim();
        if (string.IsNullOrWhiteSpace(paymentMethod))
            throw new ArgumentException("Vui lòng chọn phương thức thanh toán.");
        if (paymentMethod.Length > 50)
            paymentMethod = paymentMethod[..50];

        var normalizedResult = string.IsNullOrWhiteSpace(request.Result)
            ? "SUCCESS"
            : request.Result.Trim().ToUpperInvariant();
        if (normalizedResult is not ("SUCCESS" or "FAILED"))
            throw new ArgumentException("Kết quả thanh toán phải là Success hoặc Failed.");

        await using var transaction = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        try
        {
            var booking = await _context.Bookings
                .FromSqlInterpolated($"SELECT * FROM dbo.Booking WITH (UPDLOCK, ROWLOCK) WHERE BookingID = {bookingId} AND CustomerID = {customerId}")
                .FirstOrDefaultAsync(cancellationToken);

            if (booking == null)
                throw new KeyNotFoundException("Không tìm thấy đơn đặt vé.");

            var ownsCustomer = await _context.Customers
                .AsNoTracking()
                .AnyAsync(c => c.CustomerId == customerId && c.UserId == userId, cancellationToken);
            if (!ownsCustomer)
                throw new UnauthorizedAccessException("Bạn không có quyền thực hiện thanh toán cho đơn này.");

            if (string.Equals(booking.Status, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) ||
                string.Equals(booking.Status, "PAID", StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("Đơn đặt vé này đã được thanh toán trước đó.");
            }

            if (string.Equals(booking.Status, BookingStatus.Expired, StringComparison.OrdinalIgnoreCase))
            {
                throw new BookingExpiredException(
                    "Đơn đặt vé đã hết thời gian giữ ghế (10 phút). Ghế đã được nhả, vui lòng chọn lại ghế.",
                    booking.BookingId);
            }

            if (string.Equals(booking.Status, BookingStatus.Cancelled, StringComparison.OrdinalIgnoreCase))
            {
                throw new BookingCancelledException(
                    "Đơn đặt vé đã bị hủy và ghế đã được nhả. Vui lòng quay lại bước 2 chọn lại ghế.",
                    booking.BookingId);
            }

            if (!string.Equals(booking.Status, BookingStatus.Pending, StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("Đơn đặt vé không còn ở trạng thái chờ thanh toán.");
            }

            var hasExistingPayment = await _context.Payments
                .AnyAsync(p => p.BookingId == bookingId, cancellationToken);
            if (hasExistingPayment)
            {
                throw new InvalidOperationException("Đơn đặt vé này đã có giao dịch thanh toán.");
            }

            var tickets = await _context.Tickets
                .Include(t => t.ShowtimeSeat)
                    .ThenInclude(ss => ss!.Showtime)
                .Where(t => t.BookingId == bookingId)
                .ToListAsync(cancellationToken);

            var existingPromos = await _context.BookingPromotions
                .Where(bp => bp.BookingId == bookingId)
                .ToListAsync(cancellationToken);

            var now = DateTime.UtcNow;

            // Hết thời gian giữ ghế 10 phút -> Booking = Expired, nhả ghế, xóa Ticket, không tạo Payment
            if (booking.ExpiredAt.HasValue && booking.ExpiredAt.Value <= now)
            {
                foreach (var ticket in tickets)
                {
                    if (ticket.ShowtimeSeat != null &&
                        string.Equals(ticket.ShowtimeSeat.Status?.Trim(), ShowtimeSeatStatus.Held, StringComparison.OrdinalIgnoreCase))
                    {
                        ticket.ShowtimeSeat.Status = ShowtimeSeatStatus.Available;
                    }
                }

                if (tickets.Count > 0) _context.Tickets.RemoveRange(tickets);
                if (existingPromos.Count > 0) _context.BookingPromotions.RemoveRange(existingPromos);

                booking.Status = BookingStatus.Expired;
                booking.DiscountAmount = 0m;
                booking.TotalAmount = booking.SubTotal;

                await _context.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);

                throw new BookingExpiredException(
                    "Đơn đặt vé đã hết thời gian giữ ghế (10 phút). Ghế đã được nhả, vui lòng chọn lại ghế.",
                    booking.BookingId);
            }

            // Kiểm tra đủ ghế đang Held và Ticket tạm hợp lệ
            if (tickets.Count == 0 ||
                tickets.Any(t =>
                    t.ShowtimeSeat == null ||
                    t.ShowtimeSeat.Price is null or <= 0 ||
                    !string.Equals(t.ShowtimeSeat.Status?.Trim(), ShowtimeSeatStatus.Held, StringComparison.OrdinalIgnoreCase)))
            {
                await transaction.RollbackAsync(cancellationToken);
                throw new PaymentFailedException(
                    "Trạng thái ghế đang giữ không còn hợp lệ. Vui lòng quay lại chọn ghế.",
                    booking.BookingId,
                    booking.Status ?? BookingStatus.Pending,
                    null);
            }

            var showtimeId = tickets[0].ShowtimeSeat!.ShowtimeId ?? 0;
            var seatIds = tickets
                .Where(t => t.ShowtimeSeat?.SeatId != null)
                .Select(t => t.ShowtimeSeat!.SeatId!.Value)
                .ToList();

            // 1. Tính lại giá từ đầu ở Backend + kiểm tra lại điều kiện mã giảm giá TRONG transaction
            var subTotal = tickets.Sum(t => t.ShowtimeSeat!.Price!.Value);
            var discountAmount = 0m;
            Promotion? appliedPromotion = null;

            if (!string.IsNullOrWhiteSpace(request.PromoCode))
            {
                var promoCheck = await ValidatePromotionAsync(_context, customerId, request.PromoCode, subTotal, cancellationToken);
                if (!promoCheck.IsValid)
                {
                    await transaction.RollbackAsync(cancellationToken);
                    if (promoCheck.StatusCode == 409)
                        throw new InvalidOperationException(promoCheck.ErrorMessage);
                    throw new ArgumentException(promoCheck.ErrorMessage);
                }

                appliedPromotion = promoCheck.Promotion!;
                discountAmount = promoCheck.DiscountAmount;
            }

            var totalAmount = Math.Max(0m, subTotal - discountAmount);
            booking.SubTotal = subTotal;
            booking.DiscountAmount = discountAmount;
            booking.TotalAmount = totalAmount;

            if (existingPromos.Count > 0)
            {
                _context.BookingPromotions.RemoveRange(existingPromos);
            }

            BookingPromotion? newBookingPromo = null;
            if (appliedPromotion != null)
            {
                newBookingPromo = new BookingPromotion
                {
                    BookingId = booking.BookingId,
                    PromotionId = appliedPromotion.PromotionId,
                    DiscountAmount = discountAmount,
                    AppliedAt = now
                };
                _context.BookingPromotions.Add(newBookingPromo);
            }

            // 2. Xử lý FAILED (mock thất bại) trong cùng transaction
            if (normalizedResult == "FAILED")
            {
                var failedPayment = new Payment
                {
                    BookingId = booking.BookingId,
                    Amount = totalAmount,
                    PaymentMethod = paymentMethod,
                    PaymentStatus = PaymentStatusValues.Failed,
                    PaymentDate = now,
                    TransactionNo = $"PAY-FAIL-{Guid.NewGuid():N}"
                };
                _context.Payments.Add(failedPayment);

                booking.Status = BookingStatus.Cancelled;
                booking.DiscountAmount = 0m;
                booking.TotalAmount = subTotal;

                foreach (var ticket in tickets)
                {
                    if (ticket.ShowtimeSeat != null &&
                        string.Equals(ticket.ShowtimeSeat.Status?.Trim(), ShowtimeSeatStatus.Held, StringComparison.OrdinalIgnoreCase))
                    {
                        ticket.ShowtimeSeat.Status = ShowtimeSeatStatus.Available;
                    }
                }

                _context.Tickets.RemoveRange(tickets);

                // Xóa Booking_Promotion vừa gắn (nếu có) để mã không bị tính là đã dùng
                if (newBookingPromo != null)
                {
                    _context.BookingPromotions.Remove(newBookingPromo);
                }

                await _context.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);

                throw new PaymentFailedException(
                    "Thanh toán thất bại, ghế đã được nhả. Vui lòng chọn lại ghế.",
                    booking.BookingId,
                    BookingStatus.Cancelled,
                    PaymentStatusValues.Failed);
            }

            // 3. Xử lý SUCCESS: tạo Payment (Success), Booking -> Confirmed, Showtime_Seat -> Booked,
            // cấp Barcode cho Ticket, tạo BookingQR (Active), Invoice (Issued) + Invoice_Detail
            var transactionNo = $"PAY-{Guid.NewGuid():N}";
            var successPayment = new Payment
            {
                BookingId = booking.BookingId,
                Amount = totalAmount,
                PaymentMethod = paymentMethod,
                PaymentStatus = PaymentStatusValues.Success,
                PaymentDate = now,
                TransactionNo = transactionNo
            };
            _context.Payments.Add(successPayment);

            booking.Status = BookingStatus.Confirmed;

            foreach (var ticket in tickets)
            {
                ticket.Status = TicketStatus.Unused;
                ticket.Price = ticket.ShowtimeSeat!.Price;
                ticket.Barcode = $"TKT-{Guid.NewGuid():N}";
                ticket.ShowtimeSeat.Status = ShowtimeSeatStatus.Booked;
            }

            var qrToken = $"BOOKING-{Guid.NewGuid():N}";
            _context.BookingQRs.Add(new BookingQR
            {
                BookingId = booking.BookingId,
                Token = qrToken,
                Status = "Active"
            });

            var invoice = new Invoice
            {
                BookingId = booking.BookingId,
                CreateDate = now,
                Status = InvoiceStatus.Issued,
                TotalPrice = totalAmount
            };
            _context.Invoices.Add(invoice);

            await _context.SaveChangesAsync(cancellationToken);

            _context.InvoiceDetails.AddRange(tickets.Select(t => new InvoiceDetail
            {
                InvoiceId = invoice.InvoiceId,
                TicketId = t.TicketId
            }));

            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            var response = ToResponse(booking, showtimeId, seatIds);
            response.PaymentStatus = PaymentStatusValues.Success;
            response.PaymentMethod = paymentMethod;
            response.TransactionNo = transactionNo;
            response.PromoCode = appliedPromotion?.Code;
            response.InvoiceId = invoice.InvoiceId;
            response.QrToken = qrToken;
            response.Barcodes = tickets
                .Where(t => !string.IsNullOrWhiteSpace(t.Barcode))
                .Select(t => t.Barcode!)
                .ToList();
            return response;
        }
        catch (DbUpdateException ex) when (ex.InnerException is SqlException sqlEx && sqlEx.Number is 1205 or 2601 or 2627)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new InvalidOperationException("Đơn đặt vé đang được xử lý thanh toán hoặc đã hoàn tất.");
        }
    }

    /// <summary>
    /// Tương thích ngược cho endpoint cũ POST /api/payments/mock/{paymentAttemptId}/complete.
    /// </summary>
    public async Task<PaymentAttemptResponse> CompleteAttemptAsync(
        int userId,
        int paymentAttemptId,
        string result,
        CancellationToken cancellationToken = default)
    {
        var customerId = await _context.Bookings
            .AsNoTracking()
            .Where(b => b.BookingId == paymentAttemptId)
            .Select(b => b.CustomerId)
            .FirstOrDefaultAsync(cancellationToken);

        if (!customerId.HasValue)
            throw new KeyNotFoundException("Không tìm thấy lượt thanh toán.");

        var existingPromoCode = await _context.BookingPromotions
            .AsNoTracking()
            .Include(bp => bp.Promotion)
            .Where(bp => bp.BookingId == paymentAttemptId)
            .Select(bp => bp.Promotion != null ? bp.Promotion.Code : null)
            .FirstOrDefaultAsync(cancellationToken);

        try
        {
            return await PayBookingAsync(
                userId,
                customerId.Value,
                paymentAttemptId,
                new PayBookingRequest
                {
                    PaymentMethod = "MOCK",
                    PromoCode = existingPromoCode,
                    Result = result
                },
                cancellationToken);
        }
        catch (PaymentFailedException)
        {
            return await GetResponseAsync(paymentAttemptId, cancellationToken);
        }
        catch (BookingExpiredException)
        {
            return await GetResponseAsync(paymentAttemptId, cancellationToken);
        }
        catch (BookingCancelledException)
        {
            return await GetResponseAsync(paymentAttemptId, cancellationToken);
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

        // Fallback nếu tranh chấp xảy ra trước khi giao dịch thắng kịp commit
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

    private async Task<PaymentAttemptResponse> GetResponseAsync(int bookingId, CancellationToken cancellationToken = default)
    {
        var booking = await _context.Bookings
            .AsNoTracking()
            .Include(b => b.Payments)
            .Include(b => b.Invoice)
            .Include(b => b.BookingQRs)
            .Include(b => b.BookingPromotions)
                .ThenInclude(bp => bp.Promotion)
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

        var response = ToResponse(
            booking,
            booking.Tickets.FirstOrDefault()?.ShowtimeSeat?.ShowtimeId ?? 0,
            booking.Tickets.Where(t => t.ShowtimeSeat?.SeatId != null).Select(t => t.ShowtimeSeat!.SeatId!.Value).ToList());

        response.PaymentStatus = latestPayment?.PaymentStatus;
        response.PaymentMethod = latestPayment?.PaymentMethod;
        response.TransactionNo = latestPayment?.TransactionNo;
        response.PromoCode = booking.BookingPromotions.Select(bp => bp.Promotion?.Code).FirstOrDefault(c => !string.IsNullOrWhiteSpace(c));
        response.InvoiceId = booking.Invoice?.InvoiceId;
        response.QrToken = isConfirmed
            ? booking.BookingQRs.Where(q => q.Status == "Active").Select(q => q.Token).FirstOrDefault()
            : null;
        response.Barcodes = isConfirmed
            ? booking.Tickets.Where(t => !string.IsNullOrWhiteSpace(t.Barcode)).Select(t => t.Barcode!).ToList()
            : new List<string>();
        return response;
    }

    private static PaymentAttemptResponse ToResponse(Booking booking, int showtimeId, List<int> seatIds) => new()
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
