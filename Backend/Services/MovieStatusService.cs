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
    /// Tự động chuyển phim ComingSoon sang NowShowing khi ReleaseDate &lt;= hôm nay (giờ VN).
    /// Chạy 1 câu UPDATE set-based, idempotent, bỏ qua ReleaseDate IS NULL và không bao giờ đụng phim Ended.
    /// </summary>
    public async Task<int> PromoteComingSoonMoviesAsync(
        DateOnly? todayVnOverride = null,
        CancellationToken cancellationToken = default)
    {
        var todayVn = todayVnOverride ?? VietnamTime.Today;

        var updatedRows = await _context.Movies
            .Where(m =>
                m.Status == MovieStatus.ComingSoon &&
                m.ReleaseDate != null &&
                m.ReleaseDate <= todayVn)
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(m => m.Status, MovieStatus.NowShowing),
                cancellationToken);

        _logger.LogInformation(
            "MovieStatusService.PromoteComingSoonMoviesAsync: đã cập nhật {UpdatedRows} phim từ ComingSoon sang NowShowing (ngày VN: {TodayVn}).",
            updatedRows,
            todayVn.ToString("yyyy-MM-dd"));

        return updatedRows;
    }
}
