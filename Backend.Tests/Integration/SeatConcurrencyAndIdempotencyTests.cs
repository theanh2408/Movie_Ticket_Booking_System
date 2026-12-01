using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Backend.Constants;
using Backend.DTOs;
using Microsoft.EntityFrameworkCore;

namespace Backend.Tests.Integration;

[Collection(IntegrationCollection.Name)]
public class SeatConcurrencyAndIdempotencyTests
{
    private readonly IntegrationTestFixture _fx;

    public SeatConcurrencyAndIdempotencyTests(IntegrationTestFixture fx) => _fx = fx;

    private static async Task<JsonElement> ReadJsonAsync(HttpResponseMessage response)
    {
        var raw = await response.Content.ReadAsStringAsync();
        return JsonDocument.Parse(raw).RootElement;
    }

    private static HttpRequestMessage BuildCreateBookingRequest(
        int customerId,
        int showtimeId,
        List<int> seatIds,
        string? idempotencyKey = null)
    {
        var req = new HttpRequestMessage(HttpMethod.Post, $"/api/customers/{customerId}/bookings")
        {
            Content = JsonContent.Create(new CreatePaymentAttemptRequest
            {
                ShowtimeId = showtimeId,
                SeatIds = seatIds
            })
        };
        if (!string.IsNullOrWhiteSpace(idempotencyKey))
            req.Headers.Add("Idempotency-Key", idempotencyKey);
        return req;
    }

    // ==================== 2.1 Seat Selection & Concurrency ====================

