using Backend.Constants;
using Backend.Data;
using Backend.Options;
using Backend.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Backend.Controllers;

[ApiController]
[Route("api/movies")]
public class CustomerMoviesController : ControllerBase
{
    private const string VietnameseCollation = "Vietnamese_CI_AI";
    private readonly ApplicationDbContext _context;
    private readonly BookingOptions _bookingOptions;

    public CustomerMoviesController(
        ApplicationDbContext context,
        IOptions<BookingOptions> bookingOptions)
    {
        _context = context;
        _bookingOptions = bookingOptions.Value;
    }

    private static string EscapeLikePattern(string input) =>
        input
            .Replace("\\", "\\\\")
            .Replace("%", "\\%")
            .Replace("_", "\\_")
            .Replace("[", "\\[");

    // GET: /api/genres và /api/movies/genres
    [HttpGet("/api/genres")]
    [HttpGet("genres")]
    public async Task<IActionResult> GetGenres(CancellationToken cancellationToken)
    {
        var genres = await _context.Genres
            .AsNoTracking()
            .Select(g => new
            {
                genreId = g.GenreId,
                genreName = g.GenreName,
                name = g.GenreName
            })
            .ToListAsync(cancellationToken);

        return Ok(new
        {
            success = true,
            data = genres,
            message = "Lấy danh sách thể loại thành công."
        });
    }

