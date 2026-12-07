using Backend.Constants;
using System.Text;
using Backend.Common;
using Backend.DTOs;
using Backend.Repositories;
using ClosedXML.Excel;

namespace Backend.Services;

public interface IStatisticsService
{
    Task<RevenueStatsDto> RevenueAsync(DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default);
    Task<TicketStatsDto> TicketsSoldAsync(DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default);
    Task<BookingStatsDto> BookingsAsync(DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default);
    Task<OccupancyStatsDto> OccupancyAsync(DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default);
    Task<MovieRevenueStatsDto> RevenueByMovieAsync(DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default);
    Task<List<ShowtimePerformanceDto>> ShowtimePerformanceAsync(DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default);
    Task<QuarterlyRevenueStatsDto> QuarterlyRevenueAsync(int? year, string? groupBy, int? cinemaId, CancellationToken ct = default);
    Task<StaffQuarterlyStatsDto> StaffQuarterlyRevenueAsync(int? year, CancellationToken ct = default);
    Task<MonthlyRevenueStatsDto> MonthlyRevenueAsync(int? year, int? cinemaId, CancellationToken ct = default);
    Task<YearlyRevenueStatsDto> YearlyRevenueAsync(int? cinemaId, CancellationToken ct = default);
    Task<TopMoviesStatsDto> TopMoviesAsync(DateOnly? from, DateOnly? to, int? cinemaId, int limit = 10, CancellationToken ct = default);
    Task<(byte[] Content, string FileName)> ExportCsvAsync(string type, DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default);
    Task<(byte[] Content, string FileName)> ExportRevenueTrendExcelAsync(DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default);
}

/// <summary>
/// Admin: xem toàn chuỗi hoặc lọc theo rạp. Quản lý: tự động giới hạn trong rạp của mình.
/// Mặc định thống kê 30 ngày gần nhất.
/// </summary>
public class StatisticsService : IStatisticsService
{
    private readonly IStatisticsRepository _repo;
    private readonly ICurrentUser _current;

    public StatisticsService(IStatisticsRepository repo, ICurrentUser current)
    {
        _repo = repo;
        _current = current;
    }

    public async Task<RevenueStatsDto> RevenueAsync(DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default)
    {
        var r = Resolve(from, to, cinemaId);
        var rows = await _repo.GetSuccessfulPaymentsAsync(r.CinemaId, r.FromDt, r.ToDt, ct: ct);

        return new RevenueStatsDto
        {
            From = r.From,
            To = r.To,
            CinemaId = r.CinemaId,
            TotalRevenue = rows.Sum(x => x.Amount),
            PaymentCount = rows.Count,
            Daily = BuildDaily(r.From, r.To, rows.Where(x => x.Date.HasValue)
                .Select(x => (DateOnly.FromDateTime(AppClock.ToLocal(x.Date!.Value)), x.Amount)))
        };
    }

    public async Task<TicketStatsDto> TicketsSoldAsync(DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default)
    {
        var r = Resolve(from, to, cinemaId);
        var rows = await _repo.GetSoldTicketsAsync(r.CinemaId, r.FromDt, r.ToDt, ct: ct);

        return new TicketStatsDto
        {
            From = r.From,
            To = r.To,
            CinemaId = r.CinemaId,
            TotalTickets = rows.Count,
            Daily = BuildDaily(r.From, r.To, rows.Where(x => x.Date.HasValue)
                .Select(x => (DateOnly.FromDateTime(AppClock.ToLocal(x.Date!.Value)), 0m))),
            ByMovie = rows.GroupBy(x => x.MovieTitle ?? "(Không xác định)")
                .Select(g => new NamedCountDto { Name = g.Key, Count = g.Count() })
                .OrderByDescending(x => x.Count).ToList()
        };
    }

    public async Task<BookingStatsDto> BookingsAsync(DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default)
    {
        var r = Resolve(from, to, cinemaId);
        var rows = await _repo.GetBookingsAsync(r.CinemaId, r.FromDt, r.ToDt, ct: ct);

        return new BookingStatsDto
        {
            From = r.From,
            To = r.To,
            CinemaId = r.CinemaId,
            TotalBookings = rows.Count,
            ByStatus = rows.GroupBy(x => x.Status ?? "(Không xác định)")
                .Select(g => new NamedCountDto { Name = g.Key, Count = g.Count() })
                .OrderByDescending(x => x.Count).ToList(),
            Daily = BuildDaily(r.From, r.To, rows.Where(x => x.Date.HasValue)
                .Select(x => (DateOnly.FromDateTime(AppClock.ToLocal(x.Date!.Value)), 0m)))
        };
    }

