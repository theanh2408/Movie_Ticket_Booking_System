using Backend.Constants;
using Backend.Data;
using Backend.Models;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories;

public interface IStatisticsRepository
{
    Task<List<PaymentRow>> GetSuccessfulPaymentsAsync(int? cinemaId, DateTime from, DateTime to, CancellationToken ct = default);
    Task<List<PaymentRow>> GetSuccessfulPaymentsByMovieAsync(int? cinemaId, DateTime from, DateTime to, CancellationToken ct = default);
    Task<List<PaymentDetailRow>> GetSuccessfulPaymentDetailsAsync(int? cinemaId, DateTime? from, DateTime? to, CancellationToken ct = default);
    Task<List<SoldTicketRow>> GetSoldTicketsAsync(int? cinemaId, DateTime? from, DateTime? to, CancellationToken ct = default);
    Task<List<BookingRow>> GetBookingsAsync(int? cinemaId, DateTime from, DateTime to, CancellationToken ct = default);
    Task<List<OccupancyRow>> GetOccupancyAsync(int? cinemaId, DateOnly from, DateOnly to, CancellationToken ct = default);
    Task<List<ShowtimePerfRow>> GetShowtimePerformanceAsync(int? cinemaId, DateOnly from, DateOnly to, CancellationToken ct = default);
    Task<List<StaffQuarterlySaleRow>> GetStaffSuccessfulSalesAsync(int staffUserId, DateTime from, DateTime to, CancellationToken ct = default);
    Task<string?> GetCinemaNameAsync(int cinemaId, CancellationToken ct = default);
}

public record StaffQuarterlySaleRow(int BookingId, DateTime? PaymentDate, decimal Amount, int? MovieId, string? MovieTitle, int TicketCount);

public record PaymentRow(DateTime? Date, decimal Amount, int? MovieId, string? MovieTitle);

public record PaymentDetailRow(DateTime? Date, decimal Amount, int? MovieId, string? MovieTitle, int? CinemaId, string? CinemaName);

public record SoldTicketRow(DateTime? Date, int? MovieId, string? MovieTitle);

public record BookingRow(DateTime? Date, string? Status);

public record OccupancyRow(int ShowtimeId, int TotalSeats, int SoldSeats);

public record ShowtimePerfRow(int ShowtimeId, string? MovieTitle, string? CinemaName, string? RoomName,
                              DateOnly? Date, TimeOnly? StartTime, int TotalSeats, int TicketsSold, decimal Revenue);

public class StatisticsRepository : IStatisticsRepository
{
    private readonly ApplicationDbContext _db;

    public StatisticsRepository(ApplicationDbContext db) => _db = db;

    private IQueryable<Payment> SuccessfulPayments(int? cinemaId, DateTime from, DateTime to) =>
        _db.Payments.AsNoTracking()
            .Where(p => p.PaymentStatus == PaymentStatusValues.Success && p.PaymentDate >= from && p.PaymentDate < to)
            .InCinema(cinemaId);

    public async Task<List<PaymentRow>> GetSuccessfulPaymentsAsync(int? cinemaId, DateTime from, DateTime to, CancellationToken ct = default)
    {
        var rows = await SuccessfulPayments(cinemaId, from, to)
            .Select(p => new { p.PaymentDate, p.Amount })
            .ToListAsync(ct);
        return rows.Select(r => new PaymentRow(r.PaymentDate, r.Amount ?? 0, null, null)).ToList();
    }

