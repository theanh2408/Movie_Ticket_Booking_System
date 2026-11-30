using Backend.Constants;
using Backend.DTOs;
using Backend.Data;
using Backend.Models;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories;

public record BookingSummaryInfo(
    string? MovieTitle,
    string? CinemaName,
    string? RoomName,
    DateOnly? ShowDate,
    TimeOnly? StartTime,
    int TicketCount);

public interface IBookingRepository
{
    Task<(List<Booking> Items, int Total)> SearchAsync(int? cinemaId, string? keyword, string? status, DateTime? from, DateTime? to, PageQuery paging, CancellationToken ct = default);
    Task<Dictionary<int, BookingSummaryInfo>> GetSummariesAsync(IEnumerable<int> bookingIds, CancellationToken ct = default);
    Task<Booking?> GetDetailAsync(int id, int? cinemaId, CancellationToken ct = default);   // cinemaId != null: chỉ trả về nếu đơn thuộc rạp đó
    Task<Booking?> GetForCheckInAsync(int bookingId, CancellationToken ct = default);       // có tracking, kèm vé + suất chiếu
    Task<BookingQR?> GetQrByTokenAsync(string token, CancellationToken ct = default);
    Task<int?> GetBookingIdByBarcodeAsync(string barcode, CancellationToken ct = default);
    Task<bool> CustomerExistsAsync(int customerId, CancellationToken ct = default);
    Task AddAsync(Booking booking, CancellationToken ct = default);
    Task SaveAsync(CancellationToken ct = default);
}

public class BookingRepository : IBookingRepository
{
    private readonly ApplicationDbContext _db;

    public BookingRepository(ApplicationDbContext db) => _db = db;

    public async Task<(List<Booking> Items, int Total)> SearchAsync(int? cinemaId, string? keyword, string? status, DateTime? from, DateTime? to, PageQuery paging, CancellationToken ct = default)
    {
        var q = _db.Bookings.AsNoTracking()
            .Include(b => b.Customer).ThenInclude(c => c!.User)
            .InCinema(cinemaId);

        if (!string.IsNullOrWhiteSpace(keyword))
        {
            var k = keyword.Trim();
            int? idMatch = int.TryParse(k, out var n) ? n : null;
            q = q.Where(b => b.BookingId == idMatch
                             || b.Customer!.User!.FullName!.Contains(k)
                             || b.Customer!.User!.Phone!.Contains(k)
                             || b.Customer!.User!.Email!.Contains(k));
        }
        if (!string.IsNullOrWhiteSpace(status)) q = q.Where(b => b.Status == status);
        if (from.HasValue) q = q.Where(b => b.CreatedDate >= from);
        if (to.HasValue)   q = q.Where(b => b.CreatedDate < to);

        var desc = paging.IsDesc(true);
        IOrderedQueryable<Booking> ordered = paging.GetSortKey() switch
        {
            null or "id"  => q.By(b => b.BookingId, desc),
            "createddate" => q.By(b => b.CreatedDate, desc),
            "totalamount" => q.By(b => b.TotalAmount, desc),
            "status"      => q.By(b => b.Status, desc),
            _ => throw PagingExtensions.UnknownSort("id, createdDate, totalAmount, status")
        };
        return await ordered.ThenBy(b => b.BookingId).ToPagedAsync(paging, ct);
    }