    public async Task<OccupancyStatsDto> OccupancyAsync(DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default)
    {
        var r = Resolve(from, to, cinemaId);
        var rows = await _repo.GetOccupancyAsync(r.CinemaId, r.From, r.To, ct: ct);

        var total = rows.Sum(x => x.TotalSeats);
        var sold = rows.Sum(x => x.SoldSeats);

        return new OccupancyStatsDto
        {
            From = r.From,
            To = r.To,
            CinemaId = r.CinemaId,
            ShowtimeCount = rows.Count,
            TotalSeats = total,
            SoldSeats = sold,
            OccupancyRate = total == 0 ? null : Math.Round(sold * 100.0 / total, 2),
            Note = total == 0 ? "Không đủ dữ liệu để tính tỷ lệ lấp đầy (không có suất chiếu hoặc không có ghế)" : null
        };
    }

    public async Task<MovieRevenueStatsDto> RevenueByMovieAsync(DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default)
    {
        var r = Resolve(from, to, cinemaId);
        var rows = await _repo.GetSuccessfulPaymentsByMovieAsync(r.CinemaId, r.FromDt, r.ToDt, ct: ct);

        var movies = rows
            .GroupBy(x => new { x.MovieId, Title = x.MovieTitle ?? "(Không xác định)" })
            .Select(g => new MovieRevenueItemDto
            {
                MovieId = g.Key.MovieId,
                MovieTitle = g.Key.Title,
                Revenue = g.Sum(x => x.Amount),
                PaymentCount = g.Count()
            })
            .OrderByDescending(x => x.Revenue).ToList();

        return new MovieRevenueStatsDto
        {
            From = r.From,
            To = r.To,
            CinemaId = r.CinemaId,
            TotalRevenue = movies.Sum(x => x.Revenue),
            Movies = movies
        };
    }

    public async Task<List<ShowtimePerformanceDto>> ShowtimePerformanceAsync(DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default)
    {
        var r = Resolve(from, to, cinemaId);
        var rows = await _repo.GetShowtimePerformanceAsync(r.CinemaId, r.From, r.To, ct: ct);

        return rows.Select(x => new ShowtimePerformanceDto
        {
            ShowtimeId = x.ShowtimeId,
            MovieTitle = x.MovieTitle,
            CinemaName = x.CinemaName,
            RoomName = x.RoomName,
            Date = x.Date,
            StartTime = x.StartTime,
            TotalSeats = x.TotalSeats,
            TicketsSold = x.TicketsSold,
            Revenue = x.Revenue,
            OccupancyRate = x.TotalSeats == 0 ? null : Math.Round(x.TicketsSold * 100.0 / x.TotalSeats, 2)
        }).ToList();
    }

