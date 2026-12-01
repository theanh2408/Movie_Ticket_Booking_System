using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Backend.Common;
using Backend.Constants;
using Backend.DTOs;
using Backend.Models;
using Backend.Services;
using Microsoft.EntityFrameworkCore;

namespace Backend.Tests.Integration;

[Collection(IntegrationCollection.Name)]
public class TicketExpirationAndCheckInTests
{
    private readonly IntegrationTestFixture _fx;

    public TicketExpirationAndCheckInTests(IntegrationTestFixture fx) => _fx = fx;

    private static async Task<JsonElement> ReadJsonAsync(HttpResponseMessage response)
    {
        var raw = await response.Content.ReadAsStringAsync();
        return JsonDocument.Parse(raw).RootElement;
    }

    private static (Booking Booking, List<Ticket> Tickets, BookingQR Qr, Invoice Invoice) SeedPaidBookingWithTickets(
        Backend.Data.ApplicationDbContext db,
        int customerId,
        List<ShowtimeSeat> seats,
        string qrToken,
        string ticketStatus = TicketStatus.Unused)
    {
        var booking = new Booking
        {
            CustomerId = customerId,
            Status = BookingStatus.Confirmed,
            CreatedDate = DateTime.UtcNow,
            SubTotal = seats.Sum(s => s.Price ?? 90_000m),
            DiscountAmount = 0m,
            TotalAmount = seats.Sum(s => s.Price ?? 90_000m)
        };
        db.Bookings.Add(booking);
        db.SaveChanges();

        var tickets = new List<Ticket>();
        foreach (var ss in seats)
        {
            ss.Status = ShowtimeSeatStatus.Booked;
            var t = new Ticket
            {
                BookingId = booking.BookingId,
                ShowtimeSeatId = ss.ShowtimeSeatId,
                Price = ss.Price ?? 90_000m,
                Status = ticketStatus,
                Barcode = $"BC-{Guid.NewGuid():N}"[..16]
            };
            tickets.Add(t);
            db.Tickets.Add(t);
        }
        db.SaveChanges();

        db.Payments.Add(new Payment
        {
            BookingId = booking.BookingId,
            Amount = booking.TotalAmount,
            PaymentMethod = "VNPay",
            PaymentStatus = PaymentStatusValues.Success,
            PaymentDate = DateTime.UtcNow
        });

        var invoice = new Invoice
        {
            BookingId = booking.BookingId,
            TotalPrice = booking.TotalAmount,
            Status = InvoiceStatus.Issued,
            CreateDate = DateTime.UtcNow
        };
        db.Invoices.Add(invoice);
        db.SaveChanges();

        foreach (var t in tickets)
        {
            db.InvoiceDetails.Add(new InvoiceDetail
            {
                InvoiceId = invoice.InvoiceId,
                TicketId = t.TicketId
            });
        }

        var qr = new BookingQR
        {
            BookingId = booking.BookingId,
            Token = qrToken,
            Status = ticketStatus == TicketStatus.Used ? QrStatus.Revoked : QrStatus.Active
        };
        db.BookingQRs.Add(qr);
        db.SaveChanges();

        return (booking, tickets, qr, invoice);
    }

