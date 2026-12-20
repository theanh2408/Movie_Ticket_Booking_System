using Backend.Constants;
using Backend.DTOs;
using Backend.Data;
using Backend.Models;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories;

public record BookingSearchCriteria(
    int? CinemaId = null,
    string? Keyword = null,
    string? Status = null,
    DateTime? From = null,
    DateTime? To = null,
    int? MovieId = null,
    decimal? MinAmount = null,
    decimal? MaxAmount = null,
    string? PaymentMethod = null,
    string? Channel = null,
    bool? HasVoucher = null,
    int? CustomerUserId = null,
    int? StaffUserId = null);

public record BookingSummaryInfo(
    string? MovieTitle,
    string? CinemaName,
    string? RoomName,
    DateOnly? ShowDate,
    TimeOnly? StartTime,
    int TicketCount,
    string? Channel,
    string? PaymentMethod,
    string? VoucherCode);

public interface IBookingRepository
{
    Task<(List<Booking> Items, int Total)> SearchAsync(BookingSearchCriteria criteria, PageQuery paging, CancellationToken ct = default);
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

    public async Task<(List<Booking> Items, int Total)> SearchAsync(BookingSearchCriteria criteria, PageQuery paging, CancellationToken ct = default)
    {
        var q = _db.Bookings.AsNoTracking()
            .Include(b => b.Customer).ThenInclude(c => c!.User)
            .InCinema(criteria.CinemaId);

        if (!string.IsNullOrWhiteSpace(criteria.Keyword))
        {
            var k = criteria.Keyword.Trim();
            var normalizedIdStr = k.StartsWith("BK-", StringComparison.OrdinalIgnoreCase) || k.StartsWith("CT-", StringComparison.OrdinalIgnoreCase)
                ? k[3..]
                : k;
            int? idMatch = int.TryParse(normalizedIdStr, out var n) ? n : null;
            q = q.Where(b => b.BookingId == idMatch
                             || (b.Customer != null && b.Customer.User != null &&
                                 ((b.Customer.User.FullName != null && b.Customer.User.FullName.Contains(k))
                                  || (b.Customer.User.Phone != null && b.Customer.User.Phone.Contains(k))
                                  || (b.Customer.User.Email != null && b.Customer.User.Email.Contains(k))))
                             || b.Payments.Any(p => p.TransactionNo != null && p.TransactionNo.Contains(k))
                             || b.Tickets.Any(t => t.Barcode != null && t.Barcode.Contains(k))
                             || b.BookingQRs.Any(qr => qr.Token != null && qr.Token.Contains(k))
                             || b.VoucherUsages.Any(u => u.Voucher != null && u.Voucher.Code.Contains(k)));
        }

        if (!string.IsNullOrWhiteSpace(criteria.Status))
        {
            var st = criteria.Status.Trim();
            if (string.Equals(st, "PAID", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(st, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase))
            {
                q = q.Where(b => b.Status == BookingStatus.Confirmed || b.Status == "PAID");
            }
            else
            {
                q = q.Where(b => b.Status == st);
            }
        }

        if (criteria.From.HasValue) q = q.Where(b => b.CreatedDate >= criteria.From);
        if (criteria.To.HasValue) q = q.Where(b => b.CreatedDate < criteria.To);

        if (criteria.MovieId.HasValue)
        {
            q = q.Where(b => b.Tickets.Any(t =>
                t.ShowtimeSeat != null &&
                t.ShowtimeSeat.Showtime != null &&
                t.ShowtimeSeat.Showtime.MovieId == criteria.MovieId.Value));
        }

        if (criteria.MinAmount.HasValue) q = q.Where(b => b.TotalAmount >= criteria.MinAmount.Value);
        if (criteria.MaxAmount.HasValue) q = q.Where(b => b.TotalAmount <= criteria.MaxAmount.Value);

        if (!string.IsNullOrWhiteSpace(criteria.PaymentMethod))
        {
            var pm = criteria.PaymentMethod.Trim();
            q = q.Where(b => b.Payments.Any(p => p.PaymentMethod != null && p.PaymentMethod.Contains(pm)));
        }

        if (!string.IsNullOrWhiteSpace(criteria.Channel))
        {
            var ch = criteria.Channel.Trim().ToUpperInvariant();
            if (ch is "POS" or "COUNTER")
            {
                q = q.Where(b => b.Payments.Any(p => p.TransactionNo != null && p.TransactionNo.StartsWith("POS-")));
            }
            else if (ch == "ONLINE")
            {
                q = q.Where(b => !b.Payments.Any(p => p.TransactionNo != null && p.TransactionNo.StartsWith("POS-")));
            }
        }

        if (criteria.HasVoucher.HasValue)
        {
            q = criteria.HasVoucher.Value
                ? q.Where(b => b.VoucherUsages.Any())
                : q.Where(b => !b.VoucherUsages.Any());
        }

        if (criteria.CustomerUserId.HasValue)
        {
            q = q.Where(b => b.Customer != null && b.Customer.UserId == criteria.CustomerUserId.Value);
        }

        if (criteria.StaffUserId.HasValue)
        {
            q = q.Where(b =>
                b.CreatedByUserId == criteria.StaffUserId.Value ||
                b.Payments.Any(p => p.ProcessedByUserId == criteria.StaffUserId.Value));
        }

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

        var paymentRows = await _db.Payments.AsNoTracking()
            .Where(p => p.BookingId.HasValue && ids.Contains(p.BookingId.Value))
            .OrderByDescending(p => p.PaymentDate)
            .ThenByDescending(p => p.PaymentId)
            .Select(p => new
            {
                BookingId = p.BookingId!.Value,
                p.PaymentMethod,
                p.TransactionNo
            })
            .ToListAsync(ct);

        var voucherRows = await _db.VoucherUsages.AsNoTracking()
            .Where(u => ids.Contains(u.BookingId))
            .OrderBy(u => u.UsageId)
            .Select(u => new
            {
                u.BookingId,
                Code = u.Voucher != null ? u.Voucher.Code : null
            })
            .ToListAsync(ct);

        var ticketByBooking = ticketRows.GroupBy(x => x.BookingId).ToDictionary(g => g.Key, g => g.ToList());
        var paymentByBooking = paymentRows.GroupBy(x => x.BookingId).ToDictionary(g => g.Key, g => g.First());
        var voucherByBooking = voucherRows.GroupBy(x => x.BookingId).ToDictionary(
            g => g.Key,
            g =>
            {
                var codes = g.Select(x => x.Code)
                    .Where(c => !string.IsNullOrWhiteSpace(c))
                    .Select(c => c!.Trim())
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();
                return codes.Count == 0 ? null : string.Join(", ", codes);
            });

        return ids.ToDictionary(id => id, id =>
        {
            ticketByBooking.TryGetValue(id, out var g);
            paymentByBooking.TryGetValue(id, out var pay);
            voucherByBooking.TryGetValue(id, out var vCode);

            var movies = g?.Select(x => x.MovieTitle).Where(x => !string.IsNullOrWhiteSpace(x)).Distinct().ToList() ?? new();
            var cinemas = g?.Select(x => x.CinemaName).Where(x => !string.IsNullOrWhiteSpace(x)).Distinct().ToList() ?? new();
            var rooms = g?.Select(x => x.RoomName).Where(x => !string.IsNullOrWhiteSpace(x)).Distinct().ToList() ?? new();
            var showtimes = g?.Where(x => x.ShowtimeId.HasValue)
                .Select(x => new { x.ShowtimeId, x.ShowDate, x.StartTime })
                .Distinct()
                .ToList() ?? new();

            var isPos = pay?.TransactionNo != null && pay.TransactionNo.StartsWith("POS-", StringComparison.OrdinalIgnoreCase);

            return new BookingSummaryInfo(
                MovieTitle: movies.Count == 0 ? null : movies.Count == 1 ? movies[0] : $"{movies[0]} (+{movies.Count - 1} phim)",
                CinemaName: cinemas.Count == 0 ? null : cinemas.Count == 1 ? cinemas[0] : $"{cinemas[0]} (+{cinemas.Count - 1} rạp)",
                RoomName: rooms.Count == 0 ? null : rooms.Count == 1 ? rooms[0] : $"{rooms[0]} (+{rooms.Count - 1} phòng)",
                ShowDate: showtimes.Count == 1 ? showtimes[0].ShowDate : null,
                StartTime: showtimes.Count == 1 ? showtimes[0].StartTime : null,
                TicketCount: g?.Count ?? 0,
                Channel: isPos ? "POS" : "ONLINE",
                PaymentMethod: pay?.PaymentMethod,
                VoucherCode: vCode);
        });
    }

    public Task<Booking?> GetDetailAsync(int id, int? cinemaId, CancellationToken ct = default) =>
        _db.Bookings.AsNoTracking().AsSplitQuery()
            .Where(b => b.BookingId == id)
            .InCinema(cinemaId)
            .Include(b => b.Customer).ThenInclude(c => c!.User)
            .Include(b => b.Payments)
            .Include(b => b.Invoice)
            .Include(b => b.VoucherUsages).ThenInclude(u => u.Voucher).ThenInclude(v => v!.Promotion)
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