    public async Task<QuarterlyRevenueStatsDto> QuarterlyRevenueAsync(int? year, string? groupBy, int? cinemaId, CancellationToken ct = default)
    {
        var targetYear = year ?? AppClock.LocalToday.Year;
        var normalizedGroup = string.Equals(groupBy?.Trim(), "cinema", StringComparison.OrdinalIgnoreCase)
            ? "cinema"
            : "movie";
        var scope = _current.ScopeCinemaId() ?? cinemaId;

        var fromDt = AppClock.ToUtc(new DateTime(targetYear, 1, 1, 0, 0, 0));
        var toDt = AppClock.ToUtc(new DateTime(targetYear + 1, 1, 1, 0, 0, 0));
        var details = await _repo.GetSuccessfulPaymentDetailsAsync(scope, fromDt, toDt, ct);

        var rows = details
            .Where(x => x.Date.HasValue)
            .Select(x => new
            {
                LocalMonth = AppClock.ToLocal(x.Date!.Value).Month,
                x.Amount,
                ItemId = normalizedGroup == "cinema" ? x.CinemaId : x.MovieId,
                Name = normalizedGroup == "cinema"
                    ? (x.CinemaName ?? "(Không xác định)")
                    : (x.MovieTitle ?? "(Không xác định)")
            })
            .GroupBy(x => new { x.ItemId, x.Name })
            .Select(g =>
            {
                var q1 = g.Where(x => x.LocalMonth is >= 1 and <= 3).Sum(x => x.Amount);
                var q2 = g.Where(x => x.LocalMonth is >= 4 and <= 6).Sum(x => x.Amount);
                var q3 = g.Where(x => x.LocalMonth is >= 7 and <= 9).Sum(x => x.Amount);
                var q4 = g.Where(x => x.LocalMonth is >= 10 and <= 12).Sum(x => x.Amount);
                return new QuarterlyRevenueRowDto
                {
                    ItemId = g.Key.ItemId,
                    Name = g.Key.Name,
                    Q1 = q1,
                    Q2 = q2,
                    Q3 = q3,
                    Q4 = q4,
                    Total = q1 + q2 + q3 + q4
                };
            })
            .OrderByDescending(x => x.Total)
            .ThenBy(x => x.Name)
            .ToList();

        return new QuarterlyRevenueStatsDto
        {
            Year = targetYear,
            GroupBy = normalizedGroup,
            CinemaId = scope,
            Rows = rows,
            GrandTotal = new QuarterlyRevenueRowDto
            {
                Name = "Tổng cộng",
                Q1 = rows.Sum(r => r.Q1),
                Q2 = rows.Sum(r => r.Q2),
                Q3 = rows.Sum(r => r.Q3),
                Q4 = rows.Sum(r => r.Q4),
                Total = rows.Sum(r => r.Total)
            }
        };
    }

    public async Task<StaffQuarterlyStatsDto> StaffQuarterlyRevenueAsync(int? year, CancellationToken ct = default)
    {
        var staffUserId = _current.UserId;
        if (staffUserId <= 0) throw new ForbiddenException("Không xác định được tài khoản nhân viên");
        var targetYear = year ?? AppClock.LocalToday.Year;

        var fromDt = AppClock.ToUtc(new DateTime(targetYear, 1, 1, 0, 0, 0));
        var toDt = AppClock.ToUtc(new DateTime(targetYear + 1, 1, 1, 0, 0, 0));
        var sales = await _repo.GetStaffSuccessfulSalesAsync(staffUserId, fromDt, toDt, ct);

        var rows = sales
            .Where(x => x.PaymentDate.HasValue)
            .Select(x => new
            {
                LocalMonth = AppClock.ToLocal(x.PaymentDate!.Value).Month,
                x.Amount,
                x.TicketCount,
                ItemId = x.MovieId,
                Name = x.MovieTitle ?? "(Không xác định)"
            })
            .GroupBy(x => new { x.ItemId, x.Name })
            .Select(g =>
            {
                var q1Rev = g.Where(x => x.LocalMonth is >= 1 and <= 3).Sum(x => x.Amount);
                var q2Rev = g.Where(x => x.LocalMonth is >= 4 and <= 6).Sum(x => x.Amount);
                var q3Rev = g.Where(x => x.LocalMonth is >= 7 and <= 9).Sum(x => x.Amount);
                var q4Rev = g.Where(x => x.LocalMonth is >= 10 and <= 12).Sum(x => x.Amount);

                var q1Tkt = g.Where(x => x.LocalMonth is >= 1 and <= 3).Sum(x => x.TicketCount);
                var q2Tkt = g.Where(x => x.LocalMonth is >= 4 and <= 6).Sum(x => x.TicketCount);
                var q3Tkt = g.Where(x => x.LocalMonth is >= 7 and <= 9).Sum(x => x.TicketCount);
                var q4Tkt = g.Where(x => x.LocalMonth is >= 10 and <= 12).Sum(x => x.TicketCount);

                return new StaffQuarterlyRowDto
                {
                    ItemId = g.Key.ItemId,
                    Name = g.Key.Name,
                    Q1 = q1Rev,
                    Q2 = q2Rev,
                    Q3 = q3Rev,
                    Q4 = q4Rev,
                    Total = q1Rev + q2Rev + q3Rev + q4Rev,
                    Q1Tickets = q1Tkt,
                    Q2Tickets = q2Tkt,
                    Q3Tickets = q3Tkt,
                    Q4Tickets = q4Tkt,
                    TotalTickets = q1Tkt + q2Tkt + q3Tkt + q4Tkt
                };
            })
            .OrderByDescending(x => x.Total)
            .ThenByDescending(x => x.TotalTickets)
            .ThenBy(x => x.Name)
            .ToList();

        return new StaffQuarterlyStatsDto
        {
            Year = targetYear,
            StaffUserId = staffUserId,
            Rows = rows,
            GrandTotal = new StaffQuarterlyRowDto
            {
                Name = "Tổng cộng",
                Q1 = rows.Sum(r => r.Q1),
                Q2 = rows.Sum(r => r.Q2),
                Q3 = rows.Sum(r => r.Q3),
                Q4 = rows.Sum(r => r.Q4),
                Total = rows.Sum(r => r.Total),
                Q1Tickets = rows.Sum(r => r.Q1Tickets),
                Q2Tickets = rows.Sum(r => r.Q2Tickets),
                Q3Tickets = rows.Sum(r => r.Q3Tickets),
                Q4Tickets = rows.Sum(r => r.Q4Tickets),
                TotalTickets = rows.Sum(r => r.TotalTickets)
            }
        };
    }

