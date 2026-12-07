using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Backend.Constants;
using Backend.DTOs;
using Microsoft.EntityFrameworkCore;

namespace Backend.Tests.Integration;

[Collection(IntegrationCollection.Name)]
public class PaymentTransactionAndPosTests
{
    private readonly IntegrationTestFixture _fx;

    public PaymentTransactionAndPosTests(IntegrationTestFixture fx) => _fx = fx;

    private static async Task<JsonElement> ReadJsonAsync(HttpResponseMessage response)
    {
        var raw = await response.Content.ReadAsStringAsync();
        return JsonDocument.Parse(raw).RootElement;
    }

    private async Task<int> HoldSeatsAsync(HttpClient client, int customerId, int showtimeId, List<int> seatIds)
    {
        var req = new HttpRequestMessage(HttpMethod.Post, $"/api/customers/{customerId}/bookings")
        {
            Content = JsonContent.Create(new CreatePaymentAttemptRequest
            {
                ShowtimeId = showtimeId,
                SeatIds = seatIds
            })
        };
        req.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
        var res = await client.SendAsync(req);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var body = await ReadJsonAsync(res);
        return body.GetProperty("data").GetProperty("bookingId").GetInt32();
    }

    // ==================== 2.3 Payment & Database Transaction ====================

    [Fact]
    public async Task PayBooking_SuccessWithVoucher_CommitsAllEntitiesAtomically()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc, cust, voucher) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6, basePrice: 90_000m);
            var (a, c) = await TestDataBuilder.SeedCustomerAsync(db, "pay-ok@test.local");
            var (_, _, v) = await TestDataBuilder.SeedVoucherAsync(db, "SAVE20", DiscountTypes.Percent, 20m, 50_000m, maxUses: 5);
            return (g, a, c, v);
        });

        using var client = _fx.CreateAuthenticatedClient(acc);
        var seatIds = new List<int> { graph.Seats[0].SeatId, graph.Seats[1].SeatId };
        var bookingId = await HoldSeatsAsync(client, cust.CustomerId, graph.Showtime.ShowtimeId, seatIds);

        var payRes = await client.PostAsJsonAsync($"/api/customers/{cust.CustomerId}/bookings/{bookingId}/pay", new PayBookingRequest
        {
            PaymentMethod = "VNPay",
            PromoCode = voucher.Code,
            Result = "Success"
        });

        Assert.Equal(HttpStatusCode.OK, payRes.StatusCode);

        await _fx.ExecuteDbAsync(async db =>
        {
            var booking = await db.Bookings
                .Include(b => b.Tickets)
                .Include(b => b.Payments)
                .Include(b => b.Invoice).ThenInclude(i => i!.InvoiceDetails)
                .Include(b => b.BookingQRs)
                .Include(b => b.VoucherUsages)
                .SingleAsync(b => b.BookingId == bookingId);

            Assert.Equal(BookingStatus.Confirmed, booking.Status);
            Assert.Equal(180_000m, booking.SubTotal);
            Assert.Equal(36_000m, booking.DiscountAmount);
            Assert.Equal(144_000m, booking.TotalAmount);

            var payment = Assert.Single(booking.Payments);
            Assert.Equal(PaymentStatusValues.Success, payment.PaymentStatus);
            Assert.Equal(144_000m, payment.Amount);
            Assert.Null(payment.ProcessedByUserId); // Online self-checkout has no staff processor

            Assert.NotNull(booking.Invoice);
            Assert.Equal(InvoiceStatus.Issued, booking.Invoice!.Status);
            Assert.Equal(144_000m, booking.Invoice.TotalPrice);
            Assert.Equal(2, booking.Invoice.InvoiceDetails.Count);

            var qr = Assert.Single(booking.BookingQRs);
            Assert.Equal(QrStatus.Active, qr.Status);
            Assert.False(string.IsNullOrWhiteSpace(qr.Token));

            var usage = Assert.Single(booking.VoucherUsages);
            Assert.Equal(36_000m, usage.DiscountAmount);

            var reloadedVoucher = await db.Vouchers.SingleAsync(v => v.VoucherId == voucher.VoucherId);
            Assert.Equal(1, reloadedVoucher.UsedCount);

            var bookedSeats = await db.ShowtimeSeats.CountAsync(s =>
                s.ShowtimeId == graph.Showtime.ShowtimeId && seatIds.Contains(s.SeatId!.Value) && s.Status == ShowtimeSeatStatus.Booked);
            Assert.Equal(2, bookedSeats);
        });
    }

    [Fact]
    public async Task PayBooking_SimulatedFailure_CancelsBookingReleasesSeatsAndCreatesNoInvoiceQrOrVoucherUsage()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc, cust, voucher) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6, basePrice: 90_000m);
            var (a, c) = await TestDataBuilder.SeedCustomerAsync(db, "pay-fail@test.local");
            var (_, _, v) = await TestDataBuilder.SeedVoucherAsync(db, "FAIL20", DiscountTypes.Percent, 20m, 50_000m, maxUses: 5);
            return (g, a, c, v);
        });

        using var client = _fx.CreateAuthenticatedClient(acc);
        var seatIds = new List<int> { graph.Seats[0].SeatId, graph.Seats[1].SeatId };
        var bookingId = await HoldSeatsAsync(client, cust.CustomerId, graph.Showtime.ShowtimeId, seatIds);

        var payRes = await client.PostAsJsonAsync($"/api/customers/{cust.CustomerId}/bookings/{bookingId}/pay", new PayBookingRequest
        {
            PaymentMethod = "VNPay",
            PromoCode = voucher.Code,
            Result = "Failed"
        });

        Assert.Equal(HttpStatusCode.Conflict, payRes.StatusCode);

        await _fx.ExecuteDbAsync(async db =>
        {
            var booking = await db.Bookings
                .Include(b => b.Payments)
                .Include(b => b.Invoice)
                .Include(b => b.BookingQRs)
                .Include(b => b.VoucherUsages)
                .SingleAsync(b => b.BookingId == bookingId);

            Assert.Equal(BookingStatus.Cancelled, booking.Status);
            var payment = Assert.Single(booking.Payments);
            Assert.Equal(PaymentStatusValues.Failed, payment.PaymentStatus);
            Assert.Null(booking.Invoice);
            Assert.Empty(booking.BookingQRs);
            Assert.Empty(booking.VoucherUsages);

            var reloadedVoucher = await db.Vouchers.SingleAsync(v => v.VoucherId == voucher.VoucherId);
            Assert.Equal(0, reloadedVoucher.UsedCount);

            var releasedSeats = await db.ShowtimeSeats.CountAsync(s =>
                s.ShowtimeId == graph.Showtime.ShowtimeId && seatIds.Contains(s.SeatId!.Value) && s.Status == ShowtimeSeatStatus.Available);
            Assert.Equal(2, releasedSeats);
        });
    }

    [Fact]
    public async Task PayBooking_ConcurrentDuplicatePayRequests_NeverCreatesDuplicatePaymentInvoiceOrVoucherUsage()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc, cust, voucher) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6, basePrice: 90_000m);
            var (a, c) = await TestDataBuilder.SeedCustomerAsync(db, "pay-race@test.local");
            var (_, _, v) = await TestDataBuilder.SeedVoucherAsync(db, "RACE20", DiscountTypes.Percent, 20m, 50_000m, maxUses: 5);
            return (g, a, c, v);
        });

        using var client = _fx.CreateAuthenticatedClient(acc);
        var bookingId = await HoldSeatsAsync(client, cust.CustomerId, graph.Showtime.ShowtimeId, [graph.Seats[0].SeatId]);

        var payload = new PayBookingRequest { PaymentMethod = "VNPay", PromoCode = voucher.Code, Result = "Success" };
        var t1 = client.PostAsJsonAsync($"/api/customers/{cust.CustomerId}/bookings/{bookingId}/pay", payload);
        var t2 = client.PostAsJsonAsync($"/api/customers/{cust.CustomerId}/bookings/{bookingId}/pay", payload);
        var responses = await Task.WhenAll(t1, t2);

        Assert.Contains(responses, r => r.StatusCode == HttpStatusCode.OK);

        await _fx.ExecuteDbAsync(async db =>
        {
            Assert.Equal(1, await db.Payments.CountAsync(p => p.BookingId == bookingId && p.PaymentStatus == PaymentStatusValues.Success));
            Assert.Equal(1, await db.Invoices.CountAsync(i => i.BookingId == bookingId));
            Assert.Equal(1, await db.BookingQRs.CountAsync(q => q.BookingId == bookingId));
            Assert.Equal(1, await db.VoucherUsages.CountAsync(u => u.BookingId == bookingId));
            var reloadedVoucher = await db.Vouchers.SingleAsync(v => v.VoucherId == voucher.VoucherId);
            Assert.Equal(1, reloadedVoucher.UsedCount);
        });
    }

    [Fact]
    public async Task PayBooking_ExhaustedVoucherMidFlow_RollsBackCleanlyKeepingPendingHoldIntact()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc, cust, voucher) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6, basePrice: 90_000m);
            var (a, c) = await TestDataBuilder.SeedCustomerAsync(db, "pay-rb@test.local");
            var (_, _, v) = await TestDataBuilder.SeedVoucherAsync(db, "LIMIT1", DiscountTypes.Fixed, 20_000m, null, maxUses: 1);
            v.UsedCount = 1; // Already exhausted
            await db.SaveChangesAsync();
            return (g, a, c, v);
        });

        using var client = _fx.CreateAuthenticatedClient(acc);
        var seatIds = new List<int> { graph.Seats[0].SeatId };
        var bookingId = await HoldSeatsAsync(client, cust.CustomerId, graph.Showtime.ShowtimeId, seatIds);

        var payRes = await client.PostAsJsonAsync($"/api/customers/{cust.CustomerId}/bookings/{bookingId}/pay", new PayBookingRequest
        {
            PaymentMethod = "VNPay",
            PromoCode = voucher.Code,
            Result = "Success"
        });

        Assert.Equal(HttpStatusCode.Conflict, payRes.StatusCode);

        await _fx.ExecuteDbAsync(async db =>
        {
            var booking = await db.Bookings.SingleAsync(b => b.BookingId == bookingId);
            Assert.Equal(BookingStatus.Pending, booking.Status);
            Assert.Equal(0, await db.Payments.CountAsync(p => p.BookingId == bookingId));
            Assert.Equal(0, await db.Invoices.CountAsync(i => i.BookingId == bookingId));
            Assert.Equal(0, await db.BookingQRs.CountAsync(q => q.BookingId == bookingId));
            var ss = await db.ShowtimeSeats.SingleAsync(s => s.ShowtimeId == graph.Showtime.ShowtimeId && s.SeatId == seatIds[0]);
            Assert.Equal(ShowtimeSeatStatus.Held, ss.Status);
        });
    }

    // ==================== 2.4 Counter POS ====================

    [Fact]
    public async Task CounterBooking_StaffCreatesValidOrder_RecordsCreatedByAndProcessedByUserIds()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, staffAcc) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, cinemaName: "Rạp Bình Tân", movieTitle: "Phim POS", seatCount: 6, basePrice: 95_000m);
            var (sa, _) = await TestDataBuilder.SeedStaffAsync(db, "staff1@test.local", g.Cinema.CinemaId);
            return (g, sa);
        });

        using var staffClient = _fx.CreateAuthenticatedClient(staffAcc, graph.Cinema.CinemaId);
        var res = await staffClient.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = graph.Showtime.ShowtimeId,
            SeatIds = [graph.Seats[0].SeatId, graph.Seats[1].SeatId],
            PaymentMethod = PaymentMethods.Cash
        });

        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var dto = await res.Content.ReadFromJsonAsync<CounterBookingResultDto>();
        Assert.NotNull(dto);
        Assert.True(dto!.Booking.BookingId > 0);
        Assert.True(dto.InvoiceId > 0);
        Assert.False(string.IsNullOrWhiteSpace(dto.QrToken));

        await _fx.ExecuteDbAsync(async db =>
        {
            var booking = await db.Bookings
                .Include(b => b.Payments)
                .Include(b => b.Tickets)
                .Include(b => b.Invoice)
                .SingleAsync(b => b.BookingId == dto.Booking.BookingId);

            Assert.Equal(BookingStatus.Confirmed, booking.Status);
            Assert.Equal(staffAcc.UserId, booking.CreatedByUserId);
            Assert.Equal(190_000m, booking.TotalAmount);
            Assert.Equal(2, booking.Tickets.Count);

            var payment = Assert.Single(booking.Payments);
            Assert.Equal(PaymentStatusValues.Success, payment.PaymentStatus);
            Assert.Equal(staffAcc.UserId, payment.ProcessedByUserId);
            Assert.NotNull(booking.Invoice);
        });
    }

    [Fact]
    public async Task CounterBooking_StaffSellingForDifferentCinema_Returns403Forbidden()
    {
        await _fx.ResetDatabaseAsync();
        var (graph2, staff1Acc, cinema1Id) = await _fx.ExecuteDbAsync(async db =>
        {
            var g1 = await TestDataBuilder.SeedShowtimeAsync(db, cinemaName: "Rạp 1", movieTitle: "Phim 1", seatCount: 4);
            var g2 = await TestDataBuilder.SeedShowtimeAsync(db, cinemaName: "Rạp 2", movieTitle: "Phim 2", seatCount: 4);
            var (sa1, _) = await TestDataBuilder.SeedStaffAsync(db, "staff-c1@test.local", g1.Cinema.CinemaId);
            return (g2, sa1, g1.Cinema.CinemaId);
        });

        using var staff1Client = _fx.CreateAuthenticatedClient(staff1Acc, cinema1Id);
        var res = await staff1Client.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = graph2.Showtime.ShowtimeId,
            SeatIds = [graph2.Seats[0].SeatId],
            PaymentMethod = PaymentMethods.Cash
        });

        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);

        await _fx.ExecuteDbAsync(async db =>
        {
            Assert.Equal(0, await db.Bookings.CountAsync());
        });
    }

    [Fact]
    public async Task CounterBooking_TwoStaffConcurrentlyBookSameSeat_OnlyOneSucceeds()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, staff1Acc, staff2Acc) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6, basePrice: 90_000m);
            var (s1, _) = await TestDataBuilder.SeedStaffAsync(db, "pos1@test.local", g.Cinema.CinemaId);
            var (s2, _) = await TestDataBuilder.SeedStaffAsync(db, "pos2@test.local", g.Cinema.CinemaId);
            return (g, s1, s2);
        });

        using var client1 = _fx.CreateAuthenticatedClient(staff1Acc, graph.Cinema.CinemaId);
        using var client2 = _fx.CreateAuthenticatedClient(staff2Acc, graph.Cinema.CinemaId);

        var dto = new CounterBookingDto
        {
            ShowtimeId = graph.Showtime.ShowtimeId,
            SeatIds = [graph.Seats[0].SeatId],
            PaymentMethod = PaymentMethods.Cash
        };

        var responses = await Task.WhenAll(
            client1.PostAsJsonAsync("/api/counter-bookings", dto),
            client2.PostAsJsonAsync("/api/counter-bookings", dto));

        Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.Created));
        Assert.Equal(1, responses.Count(r => r.StatusCode != HttpStatusCode.Created));

        await _fx.ExecuteDbAsync(async db =>
        {
            Assert.Equal(1, await db.Bookings.CountAsync());
            Assert.Equal(1, await db.Payments.CountAsync());
            Assert.Equal(1, await db.Invoices.CountAsync());
            Assert.Equal(1, await db.Tickets.CountAsync());
        });
    }

    [Fact]
    public async Task CounterBooking_InvalidPromoCode_RollsBackAndLeavesSeatAvailable()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, staffAcc) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 4, basePrice: 90_000m);
            var (sa, _) = await TestDataBuilder.SeedStaffAsync(db, "pos-err@test.local", g.Cinema.CinemaId);
            return (g, sa);
        });

        using var staffClient = _fx.CreateAuthenticatedClient(staffAcc, graph.Cinema.CinemaId);
        var res = await staffClient.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = graph.Showtime.ShowtimeId,
            SeatIds = [graph.Seats[0].SeatId],
            PromotionCode = "NON_EXISTENT_CODE",
            PaymentMethod = PaymentMethods.Cash
        });

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);

        await _fx.ExecuteDbAsync(async db =>
        {
            Assert.Equal(0, await db.Bookings.CountAsync());
            Assert.Equal(0, await db.Payments.CountAsync());
            var ss = await db.ShowtimeSeats.SingleAsync(s => s.ShowtimeId == graph.Showtime.ShowtimeId && s.SeatId == graph.Seats[0].SeatId);
            Assert.Equal(ShowtimeSeatStatus.Available, ss.Status);
        });
    }

    // ==================== W8: Release Seat Hold, Concurrent Voucher Redeem & POS Voucher ====================

    [Fact]
    public async Task ReleaseBooking_ReleasesHeldSeatsAndIsIdempotentOnRepeatCall()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc, cust) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6, basePrice: 90_000m);
            var (a, c) = await TestDataBuilder.SeedCustomerAsync(db, "release-test@test.local");
            return (g, a, c);
        });

        using var client = _fx.CreateAuthenticatedClient(acc);
        var seatIds = new List<int> { graph.Seats[0].SeatId, graph.Seats[1].SeatId };
        var bookingId = await HoldSeatsAsync(client, cust.CustomerId, graph.Showtime.ShowtimeId, seatIds);

        var rel1 = await client.PostAsync($"/api/customers/{cust.CustomerId}/bookings/{bookingId}/release", null);
        Assert.Equal(HttpStatusCode.OK, rel1.StatusCode);
        var body1 = await ReadJsonAsync(rel1);
        Assert.True(body1.GetProperty("data").GetProperty("released").GetBoolean());

        // Repeat release is idempotent (200 OK, released = false)
        var rel2 = await client.PostAsync($"/api/customers/{cust.CustomerId}/bookings/{bookingId}/release", null);
        Assert.Equal(HttpStatusCode.OK, rel2.StatusCode);
        var body2 = await ReadJsonAsync(rel2);
        Assert.False(body2.GetProperty("data").GetProperty("released").GetBoolean());

        await _fx.ExecuteDbAsync(async db =>
        {
            var booking = await db.Bookings.Include(b => b.Tickets).SingleAsync(b => b.BookingId == bookingId);
            Assert.Equal(BookingStatus.Cancelled, booking.Status);
            Assert.Empty(booking.Tickets);
            var availableCount = await db.ShowtimeSeats.CountAsync(s =>
                s.ShowtimeId == graph.Showtime.ShowtimeId && seatIds.Contains(s.SeatId!.Value) && s.Status == ShowtimeSeatStatus.Available);
            Assert.Equal(2, availableCount);
        });
    }

    [Fact]
    public async Task PayBooking_TwoCustomersConcurrentlyRedeemLastVoucher_OnlyOneSucceedsAndUsedCountStaysAtMax()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc1, cust1, acc2, cust2, voucher) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6, basePrice: 90_000m);
            var (a1, c1) = await TestDataBuilder.SeedCustomerAsync(db, "vrace1@test.local");
            var (a2, c2) = await TestDataBuilder.SeedCustomerAsync(db, "vrace2@test.local");
            var (_, _, v) = await TestDataBuilder.SeedVoucherAsync(db, "ONLYONE", DiscountTypes.Fixed, 20_000m, null, maxUses: 1);
            return (g, a1, c1, a2, c2, v);
        });

        using var client1 = _fx.CreateAuthenticatedClient(acc1);
        using var client2 = _fx.CreateAuthenticatedClient(acc2);

        // Two distinct seats so they only race on the single-use voucher
        var b1 = await HoldSeatsAsync(client1, cust1.CustomerId, graph.Showtime.ShowtimeId, [graph.Seats[0].SeatId]);
        var b2 = await HoldSeatsAsync(client2, cust2.CustomerId, graph.Showtime.ShowtimeId, [graph.Seats[5].SeatId]);

        var payReq = new PayBookingRequest { PaymentMethod = "VNPay", PromoCode = voucher.Code, Result = "Success" };
        var responses = await Task.WhenAll(
            client1.PostAsJsonAsync($"/api/customers/{cust1.CustomerId}/bookings/{b1}/pay", payReq),
            client2.PostAsJsonAsync($"/api/customers/{cust2.CustomerId}/bookings/{b2}/pay", payReq));

        Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.OK));
        Assert.Equal(1, responses.Count(r => r.StatusCode != HttpStatusCode.OK));

        await _fx.ExecuteDbAsync(async db =>
        {
            var v = await db.Vouchers.SingleAsync(x => x.VoucherId == voucher.VoucherId);
            Assert.Equal(1, v.UsedCount);
            Assert.Equal(1, await db.VoucherUsages.CountAsync(u => u.VoucherId == voucher.VoucherId));
            Assert.Equal(1, await db.Bookings.CountAsync(b => b.Status == BookingStatus.Confirmed));
            Assert.Equal(1, await db.Bookings.CountAsync(b => b.Status == BookingStatus.Pending));
        });
    }

    [Fact]
    public async Task CounterBooking_WithValidVoucher_RedeemsAtomicallyViaInjectedPromotionService()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, staffAcc, voucher) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6, basePrice: 90_000m);
            var (sa, _) = await TestDataBuilder.SeedStaffAsync(db, "pos-voucher@test.local", g.Cinema.CinemaId);
            var (_, _, v) = await TestDataBuilder.SeedVoucherAsync(db, "POS20", DiscountTypes.Percent, 20m, 50_000m, maxUses: 5);
            return (g, sa, v);
        });

        using var staffClient = _fx.CreateAuthenticatedClient(staffAcc, graph.Cinema.CinemaId);
        var res = await staffClient.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = graph.Showtime.ShowtimeId,
            SeatIds = [graph.Seats[0].SeatId, graph.Seats[1].SeatId],
            PromotionCode = voucher.Code,
            PaymentMethod = PaymentMethods.Cash
        });

        Assert.Equal(HttpStatusCode.Created, res.StatusCode);

        await _fx.ExecuteDbAsync(async db =>
        {
            var booking = await db.Bookings.Include(b => b.VoucherUsages).SingleAsync();
            Assert.Equal(180_000m, booking.SubTotal);
            Assert.Equal(36_000m, booking.DiscountAmount);
            Assert.Equal(144_000m, booking.TotalAmount);
            Assert.Single(booking.VoucherUsages);
            var v = await db.Vouchers.SingleAsync(x => x.VoucherId == voucher.VoucherId);
            Assert.Equal(1, v.UsedCount);
        });
    }

    // ==================== Multi-Voucher Synchronization (POS <-> Online) ====================

    [Fact]
    public async Task CounterBooking_WithTwoStackableVouchers_MatchesOnlineDiscountAndRecordsAllVoucherUsages()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, staffAcc, custAcc, cust, v1, v2) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6, basePrice: 100_000m);
            var (sa, _) = await TestDataBuilder.SeedStaffAsync(db, "pos-stack2@test.local", g.Cinema.CinemaId);
            var (ca, c) = await TestDataBuilder.SeedCustomerAsync(db, "online-stack2@test.local");
            var (_, _, voucher1) = await TestDataBuilder.SeedVoucherAsync(db, "STACK10P", DiscountTypes.Percent, 10m, 50_000m, maxUses: 10, isStackable: true);
            var (_, _, voucher2) = await TestDataBuilder.SeedVoucherAsync(db, "STACK15K", DiscountTypes.Fixed, 15_000m, null, maxUses: 10, isStackable: true);
            return (g, sa, ca, c, voucher1, voucher2);
        });

        // 1. Validate via /api/promotions/validate (used by POS preview)
        using var staffClient = _fx.CreateAuthenticatedClient(staffAcc, graph.Cinema.CinemaId);
        var valRes = await staffClient.PostAsJsonAsync("/api/promotions/validate", new ApplyPromotionDto
        {
            Codes = [v1.Code, v2.Code],
            OrderAmount = 200_000m,
            TicketCount = 2,
            ShowtimeId = graph.Showtime.ShowtimeId
        });
        Assert.Equal(HttpStatusCode.OK, valRes.StatusCode);
        var valBody = await ReadJsonAsync(valRes);
        Assert.Equal(35_000m, valBody.GetProperty("discountAmount").GetDecimal());
        Assert.Equal(165_000m, valBody.GetProperty("finalAmount").GetDecimal());
        Assert.Equal(2, valBody.GetProperty("appliedVouchers").GetArrayLength());

        // 2. Compare with Online /promotion/preview on identical 2-seat order (200,000 VND)
        using var custClient = _fx.CreateAuthenticatedClient(custAcc);
        var onlineBookingId = await HoldSeatsAsync(custClient, cust.CustomerId, graph.Showtime.ShowtimeId, [graph.Seats[4].SeatId, graph.Seats[5].SeatId]);
        var previewRes = await custClient.PostAsJsonAsync($"/api/customers/{cust.CustomerId}/bookings/{onlineBookingId}/promotion/preview", new
        {
            codes = new[] { v1.Code, v2.Code }
        });
        Assert.Equal(HttpStatusCode.OK, previewRes.StatusCode);
        var previewData = (await ReadJsonAsync(previewRes)).GetProperty("data");
        Assert.Equal(35_000m, previewData.GetProperty("discountAmount").GetDecimal());
        Assert.Equal(165_000m, previewData.GetProperty("totalAmount").GetDecimal());

        // 3. Create POS order with the 2 stackable vouchers
        var posRes = await staffClient.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = graph.Showtime.ShowtimeId,
            SeatIds = [graph.Seats[0].SeatId, graph.Seats[1].SeatId],
            PromotionCodes = [v1.Code, v2.Code],
            PaymentMethod = PaymentMethods.Cash
        });
        Assert.Equal(HttpStatusCode.Created, posRes.StatusCode);

        await _fx.ExecuteDbAsync(async db =>
        {
            var posBooking = await db.Bookings
                .Include(b => b.VoucherUsages)
                .SingleAsync(b => b.Status == BookingStatus.Confirmed);

            Assert.Equal(200_000m, posBooking.SubTotal);
            Assert.Equal(35_000m, posBooking.DiscountAmount);
            Assert.Equal(165_000m, posBooking.TotalAmount);
            Assert.Equal(2, posBooking.VoucherUsages.Count);
            Assert.Equal(20_000m, posBooking.VoucherUsages.Single(u => u.VoucherId == v1.VoucherId).DiscountAmount);
            Assert.Equal(15_000m, posBooking.VoucherUsages.Single(u => u.VoucherId == v2.VoucherId).DiscountAmount);

            Assert.Equal(1, (await db.Vouchers.SingleAsync(x => x.VoucherId == v1.VoucherId)).UsedCount);
            Assert.Equal(1, (await db.Vouchers.SingleAsync(x => x.VoucherId == v2.VoucherId)).UsedCount);
        });
    }

    [Fact]
    public async Task CounterBooking_WithFiveStackableVouchers_Succeeds_AndSixVouchersIsRejected()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, staffAcc, codes) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6, basePrice: 100_000m);
            var (sa, _) = await TestDataBuilder.SeedStaffAsync(db, "pos-stack5@test.local", g.Cinema.CinemaId);
            var list = new List<string>();
            for (var i = 1; i <= 6; i++)
            {
                var (_, _, v) = await TestDataBuilder.SeedVoucherAsync(db, $"STK{i}", DiscountTypes.Fixed, 10_000m, null, maxUses: 10, isStackable: true);
                list.Add(v.Code);
            }
            return (g, sa, list);
        });

        using var staffClient = _fx.CreateAuthenticatedClient(staffAcc, graph.Cinema.CinemaId);

        // 6 vouchers -> rejected (400 BadRequest)
        var res6 = await staffClient.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = graph.Showtime.ShowtimeId,
            SeatIds = [graph.Seats[0].SeatId],
            PromotionCodes = codes,
            PaymentMethod = PaymentMethods.Cash
        });
        Assert.Equal(HttpStatusCode.BadRequest, res6.StatusCode);

        // 5 vouchers -> succeeds (5 * 10,000 = 50,000 discount)
        var res5 = await staffClient.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = graph.Showtime.ShowtimeId,
            SeatIds = [graph.Seats[0].SeatId],
            PromotionCodes = codes.Take(5).ToList(),
            PaymentMethod = PaymentMethods.Cash
        });
        Assert.Equal(HttpStatusCode.Created, res5.StatusCode);

        await _fx.ExecuteDbAsync(async db =>
        {
            var booking = await db.Bookings.Include(b => b.VoucherUsages).SingleAsync();
            Assert.Equal(100_000m, booking.SubTotal);
            Assert.Equal(50_000m, booking.DiscountAmount);
            Assert.Equal(50_000m, booking.TotalAmount);
            Assert.Equal(5, booking.VoucherUsages.Count);
        });
    }

    [Fact]
    public async Task CounterBooking_NonStackableOrExpiredVoucher_RejectsAndLeavesNoPartialUsage()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, staffAcc, stackable, nonStackable, expired) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6, basePrice: 100_000m);
            var (sa, _) = await TestDataBuilder.SeedStaffAsync(db, "pos-invalid@test.local", g.Cinema.CinemaId);
            var (_, _, s) = await TestDataBuilder.SeedVoucherAsync(db, "OKSTK", DiscountTypes.Fixed, 10_000m, null, maxUses: 5, isStackable: true);
            var (_, _, ns) = await TestDataBuilder.SeedVoucherAsync(db, "NOSTK", DiscountTypes.Fixed, 10_000m, null, maxUses: 5, isStackable: false);
            var (_, _, exp) = await TestDataBuilder.SeedVoucherAsync(db, "EXPSTK", DiscountTypes.Fixed, 10_000m, null, maxUses: 5, isStackable: true, expiresAt: DateTime.UtcNow.AddDays(-1));
            return (g, sa, s, ns, exp);
        });

        using var staffClient = _fx.CreateAuthenticatedClient(staffAcc, graph.Cinema.CinemaId);

        // Non-stackable combination -> 409 Conflict
        var nonStackRes = await staffClient.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = graph.Showtime.ShowtimeId,
            SeatIds = [graph.Seats[0].SeatId],
            PromotionCodes = [stackable.Code, nonStackable.Code],
            PaymentMethod = PaymentMethods.Cash
        });
        Assert.Equal(HttpStatusCode.Conflict, nonStackRes.StatusCode);

        // Expired voucher in list -> 400 BadRequest
        var expRes = await staffClient.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = graph.Showtime.ShowtimeId,
            SeatIds = [graph.Seats[0].SeatId],
            PromotionCodes = [stackable.Code, expired.Code],
            PaymentMethod = PaymentMethods.Cash
        });
        Assert.Equal(HttpStatusCode.BadRequest, expRes.StatusCode);

        await _fx.ExecuteDbAsync(async db =>
        {
            Assert.Empty(await db.Bookings.ToListAsync());
            Assert.Empty(await db.VoucherUsages.ToListAsync());
            Assert.Equal(0, (await db.Vouchers.SingleAsync(x => x.VoucherId == stackable.VoucherId)).UsedCount);
            Assert.Equal(0, (await db.Vouchers.SingleAsync(x => x.VoucherId == nonStackable.VoucherId)).UsedCount);
        });
    }

    [Fact]
    public async Task CounterBooking_TwoConcurrentOrdersUsingLastVoucherInStack_OnlyOneSucceedsAndFailedOrderRollsBackAllVouchers()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, staffAcc, sharedUnlimited, lastOne) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6, basePrice: 100_000m);
            var (sa, _) = await TestDataBuilder.SeedStaffAsync(db, "pos-race@test.local", g.Cinema.CinemaId);
            var (_, _, u) = await TestDataBuilder.SeedVoucherAsync(db, "POSUNLIM", DiscountTypes.Fixed, 10_000m, null, maxUses: 10, isStackable: true);
            var (_, _, l) = await TestDataBuilder.SeedVoucherAsync(db, "POSLAST1", DiscountTypes.Fixed, 20_000m, null, maxUses: 1, isStackable: true);
            return (g, sa, u, l);
        });

        using var staffClient1 = _fx.CreateAuthenticatedClient(staffAcc, graph.Cinema.CinemaId);
        using var staffClient2 = _fx.CreateAuthenticatedClient(staffAcc, graph.Cinema.CinemaId);

        var t1 = staffClient1.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = graph.Showtime.ShowtimeId,
            SeatIds = [graph.Seats[0].SeatId],
            PromotionCodes = [sharedUnlimited.Code, lastOne.Code],
            PaymentMethod = PaymentMethods.Cash
        });
        var t2 = staffClient2.PostAsJsonAsync("/api/counter-bookings", new CounterBookingDto
        {
            ShowtimeId = graph.Showtime.ShowtimeId,
            SeatIds = [graph.Seats[1].SeatId],
            PromotionCodes = [sharedUnlimited.Code, lastOne.Code],
            PaymentMethod = PaymentMethods.Cash
        });

        var responses = await Task.WhenAll(t1, t2);
        Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.Created));
        Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.Conflict));

        await _fx.ExecuteDbAsync(async db =>
        {
            Assert.Equal(1, await db.Bookings.CountAsync());
            Assert.Equal(1, (await db.Vouchers.SingleAsync(x => x.VoucherId == lastOne.VoucherId)).UsedCount);
            Assert.Equal(1, (await db.Vouchers.SingleAsync(x => x.VoucherId == sharedUnlimited.VoucherId)).UsedCount);
            Assert.Equal(2, await db.VoucherUsages.CountAsync());
        });
    }
}