    public async Task<List<PaymentRow>> GetSuccessfulPaymentsByMovieAsync(int? cinemaId, DateTime fromDate, DateTime toDate, CancellationToken ct = default)
    {
        // Một truy vấn JOIN Payment -> Ticket duy nhất (thay cho subquery tương quan chạy riêng cho từng giao dịch).
        var query =
            from p in _db.Payments.AsNoTracking()
            where p.PaymentStatus == PaymentStatusValues.Success && p.PaymentDate >= fromDate && p.PaymentDate < toDate
            join t in _db.Tickets on p.BookingId equals t.BookingId
            select new
            {
                p.PaymentId,
                p.PaymentDate,
                p.Amount,
                CinemaId = t.ShowtimeSeat!.Showtime!.Room!.CinemaId,
                MovieId = t.ShowtimeSeat.Showtime.MovieId,
                Title = t.ShowtimeSeat.Showtime.Movie!.Title
            };

        if (cinemaId.HasValue) query = query.Where(x => x.CinemaId == cinemaId);

        var rows = await query.ToListAsync(ct);

        // Một đơn có nhiều vé nên mỗi giao dịch xuất hiện nhiều dòng: chỉ giữ 1 dòng cho mỗi giao dịch
        // (một đơn thuộc đúng 1 suất chiếu nên các dòng cùng phim).
        return rows
            .GroupBy(x => x.PaymentId)
            .Select(g => g.First())
            .Select(x => new PaymentRow(x.PaymentDate, x.Amount ?? 0, x.MovieId, x.Title))
            .ToList();
    }

    public async Task<List<PaymentDetailRow>> GetSuccessfulPaymentDetailsAsync(int? cinemaId, DateTime? fromDate, DateTime? toDate, CancellationToken ct = default)
    {
        var query =
            from p in _db.Payments.AsNoTracking()
            where p.PaymentStatus == PaymentStatusValues.Success
                  && (!fromDate.HasValue || p.PaymentDate >= fromDate.Value)
                  && (!toDate.HasValue || p.PaymentDate < toDate.Value)
            join t in _db.Tickets on p.BookingId equals t.BookingId
            select new
            {
                p.PaymentId,
                p.PaymentDate,
                p.Amount,
                CinemaId = t.ShowtimeSeat!.Showtime!.Room!.CinemaId,
                CinemaName = t.ShowtimeSeat.Showtime.Room.Cinema!.CinemaName,
                MovieId = t.ShowtimeSeat.Showtime.MovieId,
                MovieTitle = t.ShowtimeSeat.Showtime.Movie!.Title
            };

        if (cinemaId.HasValue) query = query.Where(x => x.CinemaId == cinemaId);

        var rows = await query.ToListAsync(ct);

        return rows
            .GroupBy(x => x.PaymentId)
            .Select(g => g.First())
            .Select(x => new PaymentDetailRow(x.PaymentDate, x.Amount ?? 0, x.MovieId, x.MovieTitle, x.CinemaId, x.CinemaName))
            .ToList();
    }

    public async Task<List<StaffQuarterlySaleRow>> GetStaffSuccessfulSalesAsync(int staffUserId, DateTime fromDate, DateTime toDate, CancellationToken ct = default)
    {
        var rawPayments = await _db.Payments.AsNoTracking()
            .Where(p => p.PaymentStatus == PaymentStatusValues.Success
                        && p.ProcessedByUserId == staffUserId
                        && p.BookingId != null
                        && p.Booking != null
                        && p.Booking.Status == BookingStatus.Confirmed
                        && p.PaymentDate >= fromDate
                        && p.PaymentDate < toDate)
            .Select(p => new
            {
                BookingId = p.BookingId!.Value,
                p.PaymentId,
                p.PaymentDate,
                Amount = p.Amount ?? 0m,
                Tickets = p.Booking!.Tickets
                    .Where(t => t.Status != TicketStatus.Cancelled
                                && t.ShowtimeSeat != null
                                && t.ShowtimeSeat.Showtime != null
                                && t.ShowtimeSeat.Showtime.Status != ShowtimeStatus.Cancelled)
                    .Select(t => new
                    {
                        MovieId = t.ShowtimeSeat!.Showtime!.MovieId,
                        MovieTitle = t.ShowtimeSeat.Showtime.Movie != null
                            ? t.ShowtimeSeat.Showtime.Movie.Title
                            : null
                    })
                    .ToList()
            })
            .ToListAsync(ct);

        return rawPayments
            .GroupBy(x => x.BookingId)
            .Select(g => g.OrderBy(x => x.PaymentDate).ThenBy(x => x.PaymentId).First())
            .Where(x => x.Tickets.Count > 0)
            .Select(x => new StaffQuarterlySaleRow(
                x.BookingId,
                x.PaymentDate,
                x.Amount,
                x.Tickets[0].MovieId,
                x.Tickets[0].MovieTitle,
                x.Tickets.Count))
            .ToList();
    }

