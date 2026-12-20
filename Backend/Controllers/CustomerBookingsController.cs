using System.Data;
using Backend.Common;
using Backend.Constants;
using Backend.Data;
using Backend.DTOs;
using Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace Backend.Controllers;

[ApiController]
[Route("api/customers/{customerId:int}/bookings")]
[Authorize]
public class CustomerBookingsController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly PaymentService _paymentService;
    private readonly ISeatHoldService _seatHoldService;

    public CustomerBookingsController(
        ApplicationDbContext context,
        PaymentService paymentService,
        ISeatHoldService seatHoldService)
    {
        _context = context;
        _paymentService = paymentService;
        _seatHoldService = seatHoldService;
    }

    [HttpPost]
    public async Task<IActionResult> CreateBooking(
        int customerId,
        [FromBody] CreatePaymentAttemptRequest request,
        [FromHeader(Name = "Idempotency-Key")] string? idempotencyKey,
        CancellationToken cancellationToken)
    {
        var userId = await GetOwnedUserIdAsync(customerId, cancellationToken);
        if (userId == null) return NotFound(new { success = false, message = "Không tìm thấy khách hàng." });
        var key = Guid.TryParse(idempotencyKey, out var parsedKey) ? parsedKey : Guid.NewGuid();
        try
        {
            var result = await _seatHoldService.HoldSeatsAsync(userId.Value, request, key, cancellationToken);
            return StatusCode(201, new { success = true, data = result, message = "Giữ ghế thành công." });
        }
        catch (SeatHoldConflictException ex)
        {
            return Conflict(new
            {
                success = false,
                data = new
                {
                    conflictedSeatIds = ex.ConflictedSeatIds,
                    conflictedSeatNumbers = ex.ConflictedSeatNumbers
                },
                message = ex.Message
            });
        }
        catch (OrphanSeatException ex)
        {
            return UnprocessableEntity(new
            {
                success = false,
                errorCode = ex.ErrorCode,
                message = ex.Message,
                orphanSeats = ex.OrphanSeats.Select(o => new
                {
                    seatId = o.SeatId,
                    label = o.Label
                }).ToList()
            });
        }
        catch (ArgumentException ex) { return BadRequest(new { success = false, message = ex.Message }); }
        catch (KeyNotFoundException ex) { return NotFound(new { success = false, message = ex.Message }); }
        catch (InvalidOperationException ex) { return Conflict(new { success = false, message = ex.Message }); }
    }

    // Luồng D: Quay lại bước 2 từ bước 3 -> Nhả ghế ngay (idempotent)
    [HttpPost("{bookingId:int}/release")]
    public async Task<IActionResult> ReleaseBooking(int customerId, int bookingId, CancellationToken cancellationToken)
    {
        var userId = await GetOwnedUserIdAsync(customerId, cancellationToken);
        if (userId == null) return NotFound(new { success = false, message = "Không tìm thấy khách hàng." });

        try
        {
            var result = await _seatHoldService.ReleaseBookingAsync(userId.Value, customerId, bookingId, cancellationToken);
            return Ok(new
            {
                success = true,
                data = new
                {
                    bookingId = result.BookingId,
                    status = result.Status,
                    released = result.Released,
                    releasedSeatIds = result.ReleasedSeatIds
                },
                message = result.Released ? "Đã nhả ghế giữ chỗ thành công." : "Đơn đặt vé đã được nhả hoặc hết hạn trước đó."
            });
        }
        catch (KeyNotFoundException ex) { return NotFound(new { success = false, message = ex.Message }); }
        catch (UnauthorizedAccessException ex) { return StatusCode(403, new { success = false, message = ex.Message }); }
        catch (InvalidOperationException ex) { return Conflict(new { success = false, message = ex.Message }); }
    }

    // Luồng E: Bước 3 -> 4 ("Xác nhận & Thanh toán"): tạo Payment, VoucherUsage, QR, Invoice
    [HttpPost("{bookingId:int}/pay")]
    public async Task<IActionResult> PayBooking(
        int customerId,
        int bookingId,
        [FromBody] PayBookingRequest request,
        CancellationToken cancellationToken)
    {
        var userId = await GetOwnedUserIdAsync(customerId, cancellationToken);
        if (userId == null) return NotFound(new { success = false, message = "Không tìm thấy khách hàng." });

        try
        {
            var result = await _paymentService.PayBookingAsync(userId.Value, customerId, bookingId, request, cancellationToken);
            return Ok(new
            {
                success = true,
                data = result,
                message = "Thanh toán và xuất vé thành công."
            });
        }
        catch (BookingExpiredException ex)
        {
            return Conflict(new
            {
                success = false,
                data = new
                {
                    bookingId = ex.BookingId,
                    status = BookingStatus.Expired,
                    code = "BOOKING_EXPIRED",
                    shouldReturnToSeats = true
                },
                message = ex.Message
            });
        }
        catch (BookingCancelledException ex)
        {
            return Conflict(new
            {
                success = false,
                data = new
                {
                    bookingId = ex.BookingId,
                    status = BookingStatus.Cancelled,
                    code = "BOOKING_CANCELLED",
                    shouldReturnToSeats = true
                },
                message = ex.Message
            });
        }
        catch (PaymentFailedException ex)
        {
            return Conflict(new
            {
                success = false,
                data = new
                {
                    bookingId = ex.BookingId,
                    status = ex.BookingStatus,
                    paymentStatus = ex.PaymentStatus,
                    code = "PAYMENT_FAILED",
                    shouldReturnToSeats = true
                },
                message = ex.Message
            });
        }
        catch (ArgumentException ex) { return BadRequest(new { success = false, message = ex.Message }); }
        catch (KeyNotFoundException ex) { return NotFound(new { success = false, message = ex.Message }); }
        catch (UnauthorizedAccessException ex) { return StatusCode(403, new { success = false, message = ex.Message }); }
        catch (InvalidOperationException ex) { return Conflict(new { success = false, message = ex.Message }); }
    }

    [HttpPost("{bookingId:int}/cancel")]
    public async Task<IActionResult> CancelBooking(int customerId, int bookingId, CancellationToken cancellationToken)
    {
        var userId = await GetOwnedUserIdAsync(customerId, cancellationToken);
        if (userId == null) return NotFound(new { success = false, message = "Không tìm thấy khách hàng." });

        await using var transaction = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

        var booking = await _context.Bookings
            .Include(b => b.Customer)
            .Include(b => b.Invoice)
            .Include(b => b.Payments)
            .Include(b => b.Tickets)
                .ThenInclude(t => t.ShowtimeSeat)
                    .ThenInclude(ss => ss!.Showtime)
                        .ThenInclude(s => s!.Movie)
            .FirstOrDefaultAsync(b => b.BookingId == bookingId && b.CustomerId == customerId, cancellationToken);
        if (booking == null) return NotFound(new { success = false, message = "Không tìm thấy đơn đặt vé." });

        if (string.Equals(booking.Status, BookingStatus.Cancelled, StringComparison.OrdinalIgnoreCase))
            return Conflict(new { success = false, message = "Đơn đặt vé đã được hủy." });

        if (!string.Equals(booking.Status, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(booking.Status, "PAID", StringComparison.OrdinalIgnoreCase))
            return Conflict(new { success = false, message = "Đơn đặt vé chưa thanh toán thành công." });

        var payment = booking.Payments
            .Where(p => string.Equals(p.PaymentStatus, PaymentStatusValues.Success, StringComparison.OrdinalIgnoreCase) && p.PaymentDate.HasValue)
            .OrderByDescending(p => p.PaymentDate)
            .FirstOrDefault();
        if (payment == null) return Conflict(new { success = false, message = "Đơn đặt vé chưa thanh toán thành công." });

        if (AppClock.UtcNow > payment.PaymentDate!.Value.AddMinutes(30))
            return Conflict(new { success = false, message = "Chỉ được hủy vé trong vòng 30 phút sau khi thanh toán thành công." });

        if (booking.Tickets.Any(t => string.Equals(t.Status, TicketStatus.Used, StringComparison.OrdinalIgnoreCase)))
            return Conflict(new { success = false, message = "Không thể hủy đơn đặt vé đã được sử dụng." });

        var localNow = AppClock.LocalNow;
        if (booking.Tickets.Any(t =>
                string.Equals(t.Status, TicketStatus.Expired, StringComparison.OrdinalIgnoreCase) ||
                TicketCheckInPolicy.IsCheckInExpired(t.ShowtimeSeat?.Showtime, localNow)))
        {
            foreach (var t in booking.Tickets.Where(t => string.Equals(t.Status, TicketStatus.Unused, StringComparison.OrdinalIgnoreCase)))
                t.Status = TicketStatus.Expired;
            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return Conflict(new { success = false, message = "Không thể hủy đơn đặt vé vì vé đã quá hạn dùng." });
        }

        booking.Status = BookingStatus.Cancelled;
        payment.PaymentStatus = PaymentStatusValues.Refunded;

        if (booking.Invoice != null)
        {
            booking.Invoice.Status = InvoiceStatus.Cancelled;
        }

        foreach (var ticket in booking.Tickets)
        {
            ticket.Status = TicketStatus.Cancelled;
            if (ticket.ShowtimeSeat != null)
            {
                ticket.ShowtimeSeat.Status = ShowtimeSeatStatus.Available;
            }
        }

        var activeQrs = await _context.BookingQRs
            .Where(q => q.BookingId == bookingId && q.Status == "Active")
            .ToListAsync(cancellationToken);

        foreach (var qr in activeQrs)
        {
            qr.Status = "Revoked";
        }

        // Hoàn lượt voucher (xóa VoucherUsage và giảm Voucher.UsedCount nguyên tử)
        await PromotionService.RestoreVoucherUsagesForBookingAsync(_context, bookingId, cancellationToken);

        await _context.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(new { success = true, data = new { bookingId, status = booking.Status }, message = "Hủy đơn đặt vé thành công." });
    }

    [HttpGet("{bookingId:int}")]
    public async Task<IActionResult> GetBooking(int customerId, int bookingId, CancellationToken cancellationToken)
    {
        var userId = await GetOwnedUserIdAsync(customerId);
        if (userId == null) return NotFound(new { success = false, message = "Không tìm thấy khách hàng." });

        await _seatHoldService.ExpireStaleBookingsAsync(DateTime.UtcNow, cancellationToken);
        await PaymentService.ExpirePastUnusedTicketsAsync(_context, customerId, bookingId, cancellationToken);

        var booking = await _context.Bookings.AsNoTracking()
            .Where(b => b.BookingId == bookingId && b.CustomerId == customerId)
            .Include(b => b.Invoice)
            .Include(b => b.Payments).Include(b => b.BookingQRs).Include(b => b.Tickets)
            .FirstOrDefaultAsync(cancellationToken);
        if (booking == null) return NotFound(new { success = false, message = "Không tìm thấy đơn đặt vé." });

        var isConfirmed = string.Equals(booking.Status, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) ||
                          string.Equals(booking.Status, "PAID", StringComparison.OrdinalIgnoreCase);

        var remainingSeconds = string.Equals(booking.Status, BookingStatus.Pending, StringComparison.OrdinalIgnoreCase) && booking.ExpiredAt.HasValue
            ? Math.Max(0, (int)Math.Ceiling((booking.ExpiredAt.Value - DateTime.UtcNow).TotalSeconds))
            : 0;
        return Ok(new
        {
            success = true,
            data = new
            {
                bookingId = booking.BookingId,
                invoiceId = isConfirmed ? booking.Invoice?.InvoiceId : null,
                status = booking.Status,
                subTotal = booking.SubTotal,
                discountAmount = booking.DiscountAmount,
                totalAmount = booking.TotalAmount,
                createdDate = booking.CreatedDate,
                expiresAt = booking.ExpiredAt,
                remainingSeconds,
                paymentStatus = booking.Payments.OrderByDescending(p => p.PaymentDate).Select(p => p.PaymentStatus).FirstOrDefault(),
                qrToken = isConfirmed ? booking.BookingQRs.Where(q => q.Status == "Active").Select(q => q.Token).FirstOrDefault() : null,
                ticketIds = isConfirmed ? booking.Tickets.Select(t => t.TicketId).ToList() : new List<int>(),
                barcodes = isConfirmed ? booking.Tickets.Where(t => !string.IsNullOrWhiteSpace(t.Barcode)).Select(t => t.Barcode!).ToList() : new List<string>()
            },
            message = "Lấy thông tin đơn đặt vé thành công."
        });
    }

    [HttpGet("history")]
    public async Task<IActionResult> GetHistory(int customerId, [FromQuery] bool includeAll = false, CancellationToken cancellationToken = default)
    {
        var userId = await GetOwnedUserIdAsync(customerId);
        if (userId == null) return NotFound(new { success = false, message = "Không tìm thấy khách hàng." });

        await _seatHoldService.ExpireStaleBookingsAsync(DateTime.UtcNow, cancellationToken);
        await PaymentService.ExpirePastUnusedTicketsAsync(_context, customerId, null, cancellationToken);

        var query = _context.Bookings.AsNoTracking()
            .Where(b => b.CustomerId == customerId);

        if (!includeAll)
        {
            query = query.Where(b =>
                b.Status == BookingStatus.Confirmed ||
                b.Status == "PAID" ||
                ((b.Status == BookingStatus.Cancelled || b.Status == "CANCELLED") &&
                 b.Payments.Any(p =>
                     p.PaymentStatus == PaymentStatusValues.Success ||
                     p.PaymentStatus == "SUCCESS" ||
                     p.PaymentStatus == PaymentStatusValues.Refunded ||
                     p.PaymentStatus == "REFUNDED")));
        }

        var rawBookings = await query
            .Include(b => b.Invoice)
            .Include(b => b.Payments)
            .Include(b => b.BookingQRs)
            .Include(b => b.Tickets)
                .ThenInclude(t => t.ShowtimeSeat)
                    .ThenInclude(s => s!.Seat)
            .Include(b => b.Tickets)
                .ThenInclude(t => t.ShowtimeSeat)
                    .ThenInclude(s => s!.Showtime)
                        .ThenInclude(s => s!.Movie)
            .Include(b => b.Tickets)
                .ThenInclude(t => t.ShowtimeSeat)
                    .ThenInclude(s => s!.Showtime)
                        .ThenInclude(s => s!.Room)
                            .ThenInclude(r => r!.Cinema)
            .OrderByDescending(b => b.CreatedDate)
            .ToListAsync(cancellationToken);

        var bookings = rawBookings.Select(b =>
        {
            var latestSuccessPayment = b.Payments
                .Where(p => string.Equals(p.PaymentStatus, PaymentStatusValues.Success, StringComparison.OrdinalIgnoreCase) ||
                            string.Equals(p.PaymentStatus, "SUCCESS", StringComparison.OrdinalIgnoreCase))
                .OrderByDescending(p => p.PaymentDate)
                .FirstOrDefault();

            var latestPayment = latestSuccessPayment ?? b.Payments
                .OrderByDescending(p => p.PaymentDate)
                .ThenByDescending(p => p.PaymentId)
                .FirstOrDefault();

            var firstShowtime = b.Tickets
                .Select(t => t.ShowtimeSeat?.Showtime)
                .FirstOrDefault(s => s != null);

            var normalizedStatus = b.Status == "PAID"
                ? BookingStatus.Confirmed
                : b.Status == "CANCELLED"
                    ? BookingStatus.Cancelled
                    : b.Status;

            var invoiceCode = b.Invoice != null
                ? $"HD{b.Invoice.InvoiceId:D6}"
                : $"HD{b.BookingId:D6}";

            return new
            {
                bookingId = b.BookingId,
                invoiceId = b.Invoice?.InvoiceId,
                invoiceCode,
                createdDate = b.CreatedDate,
                expiredAt = b.ExpiredAt,
                status = normalizedStatus,
                subTotal = b.SubTotal,
                discountAmount = b.DiscountAmount,
                totalAmount = b.TotalAmount,
                paymentStatus = latestSuccessPayment != null
                    ? PaymentStatusValues.Success
                    : latestPayment?.PaymentStatus,
                paymentMethod = latestPayment?.PaymentMethod,
                transactionNo = latestPayment?.TransactionNo,
                paymentDate = latestSuccessPayment?.PaymentDate ?? latestPayment?.PaymentDate,
                showDate = firstShowtime?.Date?.ToString("yyyy-MM-dd"),
                startHour = firstShowtime?.StartHour?.ToString("HH:mm:ss"),
                movieTitle = firstShowtime?.Movie?.Title,
                roomName = firstShowtime?.Room?.RoomName,
                cinemaName = firstShowtime?.Room?.Cinema?.CinemaName,
                cinemaAddress = firstShowtime?.Room?.Cinema?.Address,
                qrToken = b.BookingQRs
                    .Where(q => q.Status == "Active")
                    .Select(q => q.Token)
                    .FirstOrDefault(),
                tickets = b.Tickets.Select(t => new
                {
                    ticketId = t.TicketId,
                    price = t.Price,
                    status = t.Status == "VALID"
                        ? TicketStatus.Unused
                        : t.Status == "PRINTED"
                            ? TicketStatus.Used
                            : t.Status == "CANCELLED"
                                ? TicketStatus.Cancelled
                                : t.Status,
                    barcode = t.Barcode,
                    seatId = t.ShowtimeSeat?.SeatId ?? 0,
                    seatLabel = t.ShowtimeSeat?.Seat != null
                        ? $"{t.ShowtimeSeat.Seat.Row}{t.ShowtimeSeat.Seat.Column}"
                        : null,
                    showtimeId = t.ShowtimeSeat?.ShowtimeId ?? 0,
                    showDate = t.ShowtimeSeat?.Showtime?.Date?.ToString("yyyy-MM-dd"),
                    startHour = t.ShowtimeSeat?.Showtime?.StartHour?.ToString("HH:mm:ss"),
                    roomName = t.ShowtimeSeat?.Showtime?.Room?.RoomName,
                    cinemaName = t.ShowtimeSeat?.Showtime?.Room?.Cinema?.CinemaName,
                    movieId = t.ShowtimeSeat?.Showtime?.MovieId ?? 0,
                    movieTitle = t.ShowtimeSeat?.Showtime?.Movie?.Title
                }).ToList()
            };
        }).ToList();

        return Ok(new { success = true, data = bookings, message = "Lấy lịch sử vé thành công." });
    }

    private async Task<int?> GetOwnedUserIdAsync(int customerId, CancellationToken cancellationToken = default)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return null;
        if (!await PaymentService.IsAccountActiveAsync(_context, userId, cancellationToken)) return null;
        return await _context.Customers.AnyAsync(c => c.CustomerId == customerId && c.UserId == userId, cancellationToken)
            ? userId
            : null;
    }
}
