using System.Data;
using System.Text.Json;
using Backend.Common;
using Backend.Constants;
using Backend.Data;
using Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Backend.Controllers;

// Staff scans the QR at the counter. Barcode scanning at the entrance is
// intentionally not exposed yet, per the current customer-backend scope.
[ApiController]
[Route("api/ticket-checking")]
[Authorize(Roles = AppRoles.AdminManagerStaff)]
public class TicketCheckingController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly ICurrentUser _current;

    public TicketCheckingController(ApplicationDbContext context, ICurrentUser current)
    {
        _context = context;
        _current = current;
    }

    [HttpGet("qr/{token}")]
    public async Task<IActionResult> ScanQr(string token, CancellationToken cancellationToken)
    {
        var qr = await LoadQrAsync(token, cancellationToken);
        if (qr == null) return NotFound(new { success = false, message = "Không tìm thấy QR Token." });
        EnsureBookingCinemaAccess(qr.Booking);
        if (qr.Status != "Active") return Conflict(new { success = false, message = "QR Token đã bị vô hiệu hóa hoặc đã được in vé." });

        var validationError = ValidateBooking(qr.Booking);
        if (validationError != null) return Conflict(new { success = false, message = validationError });

        return Ok(new { success = true, data = ToScanResponse(qr), message = "Xác thực QR thành công." });
    }

    [HttpPost("qr/{token}/print")]
    public async Task<IActionResult> ConfirmPrint(string token, CancellationToken cancellationToken)
    {
        await using var transaction = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var qr = await LoadQrAsync(token, cancellationToken);
        if (qr == null) return NotFound(new { success = false, message = "Không tìm thấy QR Token." });
        EnsureBookingCinemaAccess(qr.Booking);

        var validationError = ValidateBooking(qr.Booking);
        if (validationError != null) return Conflict(new { success = false, message = validationError });

        var allUsed = qr.Booking!.Tickets.All(t =>
            string.Equals(t.Status, TicketStatus.Used, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(t.Status, "PRINTED", StringComparison.OrdinalIgnoreCase));

        if (qr.Status != "Active" && !allUsed)
            return Conflict(new { success = false, message = "QR Token không còn hiệu lực để in vé." });

        foreach (var ticket in qr.Booking!.Tickets)
        {
            if (string.Equals(ticket.Status, TicketStatus.Unused, StringComparison.OrdinalIgnoreCase) ||
                string.Equals(ticket.Status, "VALID", StringComparison.OrdinalIgnoreCase))
            {
                ticket.Status = TicketStatus.Used;
            }
        }
        qr.Status = "Revoked";
        await _context.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Ok(new
        {
            success = true,
            data = ToScanResponse(qr, DateTime.UtcNow),
            message = "Đã xác nhận in vé thành công."
        });
    }

    private async Task<BookingQR?> LoadQrAsync(string token, CancellationToken cancellationToken)
    {
        var normalizedToken = ExtractQrToken(token);
        if (string.IsNullOrWhiteSpace(normalizedToken)) return null;
        return await _context.BookingQRs
            .Include(q => q.Booking!).ThenInclude(b => b.Tickets).ThenInclude(t => t.ShowtimeSeat!).ThenInclude(s => s.Seat)
            .Include(q => q.Booking!).ThenInclude(b => b.Tickets).ThenInclude(t => t.ShowtimeSeat!).ThenInclude(s => s.Showtime!).ThenInclude(s => s.Movie)
            .Include(q => q.Booking!).ThenInclude(b => b.Tickets).ThenInclude(t => t.ShowtimeSeat!).ThenInclude(s => s.Showtime!).ThenInclude(s => s.Room!).ThenInclude(r => r.Cinema)
            .Include(q => q.Booking!).ThenInclude(b => b.Payments)
            .Include(q => q.Booking!).ThenInclude(b => b.Customer!).ThenInclude(c => c.User)
            .FirstOrDefaultAsync(q => q.Token == normalizedToken, cancellationToken);
    }

    /// <summary>
    /// Hỗ trợ cả 2 định dạng đầu vào: chuỗi token thuần ("BOOKING-...")
    /// hoặc chuỗi JSON nhúng trong mã QR ({"v":1,"token":"BOOKING-...",...}).
    /// </summary>
    private static string? ExtractQrToken(string? rawInput)
    {
        if (string.IsNullOrWhiteSpace(rawInput)) return null;
        var trimmed = rawInput.Trim();

        if (trimmed.StartsWith('{') && trimmed.EndsWith('}'))
        {
            try
            {
                using var doc = JsonDocument.Parse(trimmed);
                if (doc.RootElement.ValueKind == JsonValueKind.Object)
                {
                    foreach (var prop in doc.RootElement.EnumerateObject())
                    {
                        if ((string.Equals(prop.Name, "token", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(prop.Name, "qrToken", StringComparison.OrdinalIgnoreCase)) &&
                            prop.Value.ValueKind == JsonValueKind.String)
                        {
                            var extracted = prop.Value.GetString()?.Trim();
                            if (!string.IsNullOrWhiteSpace(extracted))
                            {
                                return extracted;
                            }
                        }
                    }
                }
            }
            catch (JsonException)
            {
                // Không phải JSON hợp lệ -> fallback giữ nguyên chuỗi ban đầu
            }
        }

        return trimmed;
    }

    private void EnsureBookingCinemaAccess(Booking? booking)
    {
        var cinemaId = booking?.Tickets
            .Select(t => t.ShowtimeSeat?.Showtime?.Room?.CinemaId)
            .FirstOrDefault(id => id.HasValue);
        _current.EnsureCinemaAccess(cinemaId);
    }

    private static string? ValidateBooking(Booking? booking)
    {
        if (booking == null) return "Booking không tồn tại.";

        var isConfirmed = string.Equals(booking.Status, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) ||
                          string.Equals(booking.Status, "PAID", StringComparison.OrdinalIgnoreCase);
        if (!isConfirmed) return "Booking chưa thanh toán thành công hoặc đã bị hủy.";

        var hasSuccessPayment = booking.Payments.Any(p =>
            string.Equals(p.PaymentStatus, PaymentStatusValues.Success, StringComparison.OrdinalIgnoreCase));
        if (!hasSuccessPayment) return "Booking chưa có thanh toán thành công.";

        var activeTickets = booking.Tickets
            .Where(t => !string.Equals(t.Status, TicketStatus.Cancelled, StringComparison.OrdinalIgnoreCase) &&
                        !string.Equals(t.Status, TicketStatus.Expired, StringComparison.OrdinalIgnoreCase))
            .ToList();
        if (activeTickets.Count == 0)
        {
            if (booking.Tickets.Any(t => string.Equals(t.Status, TicketStatus.Expired, StringComparison.OrdinalIgnoreCase)))
                return TicketCheckInPolicy.ExpiredMessage;
            return "Booking không có ticket hợp lệ.";
        }

        // Chỉ chặn xác nhận sử dụng (Unused -> Used) khi quá mốc 15 phút sau giờ bắt đầu chiếu;
        // vé đã Used hợp lệ trước đó vẫn được phép in lại.
        var localNow = AppClock.LocalNow;
        var hasExpiredUnusedTicket = activeTickets.Any(t =>
            (string.Equals(t.Status, TicketStatus.Unused, StringComparison.OrdinalIgnoreCase) ||
             string.Equals(t.Status, "VALID", StringComparison.OrdinalIgnoreCase)) &&
            TicketCheckInPolicy.IsCheckInExpired(t.ShowtimeSeat?.Showtime, localNow));
        if (hasExpiredUnusedTicket)
            return TicketCheckInPolicy.ExpiredMessage;

        return null;
    }

    private static object ToScanResponse(BookingQR qr, DateTime? printedAt = null)
    {
        var firstShowtime = qr.Booking!.Tickets
            .Select(t => t.ShowtimeSeat?.Showtime)
            .FirstOrDefault(s => s != null);

        return new
        {
            bookingId = qr.Booking.BookingId,
            qrStatus = qr.Status,
            printedAt,
            customerName = qr.Booking.Customer?.User?.FullName,
            customerPhone = qr.Booking.Customer?.User?.Phone,
            customerEmail = qr.Booking.Customer?.User?.Email,
            customer = new
            {
                customerId = qr.Booking.CustomerId,
                fullName = qr.Booking.Customer?.User?.FullName,
                phone = qr.Booking.Customer?.User?.Phone,
                email = qr.Booking.Customer?.User?.Email
            },
            movieTitle = firstShowtime?.Movie?.Title,
            showDate = firstShowtime?.Date,
            startTime = firstShowtime?.StartHour,
            roomName = firstShowtime?.Room?.RoomName,
            cinemaName = firstShowtime?.Room?.Cinema?.CinemaName,
            totalAmount = qr.Booking.TotalAmount,
            printStatus = qr.Booking.Tickets.All(t =>
                string.Equals(t.Status, TicketStatus.Used, StringComparison.OrdinalIgnoreCase) ||
                string.Equals(t.Status, "PRINTED", StringComparison.OrdinalIgnoreCase))
                ? TicketStatus.Used
                : TicketStatus.Unused,
            tickets = qr.Booking.Tickets.Select(ToTicketResponse).ToList()
        };
    }

    private static object ToTicketResponse(Ticket ticket)
    {
        var seat = ticket.ShowtimeSeat?.Seat;
        var seatCode = seat != null ? $"{seat.Row}{seat.Column}" : null;

        return new
        {
            ticketId = ticket.TicketId,
            barcode = ticket.Barcode,
            status = ticket.Status,
            price = ticket.Price,
            seatId = ticket.ShowtimeSeat?.SeatId,
            seatCode,
            showtimeId = ticket.ShowtimeSeat?.ShowtimeId,
            movieId = ticket.ShowtimeSeat?.Showtime?.MovieId,
            movieTitle = ticket.ShowtimeSeat?.Showtime?.Movie?.Title,
            roomName = ticket.ShowtimeSeat?.Showtime?.Room?.RoomName,
            showDate = ticket.ShowtimeSeat?.Showtime?.Date,
            startTime = ticket.ShowtimeSeat?.Showtime?.StartHour
        };
    }
}