    public async Task<MonthlyRevenueStatsDto> MonthlyRevenueAsync(int? year, int? cinemaId, CancellationToken ct = default)
    {
        var targetYear = year ?? AppClock.LocalToday.Year;
        var scope = _current.ScopeCinemaId() ?? cinemaId;
        var fromDt = AppClock.ToUtc(new DateTime(targetYear, 1, 1, 0, 0, 0));
        var toDt = AppClock.ToUtc(new DateTime(targetYear + 1, 1, 1, 0, 0, 0));

        var payments = await _repo.GetSuccessfulPaymentsAsync(scope, fromDt, toDt, ct);
        var tickets = await _repo.GetSoldTicketsAsync(scope, fromDt, toDt, ct);

        var payMap = payments
            .Where(p => p.Date.HasValue)
            .GroupBy(p => AppClock.ToLocal(p.Date!.Value).Month)
            .ToDictionary(g => g.Key, g => (Revenue: g.Sum(x => x.Amount), Count: g.Count()));

        var tktMap = tickets
            .Where(t => t.Date.HasValue)
            .GroupBy(t => AppClock.ToLocal(t.Date!.Value).Month)
            .ToDictionary(g => g.Key, g => g.Count());

        var months = Enumerable.Range(1, 12).Select(m =>
        {
            payMap.TryGetValue(m, out var pay);
            tktMap.TryGetValue(m, out var tktCount);
            return new MonthlyRevenueItemDto
            {
                Month = m,
                Revenue = pay.Revenue,
                PaymentCount = pay.Count,
                TicketCount = tktCount
            };
        }).ToList();

        return new MonthlyRevenueStatsDto
        {
            Year = targetYear,
            CinemaId = scope,
            TotalRevenue = months.Sum(m => m.Revenue),
            TotalPayments = months.Sum(m => m.PaymentCount),
            TotalTickets = months.Sum(m => m.TicketCount),
            Months = months
        };
    }

    public async Task<YearlyRevenueStatsDto> YearlyRevenueAsync(int? cinemaId, CancellationToken ct = default)
    {
        var scope = _current.ScopeCinemaId() ?? cinemaId;
        var details = await _repo.GetSuccessfulPaymentDetailsAsync(scope, null, null, ct);
        var tickets = await _repo.GetSoldTicketsAsync(scope, null, null, ct);

        var payByYear = details
            .Where(p => p.Date.HasValue)
            .GroupBy(p => AppClock.ToLocal(p.Date!.Value).Year)
            .ToDictionary(g => g.Key, g => (Revenue: g.Sum(x => x.Amount), Count: g.Count()));

        var tktByYear = tickets
            .Where(t => t.Date.HasValue)
            .GroupBy(t => AppClock.ToLocal(t.Date!.Value).Year)
            .ToDictionary(g => g.Key, g => g.Count());

        var currentYear = AppClock.LocalToday.Year;
        var yearsSet = new HashSet<int>(payByYear.Keys);
        foreach (var y in tktByYear.Keys) yearsSet.Add(y);
        yearsSet.Add(currentYear);

        var sortedYears = yearsSet.OrderBy(y => y).ToList();
        var items = new List<YearlyRevenueItemDto>();

        decimal? prevRev = null;
        foreach (var y in sortedYears)
        {
            payByYear.TryGetValue(y, out var pay);
            tktByYear.TryGetValue(y, out var tktCount);
            double? growth = prevRev.HasValue && prevRev.Value > 0
                ? Math.Round((double)((pay.Revenue - prevRev.Value) / prevRev.Value * 100m), 2)
                : null;

            items.Add(new YearlyRevenueItemDto
            {
                Year = y,
                Revenue = pay.Revenue,
                PaymentCount = pay.Count,
                TicketCount = tktCount,
                GrowthPercent = growth
            });
            prevRev = pay.Revenue;
        }

        return new YearlyRevenueStatsDto
        {
            CinemaId = scope,
            TotalRevenue = items.Sum(x => x.Revenue),
            Years = items.OrderByDescending(x => x.Year).ToList()
        };
    }

