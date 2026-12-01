using System.Net;
using System.Net.Http.Json;
using Backend.Common;
using Backend.Constants;
using Backend.DTOs;
using Backend.Models;
using ClosedXML.Excel;

namespace Backend.Tests.Integration;

[Collection(IntegrationCollection.Name)]
public class ReportingAndAuthorizationTests
{
    private readonly IntegrationTestFixture _fx;

    public ReportingAndAuthorizationTests(IntegrationTestFixture fx) => _fx = fx;

    [Fact]
    public async Task StatisticsEndpoints_Unauthenticated_Returns401Unauthorized()
    {
        await _fx.ResetDatabaseAsync();
        using var anon = _fx.CreateAnonymousClient();

        var res1 = await anon.GetAsync("/api/statistics/staff-quarterly?year=2026");
        var res2 = await anon.GetAsync("/api/statistics/quarterly?year=2026");

        Assert.Equal(HttpStatusCode.Unauthorized, res1.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, res2.StatusCode);
    }

    [Fact]
    public async Task StatisticsEndpoints_CustomerRole_Returns403Forbidden()
    {
        await _fx.ResetDatabaseAsync();
        var custAcc = await _fx.ExecuteDbAsync(async db =>
        {
            var (a, _) = await TestDataBuilder.SeedCustomerAsync(db, "cust-auth@test.local");
            return a;
        });

        using var custClient = _fx.CreateAuthenticatedClient(custAcc);
        var res1 = await custClient.GetAsync("/api/statistics/staff-quarterly?year=2026");
        var res2 = await custClient.GetAsync("/api/statistics/quarterly?year=2026");

        Assert.Equal(HttpStatusCode.Forbidden, res1.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, res2.StatusCode);
    }