    public async Task<Dictionary<int, BookingSummaryInfo>> GetSummariesAsync(IEnumerable<int> bookingIds, CancellationToken ct = default)
    {
        var ids = bookingIds.Distinct().ToList();
        if (ids.Count == 0) return new();

        var ticketRows = await _db.Tickets.AsNoTracking()
            .Where(t => t.BookingId.HasValue && ids.Contains(t.BookingId.Value))
            .Select(t => new
            {
                BookingId = t.BookingId!.Value,
                ShowtimeId = t.ShowtimeSeat != null ? t.ShowtimeSeat.ShowtimeId : null,
                MovieTitle = t.ShowtimeSeat != null && t.ShowtimeSeat.Showtime != null && t.ShowtimeSeat.Showtime.Movie != null
                    ? t.ShowtimeSeat.Showtime.Movie.Title : null,
                CinemaName = t.ShowtimeSeat != null && t.ShowtimeSeat.Showtime != null && t.ShowtimeSeat.Showtime.Room != null && t.ShowtimeSeat.Showtime.Room.Cinema != null
                    ? t.ShowtimeSeat.Showtime.Room.Cinema.CinemaName : null,
                RoomName = t.ShowtimeSeat != null && t.ShowtimeSeat.Showtime != null && t.ShowtimeSeat.Showtime.Room != null
                    ? t.ShowtimeSeat.Showtime.Room.RoomName : null,
                ShowDate = t.ShowtimeSeat != null && t.ShowtimeSeat.Showtime != null ? t.ShowtimeSeat.Showtime.Date : null,
                StartTime = t.ShowtimeSeat != null && t.ShowtimeSeat.Showtime != null ? t.ShowtimeSeat.Showtime.StartHour : null
            })
            .ToListAsync(ct);

        return ticketRows
            .GroupBy(x => x.BookingId)
            .ToDictionary(g => g.Key, g =>
            {
                var movies = g.Select(x => x.MovieTitle).Where(x => !string.IsNullOrWhiteSpace(x)).Distinct().ToList();
                var cinemas = g.Select(x => x.CinemaName).Where(x => !string.IsNullOrWhiteSpace(x)).Distinct().ToList();
                var rooms = g.Select(x => x.RoomName).Where(x => !string.IsNullOrWhiteSpace(x)).Distinct().ToList();
                var showtimes = g.Where(x => x.ShowtimeId.HasValue)
                    .Select(x => new { x.ShowtimeId, x.ShowDate, x.StartTime })
                    .Distinct()
                    .ToList();

                return new BookingSummaryInfo(
                    MovieTitle: movies.Count == 0 ? null : movies.Count == 1 ? movies[0] : $"{movies[0]} (+{movies.Count - 1} phim)",
                    CinemaName: cinemas.Count == 0 ? null : cinemas.Count == 1 ? cinemas[0] : $"{cinemas[0]} (+{cinemas.Count - 1} rạp)",
                    RoomName: rooms.Count == 0 ? null : rooms.Count == 1 ? rooms[0] : $"{rooms[0]} (+{rooms.Count - 1} phòng)",
                    ShowDate: showtimes.Count == 1 ? showtimes[0].ShowDate : null,
                    StartTime: showtimes.Count == 1 ? showtimes[0].StartTime : null,
                    TicketCount: g.Count());
            });
    }

    public Task<Booking?> GetDetailAsync(int id, int? cinemaId, CancellationToken ct = default) =>
        _db.Bookings.AsNoTracking().AsSplitQuery()
            .Where(b => b.BookingId == id)
            .InCinema(cinemaId)
            .Include(b => b.Customer).ThenInclude(c => c!.User)
            .Include(b => b.Payments)
            .Include(b => b.Invoice)
            .Include(b => b.Tickets).ThenInclude(t => t.ShowtimeSeat).ThenInclude(ss => ss!.Seat)
            .Include(b => b.Tickets).ThenInclude(t => t.ShowtimeSeat).ThenInclude(ss => ss!.Showtime).ThenInclude(s => s!.Movie)
            .Include(b => b.Tickets).ThenInclude(t => t.ShowtimeSeat).ThenInclude(ss => ss!.Showtime).ThenInclude(s => s!.Room).ThenInclude(r => r!.Cinema)
            .FirstOrDefaultAsync(ct);

    public Task<Booking?> GetForCheckInAsync(int bookingId, CancellationToken ct = default) =>
        _db.Bookings.AsSplitQuery()
            .Include(b => b.Tickets).ThenInclude(t => t.ShowtimeSeat).ThenInclude(ss => ss!.Seat)
            .Include(b => b.Tickets).ThenInclude(t => t.ShowtimeSeat).ThenInclude(ss => ss!.Showtime).ThenInclude(s => s!.Movie)
            .Include(b => b.Tickets).ThenInclude(t => t.ShowtimeSeat).ThenInclude(ss => ss!.Showtime).ThenInclude(s => s!.Room).ThenInclude(r => r!.Cinema)
            .FirstOrDefaultAsync(b => b.BookingId == bookingId, ct);

    public Task<BookingQR?> GetQrByTokenAsync(string token, CancellationToken ct = default) =>
        _db.BookingQRs.AsNoTracking().FirstOrDefaultAsync(q => q.Token == token, ct);

    public Task<int?> GetBookingIdByBarcodeAsync(string barcode, CancellationToken ct = default) =>
        _db.Tickets.AsNoTracking().Where(t => t.Barcode == barcode).Select(t => t.BookingId).FirstOrDefaultAsync(ct);

    public Task<bool> CustomerExistsAsync(int customerId, CancellationToken ct = default) => _db.Customers.AnyAsync(c => c.CustomerId == customerId, ct);

    public async Task AddAsync(Booking booking, CancellationToken ct = default)
    {
        _db.Bookings.Add(booking);   // kèm vé, thanh toán, hóa đơn, QR, khuyến mãi -> lưu trong 1 lần
        await _db.SaveChangesAsync(ct);
    }

    public Task SaveAsync(CancellationToken ct = default) => _db.SaveChangesAsync(ct);
}