    [Fact]
    public async Task ExpirePastUnusedTicketsAsync_ExpiresOnlyEligibleUnusedTickets_AndIsIdempotent()
    {
        await _fx.ResetDatabaseAsync();

        var (expiredShowtimeTicketIds, usedTicketId, cancelledTicketId, activeShowtimeTicketId, pendingTicketId) =
            await _fx.ExecuteDbAsync(async db =>
            {
                var g1 = await TestDataBuilder.SeedShowtimeAsync(db, "Cinema 1", "Movie 1", seatCount: 5);
                g1.Showtime.Date = new DateOnly(2026, 12, 1);
                g1.Showtime.StartHour = new TimeOnly(19, 0);

                var g2 = await TestDataBuilder.SeedShowtimeAsync(db, "Cinema 2", "Movie 2", seatCount: 2);
                g2.Showtime.Date = new DateOnly(2026, 12, 1);
                g2.Showtime.StartHour = new TimeOnly(19, 10);

                await db.SaveChangesAsync();

                var (_, cust) = await TestDataBuilder.SeedCustomerAsync(db, "exp-batch@test.local");

                // Booking 1: 2 Unused tickets in showtime 19:00 -> should expire at 19:15
                var (_, unusedTickets, _, _) = SeedPaidBookingWithTickets(
                    db, cust.CustomerId, new List<ShowtimeSeat> { g1.ShowtimeSeats[0], g1.ShowtimeSeats[1] }, "QR-BATCH-1");

                // Booking 2: 1 Used ticket in showtime 19:00 -> must stay Used
                var (_, usedTickets, _, _) = SeedPaidBookingWithTickets(
                    db, cust.CustomerId, new List<ShowtimeSeat> { g1.ShowtimeSeats[2] }, "QR-BATCH-2", TicketStatus.Used);

                // Booking 3: 1 Cancelled ticket in showtime 19:00 -> must stay Cancelled
                var (_, cancelledTickets, _, _) = SeedPaidBookingWithTickets(
                    db, cust.CustomerId, new List<ShowtimeSeat> { g1.ShowtimeSeats[3] }, "QR-BATCH-3", TicketStatus.Cancelled);

                // Booking 4: Pending booking in showtime 19:00 -> must NOT be touched by ExpirePastUnusedTicketsAsync
                var pendingBooking = new Booking
                {
                    CustomerId = cust.CustomerId,
                    Status = BookingStatus.Pending,
                    CreatedDate = DateTime.UtcNow,
                    ExpiredAt = DateTime.UtcNow.AddMinutes(10)
                };
                db.Bookings.Add(pendingBooking);
                await db.SaveChangesAsync();
                g1.ShowtimeSeats[4].Status = ShowtimeSeatStatus.Held;
                var pendingTicket = new Ticket
                {
                    BookingId = pendingBooking.BookingId,
                    ShowtimeSeatId = g1.ShowtimeSeats[4].ShowtimeSeatId,
                    Price = 90_000m,
                    Status = TicketStatus.Unused
                };
                db.Tickets.Add(pendingTicket);

                // Booking 5: 1 Unused ticket in showtime 19:10 -> at 19:15 only +5m passed, must stay Unused
                var (_, activeTickets, _, _) = SeedPaidBookingWithTickets(
                    db, cust.CustomerId, new List<ShowtimeSeat> { g2.ShowtimeSeats[0] }, "QR-BATCH-5");

                await db.SaveChangesAsync();

                return (
                    unusedTickets.Select(t => t.TicketId).ToList(),
                    usedTickets[0].TicketId,
                    cancelledTickets[0].TicketId,
                    activeTickets[0].TicketId,
                    pendingTicket.TicketId
                );
            });

        // First run at exactly 19:15:00
        var run1Count = await _fx.ExecuteDbAsync(db =>
            PaymentService.ExpirePastUnusedTicketsAsync(
                db,
                localNowOverride: new DateTime(2026, 12, 1, 19, 15, 0)));

        Assert.Equal(2, run1Count);

        // Second run at 19:20:00 (still before 19:10 + 15 = 19:25) -> idempotent (0 updates)
        var run2Count = await _fx.ExecuteDbAsync(db =>
            PaymentService.ExpirePastUnusedTicketsAsync(
                db,
                localNowOverride: new DateTime(2026, 12, 1, 19, 20, 0)));

        Assert.Equal(0, run2Count);

        await _fx.ExecuteDbAsync(async db =>
        {
            var expiredTickets = await db.Tickets
                .Where(t => expiredShowtimeTicketIds.Contains(t.TicketId))
                .ToListAsync();
            Assert.All(expiredTickets, t => Assert.Equal(TicketStatus.Expired, t.Status));

            var used = await db.Tickets.SingleAsync(t => t.TicketId == usedTicketId);
            Assert.Equal(TicketStatus.Used, used.Status);

            var cancelled = await db.Tickets.SingleAsync(t => t.TicketId == cancelledTicketId);
            Assert.Equal(TicketStatus.Cancelled, cancelled.Status);

            var active = await db.Tickets.SingleAsync(t => t.TicketId == activeShowtimeTicketId);
            Assert.Equal(TicketStatus.Unused, active.Status);

            var pending = await db.Tickets.SingleAsync(t => t.TicketId == pendingTicketId);
            Assert.Equal(TicketStatus.Unused, pending.Status);
        });
    }