    [Fact]
    public async Task StaffQuarterly_ReturnsOnlyLoggedInStaffConfirmedSales_AndBlocksGlobalQuarterly()
    {
        await _fx.ResetDatabaseAsync();
        var currentYear = AppClock.LocalToday.Year;

        var (graph, staff1Acc, staff2Acc, custAcc, cust) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, cinemaName: "Rạp Bình Tân", movieTitle: "Phim Doanh Thu", seatCount: 8, basePrice: 90_000m);
            var (s1, _) = await TestDataBuilder.SeedStaffAsync(db, "staff-rep1@test.local", g.Cinema.CinemaId, "Staff 1");
            var (s2, _) = await TestDataBuilder.SeedStaffAsync(db, "staff-rep2@test.local", g.Cinema.CinemaId, "Staff 2");
            var (ca, c) = await TestDataBuilder.SeedCustomerAsync(db, "cust-online@test.local", "Online Buyer");
            return (g, s1, s2, ca, c);
        });

        // 1. Staff 1 sells 2 seats via POS (180,000 VND) -> MUST BE INCLUDED for Staff 1
        using var staff1Client = _fx.CreateAuthenticatedClient(staff1Acc, graph.Cinema.CinemaId);
        var pos1 = await staff1Client.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = graph.Showtime.ShowtimeId,
            SeatIds = [graph.Seats[0].SeatId, graph.Seats[1].SeatId],
            PaymentMethod = PaymentMethods.Cash
        });
        Assert.Equal(HttpStatusCode.Created, pos1.StatusCode);

        // 2. Staff 2 sells 3 seats via POS (270,000 VND) -> MUST BE EXCLUDED for Staff 1
        using var staff2Client = _fx.CreateAuthenticatedClient(staff2Acc, graph.Cinema.CinemaId);
        var pos2 = await staff2Client.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = graph.Showtime.ShowtimeId,
            SeatIds = [graph.Seats[2].SeatId, graph.Seats[3].SeatId, graph.Seats[4].SeatId],
            PaymentMethod = PaymentMethods.Cash
        });
        Assert.Equal(HttpStatusCode.Created, pos2.StatusCode);

        // 3. Customer buys 1 seat online (90,000 VND, ProcessedByUserId = null) -> MUST BE EXCLUDED for Staff 1
        using var custClient = _fx.CreateAuthenticatedClient(custAcc);
        var holdReq = new HttpRequestMessage(HttpMethod.Post, $"/api/customers/{cust.CustomerId}/bookings")
        {
            Content = JsonContent.Create(new CreatePaymentAttemptRequest
            {
                ShowtimeId = graph.Showtime.ShowtimeId,
                SeatIds = [graph.Seats[7].SeatId]
            })
        };
        holdReq.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
        var holdRes = await custClient.SendAsync(holdReq);
        Assert.Equal(HttpStatusCode.Created, holdRes.StatusCode);
        var onlineBookingId = System.Text.Json.JsonDocument.Parse(await holdRes.Content.ReadAsStringAsync())
            .RootElement.GetProperty("data").GetProperty("bookingId").GetInt32();
        var onlinePayRes = await custClient.PostAsJsonAsync($"/api/customers/{cust.CustomerId}/bookings/{onlineBookingId}/pay", new PayBookingRequest
        {
            PaymentMethod = "VNPay",
            Result = "Success"
        });
        Assert.Equal(HttpStatusCode.OK, onlinePayRes.StatusCode);

        // 4. Cancelled booking attributed to Staff 1 -> MUST BE EXCLUDED
        await _fx.ExecuteDbAsync(async db =>
        {
            var cancelledBooking = new Booking
            {
                CreatedByUserId = staff1Acc.UserId,
                CreatedDate = AppClock.UtcNow,
                SubTotal = 90_000m,
                DiscountAmount = 0m,
                TotalAmount = 90_000m,
                Status = BookingStatus.Cancelled
            };
            cancelledBooking.Tickets.Add(new Ticket
            {
                Price = 90_000m,
                Status = TicketStatus.Cancelled,
                ShowtimeSeatId = graph.ShowtimeSeats[6].ShowtimeSeatId
            });
            cancelledBooking.Payments.Add(new Payment
            {
                TransactionNo = "POS-CANCELLED-TEST",
                Amount = 90_000m,
                PaymentMethod = PaymentMethods.Cash,
                PaymentStatus = PaymentStatusValues.Refunded,
                PaymentDate = AppClock.UtcNow,
                ProcessedByUserId = staff1Acc.UserId
            });
            db.Bookings.Add(cancelledBooking);
            await db.SaveChangesAsync();
        });

        // Act: Staff 1 calls global quarterly -> 403 Forbidden
        var globalRes = await staff1Client.GetAsync($"/api/statistics/quarterly?year={currentYear}");
        Assert.Equal(HttpStatusCode.Forbidden, globalRes.StatusCode);

        // Act: Staff 1 calls own staff-quarterly -> 200 OK with strictly 180,000 VND & 2 tickets
        var staffRes = await staff1Client.GetAsync($"/api/statistics/staff-quarterly?year={currentYear}");
        Assert.Equal(HttpStatusCode.OK, staffRes.StatusCode);

        var stats = await staffRes.Content.ReadFromJsonAsync<StaffQuarterlyStatsDto>();
        Assert.NotNull(stats);
        Assert.Equal(staff1Acc.UserId, stats!.StaffUserId);
        Assert.Equal(180_000m, stats.GrandTotal.Total);
        Assert.Equal(2, stats.GrandTotal.TotalTickets);
        var movieRow = Assert.Single(stats.Rows);
        Assert.Equal("Phim Doanh Thu", movieRow.Name);
        Assert.Equal(180_000m, movieRow.Total);
        Assert.Equal(2, movieRow.TotalTickets);
    }

    [Fact]
    public async Task Quarterly_ManagerScopedToOwnCinema_WhileAdminSeesAllCinemas()
    {
        await _fx.ResetDatabaseAsync();
        var currentYear = AppClock.LocalToday.Year;

        var (g1, g2, s1Acc, s2Acc, mgr1Acc, adminAcc) = await _fx.ExecuteDbAsync(async db =>
        {
            var graph1 = await TestDataBuilder.SeedShowtimeAsync(db, cinemaName: "Rạp A", movieTitle: "Phim A", seatCount: 4, basePrice: 100_000m);
            var graph2 = await TestDataBuilder.SeedShowtimeAsync(db, cinemaName: "Rạp B", movieTitle: "Phim B", seatCount: 4, basePrice: 150_000m);
            var (st1, _) = await TestDataBuilder.SeedStaffAsync(db, "s-a@test.local", graph1.Cinema.CinemaId);
            var (st2, _) = await TestDataBuilder.SeedStaffAsync(db, "s-b@test.local", graph2.Cinema.CinemaId);
            var (m1, _) = await TestDataBuilder.SeedManagerAsync(db, "mgr-a@test.local", graph1.Cinema.CinemaId);
            var adm = await TestDataBuilder.SeedAdminAsync(db, "admin@test.local");
            return (graph1, graph2, st1, st2, m1, adm);
        });

        // Staff A sells 1 seat at Rạp A (100,000)
        using var s1Client = _fx.CreateAuthenticatedClient(s1Acc, g1.Cinema.CinemaId);
        Assert.Equal(HttpStatusCode.Created, (await s1Client.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = g1.Showtime.ShowtimeId,
            SeatIds = [g1.Seats[0].SeatId],
            PaymentMethod = PaymentMethods.Cash
        })).StatusCode);

        // Staff B sells 2 seats at Rạp B (300,000)
        using var s2Client = _fx.CreateAuthenticatedClient(s2Acc, g2.Cinema.CinemaId);
        Assert.Equal(HttpStatusCode.Created, (await s2Client.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = g2.Showtime.ShowtimeId,
            SeatIds = [g2.Seats[0].SeatId, g2.Seats[1].SeatId],
            PaymentMethod = PaymentMethods.Cash
        })).StatusCode);

        // Manager of Rạp A tries to query Rạp B -> must still only receive Rạp A (100,000)
        using var mgrClient = _fx.CreateAuthenticatedClient(mgr1Acc, g1.Cinema.CinemaId);
        var mgrRes = await mgrClient.GetAsync($"/api/statistics/quarterly?year={currentYear}&groupBy=cinema&cinemaId={g2.Cinema.CinemaId}");
        Assert.Equal(HttpStatusCode.OK, mgrRes.StatusCode);
        var mgrStats = await mgrRes.Content.ReadFromJsonAsync<QuarterlyRevenueStatsDto>();
        Assert.NotNull(mgrStats);
        Assert.Equal(g1.Cinema.CinemaId, mgrStats!.CinemaId);
        Assert.Equal(100_000m, mgrStats.GrandTotal.Total);
        Assert.Single(mgrStats.Rows);
        Assert.Equal("Rạp A", mgrStats.Rows[0].Name);

        // Admin queries all cinemas -> receives Rạp A (100,000) + Rạp B (300,000) = 400,000
        using var adminClient = _fx.CreateAuthenticatedClient(adminAcc);
        var adminRes = await adminClient.GetAsync($"/api/statistics/quarterly?year={currentYear}&groupBy=cinema");
        Assert.Equal(HttpStatusCode.OK, adminRes.StatusCode);
        var adminStats = await adminRes.Content.ReadFromJsonAsync<QuarterlyRevenueStatsDto>();
        Assert.NotNull(adminStats);
        Assert.Equal(400_000m, adminStats!.GrandTotal.Total);
        Assert.Equal(2, adminStats.Rows.Count);
    }

    [Fact]
    public async Task ExportExcel_AdminAndManager_ReturnsValidXlsxMatchingDashboardData_AndBlocksStaff()
    {
        await _fx.ResetDatabaseAsync();
        var today = AppClock.LocalToday;
        var from = today.AddDays(-1);
        var to = today;
        var fromStr = from.ToString("yyyy-MM-dd");
        var toStr = to.ToString("yyyy-MM-dd");

        var (g1, g2, s1Acc, s2Acc, mgr1Acc, adminAcc) = await _fx.ExecuteDbAsync(async db =>
        {
            var graph1 = await TestDataBuilder.SeedShowtimeAsync(db, cinemaName: "Rạp Excel A", movieTitle: "Phim A", seatCount: 4, basePrice: 100_000m);
            var graph2 = await TestDataBuilder.SeedShowtimeAsync(db, cinemaName: "Rạp Excel B", movieTitle: "Phim B", seatCount: 4, basePrice: 150_000m);
            var (st1, _) = await TestDataBuilder.SeedStaffAsync(db, "s-xl-a@test.local", graph1.Cinema.CinemaId);
            var (st2, _) = await TestDataBuilder.SeedStaffAsync(db, "s-xl-b@test.local", graph2.Cinema.CinemaId);
            var (m1, _) = await TestDataBuilder.SeedManagerAsync(db, "mgr-xl-a@test.local", graph1.Cinema.CinemaId);
            var adm = await TestDataBuilder.SeedAdminAsync(db, "admin-xl@test.local");
            return (graph1, graph2, st1, st2, m1, adm);
        });

        // Staff A sells 1 seat at Rạp Excel A (100,000)
        using var s1Client = _fx.CreateAuthenticatedClient(s1Acc, g1.Cinema.CinemaId);
        Assert.Equal(HttpStatusCode.Created, (await s1Client.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = g1.Showtime.ShowtimeId,
            SeatIds = [g1.Seats[0].SeatId],
            PaymentMethod = PaymentMethods.Cash
        })).StatusCode);

        // Staff B sells 2 seats at Rạp Excel B (300,000)
        using var s2Client = _fx.CreateAuthenticatedClient(s2Acc, g2.Cinema.CinemaId);
        Assert.Equal(HttpStatusCode.Created, (await s2Client.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = g2.Showtime.ShowtimeId,
            SeatIds = [g2.Seats[0].SeatId, g2.Seats[1].SeatId],
            PaymentMethod = PaymentMethods.Cash
        })).StatusCode);

        // 1. Staff cannot export Excel -> 403 Forbidden
        var staffRes = await s1Client.GetAsync($"/api/statistics/export-excel?from={fromStr}&to={toStr}");
        Assert.Equal(HttpStatusCode.Forbidden, staffRes.StatusCode);

        // 2. Manager of Rạp Excel A requesting Rạp Excel B is still scoped strictly to Rạp Excel A
        using var mgrClient = _fx.CreateAuthenticatedClient(mgr1Acc, g1.Cinema.CinemaId);
        var mgrRes = await mgrClient.GetAsync($"/api/statistics/export-excel?from={fromStr}&to={toStr}&cinemaId={g2.Cinema.CinemaId}");
        Assert.Equal(HttpStatusCode.OK, mgrRes.StatusCode);
        Assert.Equal("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", mgrRes.Content.Headers.ContentType?.MediaType);
        var mgrBytes = await mgrRes.Content.ReadAsByteArrayAsync();
        using (var mgrWb = new XLWorkbook(new MemoryStream(mgrBytes)))
        {
            var ws = mgrWb.Worksheet(1);
            Assert.Equal("Phạm vi rạp: Rạp Excel A", ws.Cell("A2").GetString());
            // Row 6 = yesterday (0, 0), Row 7 = today (1, 100,000), Row 8 = Tổng cộng (1, 100,000)
            Assert.Equal(0, ws.Cell(6, 2).GetValue<int>());
            Assert.Equal(0m, ws.Cell(6, 3).GetValue<decimal>());
            Assert.Equal(1, ws.Cell(7, 2).GetValue<int>());
            Assert.Equal(100_000m, ws.Cell(7, 3).GetValue<decimal>());
            Assert.Equal("Tổng cộng", ws.Cell(8, 1).GetString());
            Assert.Equal(1, ws.Cell(8, 2).GetValue<int>());
            Assert.Equal(100_000m, ws.Cell(8, 3).GetValue<decimal>());
        }

        // 3. Admin exporting all cinemas gets exact parity with Dashboard revenue + tickets-sold APIs
        using var adminClient = _fx.CreateAuthenticatedClient(adminAcc);
        var revStats = await adminClient.GetFromJsonAsync<RevenueStatsDto>($"/api/statistics/revenue?from={fromStr}&to={toStr}");
        var ticketStats = await adminClient.GetFromJsonAsync<TicketStatsDto>($"/api/statistics/tickets-sold?from={fromStr}&to={toStr}");
        var adminRes = await adminClient.GetAsync($"/api/statistics/export-excel?from={fromStr}&to={toStr}");

        Assert.Equal(HttpStatusCode.OK, adminRes.StatusCode);
        Assert.Equal($"Revenue_Trend_{from:dd_MM_yyyy}_den_{to:dd_MM_yyyy}.xlsx", adminRes.Content.Headers.ContentDisposition?.FileNameStar ?? adminRes.Content.Headers.ContentDisposition?.FileName?.Trim('"'));

        var adminBytes = await adminRes.Content.ReadAsByteArrayAsync();
        using (var adminWb = new XLWorkbook(new MemoryStream(adminBytes)))
        {
            var ws = adminWb.Worksheet(1);
            Assert.Equal("Phạm vi rạp: Tất cả rạp", ws.Cell("A2").GetString());
            Assert.Equal(ticketStats!.TotalTickets, ws.Cell(8, 2).GetValue<int>());
            Assert.Equal(revStats!.TotalRevenue, ws.Cell(8, 3).GetValue<decimal>());
            Assert.Equal(3, ws.Cell(8, 2).GetValue<int>());
            Assert.Equal(400_000m, ws.Cell(8, 3).GetValue<decimal>());
        }
    }
}
