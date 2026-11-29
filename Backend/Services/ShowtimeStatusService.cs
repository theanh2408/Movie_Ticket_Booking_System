using Backend.Constants;
using Backend.Data;
using Backend.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Backend.Services;

public class ShowtimeStatusService
{
    private readonly ApplicationDbContext _context;
    private readonly BookingOptions _bookingOptions;
    private readonly ILogger<ShowtimeStatusService> _logger;

    public ShowtimeStatusService(
        ApplicationDbContext context,
        IOptions<BookingOptions> bookingOptions,
        ILogger<ShowtimeStatusService> logger)
    {
        _context = context;
        _bookingOptions = bookingOptions.Value;
        _logger = logger;
    }

    /// <summary>
    /// Tự động chuyển suất chiếu Active sang Inactive khi thời điểm bắt đầu (Date + Start_hour)
    /// &lt;= bây giờ (giờ VN) + BookingCutoffMinutes.
    /// Chạy 1 câu UPDATE set-based, idempotent, không chạm Cancelled và không đổi Showtime_Seat/Booking/Ticket.
    /// </summary>
    public async Task<int> DeactivateClosedShowtimesAsync(
        DateTime? nowVnOverride = null,
        CancellationToken cancellationToken = default)
    {
        var cutoffMinutes = _bookingOptions.BookingCutoffMinutes;
        var (cutoffVn, cutoffDate, cutoffTime) = VietnamTime.GetBookingCutoff(cutoffMinutes, nowVnOverride);

        var updatedRows = await _context.Showtimes
            .Where(s =>
                s.Status == ShowtimeStatus.Active &&
                s.Date != null &&
                s.StartHour != null &&
                (s.Date < cutoffDate ||
                 (s.Date == cutoffDate && s.StartHour <= cutoffTime)))
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(s => s.Status, ShowtimeStatus.Inactive),
                cancellationToken);

        _logger.LogInformation(
            "ShowtimeStatusService.DeactivateClosedShowtimesAsync: đã cập nhật {UpdatedRows} suất chiếu từ Active sang Inactive (mốc khóa giờ VN: {CutoffVn}).",
            updatedRows,
            cutoffVn.ToString("yyyy-MM-dd HH:mm:ss"));

        return updatedRows;
    }
}
