using Backend.Common;
using Backend.Repositories;
using Backend.Services;
using ClosedXML.Excel;
using Moq;

namespace Backend.Tests.Services;

public class StatisticsServiceTests
{
    private static Mock<ICurrentUser> MockUser(int userId, int? scopedCinemaId = null)
    {
        var mock = new Mock<ICurrentUser>();
        mock.SetupGet(u => u.UserId).Returns(userId);
        mock.Setup(u => u.ScopeCinemaId()).Returns(scopedCinemaId);
        return mock;
    }

    // ==================== QuarterlyRevenueAsync ====================

    [Fact]
    public async Task QuarterlyRevenueAsync_GroupsByMovieAcrossAllFourQuarters_AndComputesGrandTotal()
    {
        // Arrange
        var repo = new Mock<IStatisticsRepository>();
        var current = MockUser(userId: 1, scopedCinemaId: null); // Admin

        var details = new List<PaymentDetailRow>
        {
            new(AppClock.ToUtc(new DateTime(2026, 1, 15, 10, 0, 0)), 180_000m, 10, "Phim A", 1, "Rạp 1"),
            new(AppClock.ToUtc(new DateTime(2026, 5, 20, 14, 0, 0)), 270_000m, 10, "Phim A", 1, "Rạp 1"),
            new(AppClock.ToUtc(new DateTime(2026, 8, 10, 19, 0, 0)), 90_000m, 20, "Phim B", 2, "Rạp 2"),
            new(AppClock.ToUtc(new DateTime(2026, 11, 29, 20, 0, 0)), 513_000m, 10, "Phim A", 1, "Rạp 1"),
            new(AppClock.ToUtc(new DateTime(2026, 12, 1, 12, 0, 0)), 200_000m, 20, "Phim B", 2, "Rạp 2"),
        };

        repo.Setup(r => r.GetSuccessfulPaymentDetailsAsync(
                null,
                AppClock.ToUtc(new DateTime(2026, 1, 1, 0, 0, 0)),
                AppClock.ToUtc(new DateTime(2027, 1, 1, 0, 0, 0)),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(details);

        var svc = new StatisticsService(repo.Object, current.Object);

        // Act
        var result = await svc.QuarterlyRevenueAsync(2026, "movie", cinemaId: null);

        // Assert
        Assert.Equal(2026, result.Year);
        Assert.Equal("movie", result.GroupBy);
        Assert.Equal(2, result.Rows.Count);

        // Sorted descending by Total: Phim A (963,000) then Phim B (290,000)
        var phimA = result.Rows[0];
        Assert.Equal("Phim A", phimA.Name);
        Assert.Equal(180_000m, phimA.Q1);
        Assert.Equal(270_000m, phimA.Q2);
        Assert.Equal(0m, phimA.Q3);
        Assert.Equal(513_000m, phimA.Q4);
        Assert.Equal(963_000m, phimA.Total);

        var phimB = result.Rows[1];
        Assert.Equal("Phim B", phimB.Name);
        Assert.Equal(0m, phimB.Q1);
        Assert.Equal(0m, phimB.Q2);
        Assert.Equal(90_000m, phimB.Q3);
        Assert.Equal(200_000m, phimB.Q4);
        Assert.Equal(290_000m, phimB.Total);

        Assert.Equal(180_000m, result.GrandTotal.Q1);
        Assert.Equal(270_000m, result.GrandTotal.Q2);
        Assert.Equal(90_000m, result.GrandTotal.Q3);
        Assert.Equal(713_000m, result.GrandTotal.Q4);
        Assert.Equal(1_253_000m, result.GrandTotal.Total);
    }

    [Fact]
    public async Task QuarterlyRevenueAsync_UtcToVietnamTimezoneBoundary_AssignsToNextQuarter()
    {
        // Arrange: 2026-03-31 18:00 UTC = 2026-04-01 01:00 Vietnam time -> belongs to Q2, not Q1
        var repo = new Mock<IStatisticsRepository>();
        var current = MockUser(userId: 1, scopedCinemaId: null);

        var utcBoundary = new DateTime(2026, 3, 31, 18, 0, 0, DateTimeKind.Utc);
        repo.Setup(r => r.GetSuccessfulPaymentDetailsAsync(
                null, It.IsAny<DateTime?>(), It.IsAny<DateTime?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([new PaymentDetailRow(utcBoundary, 100_000m, 1, "Boundary Movie", 1, "Rạp 1")]);

        var svc = new StatisticsService(repo.Object, current.Object);

        // Act
        var result = await svc.QuarterlyRevenueAsync(2026, "movie", null);

        // Assert
        var row = Assert.Single(result.Rows);
        Assert.Equal(0m, row.Q1);
        Assert.Equal(100_000m, row.Q2);
        Assert.Equal(100_000m, result.GrandTotal.Q2);
    }

    [Fact]
    public async Task QuarterlyRevenueAsync_ManagerRole_OverridesRequestedCinemaIdWithScopedCinema()
    {
        // Arrange: Manager is locked to cinemaId = 2, even if caller passes cinemaId = 99
        var repo = new Mock<IStatisticsRepository>();
        var current = MockUser(userId: 5, scopedCinemaId: 2);

        repo.Setup(r => r.GetSuccessfulPaymentDetailsAsync(
                2, It.IsAny<DateTime?>(), It.IsAny<DateTime?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);

        var svc = new StatisticsService(repo.Object, current.Object);

        // Act
        var result = await svc.QuarterlyRevenueAsync(2026, "cinema", cinemaId: 99);

        // Assert
        Assert.Equal(2, result.CinemaId);
        Assert.Equal("cinema", result.GroupBy);
        Assert.Empty(result.Rows);
        Assert.Equal(0m, result.GrandTotal.Total);
        repo.Verify(r => r.GetSuccessfulPaymentDetailsAsync(
            2, It.IsAny<DateTime?>(), It.IsAny<DateTime?>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    // ==================== StaffQuarterlyRevenueAsync ====================

    [Fact]
    public async Task StaffQuarterlyRevenueAsync_ComputesRevenueAndTicketsPerMovie_AndGrandTotals()
    {
        // Arrange
        var repo = new Mock<IStatisticsRepository>();
        var current = MockUser(userId: 42, scopedCinemaId: 1);

        var staffSales = new List<StaffQuarterlySaleRow>
        {
            new(101, AppClock.ToUtc(new DateTime(2026, 2, 10, 15, 0, 0)), 180_000m, 1, "Phim A", 2),
            new(102, AppClock.ToUtc(new DateTime(2026, 2, 12, 16, 0, 0)), 90_000m, 1, "Phim A", 1),
            new(103, AppClock.ToUtc(new DateTime(2026, 6, 5, 19, 0, 0)), 270_000m, 2, "Phim B", 3),
            new(104, AppClock.ToUtc(new DateTime(2026, 11, 20, 20, 0, 0)), 360_000m, 1, "Phim A", 4),
        };

        repo.Setup(r => r.GetStaffSuccessfulSalesAsync(
                42,
                AppClock.ToUtc(new DateTime(2026, 1, 1, 0, 0, 0)),
                AppClock.ToUtc(new DateTime(2027, 1, 1, 0, 0, 0)),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(staffSales);

        var svc = new StatisticsService(repo.Object, current.Object);

        // Act
        var result = await svc.StaffQuarterlyRevenueAsync(2026);

        // Assert
        Assert.Equal(2026, result.Year);
        Assert.Equal(42, result.StaffUserId);
        Assert.Equal(2, result.Rows.Count);

        var phimA = result.Rows[0];
        Assert.Equal("Phim A", phimA.Name);
        Assert.Equal(270_000m, phimA.Q1);
        Assert.Equal(0m, phimA.Q2);
        Assert.Equal(0m, phimA.Q3);
        Assert.Equal(360_000m, phimA.Q4);
        Assert.Equal(630_000m, phimA.Total);
        Assert.Equal(3, phimA.Q1Tickets);
        Assert.Equal(0, phimA.Q2Tickets);
        Assert.Equal(0, phimA.Q3Tickets);
        Assert.Equal(4, phimA.Q4Tickets);
        Assert.Equal(7, phimA.TotalTickets);

        var phimB = result.Rows[1];
        Assert.Equal("Phim B", phimB.Name);
        Assert.Equal(270_000m, phimB.Q2);
        Assert.Equal(270_000m, phimB.Total);
        Assert.Equal(3, phimB.Q2Tickets);
        Assert.Equal(3, phimB.TotalTickets);

        Assert.Equal(270_000m, result.GrandTotal.Q1);
        Assert.Equal(270_000m, result.GrandTotal.Q2);
        Assert.Equal(0m, result.GrandTotal.Q3);
        Assert.Equal(360_000m, result.GrandTotal.Q4);
        Assert.Equal(900_000m, result.GrandTotal.Total);

        Assert.Equal(3, result.GrandTotal.Q1Tickets);
        Assert.Equal(3, result.GrandTotal.Q2Tickets);
        Assert.Equal(0, result.GrandTotal.Q3Tickets);
        Assert.Equal(4, result.GrandTotal.Q4Tickets);
        Assert.Equal(10, result.GrandTotal.TotalTickets);

        // Verify repository was queried strictly for staffUserId = 42
        repo.Verify(r => r.GetStaffSuccessfulSalesAsync(
            42, It.IsAny<DateTime>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task StaffQuarterlyRevenueAsync_InvalidUserId_ThrowsForbiddenException()
    {
        var repo = new Mock<IStatisticsRepository>();
        var current = MockUser(userId: 0);
        var svc = new StatisticsService(repo.Object, current.Object);

        await Assert.ThrowsAsync<ForbiddenException>(() => svc.StaffQuarterlyRevenueAsync(2026));
        repo.Verify(r => r.GetStaffSuccessfulSalesAsync(
            It.IsAny<int>(), It.IsAny<DateTime>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task StaffQuarterlyRevenueAsync_EmptySales_ReturnsZeroGrandTotals()
    {
        var repo = new Mock<IStatisticsRepository>();
        var current = MockUser(userId: 7);

        repo.Setup(r => r.GetStaffSuccessfulSalesAsync(
                7, It.IsAny<DateTime>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);

        var svc = new StatisticsService(repo.Object, current.Object);

        var result = await svc.StaffQuarterlyRevenueAsync(2026);

        Assert.Empty(result.Rows);
        Assert.Equal(0m, result.GrandTotal.Total);
        Assert.Equal(0, result.GrandTotal.TotalTickets);
    }

    [Fact]
    public async Task StaffQuarterlyRevenueAsync_NullPaymentDateIgnored_AndNullMovieTitleFallsBack()
    {
        var repo = new Mock<IStatisticsRepository>();
        var current = MockUser(userId: 7);

        repo.Setup(r => r.GetStaffSuccessfulSalesAsync(
                7, It.IsAny<DateTime>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([
                new StaffQuarterlySaleRow(1, null, 90_000m, 1, "Should Ignore", 1),
                new StaffQuarterlySaleRow(2, AppClock.ToUtc(new DateTime(2026, 9, 1, 10, 0, 0)), 120_000m, null, null, 2)
            ]);

        var svc = new StatisticsService(repo.Object, current.Object);

        var result = await svc.StaffQuarterlyRevenueAsync(2026);

        var row = Assert.Single(result.Rows);
        Assert.Equal("(Không xác định)", row.Name);
        Assert.Equal(120_000m, row.Q3);
        Assert.Equal(2, row.Q3Tickets);
        Assert.Equal(120_000m, result.GrandTotal.Total);
        Assert.Equal(2, result.GrandTotal.TotalTickets);
    }

    // ==================== RevenueAsync Date Range Validation ====================

    [Fact]
    public async Task RevenueAsync_FromDateAfterToDate_ThrowsBadRequestException()
    {
        var repo = new Mock<IStatisticsRepository>();
        var current = MockUser(userId: 1);
        var svc = new StatisticsService(repo.Object, current.Object);

        await Assert.ThrowsAsync<BadRequestException>(() =>
            svc.RevenueAsync(new DateOnly(2026, 12, 10), new DateOnly(2026, 12, 1), null));
    }

    // ==================== ExportRevenueTrendExcelAsync ====================

    [Fact]
    public async Task ExportRevenueTrendExcelAsync_WithData_ProducesValidWorkbookWithRealDatesAndExactTotals()
    {
        // Arrange: 3-day range 2026-11-28 .. 2026-11-30 (day 29 has zero sales)
        var repo = new Mock<IStatisticsRepository>();
        var current = MockUser(userId: 1, scopedCinemaId: null);
        var from = new DateOnly(2026, 11, 28);
        var to = new DateOnly(2026, 11, 30);

        repo.Setup(r => r.GetSuccessfulPaymentsAsync(
                null, It.IsAny<DateTime>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([
                new PaymentRow(AppClock.ToUtc(new DateTime(2026, 11, 28, 10, 0, 0)), 180_000m, null, null),
                new PaymentRow(AppClock.ToUtc(new DateTime(2026, 11, 30, 19, 30, 0)), 783_000m, null, null),
            ]);

        repo.Setup(r => r.GetSoldTicketsAsync(
                null, It.IsAny<DateTime?>(), It.IsAny<DateTime?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([
                new SoldTicketRow(AppClock.ToUtc(new DateTime(2026, 11, 28, 10, 0, 0)), 1, "Phim A"),
                new SoldTicketRow(AppClock.ToUtc(new DateTime(2026, 11, 28, 10, 0, 0)), 1, "Phim A"),
                .. Enumerable.Range(0, 9).Select(_ =>
                    new SoldTicketRow(AppClock.ToUtc(new DateTime(2026, 11, 30, 19, 30, 0)), 2, "Phim B"))
            ]);

        var svc = new StatisticsService(repo.Object, current.Object);

        // Act
        var (content, fileName) = await svc.ExportRevenueTrendExcelAsync(from, to, cinemaId: null);

        // Assert
        Assert.Equal("Revenue_Trend_28_11_2026_den_30_11_2026.xlsx", fileName);
        Assert.NotEmpty(content);

        using var wb = new XLWorkbook(new MemoryStream(content));
        var ws = wb.Worksheet(1);

        Assert.Equal("BÁO CÁO XU HƯỚNG DOANH THU THEO NGÀY", ws.Cell("A1").GetString());
        Assert.Equal("Phạm vi rạp: Tất cả rạp", ws.Cell("A2").GetString());
        Assert.Equal("Thời gian thống kê: 28-11-2026 đến 30-11-2026", ws.Cell("A3").GetString());

        // Exact 3 columns
        Assert.Equal("Ngày", ws.Cell(5, 1).GetString());
        Assert.Equal("Số vé", ws.Cell(5, 2).GetString());
        Assert.Equal("Doanh thu", ws.Cell(5, 3).GetString());
        Assert.True(ws.Cell(5, 4).IsEmpty());

        // Row 6: 28-11-2026 (real Excel DateTime, 2 tickets, 180,000)
        Assert.Equal(XLDataType.DateTime, ws.Cell(6, 1).DataType);
        Assert.Equal(new DateTime(2026, 11, 28), ws.Cell(6, 1).GetDateTime());
        Assert.Equal("dd-MM-yyyy", ws.Cell(6, 1).Style.DateFormat.Format);
        Assert.Equal(2, ws.Cell(6, 2).GetValue<int>());
        Assert.Equal(180_000m, ws.Cell(6, 3).GetValue<decimal>());

        // Row 7: 29-11-2026 (zero-sales day MUST be included)
        Assert.Equal(XLDataType.DateTime, ws.Cell(7, 1).DataType);
        Assert.Equal(new DateTime(2026, 11, 29), ws.Cell(7, 1).GetDateTime());
        Assert.Equal(0, ws.Cell(7, 2).GetValue<int>());
        Assert.Equal(0m, ws.Cell(7, 3).GetValue<decimal>());

        // Row 8: 30-11-2026 (9 tickets, 783,000)
        Assert.Equal(XLDataType.DateTime, ws.Cell(8, 1).DataType);
        Assert.Equal(new DateTime(2026, 11, 30), ws.Cell(8, 1).GetDateTime());
        Assert.Equal(9, ws.Cell(8, 2).GetValue<int>());
        Assert.Equal(783_000m, ws.Cell(8, 3).GetValue<decimal>());

        // Row 9: Tổng cộng
        Assert.Equal("Tổng cộng", ws.Cell(9, 1).GetString());
        Assert.Equal(11, ws.Cell(9, 2).GetValue<int>());
        Assert.Equal(963_000m, ws.Cell(9, 3).GetValue<decimal>());
    }

    [Fact]
    public async Task ExportRevenueTrendExcelAsync_EmptyData_IncludesAllDaysWithZeroValues()
    {
        var repo = new Mock<IStatisticsRepository>();
        var current = MockUser(userId: 1, scopedCinemaId: null);
        var from = new DateOnly(2026, 11, 25);
        var to = new DateOnly(2026, 11, 26);

        repo.Setup(r => r.GetSuccessfulPaymentsAsync(
                null, It.IsAny<DateTime>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);
        repo.Setup(r => r.GetSoldTicketsAsync(
                null, It.IsAny<DateTime?>(), It.IsAny<DateTime?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);

        var svc = new StatisticsService(repo.Object, current.Object);
        var (content, fileName) = await svc.ExportRevenueTrendExcelAsync(from, to, null);

        Assert.Equal("Revenue_Trend_25_11_2026_den_26_11_2026.xlsx", fileName);
        using var wb = new XLWorkbook(new MemoryStream(content));
        var ws = wb.Worksheet(1);

        Assert.Equal(new DateTime(2026, 11, 25), ws.Cell(6, 1).GetDateTime());
        Assert.Equal(0, ws.Cell(6, 2).GetValue<int>());
        Assert.Equal(0m, ws.Cell(6, 3).GetValue<decimal>());

        Assert.Equal(new DateTime(2026, 11, 26), ws.Cell(7, 1).GetDateTime());
        Assert.Equal(0, ws.Cell(7, 2).GetValue<int>());
        Assert.Equal(0m, ws.Cell(7, 3).GetValue<decimal>());

        Assert.Equal("Tổng cộng", ws.Cell(8, 1).GetString());
        Assert.Equal(0, ws.Cell(8, 2).GetValue<int>());
        Assert.Equal(0m, ws.Cell(8, 3).GetValue<decimal>());
    }

    [Fact]
    public async Task ExportRevenueTrendExcelAsync_ManagerRole_ScopesToManagerCinemaAndDisplaysCinemaName()
    {
        var repo = new Mock<IStatisticsRepository>();
        var current = MockUser(userId: 5, scopedCinemaId: 2);
        var from = new DateOnly(2026, 11, 30);
        var to = new DateOnly(2026, 11, 30);

        repo.Setup(r => r.GetSuccessfulPaymentsAsync(
                2, It.IsAny<DateTime>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);
        repo.Setup(r => r.GetSoldTicketsAsync(
                2, It.IsAny<DateTime?>(), It.IsAny<DateTime?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);
        repo.Setup(r => r.GetCinemaNameAsync(2, It.IsAny<CancellationToken>()))
            .ReturnsAsync("Vibe Cinema Quận 1");

        var svc = new StatisticsService(repo.Object, current.Object);
        var (content, _) = await svc.ExportRevenueTrendExcelAsync(from, to, cinemaId: 99);

        using var wb = new XLWorkbook(new MemoryStream(content));
        var ws = wb.Worksheet(1);
        Assert.Equal("Phạm vi rạp: Vibe Cinema Quận 1", ws.Cell("A2").GetString());
        repo.Verify(r => r.GetSuccessfulPaymentsAsync(
            2, It.IsAny<DateTime>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()), Times.Once);
    }
}
