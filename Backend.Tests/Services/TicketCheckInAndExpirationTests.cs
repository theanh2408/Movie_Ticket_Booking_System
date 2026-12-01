using Backend.Common;
using Backend.Constants;
using Backend.DTOs;
using Backend.Models;
using Backend.Repositories;
using Backend.Services;
using Microsoft.Extensions.Logging.Abstractions;

namespace Backend.Tests.Services;

public class TicketCheckInAndExpirationTests
{
    private static Showtime CreateShowtime(DateOnly date, TimeOnly startHour, int duration = 120) => new()
    {
        ShowtimeId = 1,
        Date = date,
        StartHour = startHour,
        Status = ShowtimeStatus.Active,
        Movie = new Movie { MovieId = 1, Title = "Test Movie", Duration = duration },
        Room = new Room { RoomId = 1, RoomName = "Room 1", CinemaId = 1 }
    };

    private static Booking CreateConfirmedBooking(Showtime showtime, params string[] ticketStatuses)
    {
        var booking = new Booking
        {
            BookingId = 10,
            Status = BookingStatus.Confirmed,
            Tickets = new List<Ticket>()
        };

        for (var i = 0; i < ticketStatuses.Length; i++)
        {
            booking.Tickets.Add(new Ticket
            {
                TicketId = 100 + i,
                BookingId = booking.BookingId,
                Status = ticketStatuses[i],
                Barcode = $"BC-{100 + i}",
                ShowtimeSeat = new ShowtimeSeat
                {
                    ShowtimeSeatId = 200 + i,
                    ShowtimeId = showtime.ShowtimeId,
                    Showtime = showtime,
                    Seat = new Seat { SeatId = 300 + i, Row = "A", Column = (i + 1).ToString() }
                }
            });
        }

        return booking;
    }

    [Theory]
    [InlineData(18, 29, false, TicketCheckInPolicy.TooEarlyMessage)] // > 30m before start
    [InlineData(18, 30, true, null)]                                 // exactly 30m before start -> allowed
    [InlineData(19, 0, true, null)]                                  // exactly start -> allowed
    [InlineData(19, 10, true, null)]                                 // +10m -> allowed
    [InlineData(19, 14, true, null)]                                 // +14m -> allowed
    [InlineData(19, 15, false, TicketCheckInPolicy.ExpiredMessage)]  // exactly +15m -> rejected
    [InlineData(19, 20, false, TicketCheckInPolicy.ExpiredMessage)]  // +20m -> rejected
    public void ValidateCheckInWindow_EnforcesBoundaries(int hour, int minute, bool expectedAllowed, string? expectedError)
    {
        var date = new DateOnly(2026, 12, 1);
        var showtime = CreateShowtime(date, new TimeOnly(19, 0));
        var now = date.ToDateTime(new TimeOnly(hour, minute));

        var error = TicketCheckInPolicy.ValidateCheckInWindow(showtime, now);

        Assert.Equal(expectedAllowed, error == null);
        Assert.Equal(expectedError, error);
    }

