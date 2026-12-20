using Backend.Constants;
using Backend.Common;
using Backend.Data;
using Backend.DTOs;
using Backend.Models;
using Backend.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Backend.Services;

public interface IBookingService
{
    Task<PagedResult<BookingListItemDto>> SearchAsync(
        int? cinemaId,
        string? keyword,
        string? status,
        DateOnly? from,
        DateOnly? to,
        int? movieId,
        decimal? minAmount,
        decimal? maxAmount,
        string? paymentMethod,
        string? channel,
        bool? hasVoucher,
        PageQuery paging,
        CancellationToken ct = default);
    Task<PagedResult<BookingListItemDto>> GetByCustomerUserIdAsync(int userId, PageQuery paging, CancellationToken ct = default);
    Task<PagedResult<BookingListItemDto>> GetByStaffUserIdAsync(int userId, PageQuery paging, CancellationToken ct = default);
    Task<BookingDetailDto> GetAsync(int id, CancellationToken ct = default);
    Task<BookingDetailDto> CancelPendingAsync(int id, CancellationToken ct = default);
    Task<BookingDetailDto> RefundAsync(int id, CancellationToken ct = default);
}

public class BookingService : IBookingService
{
    private readonly IBookingRepository _repo;
    private readonly ApplicationDbContext _db;
    private readonly ICurrentUser _current;
    private readonly ISeatHoldService _seatHold;

    public BookingService(IBookingRepository repo, ApplicationDbContext db, ICurrentUser current, ISeatHoldService seatHold)
    {
        _repo = repo;
        _db = db;
        _current = current;
        _seatHold = seatHold;
    }

    public async Task<PagedResult<BookingListItemDto>> SearchAsync(
        int? cinemaId,
        string? keyword,
        string? status,
        DateOnly? from,
        DateOnly? to,
        int? movieId,
        decimal? minAmount,
        decimal? maxAmount,
        string? paymentMethod,
        string? channel,
        bool? hasVoucher,
        PageQuery paging,
        CancellationToken ct = default)
    {
        var scope = _current.ScopeCinemaId() ?? cinemaId;
        var criteria = new BookingSearchCriteria(
            CinemaId: scope,
            Keyword: keyword,
            Status: status,
            From: DateRange.Start(from),
            To: DateRange.EndExclusive(to),
            MovieId: movieId,
            MinAmount: minAmount,
            MaxAmount: maxAmount,
            PaymentMethod: paymentMethod,
            Channel: channel,
            HasVoucher: hasVoucher);

        var (items, total) = await _repo.SearchAsync(criteria, paging, ct: ct);
        return await ToPagedListItemsAsync(items, total, paging, ct);
    }

    public async Task<PagedResult<BookingListItemDto>> GetByCustomerUserIdAsync(int userId, PageQuery paging, CancellationToken ct = default)
    {
        var criteria = new BookingSearchCriteria(CustomerUserId: userId);
        var (items, total) = await _repo.SearchAsync(criteria, paging, ct: ct);
        return await ToPagedListItemsAsync(items, total, paging, ct);
    }

    public async Task<PagedResult<BookingListItemDto>> GetByStaffUserIdAsync(int userId, PageQuery paging, CancellationToken ct = default)
    {
        var criteria = new BookingSearchCriteria(
            CinemaId: _current.ScopeCinemaId(),
            StaffUserId: userId);
        var (items, total) = await _repo.SearchAsync(criteria, paging, ct: ct);
        return await ToPagedListItemsAsync(items, total, paging, ct);
    }

    private async Task<PagedResult<BookingListItemDto>> ToPagedListItemsAsync(
        List<Booking> items,
        int total,
        PageQuery paging,
        CancellationToken ct)
    {
        var summaries = await _repo.GetSummariesAsync(items.Select(b => b.BookingId), ct);
        var dtos = items.Select(b =>
        {
            summaries.TryGetValue(b.BookingId, out var summary);
            return new BookingListItemDto
            {
                BookingId = b.BookingId,
                CustomerId = b.CustomerId,
                CustomerName = b.Customer?.User?.FullName,
                CustomerPhone = b.Customer?.User?.Phone,
                CreatedDate = b.CreatedDate,
                DiscountAmount = b.DiscountAmount,
                TotalAmount = b.TotalAmount,
                Status = b.Status,
                Channel = summary?.Channel ?? "ONLINE",
                PaymentMethod = summary?.PaymentMethod,
                VoucherCode = summary?.VoucherCode,
                MovieTitle = summary?.MovieTitle,
                CinemaName = summary?.CinemaName,
                RoomName = summary?.RoomName,
                ShowDate = summary?.ShowDate,
                StartTime = summary?.StartTime,
                TicketCount = summary?.TicketCount ?? 0
            };
        }).ToList();
        return PagedResult<BookingListItemDto>.Create(dtos, total, paging);
    }