    public async Task<TopMoviesStatsDto> TopMoviesAsync(
    DateOnly? from, DateOnly? to, int? cinemaId, int limit = 10, CancellationToken ct = default)
    {
        // 1. CHUẨN HÓA ĐẦU VÀO
        var r = Resolve(from, to, cinemaId);          // Chuẩn hóa ngày lọc và đổi sang DateTime
        var take = Math.Clamp(limit, 1, 50);          // Ép số lượng top nằm trong khoảng [1..50]

        // 2. LẤY 2 NGUỒN DỮ LIỆU THÔ TỪ DB
        var payments = await _repo.GetSuccessfulPaymentsByMovieAsync(r.CinemaId, r.FromDt, r.ToDt, ct);
        var tickets = await _repo.GetSoldTicketsAsync(r.CinemaId, r.FromDt, r.ToDt, ct);

        // 3. TẠO BẢNG TRA CỨU SỐ VÉ BÁN THEO TỪNG PHIM (Dictionary để tra nhanh O(1))
        var tktByMovie = tickets
            .GroupBy(t => (t.MovieId, Title: t.MovieTitle ?? "(Không xác định)"))
            .ToDictionary(g => g.Key, g => g.Count());

        // 4. GOM DOANH THU THEO PHIM -> GHÉP SỐ VÉ -> XẾP HẠNG
        var grouped = payments
            .GroupBy(p => (p.MovieId, Title: p.MovieTitle ?? "(Không xác định)"))
            .Select(g => new
            {
                g.Key.MovieId,
                g.Key.Title,
                Revenue = g.Sum(x => x.Amount),
                PaymentCount = g.Count(),
                TicketsSold = tktByMovie.GetValueOrDefault(g.Key) // Không có vé thì trả về 0
            })
            .OrderByDescending(x => x.Revenue)        // Ưu tiên 1: Doanh thu cao nhất
            .ThenByDescending(x => x.TicketsSold)     // Ưu tiên 2: Nếu bằng doanh thu thì ai bán nhiều vé hơn đứng trên
            .ToList();

        // 5. TÍNH TỔNG DOANH THU TOÀN BỘ & CẮT LẤY TOP N
        var totalRevenue = grouped.Sum(x => x.Revenue);
        var topMovies = grouped
            .Take(take)
            .Select((x, idx) => new TopMovieItemDto
            {
                Rank = idx + 1,                       // Thứ hạng (idx bắt đầu từ 0 nên phải +1)
                MovieId = x.MovieId,
                MovieTitle = x.Title,
                Revenue = x.Revenue,
                PaymentCount = x.PaymentCount,
                TicketsSold = x.TicketsSold,
                SharePercent = totalRevenue > 0
                    ? Math.Round((double)(x.Revenue / totalRevenue * 100m), 2)
                    : 0                               // Chặn lỗi chia cho 0 khi chưa có doanh thu
            })
            .ToList();

        // 6. ĐÓNG GÓI DTO TRẢ VỀ
        return new TopMoviesStatsDto
        {
            From = r.From,
            To = r.To,
            CinemaId = r.CinemaId,
            TotalRevenue = totalRevenue,
            Movies = topMovies
        };
    }