    public async Task<List<SoldTicketRow>> GetSoldTicketsAsync(int? cinemaId, DateTime? from, DateTime? to, CancellationToken ct = default)
    {
        // BUG-09: điều kiện đếm vé THỐNG NHẤT cho TicketsSold / Occupancy / ShowtimePerformance:
        //   đơn đã thanh toán (Confirmed) VÀ suất chiếu chưa bị hủy -> không đếm vé Held/chưa thanh toán và suất đã hủy.
        var q = _db.Tickets.AsNoTracking()
            .Where(t => t.Booking!.Status == BookingStatus.Confirmed
                        && t.ShowtimeSeat!.Showtime!.Status != ShowtimeStatus.Cancelled
                        && (!from.HasValue || t.Booking!.CreatedDate >= from.Value)
                        && (!to.HasValue || t.Booking!.CreatedDate < to.Value));

        if (cinemaId.HasValue) q = q.Where(t => t.ShowtimeSeat!.Showtime!.Room!.CinemaId == cinemaId);

        var rows = await q.Select(t => new
        {
            t.Booking!.CreatedDate,
            MovieId = t.ShowtimeSeat!.Showtime!.MovieId,
            Title = t.ShowtimeSeat!.Showtime!.Movie!.Title
        }).ToListAsync(ct);

        return rows.Select(r => new SoldTicketRow(r.CreatedDate, r.MovieId, r.Title)).ToList();
    }

    public async Task<List<BookingRow>> GetBookingsAsync(int? cinemaId, DateTime from, DateTime to, CancellationToken ct = default)
    {
        var rows = await _db.Bookings.AsNoTracking()
            .Where(b => b.CreatedDate >= from && b.CreatedDate < to)
            .InCinema(cinemaId)
            .Select(b => new { b.CreatedDate, b.Status })
            .ToListAsync(ct);
        return rows.Select(r => new BookingRow(r.CreatedDate, r.Status)).ToList();
    }

    // ---- Các suất chiếu trong khoảng ngày (giờ địa phương), chưa bị hủy ----
    private IQueryable<Showtime> ShowtimesIn(int? cinemaId, DateOnly from, DateOnly to)
    {
        var q = _db.Showtimes.AsNoTracking()
            .Where(s => s.Status != ShowtimeStatus.Cancelled && s.Date >= from && s.Date <= to);
        if (cinemaId.HasValue) q = q.Where(s => s.Room!.CinemaId == cinemaId);
        return q;
    }

    /// <summary>Tổng số ghế dùng được (không tính ghế Disabled) của từng suất: 1 truy vấn GROUP BY cho tất cả suất.</summary>
    private async Task<Dictionary<int, int>> SeatTotalsAsync(IQueryable<Showtime> showtimes, CancellationToken ct = default)
    {
        var rows = await (
            from ss in _db.ShowtimeSeats.AsNoTracking()
            join s in showtimes on ss.ShowtimeId equals (int?)s.ShowtimeId
            where ss.Status != ShowtimeSeatStatus.Disabled
            group ss by s.ShowtimeId into g
            select new { Id = g.Key, Count = g.Count() }).ToListAsync(ct);
        return rows.ToDictionary(x => x.Id, x => x.Count);
    }