    [Fact]
    public async Task CreateBooking_SingleCustomerValidSeats_HoldsSeatsAndCreatesPendingBooking()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc, cust) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6);
            var (a, c) = await TestDataBuilder.SeedCustomerAsync(db, "c1@test.local");
            return (g, a, c);
        });

        using var client = _fx.CreateAuthenticatedClient(acc);
        var seatIds = new List<int> { graph.Seats[0].SeatId, graph.Seats[1].SeatId };

        var res = await client.SendAsync(BuildCreateBookingRequest(cust.CustomerId, graph.Showtime.ShowtimeId, seatIds, Guid.NewGuid().ToString()));

        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var body = await ReadJsonAsync(res);
        Assert.True(body.GetProperty("success").GetBoolean());
        var bookingId = body.GetProperty("data").GetProperty("bookingId").GetInt32();

        await _fx.ExecuteDbAsync(async db =>
        {
            var booking = await db.Bookings.Include(b => b.Tickets).Include(b => b.Payments).Include(b => b.Invoice).Include(b => b.BookingQRs)
                .SingleAsync(b => b.BookingId == bookingId);
            Assert.Equal(BookingStatus.Pending, booking.Status);
            Assert.Equal(2, booking.Tickets.Count);
            Assert.Empty(booking.Payments);
            Assert.Null(booking.Invoice);
            Assert.Empty(booking.BookingQRs);

            var heldCount = await db.ShowtimeSeats.CountAsync(s =>
                s.ShowtimeId == graph.Showtime.ShowtimeId && seatIds.Contains(s.SeatId!.Value) && s.Status == ShowtimeSeatStatus.Held);
            Assert.Equal(2, heldCount);
        });
    }

    [Fact]
    public async Task CreateBooking_TwoConcurrentCustomersSameSeat_OnlyOneSucceedsAndNoDuplicateRecords()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc1, cust1, acc2, cust2) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6);
            var (a1, c1) = await TestDataBuilder.SeedCustomerAsync(db, "race1@test.local");
            var (a2, c2) = await TestDataBuilder.SeedCustomerAsync(db, "race2@test.local");
            return (g, a1, c1, a2, c2);
        });

        using var client1 = _fx.CreateAuthenticatedClient(acc1);
        using var client2 = _fx.CreateAuthenticatedClient(acc2);
        var contestedSeats = new List<int> { graph.Seats[0].SeatId };

        // True concurrent race via Task.WhenAll
        var t1 = client1.SendAsync(BuildCreateBookingRequest(cust1.CustomerId, graph.Showtime.ShowtimeId, contestedSeats, Guid.NewGuid().ToString()));
        var t2 = client2.SendAsync(BuildCreateBookingRequest(cust2.CustomerId, graph.Showtime.ShowtimeId, contestedSeats, Guid.NewGuid().ToString()));
        var responses = await Task.WhenAll(t1, t2);

        var createdCount = responses.Count(r => r.StatusCode == HttpStatusCode.Created);
        var nonCreatedCount = responses.Count(r => r.StatusCode != HttpStatusCode.Created);

        Assert.Equal(1, createdCount);
        Assert.Equal(1, nonCreatedCount);

        // Verify DB integrity: strictly 1 Booking, 1 active Ticket, seat is Held
        await _fx.ExecuteDbAsync(async db =>
        {
            Assert.Equal(1, await db.Bookings.CountAsync());
            Assert.Equal(1, await db.Tickets.CountAsync());
            var ss = await db.ShowtimeSeats.SingleAsync(s => s.ShowtimeId == graph.Showtime.ShowtimeId && s.SeatId == contestedSeats[0]);
            Assert.Equal(ShowtimeSeatStatus.Held, ss.Status);
        });
    }

    [Fact]
    public async Task CreateBooking_SeatAlreadyHeldByAnotherCustomer_Returns409Conflict()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc1, cust1, acc2, cust2) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6);
            var (a1, c1) = await TestDataBuilder.SeedCustomerAsync(db, "holder@test.local");
            var (a2, c2) = await TestDataBuilder.SeedCustomerAsync(db, "other@test.local");
            return (g, a1, c1, a2, c2);
        });

        using var client1 = _fx.CreateAuthenticatedClient(acc1);
        using var client2 = _fx.CreateAuthenticatedClient(acc2);
        var seatIds = new List<int> { graph.Seats[0].SeatId };

        var res1 = await client1.SendAsync(BuildCreateBookingRequest(cust1.CustomerId, graph.Showtime.ShowtimeId, seatIds, Guid.NewGuid().ToString()));
        Assert.Equal(HttpStatusCode.Created, res1.StatusCode);

        var res2 = await client2.SendAsync(BuildCreateBookingRequest(cust2.CustomerId, graph.Showtime.ShowtimeId, seatIds, Guid.NewGuid().ToString()));
        Assert.Equal(HttpStatusCode.Conflict, res2.StatusCode);

        var body2 = await ReadJsonAsync(res2);
        Assert.False(body2.GetProperty("success").GetBoolean());
        Assert.Contains(seatIds[0], body2.GetProperty("data").GetProperty("conflictedSeatIds").EnumerateArray().Select(x => x.GetInt32()));
    }

    [Fact]
    public async Task CreateBooking_WhenPreviousHoldExpired_ReleasesAndAllowsNewCustomerToHold()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc1, cust1, acc2, cust2) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6);
            var (a1, c1) = await TestDataBuilder.SeedCustomerAsync(db, "exp1@test.local");
            var (a2, c2) = await TestDataBuilder.SeedCustomerAsync(db, "exp2@test.local");
            return (g, a1, c1, a2, c2);
        });

        using var client1 = _fx.CreateAuthenticatedClient(acc1);
        using var client2 = _fx.CreateAuthenticatedClient(acc2);
        var seatIds = new List<int> { graph.Seats[0].SeatId };

        var res1 = await client1.SendAsync(BuildCreateBookingRequest(cust1.CustomerId, graph.Showtime.ShowtimeId, seatIds, Guid.NewGuid().ToString()));
        Assert.Equal(HttpStatusCode.Created, res1.StatusCode);
        var oldBookingId = (await ReadJsonAsync(res1)).GetProperty("data").GetProperty("bookingId").GetInt32();

        // Force expiration in DB
        await _fx.ExecuteDbAsync(async db =>
        {
            var b = await db.Bookings.SingleAsync(x => x.BookingId == oldBookingId);
            b.ExpiredAt = DateTime.UtcNow.AddMinutes(-1);
            await db.SaveChangesAsync();
        });

        // Customer 2 now holds the same seat
        var res2 = await client2.SendAsync(BuildCreateBookingRequest(cust2.CustomerId, graph.Showtime.ShowtimeId, seatIds, Guid.NewGuid().ToString()));
        Assert.Equal(HttpStatusCode.Created, res2.StatusCode);
        var newBookingId = (await ReadJsonAsync(res2)).GetProperty("data").GetProperty("bookingId").GetInt32();

        await _fx.ExecuteDbAsync(async db =>
        {
            var oldBooking = await db.Bookings.Include(b => b.Tickets).SingleAsync(b => b.BookingId == oldBookingId);
            Assert.Equal(BookingStatus.Expired, oldBooking.Status);
            Assert.All(oldBooking.Tickets, t => Assert.Equal(TicketStatus.Expired, t.Status));

            var newBooking = await db.Bookings.Include(b => b.Tickets).SingleAsync(b => b.BookingId == newBookingId);
            Assert.Equal(BookingStatus.Pending, newBooking.Status);
            Assert.Single(newBooking.Tickets);
        });
    }

    [Fact]
    public async Task CreateBooking_OrphanSeatWaivedWhenAvailableSeatsAtMostThreshold()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc, cust) = await _fx.ExecuteDbAsync(async db =>
        {
            // Seed 6 seats, mark 4 as Booked so only 2 Available remain (<= OrphanRuleWaiveWhenAvailableSeatsAtMost = 2)
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6);
            for (var i = 2; i < 6; i++)
                g.ShowtimeSeats[i].Status = ShowtimeSeatStatus.Booked;
            await db.SaveChangesAsync();

            var (a, c) = await TestDataBuilder.SeedCustomerAsync(db, "waive@test.local");
            return (g, a, c);
        });

        using var client = _fx.CreateAuthenticatedClient(acc);
        // Selecting seat A2 leaves only A1 (would normally be orphan), but total available == 2 -> waived
        var res = await client.SendAsync(BuildCreateBookingRequest(
            cust.CustomerId, graph.Showtime.ShowtimeId, [graph.Seats[1].SeatId], Guid.NewGuid().ToString()));

        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
    }

    // ==================== 2.2 Booking Idempotency ====================

    [Fact]
    public async Task CreateBooking_SameIdempotencyKeySequential_ReturnsSameBookingWithoutDuplicates()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc, cust) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6);
            var (a, c) = await TestDataBuilder.SeedCustomerAsync(db, "idem1@test.local");
            return (g, a, c);
        });

        using var client = _fx.CreateAuthenticatedClient(acc);
        var key = Guid.NewGuid().ToString();
        var seats = new List<int> { graph.Seats[0].SeatId, graph.Seats[1].SeatId };

        var res1 = await client.SendAsync(BuildCreateBookingRequest(cust.CustomerId, graph.Showtime.ShowtimeId, seats, key));
        var res2 = await client.SendAsync(BuildCreateBookingRequest(cust.CustomerId, graph.Showtime.ShowtimeId, seats, key));

        Assert.Equal(HttpStatusCode.Created, res1.StatusCode);
        Assert.Equal(HttpStatusCode.Created, res2.StatusCode);

        var id1 = (await ReadJsonAsync(res1)).GetProperty("data").GetProperty("bookingId").GetInt32();
        var id2 = (await ReadJsonAsync(res2)).GetProperty("data").GetProperty("bookingId").GetInt32();
        Assert.Equal(id1, id2);

        await _fx.ExecuteDbAsync(async db =>
        {
            Assert.Equal(1, await db.Bookings.CountAsync());
            Assert.Equal(2, await db.Tickets.CountAsync());
            Assert.Equal(0, await db.Payments.CountAsync());
            Assert.Equal(0, await db.Invoices.CountAsync());
        });
    }

    [Fact]
    public async Task CreateBooking_SameIdempotencyKeyConcurrent_NeverCreatesDuplicateBookingOrTickets()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc, cust) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6);
            var (a, c) = await TestDataBuilder.SeedCustomerAsync(db, "idem-race@test.local");
            return (g, a, c);
        });

        using var client = _fx.CreateAuthenticatedClient(acc);
        var key = Guid.NewGuid().ToString();
        var seats = new List<int> { graph.Seats[0].SeatId };

        var t1 = client.SendAsync(BuildCreateBookingRequest(cust.CustomerId, graph.Showtime.ShowtimeId, seats, key));
        var t2 = client.SendAsync(BuildCreateBookingRequest(cust.CustomerId, graph.Showtime.ShowtimeId, seats, key));
        var responses = await Task.WhenAll(t1, t2);

        Assert.Contains(responses, r => r.StatusCode == HttpStatusCode.Created);

        await _fx.ExecuteDbAsync(async db =>
        {
            Assert.Equal(1, await db.Bookings.CountAsync());
            Assert.Equal(1, await db.Tickets.CountAsync());
        });
    }

    [Fact]
    public async Task CreateBooking_SameKeyDifferentPayload_ReturnsOriginalCachedBooking_AndDifferentKeysCreateSeparateBookings()
    {
        await _fx.ResetDatabaseAsync();
        var (graph, acc, cust) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, seatCount: 6);
            var (a, c) = await TestDataBuilder.SeedCustomerAsync(db, "idem-diff@test.local");
            return (g, a, c);
        });

        using var client = _fx.CreateAuthenticatedClient(acc);
        var key1 = Guid.NewGuid().ToString();
        var key2 = Guid.NewGuid().ToString();

        var res1 = await client.SendAsync(BuildCreateBookingRequest(cust.CustomerId, graph.Showtime.ShowtimeId, [graph.Seats[0].SeatId], key1));
        Assert.Equal(HttpStatusCode.Created, res1.StatusCode);
        var bookingId1 = (await ReadJsonAsync(res1)).GetProperty("data").GetProperty("bookingId").GetInt32();

        // Same key, different seat payload -> current cache policy returns original booking
        var resSameKeyDiffSeat = await client.SendAsync(BuildCreateBookingRequest(cust.CustomerId, graph.Showtime.ShowtimeId, [graph.Seats[5].SeatId], key1));
        Assert.Equal(HttpStatusCode.Created, resSameKeyDiffSeat.StatusCode);
        var bookingIdSameKey = (await ReadJsonAsync(resSameKeyDiffSeat)).GetProperty("data").GetProperty("bookingId").GetInt32();
        Assert.Equal(bookingId1, bookingIdSameKey);

        // Different key on another seat -> creates independent second booking
        var resDiffKey = await client.SendAsync(BuildCreateBookingRequest(cust.CustomerId, graph.Showtime.ShowtimeId, [graph.Seats[5].SeatId], key2));
        Assert.Equal(HttpStatusCode.Created, resDiffKey.StatusCode);
        var bookingId2 = (await ReadJsonAsync(resDiffKey)).GetProperty("data").GetProperty("bookingId").GetInt32();
        Assert.NotEqual(bookingId1, bookingId2);

        await _fx.ExecuteDbAsync(async db =>
        {
            Assert.Equal(2, await db.Bookings.CountAsync());
        });
    }
}