    /// <summary>
    /// Xuất báo cáo ra CSV (mở được bằng Excel, có BOM để hiển thị đúng tiếng Việt).
    /// type: revenue | tickets-sold | bookings | occupancy | revenue-by-movie | showtime-performance
    /// </summary>
    public async Task<(byte[] Content, string FileName)> ExportCsvAsync(string type, DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default)
    {
        var sb = new StringBuilder();
        var kind = (type ?? "").Trim().ToLowerInvariant();

        switch (kind)
        {
            case "revenue":
                var revenue = await RevenueAsync(from, to, cinemaId, ct: ct);
                sb.AppendLine(Csv("Ngày", "Số giao dịch", "Doanh thu thực thu"));
                foreach (var d in revenue.Daily) sb.AppendLine(Csv(d.Date.ToString("yyyy-MM-dd"), d.Count, d.Amount));
                sb.AppendLine(Csv("TỔNG", revenue.PaymentCount, revenue.TotalRevenue));
                break;

            case "tickets-sold":
                var tickets = await TicketsSoldAsync(from, to, cinemaId, ct: ct);
                sb.AppendLine(Csv("Ngày", "Số vé bán"));
                foreach (var d in tickets.Daily) sb.AppendLine(Csv(d.Date.ToString("yyyy-MM-dd"), d.Count));
                sb.AppendLine(Csv("TỔNG", tickets.TotalTickets));
                sb.AppendLine();
                sb.AppendLine(Csv("Phim", "Số vé bán"));
                foreach (var m in tickets.ByMovie) sb.AppendLine(Csv(m.Name, m.Count));
                break;

            case "bookings":
                var bookings = await BookingsAsync(from, to, cinemaId, ct: ct);
                sb.AppendLine(Csv("Ngày", "Số lượt đặt vé"));
                foreach (var d in bookings.Daily) sb.AppendLine(Csv(d.Date.ToString("yyyy-MM-dd"), d.Count));
                sb.AppendLine(Csv("TỔNG", bookings.TotalBookings));
                sb.AppendLine();
                sb.AppendLine(Csv("Trạng thái", "Số lượt"));
                foreach (var s in bookings.ByStatus) sb.AppendLine(Csv(s.Name, s.Count));
                break;

            case "occupancy":
                var occupancy = await OccupancyAsync(from, to, cinemaId, ct: ct);
                sb.AppendLine(Csv("Số suất chiếu", "Tổng ghế", "Ghế đã bán", "Tỷ lệ lấp đầy (%)"));
                sb.AppendLine(Csv(occupancy.ShowtimeCount, occupancy.TotalSeats, occupancy.SoldSeats, occupancy.OccupancyRate));
                break;

            case "revenue-by-movie":
                var byMovie = await RevenueByMovieAsync(from, to, cinemaId, ct: ct);
                sb.AppendLine(Csv("Phim", "Số giao dịch", "Doanh thu thực thu"));
                foreach (var m in byMovie.Movies) sb.AppendLine(Csv(m.MovieTitle, m.PaymentCount, m.Revenue));
                sb.AppendLine(Csv("TỔNG", "", byMovie.TotalRevenue));
                break;

            case "showtime-performance":
                var perf = await ShowtimePerformanceAsync(from, to, cinemaId, ct: ct);
                sb.AppendLine(Csv("Mã suất", "Phim", "Rạp", "Phòng", "Ngày", "Giờ", "Tổng ghế", "Vé bán", "Doanh thu thực thu", "Tỷ lệ lấp đầy (%)"));
                foreach (var x in perf)
                    sb.AppendLine(Csv(x.ShowtimeId, x.MovieTitle, x.CinemaName, x.RoomName,
                                      x.Date?.ToString("yyyy-MM-dd"), x.StartTime?.ToString("HH:mm"),
                                      x.TotalSeats, x.TicketsSold, x.Revenue, x.OccupancyRate));
                break;

            default:
                throw new BadRequestException(
                    "type chỉ nhận: revenue, tickets-sold, bookings, occupancy, revenue-by-movie, showtime-performance");
        }

        var bytes = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
        return (bytes, $"{kind}_{AppClock.LocalNow:yyyyMMdd_HHmmss}.csv");
    }