    [Fact]
    public async Task TicketsAndCheckingApis_BlockExpiredAndOver15MinUnusedTickets_AllowReprintOfUsedTickets()
    {
        await _fx.ResetDatabaseAsync();

        var localNow = AppClock.LocalNow;
        var pastShowStart = localNow.AddMinutes(-20); // 20m ago -> past +15m cutoff

        var (staffAcc, staffCinemaId, unusedPastQr, usedPastQr, validQr) = await _fx.ExecuteDbAsync(async db =>
        {
            var gPast = await TestDataBuilder.SeedShowtimeAsync(db, "Cinema Past", "Movie Past", seatCount: 4);
            gPast.Showtime.Date = DateOnly.FromDateTime(pastShowStart);
            gPast.Showtime.StartHour = TimeOnly.FromDateTime(pastShowStart);

            var gValid = await TestDataBuilder.SeedShowtimeAsync(db, "Cinema Valid", "Movie Valid", seatCount: 2);
            var validStart = localNow.AddMinutes(-5); // 5m ago -> inside [start - 30m, start + 15m)
            gValid.Showtime.Date = DateOnly.FromDateTime(validStart);
            gValid.Showtime.StartHour = TimeOnly.FromDateTime(validStart);
            gValid.Showtime.Room!.CinemaId = gPast.Cinema.CinemaId;

            await db.SaveChangesAsync();

            var (staff, _) = await TestDataBuilder.SeedStaffAsync(db, "staff-exp@test.local", gPast.Cinema.CinemaId);
            var (_, cust) = await TestDataBuilder.SeedCustomerAsync(db, "cust-exp@test.local");

            SeedPaidBookingWithTickets(db, cust.CustomerId, new List<ShowtimeSeat> { gPast.ShowtimeSeats[0] }, "QR-PAST-UNUSED", TicketStatus.Unused);
            SeedPaidBookingWithTickets(db, cust.CustomerId, new List<ShowtimeSeat> { gPast.ShowtimeSeats[1] }, "QR-PAST-USED", TicketStatus.Used);
            SeedPaidBookingWithTickets(db, cust.CustomerId, new List<ShowtimeSeat> { gValid.ShowtimeSeats[0] }, "QR-VALID-NOW", TicketStatus.Unused);

            return (staff, gPast.Cinema.CinemaId, "QR-PAST-UNUSED", "QR-PAST-USED", "QR-VALID-NOW");
        });

        using var staffClient = _fx.CreateAuthenticatedClient(staffAcc, staffCinemaId);

        // 1. /api/tickets/verify & /api/tickets/use reject Unused ticket past +15m
        var verifyPast = await staffClient.PostAsJsonAsync("/api/tickets/verify", new TokenDto { Token = unusedPastQr });
        Assert.Equal(HttpStatusCode.OK, verifyPast.StatusCode);
        var verifyJson = await ReadJsonAsync(verifyPast);
        Assert.False(verifyJson.GetProperty("isValid").GetBoolean());

        var usePast = await staffClient.PostAsJsonAsync("/api/tickets/use", new TokenDto { Token = unusedPastQr });
        Assert.Equal(HttpStatusCode.Conflict, usePast.StatusCode);

        // 2. /api/ticket-checking/qr/{token} & /print reject Unused ticket past +15m
        var scanPast = await staffClient.GetAsync($"/api/ticket-checking/qr/{unusedPastQr}");
        Assert.Equal(HttpStatusCode.Conflict, scanPast.StatusCode);

        var printPast = await staffClient.PostAsync($"/api/ticket-checking/qr/{unusedPastQr}/print", null);
        Assert.Equal(HttpStatusCode.Conflict, printPast.StatusCode);

        // 3. Re-printing an already-Used ticket after showtime start + 15m MUST still succeed
        var reprintUsed = await staffClient.PostAsync($"/api/ticket-checking/qr/{usedPastQr}/print", null);
        Assert.Equal(HttpStatusCode.OK, reprintUsed.StatusCode);

        // 4. Valid ticket within [start - 30m, start + 15m) succeeds
        var useValid = await staffClient.PostAsJsonAsync("/api/tickets/use", new TokenDto { Token = validQr });
        Assert.Equal(HttpStatusCode.OK, useValid.StatusCode);
        var useValidJson = await ReadJsonAsync(useValid);
        Assert.True(useValidJson.GetProperty("isValid").GetBoolean());
    }

