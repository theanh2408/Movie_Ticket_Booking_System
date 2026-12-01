using System.Security.Claims;
using Backend.Common;
using Backend.Constants;
using Backend.Data;
using Backend.DTOs;
using Backend.Models;
using Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Backend.Controllers;

[ApiController]
[Route("api/customers/{customerId:int}/invoices")]
[Authorize]
public class CustomerInvoicesController : ControllerBase
{
    private readonly ApplicationDbContext _context;

    public CustomerInvoicesController(ApplicationDbContext context)
    {
        _context = context;
    }

    /// <summary>
    /// API chỉ đọc: Lấy chi tiết hóa đơn và mã QR của khách hàng đang đăng nhập.
    /// Không ghi DB, không dùng transaction. Luôn trả 404 khi không thuộc sở hữu để tránh lộ sự tồn tại của ID.
    /// </summary>
    [HttpGet("{invoiceId:int}")]
    public async Task<IActionResult> GetInvoiceDetail(
        int customerId,
        int invoiceId,
        CancellationToken cancellationToken)
    {
        var authenticatedCustomerId = await GetAuthenticatedCustomerIdAsync(cancellationToken);
        if (!authenticatedCustomerId.HasValue || authenticatedCustomerId.Value != customerId)
        {
            return NotFound(new { success = false, message = "Không tìm thấy hóa đơn." });
        }

        var invoice = await _context.Invoices
            .AsNoTracking()
            .Where(i =>
                i.InvoiceId == invoiceId &&
                i.Booking != null &&
                i.Booking.CustomerId == authenticatedCustomerId.Value)
            .Include(i => i.Booking!)
                .ThenInclude(b => b.Customer!)
                    .ThenInclude(c => c.User)
            .Include(i => i.Booking!)
                .ThenInclude(b => b.Payments)
            .Include(i => i.Booking!)
                .ThenInclude(b => b.BookingQRs)
            .Include(i => i.Booking!)
                .ThenInclude(b => b.VoucherUsages)
                    .ThenInclude(u => u.Voucher)
                        .ThenInclude(v => v!.Promotion)
            .Include(i => i.InvoiceDetails)
                .ThenInclude(d => d.Ticket!)
                    .ThenInclude(t => t.ShowtimeSeat!)
                        .ThenInclude(ss => ss.Seat)
            .Include(i => i.InvoiceDetails)
                .ThenInclude(d => d.Ticket!)
                    .ThenInclude(t => t.ShowtimeSeat!)
                        .ThenInclude(ss => ss.Showtime!)
                            .ThenInclude(s => s.Movie)
            .Include(i => i.InvoiceDetails)
                .ThenInclude(d => d.Ticket!)
                    .ThenInclude(t => t.ShowtimeSeat!)
                        .ThenInclude(ss => ss.Showtime!)
                            .ThenInclude(s => s.Room!)
                                .ThenInclude(r => r.Cinema)
            .Include(i => i.Booking!)
                .ThenInclude(b => b.Tickets)
                    .ThenInclude(t => t.ShowtimeSeat!)
                        .ThenInclude(ss => ss.Seat)
            .Include(i => i.Booking!)
                .ThenInclude(b => b.Tickets)
                    .ThenInclude(t => t.ShowtimeSeat!)
                        .ThenInclude(ss => ss.Showtime!)
                            .ThenInclude(s => s.Movie)
            .Include(i => i.Booking!)
                .ThenInclude(b => b.Tickets)
                    .ThenInclude(t => t.ShowtimeSeat!)
                        .ThenInclude(ss => ss.Showtime!)
                            .ThenInclude(s => s.Room!)
                                .ThenInclude(r => r.Cinema)
            .AsSplitQuery()
            .FirstOrDefaultAsync(cancellationToken);

        if (invoice?.Booking == null)
        {
            return NotFound(new { success = false, message = "Không tìm thấy hóa đơn." });
        }

        var booking = invoice.Booking;
        var invoiceStatus = NormalizeInvoiceStatus(invoice.Status);
        var bookingStatus = NormalizeBookingStatus(booking.Status);

        // Chọn danh sách Ticket từ Invoice_Detail (fallback Booking.Tickets nếu dữ liệu cũ thiếu Invoice_Detail)
        var tickets = invoice.InvoiceDetails
            .Where(d => d.Ticket != null)
            .Select(d => d.Ticket!)
            .GroupBy(t => t.TicketId)
            .Select(g => g.First())
            .ToList();

        if (tickets.Count == 0 && booking.Tickets.Count > 0)
        {
            tickets = booking.Tickets.ToList();
        }

        // Sắp xếp ghế theo Hàng -> Cột (số trước, chữ sau) -> TicketId
        var orderedTickets = tickets
            .OrderBy(t => t.ShowtimeSeat?.Seat?.Row ?? string.Empty, StringComparer.OrdinalIgnoreCase)
            .ThenBy(t => ParseSeatColumnOrder(t.ShowtimeSeat?.Seat?.Column))
            .ThenBy(t => t.ShowtimeSeat?.Seat?.Column ?? string.Empty, StringComparer.OrdinalIgnoreCase)
            .ThenBy(t => t.TicketId)
            .ToList();

        var utcNow = DateTime.UtcNow;
        var vnNow = AppClock.LocalNow;

        var seatItems = orderedTickets.Select(t =>
        {
            var row = t.ShowtimeSeat?.Seat?.Row?.Trim() ?? string.Empty;
            var col = t.ShowtimeSeat?.Seat?.Column?.Trim() ?? string.Empty;
            var ticketStatus = NormalizeTicketStatus(t.Status);
            if (string.Equals(bookingStatus, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) &&
                string.Equals(ticketStatus, TicketStatus.Unused, StringComparison.OrdinalIgnoreCase) &&
                TicketCheckInPolicy.IsCheckInExpired(t.ShowtimeSeat?.Showtime, vnNow))
            {
                ticketStatus = TicketStatus.Expired;
            }

            return new InvoiceSeatItemDto
            {
                TicketId = t.TicketId,
                SeatLabel = $"{row}{col}",
                Row = row,
                Column = col,
                Price = t.Price ?? t.ShowtimeSeat?.Price ?? 0m,
                TicketStatus = ticketStatus,
                Barcode = t.Barcode
            };
        }).ToList();

        var firstShowtime = orderedTickets
            .Select(t => t.ShowtimeSeat?.Showtime)
            .FirstOrDefault(s => s != null);

        var movie = firstShowtime?.Movie;
        var movieDto = movie != null
            ? new InvoiceMovieDto
            {
                Title = movie.Title ?? string.Empty,
                PosterUrl = movie.PosterUrl,
                AgeRating = movie.AgeRating,
                Duration = movie.Duration
            }
            : null;

        InvoiceShowtimeDto? showtimeDto = null;
        if (firstShowtime != null)
        {
            string? startHourStr = firstShowtime.StartHour?.ToString("HH:mm");
            string? endTimeStr = null;
            if (firstShowtime.Date.HasValue && firstShowtime.StartHour.HasValue && movie?.Duration is > 0)
            {
                var endDt = firstShowtime.Date.Value
                    .ToDateTime(firstShowtime.StartHour.Value)
                    .AddMinutes(movie.Duration.Value);
                endTimeStr = endDt.ToString("HH:mm");
            }

            showtimeDto = new InvoiceShowtimeDto
            {
                ShowtimeId = firstShowtime.ShowtimeId,
                Date = firstShowtime.Date?.ToString("yyyy-MM-dd"),
                StartHour = startHourStr,
                EndTime = endTimeStr,
                RoomName = firstShowtime.Room?.RoomName,
                CinemaName = firstShowtime.Room?.Cinema?.CinemaName,
                CinemaAddress = firstShowtime.Room?.Cinema?.Address
            };
        }

        // Payment: ưu tiên Payment có trạng thái Success mới nhất
        var successPayment = booking.Payments
            .Where(p => string.Equals(p.PaymentStatus?.Trim(), PaymentStatusValues.Success, StringComparison.OrdinalIgnoreCase))
            .OrderByDescending(p => p.PaymentDate)
            .ThenByDescending(p => p.PaymentId)
            .FirstOrDefault();

        var displayPayment = successPayment ?? booking.Payments
            .OrderByDescending(p => p.PaymentDate)
            .ThenByDescending(p => p.PaymentId)
            .FirstOrDefault();

        var paymentStatus = NormalizePaymentStatus(displayPayment?.PaymentStatus);
        var paymentMethod = displayPayment?.PaymentMethod?.Trim();
        var transactionNo = displayPayment?.TransactionNo?.Trim();
        var paymentDateUtc = EnsureUtc(displayPayment?.PaymentDate);
        var createDateUtc = EnsureUtc(invoice.CreateDate ?? booking.CreatedDate);

        // Voucher / Khuyến mãi đã áp dụng (VoucherUsage -> Voucher -> Promotion)
        var appliedVoucherUsage = booking.VoucherUsages
            .OrderByDescending(u => u.UsedAt)
            .ThenByDescending(u => u.UsageId)
            .FirstOrDefault();

        InvoicePromotionDto? promotionDto = null;
        if (appliedVoucherUsage?.Voucher != null && !string.IsNullOrWhiteSpace(appliedVoucherUsage.Voucher.Code))
        {
            promotionDto = new InvoicePromotionDto
            {
                Code = appliedVoucherUsage.Voucher.Code.Trim(),
                PromotionName = appliedVoucherUsage.Voucher.Promotion?.Name?.Trim(),
                DiscountAmount = appliedVoucherUsage.DiscountAmount
            };
        }

        var seatsSum = seatItems.Sum(s => s.Price);
        var subTotal = booking.SubTotal ?? seatsSum;
        var discountAmount = booking.DiscountAmount ?? promotionDto?.DiscountAmount ?? 0m;
        var totalAmount = booking.TotalAmount ?? invoice.TotalPrice ?? Math.Max(0m, subTotal - discountAmount);
        var totalPrice = invoice.TotalPrice ?? totalAmount;

        // BookingQR: ưu tiên bản ghi Active nếu có, ngược lại lấy bản ghi mới nhất
        var primaryQr = booking.BookingQRs
            .OrderBy(q => string.Equals(q.Status?.Trim(), "Active", StringComparison.OrdinalIgnoreCase) ? 0 : 1)
            .ThenByDescending(q => q.QrId)
            .FirstOrDefault();

        var qrStatus = NormalizeQrStatus(primaryQr?.Status);

        var hasCancelledOrExpiredTicket = seatItems.Any(s =>
            string.Equals(s.TicketStatus, TicketStatus.Cancelled, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(s.TicketStatus, TicketStatus.Expired, StringComparison.OrdinalIgnoreCase));

        var hasUsedTicket = seatItems.Any(s =>
            string.Equals(s.TicketStatus, TicketStatus.Used, StringComparison.OrdinalIgnoreCase));

        // Chỉ trả qrToken/qrPayload khi qrStatus = 'Active' VÀ Invoice = 'Issued' VÀ không có Ticket Cancelled/Expired/Used
        var shouldExposeQrToken =
            primaryQr != null &&
            !string.IsNullOrWhiteSpace(primaryQr.Token) &&
            string.Equals(qrStatus, "Active", StringComparison.OrdinalIgnoreCase) &&
            string.Equals(invoiceStatus, InvoiceStatus.Issued, StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(bookingStatus, BookingStatus.Cancelled, StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(bookingStatus, BookingStatus.Expired, StringComparison.OrdinalIgnoreCase) &&
            !hasCancelledOrExpiredTicket &&
            !hasUsedTicket;

        // Tính cờ canCancel và cancelDeadline (đúng quy tắc hủy hiện có: <= 30 phút sau thanh toán, vé chưa dùng, chưa quá hạn check-in 15 phút / suất chưa kết thúc theo giờ VN)
        var hasEndedShowtime = orderedTickets.Any(t =>
            PaymentService.IsShowtimeEnded(t.ShowtimeSeat?.Showtime, vnNow));

        DateTime? cancelDeadlineUtc = null;
        var canCancel = false;

        if (string.Equals(invoiceStatus, InvoiceStatus.Issued, StringComparison.OrdinalIgnoreCase) &&
            string.Equals(bookingStatus, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) &&
            successPayment != null &&
            successPayment.PaymentDate.HasValue &&
            !hasUsedTicket &&
            !hasCancelledOrExpiredTicket &&
            !hasEndedShowtime)
        {
            var deadline = EnsureUtc(successPayment.PaymentDate.Value)!.Value.AddMinutes(30);
            if (utcNow <= deadline)
            {
                canCancel = true;
                cancelDeadlineUtc = deadline;
            }
        }

        var invoiceCode = $"HD{invoice.InvoiceId:D6}";
        InvoiceQrPayloadDto? qrPayload = shouldExposeQrToken
            ? new InvoiceQrPayloadDto
            {
                V = 1,
                Token = primaryQr!.Token.Trim(),
                InvoiceCode = invoiceCode,
                BookingId = booking.BookingId,
                Movie = movieDto?.Title?.Trim() ?? string.Empty,
                Cinema = showtimeDto?.CinemaName?.Trim() ?? string.Empty,
                Room = showtimeDto?.RoomName?.Trim() ?? string.Empty,
                Date = showtimeDto?.Date ?? string.Empty,
                Time = showtimeDto?.StartHour ?? string.Empty,
                Seats = seatItems
                    .Select(s => s.SeatLabel)
                    .Where(label => !string.IsNullOrWhiteSpace(label))
                    .ToList(),
                Total = totalPrice
            }
            : null;

        var response = new InvoiceDetailResponse
        {
            InvoiceId = invoice.InvoiceId,
            InvoiceCode = invoiceCode,
            Status = invoiceStatus,
            CreateDate = createDateUtc,
            TotalPrice = totalPrice,

            BookingId = booking.BookingId,
            BookingStatus = bookingStatus,
            SubTotal = subTotal,
            DiscountAmount = discountAmount,
            TotalAmount = totalAmount,
            Promotion = promotionDto,

            PaymentMethod = paymentMethod,
            PaymentDate = paymentDateUtc,
            TransactionNo = transactionNo,
            PaymentStatus = paymentStatus,
            Note = BuildPaymentNote(paymentStatus, paymentMethod, transactionNo),

            CustomerName = booking.Customer?.User?.FullName?.Trim(),
            CustomerPhone = booking.Customer?.User?.Phone?.Trim(),
            CustomerEmail = booking.Customer?.User?.Email?.Trim(),

            Movie = movieDto,
            Showtime = showtimeDto,
            Seats = seatItems,

            QrStatus = qrStatus,
            QrToken = shouldExposeQrToken ? primaryQr!.Token : null,
            QrPayload = qrPayload,

            CanCancel = canCancel,
            CancelDeadline = cancelDeadlineUtc
        };

        return Ok(new
        {
            success = true,
            data = response,
            message = "Lấy chi tiết hóa đơn thành công."
        });
    }

    private async Task<int?> GetAuthenticatedCustomerIdAsync(CancellationToken cancellationToken)
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdClaim, out var userId))
        {
            return null;
        }

        if (!await PaymentService.IsAccountActiveAsync(_context, userId, cancellationToken))
        {
            return null;
        }

        return await _context.Customers
            .AsNoTracking()
            .Where(c => c.UserId == userId)
            .Select(c => (int?)c.CustomerId)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private static DateTime? EnsureUtc(DateTime? value)
    {
        if (!value.HasValue) return null;
        return value.Value.Kind == DateTimeKind.Utc
            ? value.Value
            : DateTime.SpecifyKind(value.Value, DateTimeKind.Utc);
    }

    private static int ParseSeatColumnOrder(string? column)
    {
        return int.TryParse(column?.Trim(), out var parsed) ? parsed : int.MaxValue;
    }

    private static string BuildPaymentNote(string? paymentStatus, string? paymentMethod, string? transactionNo)
    {
        var methodDisplay = string.IsNullOrWhiteSpace(paymentMethod) ? "hệ thống" : paymentMethod;

        if (string.Equals(paymentStatus, PaymentStatusValues.Success, StringComparison.OrdinalIgnoreCase))
        {
            return !string.IsNullOrWhiteSpace(transactionNo)
                ? $"Thanh toán thành công qua {methodDisplay}. Mã giao dịch: {transactionNo}"
                : $"Thanh toán thành công qua {methodDisplay}.";
        }

        if (string.Equals(paymentStatus, PaymentStatusValues.Failed, StringComparison.OrdinalIgnoreCase))
        {
            return !string.IsNullOrWhiteSpace(transactionNo)
                ? $"Thanh toán thất bại qua {methodDisplay}. Mã giao dịch: {transactionNo}"
                : $"Thanh toán thất bại qua {methodDisplay}.";
        }

        return !string.IsNullOrWhiteSpace(transactionNo)
            ? $"Giao dịch đang chờ xử lý qua {methodDisplay}. Mã giao dịch: {transactionNo}"
            : $"Giao dịch đang chờ xử lý qua {methodDisplay}.";
    }

    private static string NormalizeInvoiceStatus(string? status)
    {
        return status?.Trim().ToUpperInvariant() switch
        {
            "CANCELLED" or "CANCELED" => InvoiceStatus.Cancelled,
            _ => InvoiceStatus.Issued
        };
    }

    private static string NormalizeBookingStatus(string? status)
    {
        return status?.Trim().ToUpperInvariant() switch
        {
            "CONFIRMED" or "PAID" => BookingStatus.Confirmed,
            "CANCELLED" or "CANCELED" => BookingStatus.Cancelled,
            "EXPIRED" => BookingStatus.Expired,
            _ => BookingStatus.Pending
        };
    }

    private static string NormalizeTicketStatus(string? status)
    {
        return status?.Trim().ToUpperInvariant() switch
        {
            "USED" or "PRINTED" => TicketStatus.Used,
            "CANCELLED" or "CANCELED" => TicketStatus.Cancelled,
            "EXPIRED" => TicketStatus.Expired,
            _ => TicketStatus.Unused
        };
    }

    private static string? NormalizePaymentStatus(string? status)
    {
        if (string.IsNullOrWhiteSpace(status)) return null;
        return status.Trim().ToUpperInvariant() switch
        {
            "SUCCESS" => PaymentStatusValues.Success,
            "FAILED" => PaymentStatusValues.Failed,
            "PENDING" => PaymentStatusValues.Pending,
            _ => status.Trim()
        };
    }

    private static string? NormalizeQrStatus(string? status)
    {
        if (string.IsNullOrWhiteSpace(status)) return null;
        return status.Trim().ToUpperInvariant() switch
        {
            "ACTIVE" => "Active",
            "REVOKED" => "Revoked",
            _ => status.Trim()
        };
    }
}