    /// <summary>
    /// Số vé đã bán của từng suất: 1 truy vấn GROUP BY. Điều kiện đếm vé THỐNG NHẤT (BUG-09):
    /// đơn đã thanh toán (Confirmed) và suất chưa bị hủy (đã loại ở ShowtimesIn).
    /// </summary>
    private async Task<Dictionary<int, int>> SoldCountsAsync(IQueryable<Showtime> showtimes, CancellationToken ct = default)
    {
        var rows = await (
            from t in _db.Tickets.AsNoTracking()
            join ss in _db.ShowtimeSeats on t.ShowtimeSeatId equals (int?)ss.ShowtimeSeatId
            join s in showtimes on ss.ShowtimeId equals (int?)s.ShowtimeId
            where t.Booking!.Status == BookingStatus.Confirmed
            group t by s.ShowtimeId into g
            select new { Id = g.Key, Count = g.Count() }).ToListAsync(ct);
        return rows.ToDictionary(x => x.Id, x => x.Count);
    }

    public async Task<List<OccupancyRow>> GetOccupancyAsync(int? cinemaId, DateOnly from, DateOnly to, CancellationToken ct = default)
    {
        var showtimes = ShowtimesIn(cinemaId, from, to);

        // 3 truy vấn cố định (danh sách suất, tổng ghế, vé đã bán) bất kể có bao nhiêu suất chiếu
        var ids = await showtimes.Select(s => s.ShowtimeId).ToListAsync(ct);
        var totals = await SeatTotalsAsync(showtimes, ct: ct);
        var sold = await SoldCountsAsync(showtimes, ct: ct);

        return ids.Select(id => new OccupancyRow(id, totals.GetValueOrDefault(id), sold.GetValueOrDefault(id))).ToList();
    }

    public async Task<List<ShowtimePerfRow>> GetShowtimePerformanceAsync(int? cinemaId, DateOnly from, DateOnly to, CancellationToken ct = default)
    {
        var showtimes = ShowtimesIn(cinemaId, from, to);

        var info = await showtimes
            .OrderByDescending(s => s.Date).ThenByDescending(s => s.StartHour)
            .Select(s => new
            {
                s.ShowtimeId,
                MovieTitle = s.Movie!.Title,
                CinemaName = s.Room!.Cinema!.CinemaName,
                RoomName = s.Room!.RoomName,
                s.Date,
                s.StartHour
            })
            .ToListAsync(ct);

        var totals = await SeatTotalsAsync(showtimes, ct: ct);
        var sold = await SoldCountsAsync(showtimes, ct: ct);

        // Doanh thu THỰC THU = tổng Payment.Success của các đơn có vé ở suất này (Payment.Amount là số tiền khách
        // thực trả, đã trừ khuyến mãi). Một đơn có nhiều vé nên Distinct để mỗi giao dịch chỉ cộng 1 lần.
        var revenueRows = await (
            from t in _db.Tickets.AsNoTracking()
            join ss in _db.ShowtimeSeats on t.ShowtimeSeatId equals (int?)ss.ShowtimeSeatId
            join s in showtimes on ss.ShowtimeId equals (int?)s.ShowtimeId
            join p in _db.Payments on t.BookingId equals p.BookingId
            where p.PaymentStatus == PaymentStatusValues.Success
            select new { s.ShowtimeId, p.PaymentId, p.Amount }).Distinct().ToListAsync(ct);

        var revenue = revenueRows
            .GroupBy(x => x.ShowtimeId)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.Amount ?? 0m));

        return info.Select(x => new ShowtimePerfRow(
            x.ShowtimeId, x.MovieTitle, x.CinemaName, x.RoomName, x.Date, x.StartHour,
            totals.GetValueOrDefault(x.ShowtimeId),
            sold.GetValueOrDefault(x.ShowtimeId),
            revenue.GetValueOrDefault(x.ShowtimeId))).ToList();
    }

    public Task<string?> GetCinemaNameAsync(int cinemaId, CancellationToken ct = default) =>
        _db.Cinemas.AsNoTracking()
            .Where(c => c.CinemaId == cinemaId)
            .Select(c => c.CinemaName)
            .FirstOrDefaultAsync(ct);
}
