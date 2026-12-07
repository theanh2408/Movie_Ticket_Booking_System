using Backend.Common;
using Backend.Constants;
using Backend.Data;
using Backend.DTOs;
using Backend.Models;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories;

public interface IMovieRepository
{
    Task<(List<Movie> Items, int Total)> SearchAsync(string? keyword, string? status, int? genreId, string? ageRating, PageQuery paging, CancellationToken ct = default);
    Task<Movie?> GetByIdAsync(int movieId, CancellationToken ct = default);
    Task<Movie?> GetForUpdateAsync(int id, CancellationToken ct = default);
    Task<bool> TitleExistsAsync(string title, int? exceptMovieId = null, CancellationToken ct = default);
    Task<int> CountExistingGenresAsync(List<int> genreIds, CancellationToken ct = default);
    Task<bool> HasShowtimesAsync(int movieId, CancellationToken ct = default);
    Task<bool> HasUpcomingShowtimesAsync(int movieId, CancellationToken ct = default);
    Task<Movie> AddAsync(Movie movie, IReadOnlyCollection<int> genreIds, CancellationToken cancellationToken = default);
    Task<Movie> UpdateAsync(Movie movie, IReadOnlyCollection<int>? genreIds, CancellationToken cancellationToken = default);
    Task DeleteAsync(Movie movie, CancellationToken cancellationToken = default);
    Task<bool> ExistsAsync(int movieId, CancellationToken cancellationToken = default);
    Task SaveAsync(CancellationToken ct = default);
}

public class MovieRepository : IMovieRepository
{
    private readonly ApplicationDbContext _context;

    public MovieRepository(ApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<(List<Movie> Items, int Total)> SearchAsync(
    string? keyword, string? status, int? genreId, string? ageRating,
    PageQuery paging, CancellationToken ct = default)
    {
        // 1. DỰNG KHUNG TRUY VẤN (chỉ đọc, kèm thể loại, CHƯA chạy SQL)
        var q = _context.Movies.Include(m => m.Genres).AsNoTracking();

        // 2. LỌC ĐỘNG (chỉ nối thêm WHERE khi người dùng có truyền tham số)
        if (!string.IsNullOrWhiteSpace(keyword)) q = q.Where(m => m.Title!.Contains(keyword.Trim()));
        if (!string.IsNullOrWhiteSpace(status)) q = q.Where(m => m.Status == status);
        if (!string.IsNullOrWhiteSpace(ageRating)) q = q.Where(m => m.AgeRating == ageRating);
        if (genreId.HasValue) q = q.Where(m => m.Genres.Any(g => g.GenreId == genreId));


        // 3. SẮP XẾP ĐỘNG (mặc định giảm dần theo MovieId; báo lỗi nếu truyền tên cột sai)
        var desc = paging.IsDesc(true);
        var ordered = paging.GetSortKey()
        switch
        {
            null or "id" => q.By(m => m.MovieId, desc),
            "title" => q.By(m => m.Title, desc),
            "releasedate" => q.By(m => m.ReleaseDate, desc),
            "duration" => q.By(m => m.Duration, desc),
            "status" => q.By(m => m.Status, desc),

            _ => throw PagingExtensions.UnknownSort("id, title, releaseDate, duration, status")

        };


        // 4. PHÂN TRANG & THỰC THI SQL (ThenBy MovieId giúp thứ tự ổn định, tránh lặp dòng khi chuyển trang)
        return await ordered.ThenBy(m => m.MovieId).ToPagedAsync(paging, ct);
    }

    public async Task<Movie> AddAsync(
        Movie movie,
        IReadOnlyCollection<int> genreIds,
        CancellationToken cancellationToken = default)
    {
        if (genreIds is null)
        {
            throw new ArgumentException("Danh sách thể loại không hợp lệ.");
        }

        var uniqueGenreIds = genreIds.Distinct().ToList();

        var genres = await _context.Genres
            .Where(g => uniqueGenreIds.Contains(g.GenreId))
            .ToListAsync(cancellationToken);

        if (genres.Count != uniqueGenreIds.Count)
        {
            throw new ArgumentException("Một hoặc nhiều thể loại không tồn tại.");
        }

        movie.Genres = genres;
        _context.Movies.Add(movie);
        await _context.SaveChangesAsync(cancellationToken);

        return movie;
    }

    public async Task<Movie?> GetByIdAsync(
        int movieId,
        CancellationToken ct = default)
    {
        return await _context.Movies
            .Include(m => m.Genres)
            .Include(m => m.Showtimes)
            .FirstOrDefaultAsync(m => m.MovieId == movieId, ct);
    }
 
    public Task<Movie?> GetForUpdateAsync(int id, CancellationToken ct = default) =>
        _context.Movies
            .Include(m => m.Genres)
            .FirstOrDefaultAsync(m => m.MovieId == id, ct);

    public Task<bool> TitleExistsAsync(string title, int? exceptMovieId = null, CancellationToken ct = default) =>
        _context.Movies.AnyAsync(m => m.Title == title && (exceptMovieId == null || m.MovieId != exceptMovieId), ct);

    public Task<int> CountExistingGenresAsync(List<int> genreIds, CancellationToken ct = default) =>
        _context.Genres.CountAsync(g => genreIds.Contains(g.GenreId), ct);

    public Task<bool> HasShowtimesAsync(int movieId, CancellationToken ct = default) =>
        _context.Showtimes.AnyAsync(s => s.MovieId == movieId, ct);

    public Task<bool> HasUpcomingShowtimesAsync(int movieId, CancellationToken ct = default)
    {
        var now = AppClock.LocalNow;
        var today = DateOnly.FromDateTime(now);
        var time = TimeOnly.FromDateTime(now);
        return _context.Showtimes.AnyAsync(s => s.MovieId == movieId
            && s.Status != ShowtimeStatus.Cancelled
            && (s.Date > today || (s.Date == today && s.StartHour > time)), ct);
    }

    public async Task<Movie> UpdateAsync(
        Movie movie,
        IReadOnlyCollection<int>? genreIds,
        CancellationToken cancellationToken = default)
    {
        if (genreIds != null)
        {
            var uniqueGenreIds = genreIds.Distinct().ToList();
            var genres = await _context.Genres
                .Where(g => uniqueGenreIds.Contains(g.GenreId))
                .ToListAsync(cancellationToken);

            if (genres.Count != uniqueGenreIds.Count)
            {
                throw new ArgumentException("Một hoặc nhiều thể loại không tồn tại.");
            }

            movie.Genres.Clear();
            foreach (var g in genres)
            {
                movie.Genres.Add(g);
            }
        }

        _context.Movies.Update(movie);
        await _context.SaveChangesAsync(cancellationToken);
        return movie;
    }

    public async Task DeleteAsync(
        Movie movie,
        CancellationToken cancellationToken = default)
    {
        movie.Genres.Clear();
        _context.Movies.Remove(movie);
        await _context.SaveChangesAsync(cancellationToken);
    }

    public async Task<bool> ExistsAsync(
        int movieId,
        CancellationToken cancellationToken = default)
    {
        return await _context.Movies
            .AnyAsync(m => m.MovieId == movieId, cancellationToken);
    }

    public Task SaveAsync(CancellationToken ct = default) => _context.SaveChangesAsync(ct);
}