    public async Task<BookingDetailDto> GetAsync(int id, CancellationToken ct = default)
    {
        var b = await _repo.GetDetailAsync(id, _current.ScopeCinemaId(), ct: ct)
                ?? throw new NotFoundException("Không tìm thấy đơn đặt vé");
        return ToDetail(b);
    }

    public async Task<BookingDetailDto> CancelPendingAsync(int id, CancellationToken ct = default)
    {
        var scopeCinemaId = _current.ScopeCinemaId();
        _ = await _repo.GetDetailAsync(id, scopeCinemaId, ct: ct)
            ?? throw new NotFoundException("Không tìm thấy đơn đặt vé");

        ReleaseBookingResult result;
        try
        {
            result = await _seatHold.ReleaseBookingByAdminAsync(id, ct);
        }
        catch (KeyNotFoundException ex)
        {
            throw new NotFoundException(ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            throw new ConflictException(ex.Message);
        }

        if (!result.Released)
            throw new ConflictException("Đơn đặt vé đã bị hủy hoặc đã hết hạn trước đó.");

        // Sau khi xóa Ticket tạm, không còn liên kết Showtime để lọc lại theo InCinema(scopeCinemaId);
        // quyền rạp đã được kiểm tra ở đầu hàm.
        var updated = await _repo.GetDetailAsync(id, null, ct: ct)
                      ?? throw new NotFoundException("Không tìm thấy đơn đặt vé");
        return ToDetail(updated);
    }

    public async Task<BookingDetailDto> RefundAsync(int id, CancellationToken ct = default)
    {
        await using var tx = await _db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);

        var scopeCinemaId = _current.ScopeCinemaId();
        var booking = await _db.Bookings
            .AsSplitQuery()
            .Where(b => b.BookingId == id)
            .InCinema(scopeCinemaId)
            .Include(b => b.Customer).ThenInclude(c => c!.User)
            .Include(b => b.Payments)
            .Include(b => b.Invoice)
            .Include(b => b.BookingQRs)
            .Include(b => b.Tickets).ThenInclude(t => t.ShowtimeSeat).ThenInclude(ss => ss!.Seat)
            .Include(b => b.Tickets).ThenInclude(t => t.ShowtimeSeat).ThenInclude(ss => ss!.Showtime).ThenInclude(s => s!.Movie)
            .Include(b => b.Tickets).ThenInclude(t => t.ShowtimeSeat).ThenInclude(ss => ss!.Showtime).ThenInclude(s => s!.Room).ThenInclude(r => r!.Cinema)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("Không tìm thấy đơn đặt vé");

        if (string.Equals(booking.Status, BookingStatus.Cancelled, StringComparison.OrdinalIgnoreCase)
            || booking.Payments.Any(p => string.Equals(p.PaymentStatus, PaymentStatusValues.Refunded, StringComparison.OrdinalIgnoreCase)))
        {
            throw new ConflictException("Đơn đặt vé đã bị hủy hoặc hoàn tiền trước đó.");
        }

        if (!string.Equals(booking.Status, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase))
        {
            throw new ConflictException("Chỉ được hoàn tiền khi đơn đặt vé đang ở trạng thái Confirmed.");
        }

        var successPayments = booking.Payments
            .Where(p => string.Equals(p.PaymentStatus, PaymentStatusValues.Success, StringComparison.OrdinalIgnoreCase))
            .ToList();
        if (successPayments.Count == 0)
        {
            throw new ConflictException("Chỉ được hoàn tiền khi giao dịch thanh toán đang ở trạng thái Success.");
        }

        if (booking.Invoice == null || !string.Equals(booking.Invoice.Status, InvoiceStatus.Issued, StringComparison.OrdinalIgnoreCase))
        {
            throw new ConflictException("Chỉ được hoàn tiền khi hóa đơn đang ở trạng thái Issued.");
        }

        if (booking.Tickets.Any(t => string.Equals(t.Status, TicketStatus.Used, StringComparison.OrdinalIgnoreCase)))
        {
            throw new ConflictException("Vé đã được sử dụng nên không thể hoàn tiền.");
        }

        var now = AppClock.LocalNow;
        foreach (var t in booking.Tickets)
        {
            var st = t.ShowtimeSeat?.Showtime;
            if (st?.Date == null || st.StartHour == null)
            {
                throw new ConflictException("Suất chiếu thiếu thông tin thời gian nên không thể hoàn tiền.");
            }
            var start = st.Date.Value.ToDateTime(st.StartHour.Value);
            if (start <= now)
            {
                throw new ConflictException("Suất chiếu đã bắt đầu hoặc đã kết thúc nên không thể hoàn tiền.");
            }
        }

        booking.Status = BookingStatus.Cancelled;
        booking.Invoice.Status = InvoiceStatus.Cancelled;

        foreach (var p in successPayments)
        {
            p.PaymentStatus = PaymentStatusValues.Refunded;
        }

        foreach (var ticket in booking.Tickets)
        {
            ticket.Status = TicketStatus.Cancelled;
            if (ticket.ShowtimeSeat != null && !string.Equals(ticket.ShowtimeSeat.Status, ShowtimeSeatStatus.Disabled, StringComparison.OrdinalIgnoreCase))
            {
                ticket.ShowtimeSeat.Status = ShowtimeSeatStatus.Available;
            }
        }

        foreach (var qr in booking.BookingQRs.Where(q => string.Equals(q.Status, "Active", StringComparison.OrdinalIgnoreCase)))
        {
            qr.Status = "Revoked";
        }

        // Hoàn lượt voucher (xóa VoucherUsage và giảm Voucher.UsedCount nguyên tử)
        await PromotionService.RestoreVoucherUsagesForBookingAsync(_db, id, ct);

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ToDetail(booking);
    }

