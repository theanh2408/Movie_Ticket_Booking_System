using System.Text.Json;
using Backend.Constants;
using Backend.Common;
using Backend.DTOs;
using Backend.Models;
using Backend.Repositories;

namespace Backend.Services;

public interface ITicketCheckService
{
    /// <summary>Chỉ kiểm tra, không đổi trạng thái vé.</summary>
    Task<TicketCheckResultDto> VerifyAsync(string token, CancellationToken ct = default);

    /// <summary>Kiểm tra rồi xác nhận sử dụng vé (Unused -> Used). Vé không hợp lệ thì trả 409 kèm lý do.</summary>
    Task<TicketCheckResultDto> UseAsync(string token, CancellationToken ct = default);
}

/// <summary>Token có thể là mã QR của đơn (BookingQR.Token) hoặc mã vạch của từng vé (Ticket.Barcode).</summary>
public class TicketCheckService : ITicketCheckService
{
    private readonly IBookingRepository _bookings;
    private readonly ICurrentUser _current;
    private readonly ILogger<TicketCheckService> _logger;
    private readonly Func<DateTime> _localNowProvider;

    public TicketCheckService(IBookingRepository bookings, ICurrentUser current, ILogger<TicketCheckService> logger)
        : this(bookings, current, logger, () => AppClock.LocalNow)
    {
    }

    internal TicketCheckService(
        IBookingRepository bookings,
        ICurrentUser current,
        ILogger<TicketCheckService> logger,
        Func<DateTime> localNowProvider)
    {
        _bookings = bookings;
        _current = current;
        _logger = logger;
        _localNowProvider = localNowProvider;
    }

    public async Task<TicketCheckResultDto> VerifyAsync(string token, CancellationToken ct = default)
    {
        var (booking, tickets, reason) = await EvaluateAsync(token, ct: ct);
        return ToResult(booking, tickets, reason);
    }

    public async Task<TicketCheckResultDto> UseAsync(string token, CancellationToken ct = default)
    {
        var (booking, tickets, reason) = await EvaluateAsync(token, ct: ct);
        if (reason != null) throw new ConflictException(reason);

        var usable = tickets.Where(t => t.Status == TicketStatus.Unused).ToList();
        foreach (var t in usable) t.Status = TicketStatus.Used;
        await _bookings.SaveAsync(ct: ct);

        // Chưa có cột lưu "ai kiểm tra / lúc nào" nên ghi vào log
        _logger.LogInformation("Người dùng {UserId} đã xác nhận sử dụng {Count} vé của đơn {BookingId}",
            _current.UserId, usable.Count, booking!.BookingId);

        return ToResult(booking, tickets, null);
    }

    private async Task<(Booking? Booking, List<Ticket> Tickets, string? Reason)> EvaluateAsync(string token, CancellationToken ct = default)
    {
        token = ExtractQrToken(token);
        if (string.IsNullOrEmpty(token))
            return (null, new List<Ticket>(), "Mã không hợp lệ hoặc không tìm thấy vé");
        Booking? booking = null;
        var tickets = new List<Ticket>();

        var qr = await _bookings.GetQrByTokenAsync(token, ct: ct);
        if (qr != null)
        {
            if (qr.Status != QrStatus.Active)
                return (null, tickets, "Mã QR đã bị thu hồi");
            booking = await _bookings.GetForCheckInAsync(qr.BookingId, ct: ct);
            if (booking != null) tickets = booking.Tickets.ToList();
        }
        else
        {
            var bookingId = await _bookings.GetBookingIdByBarcodeAsync(token, ct: ct);
            if (bookingId != null)
            {
                booking = await _bookings.GetForCheckInAsync(bookingId.Value, ct: ct);
                tickets = booking?.Tickets.Where(t => t.Barcode == token).ToList() ?? new List<Ticket>();
            }
        }

        if (booking == null || tickets.Count == 0)
            return (null, new List<Ticket>(), "Mã không hợp lệ hoặc không tìm thấy vé");

        var st = tickets[0].ShowtimeSeat?.Showtime;
        if (st == null) return (booking, tickets, "Không xác định được suất chiếu của vé");

        _current.EnsureCinemaAccess(st.Room?.CinemaId);   // vé của rạp khác -> 403

        if (booking.Status != BookingStatus.Confirmed)
            return (booking, tickets, "Đơn đặt vé chưa thanh toán thành công hoặc đã bị hủy");
        if (st.Status == ShowtimeStatus.Cancelled)
            return (booking, tickets, "Suất chiếu đã bị hủy");

        if (!tickets.Any(t => t.Status == TicketStatus.Unused))
        {
            if (tickets.All(t => t.Status == TicketStatus.Used))
                return (booking, tickets, "Vé đã được sử dụng");
            if (tickets.Any(t => t.Status == TicketStatus.Expired))
                return (booking, tickets, TicketCheckInPolicy.ExpiredMessage);
            return (booking, tickets, "Vé đã hủy hoặc hết hiệu lực");
        }

        var timeError = TicketCheckInPolicy.ValidateCheckInWindow(st, _localNowProvider());
        if (timeError != null)
            return (booking, tickets, timeError);

        return (booking, tickets, null);
    }

    private static string ExtractQrToken(string? rawInput)
    {
        if (string.IsNullOrWhiteSpace(rawInput)) return string.Empty;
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
                                return extracted;
                        }
                    }
                }
            }
            catch (JsonException)
            {
                // Không phải JSON hợp lệ -> fallback giữ nguyên chuỗi gốc
            }
        }

        return trimmed;
    }

    private static TicketCheckResultDto ToResult(Booking? booking, List<Ticket> tickets, string? reason)
    {
        var st = tickets.FirstOrDefault()?.ShowtimeSeat?.Showtime;
        return new TicketCheckResultDto
        {
            IsValid = reason == null,
            Reason = reason,
            BookingId = booking?.BookingId,
            MovieTitle = st?.Movie?.Title,
            CinemaName = st?.Room?.Cinema?.CinemaName,
            RoomName = st?.Room?.RoomName,
            ShowDate = st?.Date,
            StartTime = st?.StartHour,
            Tickets = tickets.Select(t => new TicketDto
            {
                TicketId = t.TicketId,
                SeatCode = (t.ShowtimeSeat?.Seat?.Row ?? "") + (t.ShowtimeSeat?.Seat?.Column ?? ""),
                Price = t.Price,
                Status = t.Status
            }).ToList()
        };
    }
}
