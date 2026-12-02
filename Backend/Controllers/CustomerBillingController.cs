using Backend.Constants;
using Backend.Data;
using Backend.DTOs;
using Backend.Models;
using Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace Backend.Controllers;

[ApiController]
[Route("api/customers/{customerId:int}/bookings")]
[Authorize]
public class CustomerBillingController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly ISeatHoldService _seatHoldService;
    private readonly IPromotionService _promotionService;

    public CustomerBillingController(
        ApplicationDbContext context,
        ISeatHoldService seatHoldService,
        IPromotionService promotionService)
    {
        _context = context;
        _seatHoldService = seatHoldService;
        _promotionService = promotionService;
    }

    // Danh sách voucher công khai để khách hàng chọn tại Checkout (chỉ đọc, KHÔNG ghi DB)
    [HttpGet("{bookingId:int}/vouchers")]
    public async Task<IActionResult> GetAvailableVouchers(
        int customerId,
        int bookingId,
        [FromQuery] string? selectedCodes,
        CancellationToken cancellationToken)
    {
        if (!await OwnsCustomerAsync(customerId, cancellationToken))
            return NotFound(new { success = false, message = "Không tìm thấy khách hàng." });

        await _seatHoldService.ExpireStaleBookingsAsync(DateTime.UtcNow, cancellationToken);

        var booking = await _context.Bookings
            .AsNoTracking()
            .Include(b => b.Tickets)
                .ThenInclude(t => t.ShowtimeSeat)
                    .ThenInclude(ss => ss!.Showtime)
            .FirstOrDefaultAsync(b => b.BookingId == bookingId && b.CustomerId == customerId, cancellationToken);

        if (booking == null)
            return NotFound(new { success = false, message = "Không tìm thấy đơn đặt vé." });

        if (!string.Equals(booking.Status, BookingStatus.Pending, StringComparison.OrdinalIgnoreCase))
        {
            return Conflict(new
            {
                success = false,
                data = new
                {
                    bookingId,
                    status = booking.Status,
                    shouldReturnToSeats = !string.Equals(booking.Status, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) &&
                                          !string.Equals(booking.Status, "PAID", StringComparison.OrdinalIgnoreCase)
                },
                message = "Đơn đặt vé không còn ở trạng thái chờ thanh toán. Vui lòng quay lại chọn ghế."
            });
        }

        if (booking.ExpiredAt <= DateTime.UtcNow)
        {
            return Conflict(new
            {
                success = false,
                data = new
                {
                    bookingId,
                    status = BookingStatus.Expired,
                    shouldReturnToSeats = true
                },
                message = "Đơn đặt vé đã hết thời gian giữ ghế. Vui lòng quay lại chọn ghế."
            });
        }

        var subtotal = booking.SubTotal ?? booking.TotalAmount ?? 0m;
        var ticketCount = Math.Max(1, booking.Tickets.Count);
        var firstShowtime = booking.Tickets.Select(t => t.ShowtimeSeat?.Showtime).FirstOrDefault(s => s != null);

        var parsedSelectedCodes = string.IsNullOrWhiteSpace(selectedCodes)
            ? Array.Empty<string>()
            : selectedCodes
                .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToArray();

        var vouchers = await _promotionService.GetAvailableVouchersForBookingAsync(
            subtotal,
            ticketCount,
            firstShowtime?.Date,
            firstShowtime?.StartHour,
            customerId,
            bookingId,
            parsedSelectedCodes,
            cancellationToken);

        return Ok(new
        {
            success = true,
            data = vouchers,
            message = "Lấy danh sách voucher khả dụng thành công."
        });
    }

    // Luồng C (Bước 3): Xem thử mã voucher — chỉ validate & trả số tiền giảm, KHÔNG ghi VoucherUsage, KHÔNG sửa Booking
    [HttpPost("{bookingId:int}/promotion/preview")]
    public async Task<IActionResult> PreviewPromotion(
        int customerId,
        int bookingId,
        [FromBody] ApplyPromotionRequest request,
        CancellationToken cancellationToken)
    {
        if (!await OwnsCustomerAsync(customerId, cancellationToken))
            return NotFound(new { success = false, message = "Không tìm thấy khách hàng." });

        await _seatHoldService.ExpireStaleBookingsAsync(DateTime.UtcNow, cancellationToken);

        var booking = await _context.Bookings
            .AsNoTracking()
            .Include(b => b.Tickets)
                .ThenInclude(t => t.ShowtimeSeat)
                    .ThenInclude(ss => ss!.Showtime)
            .FirstOrDefaultAsync(b => b.BookingId == bookingId && b.CustomerId == customerId, cancellationToken);

        if (booking == null)
            return NotFound(new { success = false, message = "Không tìm thấy đơn đặt vé." });
        if (!string.Equals(booking.Status, BookingStatus.Pending, StringComparison.OrdinalIgnoreCase))
        {
            return Conflict(new
            {
                success = false,
                data = new
                {
                    bookingId,
                    status = booking.Status,
                    shouldReturnToSeats = !string.Equals(booking.Status, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) &&
                                          !string.Equals(booking.Status, "PAID", StringComparison.OrdinalIgnoreCase)
                },
                message = "Đơn đặt vé không còn ở trạng thái chờ thanh toán. Vui lòng quay lại chọn ghế."
            });
        }
        if (booking.ExpiredAt <= DateTime.UtcNow)
        {
            return Conflict(new
            {
                success = false,
                data = new
                {
                    bookingId,
                    status = BookingStatus.Expired,
                    shouldReturnToSeats = true
                },
                message = "Đơn đặt vé đã hết thời gian giữ ghế. Vui lòng quay lại chọn ghế."
            });
        }

        var subtotal = booking.SubTotal ?? booking.TotalAmount ?? 0m;
        var ticketCount = Math.Max(1, booking.Tickets.Count);
        var firstShowtime = booking.Tickets.Select(t => t.ShowtimeSeat?.Showtime).FirstOrDefault(s => s != null);

        var requestedCodes = request?.Codes is { Count: > 0 }
            ? request.Codes
            : (!string.IsNullOrWhiteSpace(request?.Code) ? new List<string> { request!.Code! } : new List<string>());

        var check = await PromotionService.ValidateVouchersAsync(
            _context,
            requestedCodes,
            subtotal,
            ticketCount,
            firstShowtime?.Date,
            firstShowtime?.StartHour,
            customerId,
            bookingId,
            cancellationToken);

        if (!check.IsValid)
        {
            return check.StatusCode == 409
                ? Conflict(new { success = false, message = check.ErrorMessage })
                : BadRequest(new { success = false, message = check.ErrorMessage });
        }

        var primary = check.Items[0];
        var appliedVouchers = check.Items.Select(item => new
        {
            voucherId = item.Voucher.VoucherId,
            promotionId = item.Promotion.PromotionId,
            promotionName = item.Promotion.Name,
            code = item.Voucher.Code,
            isStackable = item.Promotion.IsStackable,
            discountAmount = item.DiscountAmount
        }).ToList();

        return Ok(new
        {
            success = true,
            data = new
            {
                bookingId,
                voucherId = primary.Voucher.VoucherId,
                promotionId = primary.Promotion.PromotionId,
                promotionName = primary.Promotion.Name,
                code = primary.Voucher.Code,
                codes = check.Items.Select(i => i.Voucher.Code).ToList(),
                appliedVouchers,
                subTotal = subtotal,
                discountAmount = check.TotalDiscountAmount,
                totalAmount = check.FinalAmount,
                expiresAt = booking.ExpiredAt
            },
            message = check.Items.Count > 1
                ? $"Đã áp dụng cộng dồn {check.Items.Count} mã voucher hợp lệ."
                : "Mã voucher hợp lệ."
        });
    }

    [HttpPost("{bookingId:int}/promotion")]
    public async Task<IActionResult> ApplyPromotion(int customerId, int bookingId, [FromBody] ApplyPromotionRequest request, CancellationToken cancellationToken)
    {
        if (!await OwnsCustomerAsync(customerId, cancellationToken))
            return NotFound(new { success = false, message = "Không tìm thấy khách hàng." });

        await _seatHoldService.ExpireStaleBookingsAsync(DateTime.UtcNow, cancellationToken);

        var booking = await _context.Bookings
            .Include(b => b.Tickets)
                .ThenInclude(t => t.ShowtimeSeat)
                    .ThenInclude(ss => ss!.Showtime)
            .Include(b => b.Payments)
            .FirstOrDefaultAsync(b => b.BookingId == bookingId && b.CustomerId == customerId, cancellationToken);
        if (booking == null) return NotFound(new { success = false, message = "Không tìm thấy đơn đặt vé." });
        if (!string.Equals(booking.Status, BookingStatus.Pending, StringComparison.OrdinalIgnoreCase))
            return Conflict(new { success = false, message = "Chỉ được áp mã cho đơn đang ở trạng thái Pending." });
        if (booking.ExpiredAt <= DateTime.UtcNow)
            return Conflict(new { success = false, message = "Đơn đặt vé đã hết thời gian giữ ghế." });

        var subtotal = booking.SubTotal ?? 0m;
        var ticketCount = Math.Max(1, booking.Tickets.Count);
        var firstShowtime = booking.Tickets.Select(t => t.ShowtimeSeat?.Showtime).FirstOrDefault(s => s != null);

        var check = await PromotionService.ValidateVoucherAsync(
            _context,
            request?.Code,
            subtotal,
            ticketCount,
            firstShowtime?.Date,
            firstShowtime?.StartHour,
            customerId,
            bookingId,
            cancellationToken);

        if (!check.IsValid)
        {
            return check.StatusCode == 409
                ? Conflict(new { success = false, message = check.ErrorMessage })
                : BadRequest(new { success = false, message = check.ErrorMessage });
        }

        booking.DiscountAmount = check.DiscountAmount;
        booking.TotalAmount = check.FinalAmount;

        foreach (var pendingPayment in booking.Payments.Where(p => string.Equals(p.PaymentStatus, PaymentStatusValues.Pending, StringComparison.OrdinalIgnoreCase)))
        {
            pendingPayment.Amount = booking.TotalAmount;
        }

        await _context.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            success = true,
            data = new
            {
                bookingId,
                voucherId = check.Voucher!.VoucherId,
                promotionId = check.Promotion!.PromotionId,
                promotionName = check.Promotion.Name,
                code = check.Voucher.Code,
                subTotal = booking.SubTotal,
                discountAmount = booking.DiscountAmount,
                totalAmount = booking.TotalAmount,
                expiresAt = booking.ExpiredAt
            },
            message = "Áp dụng mã voucher thành công."
        });
    }

    [HttpPost("{bookingId:int}/invoice")]
    public async Task<IActionResult> CreateInvoice(int customerId, int bookingId, CancellationToken cancellationToken)
    {
        if (!await OwnsCustomerAsync(customerId, cancellationToken))
            return NotFound(new { success = false, message = "Không tìm thấy khách hàng." });

        await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);
        var booking = await _context.Bookings
            .Include(b => b.Invoice)
            .Include(b => b.BookingQRs)
            .Include(b => b.Tickets)
            .Include(b => b.Payments)
            .FirstOrDefaultAsync(b => b.BookingId == bookingId && b.CustomerId == customerId, cancellationToken);
        if (booking == null) return NotFound(new { success = false, message = "Không tìm thấy đơn đặt vé." });

        if (string.Equals(booking.Status, BookingStatus.Cancelled, StringComparison.OrdinalIgnoreCase))
            return Conflict(new { success = false, message = "Đơn đặt vé đã bị hủy, không thể tạo hóa đơn." });

        if (!string.Equals(booking.Status, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(booking.Status, "PAID", StringComparison.OrdinalIgnoreCase))
            return Conflict(new { success = false, message = "Chỉ được tạo hóa đơn sau khi thanh toán thành công." });

        var payment = booking.Payments
            .Where(p => string.Equals(p.PaymentStatus, PaymentStatusValues.Success, StringComparison.OrdinalIgnoreCase))
            .OrderByDescending(p => p.PaymentDate)
            .FirstOrDefault();
        if (payment == null)
            return Conflict(new { success = false, message = "Chỉ được tạo hóa đơn sau khi thanh toán thành công." });

        foreach (var ticket in booking.Tickets.Where(t => string.IsNullOrWhiteSpace(t.Barcode)))
            ticket.Barcode = $"TKT-{Guid.NewGuid():N}";
        if (!booking.BookingQRs.Any(q => q.Status == "Active"))
            _context.BookingQRs.Add(new BookingQR { BookingId = booking.BookingId, Token = $"BOOKING-{Guid.NewGuid():N}", Status = "Active" });

        var invoice = booking.Invoice;
        if (invoice == null)
        {
            invoice = new Invoice
            {
                BookingId = booking.BookingId,
                CreateDate = payment.PaymentDate ?? DateTime.UtcNow,
                Status = InvoiceStatus.Issued,
                TotalPrice = booking.TotalAmount
            };
            _context.Invoices.Add(invoice);
            await _context.SaveChangesAsync(cancellationToken);
        }

        var existingTicketIds = await _context.InvoiceDetails
            .Where(d => d.InvoiceId == invoice.InvoiceId)
            .Select(d => d.TicketId)
            .ToListAsync(cancellationToken);
        _context.InvoiceDetails.AddRange(
            booking.Tickets
                .Where(t => !existingTicketIds.Contains(t.TicketId))
                .Select(t => new InvoiceDetail { InvoiceId = invoice.InvoiceId, TicketId = t.TicketId }));
        await _context.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Ok(new
        {
            success = true,
            data = new
            {
                invoiceId = invoice.InvoiceId,
                bookingId = booking.BookingId,
                createDate = invoice.CreateDate,
                status = invoice.Status,
                totalPrice = invoice.TotalPrice,
                qrToken = booking.BookingQRs.Where(q => q.Status == "Active").Select(q => q.Token).FirstOrDefault(),
                ticketIds = booking.Tickets.Select(t => t.TicketId).ToList()
            },
            message = "Tạo hóa đơn thành công."
        });
    }

    [HttpGet("/api/customers/me/transactions")]
    public async Task<IActionResult> GetMyTransactionHistory(CancellationToken cancellationToken)
    {
        var customerId = await GetAuthenticatedCustomerIdAsync(cancellationToken);
        if (!customerId.HasValue)
            return NotFound(new { success = false, message = "Không tìm thấy thông tin khách hàng." });

        var rows = await BuildTransactionHistoryQuery(customerId.Value)
            .ToListAsync(cancellationToken);

        var data = rows.Select(MapTransactionRow).ToList();

        return Ok(new
        {
            success = true,
            data,
            message = "Lấy lịch sử giao dịch thành công."
        });
    }

    [HttpGet("/api/customers/me/transactions/{invoiceId:int}")]
    public async Task<IActionResult> GetMyTransactionDetail(int invoiceId, CancellationToken cancellationToken)
    {
        var customerId = await GetAuthenticatedCustomerIdAsync(cancellationToken);
        if (!customerId.HasValue)
            return NotFound(new { success = false, message = "Không tìm thấy thông tin khách hàng." });

        var row = await BuildTransactionHistoryQuery(customerId.Value, invoiceId)
            .FirstOrDefaultAsync(cancellationToken);

        if (row == null)
            return NotFound(new { success = false, message = "Không tìm thấy hóa đơn giao dịch." });

        return Ok(new
        {
            success = true,
            data = MapTransactionRow(row),
            message = "Lấy chi tiết hóa đơn thành công."
        });
    }

    private IQueryable<TransactionHistoryRow> BuildTransactionHistoryQuery(int customerId, int? invoiceId = null)
    {
        var query = _context.Invoices
            .AsNoTracking()
            .Where(i =>
                (!invoiceId.HasValue || i.InvoiceId == invoiceId.Value) &&
                i.Booking != null &&
                i.Booking.CustomerId == customerId &&
                i.Booking.Status != null &&
                (i.Booking.Status.ToUpper() == "CONFIRMED" ||
                 i.Booking.Status.ToUpper() == "PAID" ||
                 i.Booking.Status.ToUpper() == "CANCELLED") &&
                i.Booking.Payments.Any(p =>
                    p.PaymentStatus != null &&
                    (p.PaymentStatus.ToUpper() == "SUCCESS" || p.PaymentStatus.ToUpper() == "PENDING")));

        return query
            .OrderByDescending(i => i.CreateDate)
            .ThenByDescending(i => i.InvoiceId)
            .Select(i => new TransactionHistoryRow
            {
                InvoiceId = i.InvoiceId,
                BookingId = i.BookingId ?? i.Booking!.BookingId,
                InvoiceStatus = i.Status,
                BookingStatus = i.Booking!.Status,
                InvoiceCreateDate = i.CreateDate,
                BookingCreatedDate = i.Booking!.CreatedDate,
                TotalPrice = i.TotalPrice,
                SubTotal = i.Booking.SubTotal,
                DiscountAmount = i.Booking.DiscountAmount,
                Payment = i.Booking.Payments
                    .Where(p =>
                        p.PaymentStatus != null &&
                        (p.PaymentStatus.ToUpper() == "SUCCESS" || p.PaymentStatus.ToUpper() == "PENDING"))
                    .OrderBy(p => p.PaymentStatus!.ToUpper() == "SUCCESS" ? 0 : 1)
                    .ThenByDescending(p => p.PaymentDate)
                    .ThenByDescending(p => p.PaymentId)
                    .Select(p => new TransactionPaymentProjection
                    {
                        PaymentStatus = p.PaymentStatus,
                        PaymentMethod = p.PaymentMethod,
                        TransactionNo = p.TransactionNo,
                        PaymentDate = p.PaymentDate
                    })
                    .FirstOrDefault(),
                PrimaryShowtime = i.InvoiceDetails
                    .Where(d =>
                        d.Ticket != null &&
                        d.Ticket.ShowtimeSeat != null &&
                        d.Ticket.ShowtimeSeat.Showtime != null)
                    .OrderBy(d => d.DetailId)
                    .Select(d => new TransactionShowtimeProjection
                    {
                        MovieTitle = d.Ticket!.ShowtimeSeat!.Showtime!.Movie != null
                            ? d.Ticket.ShowtimeSeat.Showtime.Movie.Title
                            : null,
                        ShowDate = d.Ticket.ShowtimeSeat.Showtime.Date,
                        StartHour = d.Ticket.ShowtimeSeat.Showtime.StartHour,
                        RoomName = d.Ticket.ShowtimeSeat.Showtime.Room != null
                            ? d.Ticket.ShowtimeSeat.Showtime.Room.RoomName
                            : null,
                        CinemaName = d.Ticket.ShowtimeSeat.Showtime.Room != null &&
                                     d.Ticket.ShowtimeSeat.Showtime.Room.Cinema != null
                            ? d.Ticket.ShowtimeSeat.Showtime.Room.Cinema!.CinemaName
                            : null,
                        CinemaAddress = d.Ticket.ShowtimeSeat.Showtime.Room != null &&
                                        d.Ticket.ShowtimeSeat.Showtime.Room.Cinema != null
                            ? d.Ticket.ShowtimeSeat.Showtime.Room.Cinema!.Address
                            : null
                    })
                    .FirstOrDefault(),
                FallbackShowtime = i.Booking.Tickets
                    .Where(t =>
                        t.ShowtimeSeat != null &&
                        t.ShowtimeSeat.Showtime != null)
                    .OrderBy(t => t.TicketId)
                    .Select(t => new TransactionShowtimeProjection
                    {
                        MovieTitle = t.ShowtimeSeat!.Showtime!.Movie != null
                            ? t.ShowtimeSeat.Showtime.Movie.Title
                            : null,
                        ShowDate = t.ShowtimeSeat.Showtime.Date,
                        StartHour = t.ShowtimeSeat.Showtime.StartHour,
                        RoomName = t.ShowtimeSeat.Showtime.Room != null
                            ? t.ShowtimeSeat.Showtime.Room.RoomName
                            : null,
                        CinemaName = t.ShowtimeSeat.Showtime.Room != null &&
                                     t.ShowtimeSeat.Showtime.Room.Cinema != null
                            ? t.ShowtimeSeat.Showtime.Room.Cinema!.CinemaName
                            : null,
                        CinemaAddress = t.ShowtimeSeat.Showtime.Room != null &&
                                        t.ShowtimeSeat.Showtime.Room.Cinema != null
                            ? t.ShowtimeSeat.Showtime.Room.Cinema!.Address
                            : null
                    })
                    .FirstOrDefault(),
                InvoiceSeats = i.InvoiceDetails
                    .Where(d =>
                        d.Ticket != null &&
                        d.Ticket.ShowtimeSeat != null &&
                        d.Ticket.ShowtimeSeat.Seat != null)
                    .OrderBy(d => d.Ticket!.ShowtimeSeat!.Seat!.Row)
                    .ThenBy(d => d.Ticket!.ShowtimeSeat!.Seat!.Column)
                    .Select(d => (d.Ticket!.ShowtimeSeat!.Seat!.Row ?? "") + (d.Ticket.ShowtimeSeat.Seat.Column ?? ""))
                    .ToList(),
                BookingSeats = i.Booking.Tickets
                    .Where(t =>
                        t.ShowtimeSeat != null &&
                        t.ShowtimeSeat.Seat != null)
                    .OrderBy(t => t.ShowtimeSeat!.Seat!.Row)
                    .ThenBy(t => t.ShowtimeSeat!.Seat!.Column)
                    .Select(t => (t.ShowtimeSeat!.Seat!.Row ?? "") + (t.ShowtimeSeat.Seat.Column ?? ""))
                    .ToList()
            });
    }

    private static object MapTransactionRow(TransactionHistoryRow row)
    {
        var showtime = row.PrimaryShowtime ?? row.FallbackShowtime;
        var seats = row.InvoiceSeats.Count > 0 ? row.InvoiceSeats : row.BookingSeats;
        var normalizedPaymentStatus = string.Equals(
            row.Payment?.PaymentStatus?.Trim(),
            "Success",
            StringComparison.OrdinalIgnoreCase)
            ? "Success"
            : "Pending";

        var normalizedInvoiceStatus = string.Equals(
            row.InvoiceStatus?.Trim(),
            InvoiceStatus.Cancelled,
            StringComparison.OrdinalIgnoreCase)
            ? InvoiceStatus.Cancelled
            : InvoiceStatus.Issued;

        var normalizedBookingStatus = string.Equals(
            row.BookingStatus?.Trim(),
            BookingStatus.Cancelled,
            StringComparison.OrdinalIgnoreCase)
            ? BookingStatus.Cancelled
            : BookingStatus.Confirmed;

        return new
        {
            invoiceId = row.InvoiceId,
            invoiceCode = $"HD{row.InvoiceId:D6}",
            invoiceStatus = normalizedInvoiceStatus,
            bookingId = row.BookingId,
            bookingStatus = normalizedBookingStatus,
            movieTitle = showtime?.MovieTitle ?? string.Empty,
            showDate = showtime?.ShowDate?.ToString("yyyy-MM-dd"),
            startTime = showtime?.StartHour?.ToString("HH:mm:ss"),
            totalPrice = row.TotalPrice ?? 0m,
            paymentStatus = normalizedPaymentStatus,
            cinemaName = showtime?.CinemaName ?? string.Empty,
            cinemaAddress = showtime?.CinemaAddress ?? string.Empty,
            roomName = showtime?.RoomName ?? string.Empty,
            seats,
            subTotal = row.SubTotal,
            discountAmount = row.DiscountAmount ?? 0m,
            paymentMethod = row.Payment?.PaymentMethod,
            transactionNo = row.Payment?.TransactionNo,
            paymentDate = row.Payment?.PaymentDate,
            createdDate = row.InvoiceCreateDate ?? row.BookingCreatedDate
        };
    }

    private async Task<int?> GetAuthenticatedCustomerIdAsync(CancellationToken cancellationToken)
    {
        var userId = GetUserId();
        if (!userId.HasValue) return null;
        if (!await PaymentService.IsAccountActiveAsync(_context, userId.Value, cancellationToken)) return null;
        return await _context.Customers
            .AsNoTracking()
            .Where(c => c.UserId == userId.Value)
            .Select(c => (int?)c.CustomerId)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private sealed class TransactionHistoryRow
    {
        public int InvoiceId { get; set; }
        public int BookingId { get; set; }
        public string? InvoiceStatus { get; set; }
        public string? BookingStatus { get; set; }
        public DateTime? InvoiceCreateDate { get; set; }
        public DateTime? BookingCreatedDate { get; set; }
        public decimal? TotalPrice { get; set; }
        public decimal? SubTotal { get; set; }
        public decimal? DiscountAmount { get; set; }
        public TransactionPaymentProjection? Payment { get; set; }
        public TransactionShowtimeProjection? PrimaryShowtime { get; set; }
        public TransactionShowtimeProjection? FallbackShowtime { get; set; }
        public List<string> InvoiceSeats { get; set; } = new();
        public List<string> BookingSeats { get; set; } = new();
    }

    private sealed class TransactionPaymentProjection
    {
        public string? PaymentStatus { get; set; }
        public string? PaymentMethod { get; set; }
        public string? TransactionNo { get; set; }
        public DateTime? PaymentDate { get; set; }
    }

    private sealed class TransactionShowtimeProjection
    {
        public string? MovieTitle { get; set; }
        public DateOnly? ShowDate { get; set; }
        public TimeOnly? StartHour { get; set; }
        public string? RoomName { get; set; }
        public string? CinemaName { get; set; }
        public string? CinemaAddress { get; set; }
    }

    private async Task<bool> OwnsCustomerAsync(int customerId, CancellationToken cancellationToken)
    {
        var userId = GetUserId();
        if (!userId.HasValue) return false;
        if (!await PaymentService.IsAccountActiveAsync(_context, userId.Value, cancellationToken)) return false;
        return await _context.Customers.AnyAsync(
            c => c.CustomerId == customerId && c.UserId == userId.Value,
            cancellationToken);
    }

    private int? GetUserId() => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId) ? userId : null;
}