    public static BookingDetailDto ToDetail(Booking b)
    {
        var st = b.Tickets.FirstOrDefault()?.ShowtimeSeat?.Showtime;
        var appliedVouchers = b.VoucherUsages
            .OrderBy(u => u.UsageId)
            .Where(u => u.Voucher != null && !string.IsNullOrWhiteSpace(u.Voucher.Code))
            .Select(u => new BookingVoucherDto
            {
                Code = u.Voucher!.Code.Trim(),
                PromotionName = u.Voucher.Promotion?.Name?.Trim(),
                DiscountAmount = u.DiscountAmount
            })
            .ToList();
        var voucherCodes = appliedVouchers
            .Select(v => v.Code)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        var promotionNames = appliedVouchers
            .Select(v => v.PromotionName)
            .Where(n => !string.IsNullOrWhiteSpace(n))
            .Select(n => n!)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        return new BookingDetailDto
        {
            BookingId = b.BookingId,
            Status = b.Status,
            CreatedDate = b.CreatedDate,
            ExpiredAt = b.ExpiredAt,
            SubTotal = b.SubTotal,
            DiscountAmount = b.DiscountAmount,
            TotalAmount = b.TotalAmount,
            CustomerId = b.CustomerId,
            CustomerName = b.Customer?.User?.FullName,
            CustomerPhone = b.Customer?.User?.Phone,
            CustomerEmail = b.Customer?.User?.Email,
            MovieTitle = st?.Movie?.Title,
            CinemaName = st?.Room?.Cinema?.CinemaName,
            RoomName = st?.Room?.RoomName,
            ShowDate = st?.Date,
            StartTime = st?.StartHour,
            Tickets = b.Tickets.Select(t => new TicketDto
            {
                TicketId = t.TicketId,
                SeatCode = (t.ShowtimeSeat?.Seat?.Row ?? "") + (t.ShowtimeSeat?.Seat?.Column ?? ""),
                Price = t.Price,
                Status = t.Status
            }).ToList(),
            Payments = b.Payments.Select(AdminPaymentService.ToDto).ToList(),
            InvoiceId = b.Invoice?.InvoiceId,
            VoucherCode = voucherCodes.Count == 0 ? null : string.Join(", ", voucherCodes),
            PromotionName = promotionNames.Count == 0 ? null : string.Join(", ", promotionNames),
            VoucherCodes = voucherCodes,
            AppliedVouchers = appliedVouchers
        };
    }
}