    /// <summary>
    /// Xuất báo cáo Excel (.xlsx) cho Xu hướng Doanh thu theo ngày (Ngày | Số vé | Doanh thu).
    /// Tái sử dụng trực tiếp RevenueAsync và TicketsSoldAsync để đảm bảo khớp 100% với biểu đồ trên Dashboard.
    /// </summary>
    public async Task<(byte[] Content, string FileName)> ExportRevenueTrendExcelAsync(
        DateOnly? from, DateOnly? to, int? cinemaId, CancellationToken ct = default)
    {
        var revenue = await RevenueAsync(from, to, cinemaId, ct: ct);
        var tickets = await TicketsSoldAsync(from, to, cinemaId, ct: ct);

        var cinemaLabel = "Tất cả rạp";
        if (revenue.CinemaId.HasValue)
        {
            cinemaLabel = await _repo.GetCinemaNameAsync(revenue.CinemaId.Value, ct)
                ?? $"Rạp #{revenue.CinemaId.Value}";
        }

        var ticketsByDate = tickets.Daily.ToDictionary(d => d.Date, d => d.Count);

        using var workbook = new XLWorkbook();
        var ws = workbook.Worksheets.Add("Doanh thu theo ngày");

        // Tiêu đề báo cáo
        ws.Range("A1:C1").Merge();
        ws.Cell("A1").Value = "BÁO CÁO XU HƯỚNG DOANH THU THEO NGÀY";
        ws.Cell("A1").Style.Font.Bold = true;
        ws.Cell("A1").Style.Font.FontSize = 14;
        ws.Cell("A1").Style.Font.FontColor = XLColor.White;
        ws.Cell("A1").Style.Fill.BackgroundColor = XLColor.FromHtml("#1E293B");
        ws.Cell("A1").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        ws.Cell("A1").Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        ws.Row(1).Height = 28;

        // Thông tin phạm vi lọc
        ws.Range("A2:C2").Merge();
        ws.Cell("A2").Value = $"Phạm vi rạp: {cinemaLabel}";
        ws.Cell("A2").Style.Font.FontSize = 10;
        ws.Cell("A2").Style.Font.Bold = true;
        ws.Cell("A2").Style.Fill.BackgroundColor = XLColor.FromHtml("#F8FAFC");
        ws.Cell("A2").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Left;
        ws.Cell("A2").Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        ws.Row(2).Height = 20;

        ws.Range("A3:C3").Merge();
        ws.Cell("A3").Value = $"Thời gian thống kê: {revenue.From:dd-MM-yyyy} đến {revenue.To:dd-MM-yyyy}";
        ws.Cell("A3").Style.Font.FontSize = 10;
        ws.Cell("A3").Style.Fill.BackgroundColor = XLColor.FromHtml("#F8FAFC");
        ws.Cell("A3").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Left;
        ws.Cell("A3").Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        ws.Row(3).Height = 20;

        ws.Row(4).Height = 8;

        // Header bảng (3 cột: Ngày | Số vé | Doanh thu)
        const int headerRow = 5;
        ws.Cell(headerRow, 1).Value = "Ngày";
        ws.Cell(headerRow, 2).Value = "Số vé";
        ws.Cell(headerRow, 3).Value = "Doanh thu";

        var headerRange = ws.Range(headerRow, 1, headerRow, 3);
        headerRange.Style.Font.Bold = true;
        headerRange.Style.Font.FontSize = 11;
        headerRange.Style.Font.FontColor = XLColor.White;
        headerRange.Style.Fill.BackgroundColor = XLColor.FromHtml("#1D4ED8");
        headerRange.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        ws.Cell(headerRow, 1).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        ws.Cell(headerRow, 2).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        ws.Cell(headerRow, 3).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        ws.Row(headerRow).Height = 24;

        // Dữ liệu từng ngày trong khoảng [From, To]
        var rowIdx = headerRow + 1;
        foreach (var day in revenue.Daily)
        {
            var ticketCount = ticketsByDate.GetValueOrDefault(day.Date, 0);

            var dateCell = ws.Cell(rowIdx, 1);
            dateCell.Value = day.Date.ToDateTime(TimeOnly.MinValue);
            dateCell.Style.DateFormat.Format = "dd-MM-yyyy";
            dateCell.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;

            var ticketCell = ws.Cell(rowIdx, 2);
            ticketCell.Value = ticketCount;
            ticketCell.Style.NumberFormat.Format = "#,##0";
            ticketCell.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;

            var revenueCell = ws.Cell(rowIdx, 3);
            revenueCell.Value = day.Amount;
            revenueCell.Style.NumberFormat.Format = "#,##0 \"₫\"";
            revenueCell.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;

            if ((rowIdx - headerRow) % 2 == 0)
            {
                ws.Range(rowIdx, 1, rowIdx, 3).Style.Fill.BackgroundColor = XLColor.FromHtml("#F8FAFC");
            }

            ws.Row(rowIdx).Height = 20;
            rowIdx++;
        }

        // Dòng tổng cộng
        var totalRow = rowIdx;
        ws.Cell(totalRow, 1).Value = "Tổng cộng";
        ws.Cell(totalRow, 1).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;

        ws.Cell(totalRow, 2).Value = tickets.TotalTickets;
        ws.Cell(totalRow, 2).Style.NumberFormat.Format = "#,##0";
        ws.Cell(totalRow, 2).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;

        ws.Cell(totalRow, 3).Value = revenue.TotalRevenue;
        ws.Cell(totalRow, 3).Style.NumberFormat.Format = "#,##0 \"₫\"";
        ws.Cell(totalRow, 3).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;

        var totalRange = ws.Range(totalRow, 1, totalRow, 3);
        totalRange.Style.Font.Bold = true;
        totalRange.Style.Fill.BackgroundColor = XLColor.FromHtml("#E2E8F0");
        totalRange.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        ws.Row(totalRow).Height = 24;

        // Kẻ viền toàn bộ bảng (Header + Data + Tổng cộng)
        var tableRange = ws.Range(headerRow, 1, totalRow, 3);
        tableRange.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
        tableRange.Style.Border.InsideBorder = XLBorderStyleValues.Thin;
        tableRange.Style.Border.OutsideBorderColor = XLColor.FromHtml("#CBD5E1");
        tableRange.Style.Border.InsideBorderColor = XLColor.FromHtml("#CBD5E1");
        totalRange.Style.Border.TopBorder = XLBorderStyleValues.Medium;
        totalRange.Style.Border.TopBorderColor = XLColor.FromHtml("#64748B");

        // Tự động điều chỉnh độ rộng cột với ngưỡng tối thiểu tránh bị cắt chữ/số
        ws.Columns(1, 3).AdjustToContents();
        ws.Column(1).Width = Math.Max(ws.Column(1).Width + 2, 18);
        ws.Column(2).Width = Math.Max(ws.Column(2).Width + 2, 14);
        ws.Column(3).Width = Math.Max(ws.Column(3).Width + 2, 22);

        using var ms = new MemoryStream();
        workbook.SaveAs(ms);
        var fileName = $"Revenue_Trend_{revenue.From:dd_MM_yyyy}_den_{revenue.To:dd_MM_yyyy}.xlsx";
        return (ms.ToArray(), fileName);
    }

