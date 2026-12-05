using Backend.Constants;
using Backend.Data;
using Microsoft.EntityFrameworkCore;

namespace Backend.Services;

public class MovieStatusService
{
    private readonly ApplicationDbContext _context;
    private readonly ILogger<MovieStatusService> _logger;

    public MovieStatusService(
        ApplicationDbContext context,
        ILogger<MovieStatusService> logger)
    {
        _context = context;
        _logger = logger;
    }

    /// <summary>
    /// Tự động đồng bộ trạng thái phim dựa trên ngày khởi chiếu và lịch chiếu:
    /// - ComingSoon/UPCOMING -> NowShowing khi ReleaseDate &lt;= hôm nay hoặc đã có suất chiếu mở bán &lt;= hôm nay.
    /// (Trạng thái Ended chỉ được chuyển thủ công, không tự động chuyển.)
    /// </summary>
    public async Task<int> PromoteComingSoonMoviesAsync(
        DateOnly? todayVnOverride = null,
        CancellationToken cancellationToken = default)
    {
        var nowVn = VietnamTime.Now;
        var todayVn = todayVnOverride ?? DateOnly.FromDateTime(nowVn);

        var promotedRows = await _context.Movies
            .Where(m =>
                (m.Status == MovieStatus.ComingSoon || m.Status == "UPCOMING" || m.Status == "COMING_SOON") &&
                ((m.ReleaseDate != null && m.ReleaseDate <= todayVn) ||
                 m.Showtimes.Any(s => s.Status == ShowtimeStatus.Active && s.Date != null && s.Date <= todayVn)))
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(m => m.Status, MovieStatus.NowShowing),
                cancellationToken);

        _logger.LogInformation(
            "MovieStatusService.PromoteComingSoonMoviesAsync: promoted={PromotedRows} (ngày VN: {TodayVn}).",
            promotedRows,
            todayVn.ToString("yyyy-MM-dd"));

        return promotedRows;
    }
}