    [Theory]
    [InlineData(18, 30, true)]  // allowed (30m before)
    [InlineData(19, 0, true)]   // allowed (start)
    [InlineData(19, 10, true)]  // allowed (+10m)
    [InlineData(19, 14, true)]  // allowed (+14m)
    [InlineData(19, 15, false)] // rejected (+15m)
    [InlineData(19, 20, false)] // rejected (+20m)
    public async Task TicketCheckService_UseAsync_Enforces15MinuteCutoffWithoutDbUpdate(
        int hour,
        int minute,
        bool expectedSuccess)
    {
        var date = new DateOnly(2026, 12, 1);
        var showtime = CreateShowtime(date, new TimeOnly(19, 0));
        var booking = CreateConfirmedBooking(showtime, TicketStatus.Unused);
        var qr = new BookingQR { QrId = 1, BookingId = booking.BookingId, Token = "QR-123", Status = QrStatus.Active };

        var repo = new FakeBookingRepository(qr, booking);
        var currentUser = new FakeCurrentUser();
        var now = date.ToDateTime(new TimeOnly(hour, minute));
        var service = new TicketCheckService(repo, currentUser, NullLogger<TicketCheckService>.Instance, () => now);

        if (expectedSuccess)
        {
            var result = await service.UseAsync("QR-123");
            Assert.True(result.IsValid);
            Assert.Equal(TicketStatus.Used, booking.Tickets.Single().Status);
            Assert.True(repo.Saved);
        }
        else
        {
            var ex = await Assert.ThrowsAsync<ConflictException>(() => service.UseAsync("QR-123"));
            Assert.Equal(TicketCheckInPolicy.ExpiredMessage, ex.Message);
            Assert.Equal(TicketStatus.Unused, booking.Tickets.Single().Status);
            Assert.False(repo.Saved);
        }
    }

    [Fact]
    public async Task TicketCheckService_VerifyAndUse_WhenTicketAlreadyExpired_Rejects()
    {
        var date = new DateOnly(2026, 12, 1);
        var showtime = CreateShowtime(date, new TimeOnly(19, 0));
        var booking = CreateConfirmedBooking(showtime, TicketStatus.Expired);
        var qr = new BookingQR { QrId = 1, BookingId = booking.BookingId, Token = "QR-EXP", Status = QrStatus.Active };

        var repo = new FakeBookingRepository(qr, booking);
        var service = new TicketCheckService(
            repo,
            new FakeCurrentUser(),
            NullLogger<TicketCheckService>.Instance,
            () => date.ToDateTime(new TimeOnly(19, 5)));

        var verify = await service.VerifyAsync("QR-EXP");
        Assert.False(verify.IsValid);
        Assert.Equal(TicketCheckInPolicy.ExpiredMessage, verify.Reason);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => service.UseAsync("QR-EXP"));
        Assert.Equal(TicketCheckInPolicy.ExpiredMessage, ex.Message);
    }

    private sealed class FakeCurrentUser : ICurrentUser
    {
        public int UserId => 1;
        public string Role => AppRoles.Staff;
        public int? CinemaId => 1;
        public bool IsAdmin => false;
        public bool IsManager => false;
        public bool IsStaff => true;
        public int? ScopeCinemaId() => 1;
        public void EnsureCinemaAccess(int? cinemaId) { }
    }

    private sealed class FakeBookingRepository : IBookingRepository
    {
        private readonly BookingQR _qr;
        private readonly Booking _booking;
        public bool Saved { get; private set; }

        public FakeBookingRepository(BookingQR qr, Booking booking)
        {
            _qr = qr;
            _booking = booking;
        }

        public Task<BookingQR?> GetQrByTokenAsync(string token, CancellationToken ct = default) =>
            Task.FromResult<BookingQR?>(token == _qr.Token ? _qr : null);

        public Task<Booking?> GetForCheckInAsync(int bookingId, CancellationToken ct = default) =>
            Task.FromResult<Booking?>(bookingId == _booking.BookingId ? _booking : null);

        public Task<int?> GetBookingIdByBarcodeAsync(string barcode, CancellationToken ct = default) =>
            Task.FromResult<int?>(null);

        public Task SaveAsync(CancellationToken ct = default)
        {
            Saved = true;
            return Task.CompletedTask;
        }

        public Task<(List<Booking> Items, int Total)> SearchAsync(BookingSearchCriteria criteria, PageQuery paging, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<Dictionary<int, BookingSummaryInfo>> GetSummariesAsync(IEnumerable<int> bookingIds, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<Booking?> GetDetailAsync(int id, int? cinemaId, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<bool> CustomerExistsAsync(int customerId, CancellationToken ct = default) => throw new NotImplementedException();
        public Task AddAsync(Booking booking, CancellationToken ct = default) => throw new NotImplementedException();
    }
}
