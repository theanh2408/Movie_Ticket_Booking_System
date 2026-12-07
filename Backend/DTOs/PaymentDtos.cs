namespace Backend.DTOs;

public class PaymentDto
{
    public int PaymentId { get; set; }
    public string? TransactionNo { get; set; }
    public decimal? Amount { get; set; }
    public string? PaymentMethod { get; set; }
    public string? PaymentStatus { get; set; }
    public DateTime? PaymentDate { get; set; }
    public int? BookingId { get; set; }
    public int? InvoiceId { get; set; }
}

public class InvoiceListItemDto
{
    public int InvoiceId { get; set; }
    public DateTime? CreateDate { get; set; }
    public decimal? TotalPrice { get; set; }
    public string? Status { get; set; }
    public int? BookingId { get; set; }
    public string? CustomerName { get; set; }
    public string? MovieTitle { get; set; }
    public string? CinemaName { get; set; }
    public string? RoomName { get; set; }
    public DateOnly? ShowDate { get; set; }
    public TimeOnly? StartTime { get; set; }
    public int TicketCount { get; set; }
}

public class InvoiceDetailDto
{
    public int InvoiceId { get; set; }
    public DateTime? CreateDate { get; set; }
    public decimal? TotalPrice { get; set; }
    public string? Status { get; set; }
    public BookingDetailDto? Booking { get; set; }
}

public class DailyStatDto
{
    public DateOnly Date { get; set; }
    public int Count { get; set; }
    public decimal Amount { get; set; }
}

public class NamedCountDto
{
    public string Name { get; set; } = string.Empty;
    public int Count { get; set; }
}

public class StatsRangeDto
{
    public DateOnly From { get; set; }
    public DateOnly To { get; set; }
    public int? CinemaId { get; set; }
}

public class RevenueStatsDto : StatsRangeDto
{
    public decimal TotalRevenue { get; set; }
    public int PaymentCount { get; set; }
    public List<DailyStatDto> Daily { get; set; } = new();
}

public class TicketStatsDto : StatsRangeDto
{
    public int TotalTickets { get; set; }
    public List<DailyStatDto> Daily { get; set; } = new();
    public List<NamedCountDto> ByMovie { get; set; } = new();
}

public class BookingStatsDto : StatsRangeDto
{
    public int TotalBookings { get; set; }
    public List<NamedCountDto> ByStatus { get; set; } = new();
    public List<DailyStatDto> Daily { get; set; } = new();
}

public class OccupancyStatsDto : StatsRangeDto
{
    public int ShowtimeCount { get; set; }
    public int TotalSeats { get; set; }
    public int SoldSeats { get; set; }
    public double? OccupancyRate { get; set; }   // %, null nếu không có ghế để tính
    public string? Note { get; set; }
}

public class MovieRevenueItemDto
{
    public int? MovieId { get; set; }
    public string MovieTitle { get; set; } = string.Empty;
    public decimal Revenue { get; set; }
    public int PaymentCount { get; set; }
}

public class MovieRevenueStatsDto : StatsRangeDto
{
    public decimal TotalRevenue { get; set; }
    public List<MovieRevenueItemDto> Movies { get; set; } = new();
}

public class ShowtimePerformanceDto
{
    public int ShowtimeId { get; set; }
    public string? MovieTitle { get; set; }
    public string? CinemaName { get; set; }
    public string? RoomName { get; set; }
    public DateOnly? Date { get; set; }
    public TimeOnly? StartTime { get; set; }
    public int TotalSeats { get; set; }
    public int TicketsSold { get; set; }
    public decimal Revenue { get; set; }
    public double? OccupancyRate { get; set; }
}

public class QuarterlyRevenueRowDto
{
    public int? ItemId { get; set; }
    public string Name { get; set; } = string.Empty;
    public decimal Q1 { get; set; }
    public decimal Q2 { get; set; }
    public decimal Q3 { get; set; }
    public decimal Q4 { get; set; }
    public decimal Total { get; set; }
}

public class QuarterlyRevenueStatsDto
{
    public int Year { get; set; }
    public string GroupBy { get; set; } = "movie";
    public int? CinemaId { get; set; }
    public List<QuarterlyRevenueRowDto> Rows { get; set; } = new();
    public QuarterlyRevenueRowDto GrandTotal { get; set; } = new() { Name = "Tổng cộng" };
}

public class StaffQuarterlyRowDto
{
    public int? ItemId { get; set; }
    public string Name { get; set; } = string.Empty;
    public decimal Q1 { get; set; }
    public decimal Q2 { get; set; }
    public decimal Q3 { get; set; }
    public decimal Q4 { get; set; }
    public decimal Total { get; set; }
    public int Q1Tickets { get; set; }
    public int Q2Tickets { get; set; }
    public int Q3Tickets { get; set; }
    public int Q4Tickets { get; set; }
    public int TotalTickets { get; set; }
}

public class StaffQuarterlyStatsDto
{
    public int Year { get; set; }
    public int StaffUserId { get; set; }
    public List<StaffQuarterlyRowDto> Rows { get; set; } = new();
    public StaffQuarterlyRowDto GrandTotal { get; set; } = new() { Name = "Tổng cộng" };
}

public class MonthlyRevenueItemDto
{
    public int Month { get; set; }
    public decimal Revenue { get; set; }
    public int PaymentCount { get; set; }
    public int TicketCount { get; set; }
}

public class MonthlyRevenueStatsDto
{
    public int Year { get; set; }
    public int? CinemaId { get; set; }
    public decimal TotalRevenue { get; set; }
    public int TotalPayments { get; set; }
    public int TotalTickets { get; set; }
    public List<MonthlyRevenueItemDto> Months { get; set; } = new();
}

public class YearlyRevenueItemDto
{
    public int Year { get; set; }
    public decimal Revenue { get; set; }
    public int PaymentCount { get; set; }
    public int TicketCount { get; set; }
    public double? GrowthPercent { get; set; }
}

public class YearlyRevenueStatsDto
{
    public int? CinemaId { get; set; }
    public decimal TotalRevenue { get; set; }
    public List<YearlyRevenueItemDto> Years { get; set; } = new();
}

public class TopMovieItemDto
{
    public int Rank { get; set; }
    public int? MovieId { get; set; }
    public string MovieTitle { get; set; } = string.Empty;
    public decimal Revenue { get; set; }
    public int PaymentCount { get; set; }
    public int TicketsSold { get; set; }
    public double SharePercent { get; set; }
}

public class TopMoviesStatsDto : StatsRangeDto
{
    public decimal TotalRevenue { get; set; }
    public List<TopMovieItemDto> Movies { get; set; } = new();
}