    // GET: /api/movies
    [HttpGet]
    public async Task<IActionResult> GetMovies(
        [FromQuery] string? name,
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] int? genreId,
        [FromQuery] string? genreIds,
        [FromQuery] int? cinemaId,
        [FromQuery] bool onlyWithShowtimes = false,
        CancellationToken cancellationToken = default)
    {
        var query = _context.Movies
            .AsNoTracking()
            .AsQueryable();

        var keyword = !string.IsNullOrWhiteSpace(name) ? name.Trim() : search?.Trim();
        if (!string.IsNullOrWhiteSpace(keyword))
        {
            var pattern = $"%{EscapeLikePattern(keyword)}%";
            query = query.Where(m =>
                m.Title != null &&
                EF.Functions.Like(
                    EF.Functions.Collate(m.Title, VietnameseCollation),
                    pattern,
                    "\\"));
        }

        string? normalizedStatus = null;
        if (!string.IsNullOrWhiteSpace(status))
        {
            normalizedStatus = MovieStatus.Normalize(status);
            if (normalizedStatus == MovieStatus.ComingSoon)
            {
                query = query.Where(m =>
                    m.Status == MovieStatus.ComingSoon ||
                    m.Status == "COMING_SOON" ||
                    m.Status == "UPCOMING");
            }
            else if (normalizedStatus == MovieStatus.NowShowing)
            {
                query = query.Where(m =>
                    m.Status == MovieStatus.NowShowing ||
                    m.Status == "NOW_SHOWING");
            }
            else if (normalizedStatus == MovieStatus.Ended)
            {
                query = query.Where(m =>
                    m.Status == MovieStatus.Ended ||
                    m.Status == "ENDED");
            }
            else
            {
                var raw = status.Trim();
                query = query.Where(m => m.Status == raw);
            }
        }

        var selectedGenreIds = new HashSet<int>();
        if (genreId.HasValue && genreId.Value > 0)
            selectedGenreIds.Add(genreId.Value);

        if (!string.IsNullOrWhiteSpace(genreIds))
        {
            foreach (var part in genreIds.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                if (int.TryParse(part, out var parsedGenreId) && parsedGenreId > 0)
                    selectedGenreIds.Add(parsedGenreId);
            }
        }

        if (selectedGenreIds.Count > 0)
            query = query.Where(m => m.Genres.Any(g => selectedGenreIds.Contains(g.GenreId)));

        var (_, cutoffDate, cutoffTime) = VietnamTime.GetBookingCutoff(_bookingOptions.BookingCutoffMinutes);

        // Mặc định truy xuất TẤT CẢ phim khớp status (bao gồm phim NowShowing chưa có suất chiếu).
        // Chỉ lọc cứng các phim có suất chiếu mở bán thuộc rạp khi truyền onlyWithShowtimes=true.
        if (onlyWithShowtimes && cinemaId.HasValue && normalizedStatus != MovieStatus.ComingSoon)
        {
            var targetCinemaId = cinemaId.Value;
            query = query.Where(m =>
                m.Status == MovieStatus.NowShowing &&
                m.Showtimes.Any(s =>
                    s.Status == ShowtimeStatus.Active &&
                    s.Date != null &&
                    s.StartHour != null &&
                    (s.Date > cutoffDate || (s.Date == cutoffDate && s.StartHour > cutoffTime)) &&
                    s.Room != null &&
                    s.Room.Status == RoomStatus.Active &&
                    s.Room.CinemaId == targetCinemaId &&
                    s.Room.Cinema != null &&
                    s.Room.Cinema.Status == CinemaStatus.Opened));
        }

        var rawMovies = await query
            .Include(m => m.Genres)
            .Include(m => m.Showtimes)
                .ThenInclude(s => s.Room)
                    .ThenInclude(r => r!.Cinema)
            .ToListAsync(cancellationToken);

        var movies = rawMovies.Select(m =>
        {
            var hasActiveShowtimes = m.Showtimes.Any(s =>
                s.Status == ShowtimeStatus.Active &&
                s.Date != null &&
                s.StartHour != null &&
                (s.Date > cutoffDate || (s.Date == cutoffDate && s.StartHour > cutoffTime)) &&
                s.Room != null &&
                s.Room.Status == RoomStatus.Active &&
                s.Room.Cinema != null &&
                s.Room.Cinema.Status == CinemaStatus.Opened &&
                (!cinemaId.HasValue || s.Room.CinemaId == cinemaId.Value));

            return new
            {
                movieId = m.MovieId,
                title = m.Title,
                description = m.Description,
                duration = m.Duration,
                posterUrl = m.PosterUrl,
                trailerUrl = m.TrailerUrl,
                ageRating = m.AgeRating,
                releaseDate = m.ReleaseDate,
                status = MovieStatus.Normalize(m.Status) ?? m.Status,
                hasActiveShowtimes,
                genres = m.Genres.Select(g => new
                {
                    genreId = g.GenreId,
                    genreName = g.GenreName,
                    name = g.GenreName
                }).ToList()
            };
        }).ToList();

        return Ok(new
        {
            success = true,
            data = new
            {
                items = movies,
                totalItems = movies.Count,
                page = 1,
                pageSize = movies.Count,
                totalPages = 1
            },
            message = "Lấy danh sách phim thành công."
        });
    }

    // GET: /api/movies/{movieId}
    [HttpGet("{movieId:int}")]
    public async Task<IActionResult> GetMovieById(
        int movieId,
        CancellationToken cancellationToken)
    {
        var m = await _context.Movies
            .AsNoTracking()
            .Include(x => x.Genres)
            .FirstOrDefaultAsync(x => x.MovieId == movieId, cancellationToken);

        if (m == null)
        {
            return NotFound(new
            {
                success = false,
                data = (object?)null,
                message = "Không tìm thấy phim."
            });
        }

        var movie = new
        {
            movieId = m.MovieId,
            title = m.Title,
            description = m.Description,
            duration = m.Duration,
            posterUrl = m.PosterUrl,
            trailerUrl = m.TrailerUrl,
            ageRating = m.AgeRating,
            releaseDate = m.ReleaseDate,
            status = MovieStatus.Normalize(m.Status) ?? m.Status,
            genres = m.Genres.Select(g => new
            {
                genreId = g.GenreId,
                genreName = g.GenreName,
                name = g.GenreName
            }).ToList()
        };

        return Ok(new
        {
            success = true,
            data = movie,
            message = "Lấy thông tin phim thành công."
        });
    }
}