    private static string Csv(params object?[] cells) =>
        string.Join(",", cells.Select(c => CsvEscape(Convert.ToString(c, System.Globalization.CultureInfo.InvariantCulture) ?? "")));

    private static string CsvEscape(string value) =>
        value.IndexOfAny(new[] { ',', '"', '\n', '\r' }) >= 0 ? "\"" + value.Replace("\"", "\"\"") + "\"" : value;

    // ---------- helpers ----------
    private record Resolved(DateOnly From, DateOnly To, int? CinemaId, DateTime FromDt, DateTime ToDt);

    private Resolved Resolve(DateOnly? from, DateOnly? to, int? cinemaId)
    {
        var t = to ?? AppClock.LocalToday;
        var f = from ?? t.AddDays(-29);

        if (f > t) throw new BadRequestException("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc");
        if (t.DayNumber - f.DayNumber > 366) throw new BadRequestException("Khoảng thời gian thống kê tối đa 366 ngày");

        var scope = _current.ScopeCinemaId() ?? cinemaId;   // quản lý luôn bị giới hạn theo rạp của mình
        // Khoảng ngày địa phương -> khoảng UTC, vì Payment/Booking lưu thời gian theo UTC
        return new Resolved(f, t, scope,
            AppClock.ToUtc(f.ToDateTime(TimeOnly.MinValue)),
            AppClock.ToUtc(t.AddDays(1).ToDateTime(TimeOnly.MinValue)));
    }

    private static List<DailyStatDto> BuildDaily(DateOnly from, DateOnly to, IEnumerable<(DateOnly Date, decimal Amount)> items)
    {
        var map = items.GroupBy(i => i.Date)
                       .ToDictionary(g => g.Key, g => (Count: g.Count(), Amount: g.Sum(x => x.Amount)));

        var result = new List<DailyStatDto>();
        for (var d = from; d <= to; d = d.AddDays(1))
        {
            map.TryGetValue(d, out var v);
            result.Add(new DailyStatDto { Date = d, Count = v.Count, Amount = v.Amount });
        }
        return result;
    }
}