    [Fact]
    public async Task CustomerBookingAndInvoiceApis_ReflectExpiredStatusAfter15Min_AndBlockCancel()
    {
        await _fx.ResetDatabaseAsync();

        var pastShowStart = AppClock.LocalNow.AddMinutes(-20);

        var (custAcc, cust, bookingId, invoiceId) = await _fx.ExecuteDbAsync(async db =>
        {
            var g = await TestDataBuilder.SeedShowtimeAsync(db, "Cinema Cust", "Movie Cust", seatCount: 2);
            g.Showtime.Date = DateOnly.FromDateTime(pastShowStart);
            g.Showtime.StartHour = TimeOnly.FromDateTime(pastShowStart);
            await db.SaveChangesAsync();

            var (acc, c) = await TestDataBuilder.SeedCustomerAsync(db, "cust-view@test.local");
            var (b, _, _, inv) = SeedPaidBookingWithTickets(
                db, c.CustomerId, new List<ShowtimeSeat> { g.ShowtimeSeats[0] }, "QR-CUST-EXP", TicketStatus.Unused);

            return (acc, c, b.BookingId, inv.InvoiceId);
        });

        using var custClient = _fx.CreateAuthenticatedClient(custAcc);

        // 1. Invoice detail (read-only) reflects Expired ticket status, hides qrToken, sets canCancel = false
        var invRes = await custClient.GetAsync($"/api/customers/{cust.CustomerId}/invoices/{invoiceId}");
        Assert.Equal(HttpStatusCode.OK, invRes.StatusCode);
        var invData = (await ReadJsonAsync(invRes)).GetProperty("data");
        Assert.False(invData.GetProperty("canCancel").GetBoolean());
        Assert.Equal(JsonValueKind.Null, invData.GetProperty("qrToken").ValueKind);
        Assert.Equal(TicketStatus.Expired, invData.GetProperty("seats")[0].GetProperty("ticketStatus").GetString());

        // 2. Booking history triggers lazy expiration and returns Expired ticket status
        var histRes = await custClient.GetAsync($"/api/customers/{cust.CustomerId}/bookings/history");
        Assert.Equal(HttpStatusCode.OK, histRes.StatusCode);
        var histData = (await ReadJsonAsync(histRes)).GetProperty("data");
        Assert.Equal(TicketStatus.Expired, histData[0].GetProperty("tickets")[0].GetProperty("status").GetString());

        // 3. Cancel booking is rejected with 409 Conflict
        var cancelRes = await custClient.PostAsync($"/api/customers/{cust.CustomerId}/bookings/{bookingId}/cancel", null);
        Assert.Equal(HttpStatusCode.Conflict, cancelRes.StatusCode);
    }
}
