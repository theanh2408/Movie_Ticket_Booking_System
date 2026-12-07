using Backend.Constants;
using Backend.Data;
using Backend.Models;

namespace Backend.Tests.Integration;

public sealed record SeededShowtimeGraph(
    Cinema Cinema,
    Room Room,
    Movie Movie,
    Showtime Showtime,
    List<Seat> Seats,
    List<ShowtimeSeat> ShowtimeSeats);

public static class TestDataBuilder
{
    public static async Task<SeededShowtimeGraph> SeedShowtimeAsync(
        ApplicationDbContext db,
        string cinemaName = "Vibe Cinema Test",
        string movieTitle = "Test Movie",
        int seatCount = 6,
        decimal basePrice = 90_000m,
        int showDateOffsetDays = 2)
    {
        var cinema = new Cinema
        {
            CinemaName = cinemaName,
            Address = "123 Test Street",
            Status = CinemaStatus.Opened
        };
        db.Cinemas.Add(cinema);

        var movie = new Movie
        {
            Title = movieTitle,
            Description = "Integration test movie",
            Duration = 120,
            AgeRating = "P",
            ReleaseDate = DateOnly.FromDateTime(DateTime.Today.AddDays(-5)),
            Status = MovieStatus.NowShowing
        };
        db.Movies.Add(movie);
        await db.SaveChangesAsync();

        var room = new Room
        {
            RoomName = "Phòng 1",
            Status = RoomStatus.Active,
            CinemaId = cinema.CinemaId
        };
        db.Rooms.Add(room);
        await db.SaveChangesAsync();

        var seats = new List<Seat>(seatCount);
        for (var col = 1; col <= seatCount; col++)
        {
            seats.Add(new Seat
            {
                Row = "A",
                Column = col.ToString(),
                RoomId = room.RoomId
            });
        }
        db.Seats.AddRange(seats);
        await db.SaveChangesAsync();

        var showtime = new Showtime
        {
            MovieId = movie.MovieId,
            RoomId = room.RoomId,
            Date = DateOnly.FromDateTime(DateTime.Today.AddDays(showDateOffsetDays)),
            StartHour = new TimeOnly(19, 30),
            BasePrice = basePrice,
            Status = ShowtimeStatus.Active
        };
        db.Showtimes.Add(showtime);
        await db.SaveChangesAsync();

        var showtimeSeats = seats.Select(s => new ShowtimeSeat
        {
            ShowtimeId = showtime.ShowtimeId,
            SeatId = s.SeatId,
            Price = basePrice,
            Status = ShowtimeSeatStatus.Available
        }).ToList();
        db.ShowtimeSeats.AddRange(showtimeSeats);
        await db.SaveChangesAsync();

        return new SeededShowtimeGraph(cinema, room, movie, showtime, seats, showtimeSeats);
    }

    public static async Task<(Account Account, Customer Customer)> SeedCustomerAsync(
        ApplicationDbContext db,
        string email,
        string fullName = "Test Customer")
    {
        var account = new Account
        {
            FullName = fullName,
            Email = email,
            Phone = $"09{Random.Shared.Next(10000000, 99999999)}",
            PasswordHash = "hashed",
            Role = AppRoles.Customer,
            Status = AccountStatus.Active
        };
        var customer = new Customer();
        account.Customer = customer;
        db.Accounts.Add(account);
        await db.SaveChangesAsync();
        return (account, customer);
    }

    public static async Task<(Account Account, Staff Staff)> SeedStaffAsync(
        ApplicationDbContext db,
        string email,
        int cinemaId,
        string fullName = "Test Staff")
    {
        var account = new Account
        {
            FullName = fullName,
            Email = email,
            Phone = $"08{Random.Shared.Next(10000000, 99999999)}",
            PasswordHash = "hashed",
            Role = AppRoles.Staff,
            Status = AccountStatus.Active
        };
        var staff = new Staff { Account = account, CinemaId = cinemaId };
        account.Staff = staff;
        db.Accounts.Add(account);
        await db.SaveChangesAsync();
        return (account, staff);
    }

    public static async Task<(Account Account, Manager Manager)> SeedManagerAsync(
        ApplicationDbContext db,
        string email,
        int cinemaId,
        string fullName = "Test Manager")
    {
        var account = new Account
        {
            FullName = fullName,
            Email = email,
            Phone = $"07{Random.Shared.Next(10000000, 99999999)}",
            PasswordHash = "hashed",
            Role = AppRoles.Manager,
            Status = AccountStatus.Active
        };
        var manager = new Manager { Account = account, CinemaId = cinemaId };
        account.Manager = manager;
        db.Accounts.Add(account);
        await db.SaveChangesAsync();
        return (account, manager);
    }

    public static async Task<Account> SeedAdminAsync(
        ApplicationDbContext db,
        string email,
        string fullName = "Test Admin")
    {
        var account = new Account
        {
            FullName = fullName,
            Email = email,
            Phone = $"03{Random.Shared.Next(10000000, 99999999)}",
            PasswordHash = "hashed",
            Role = AppRoles.Admin,
            Status = AccountStatus.Active
        };
        db.Accounts.Add(account);
        await db.SaveChangesAsync();
        return account;
    }

    public static async Task<(Promotion Promotion, PromotionRule Rule, Voucher Voucher)> SeedVoucherAsync(
        ApplicationDbContext db,
        string code,
        string discountType = DiscountTypes.Percent,
        decimal discountValue = 20m,
        decimal? maxDiscount = 50_000m,
        int maxUses = 10,
        bool isStackable = false,
        int? maxUsesPerCustomer = null,
        DateTime? expiresAt = null)
    {
        var today = DateOnly.FromDateTime(DateTime.Today);
        var promo = new Promotion
        {
            Name = $"Promo {code}",
            StartDate = today.AddDays(-1),
            EndDate = today.AddDays(30),
            IsActive = true,
            IsStackable = isStackable
        };
        var rule = new PromotionRule
        {
            Promotion = promo,
            DiscountType = discountType,
            DiscountValue = discountValue,
            MaxDiscount = maxDiscount
        };
        var voucher = new Voucher
        {
            Code = code.ToUpperInvariant(),
            Promotion = promo,
            MaxUses = maxUses,
            MaxUsesPerCustomer = maxUsesPerCustomer,
            UsedCount = 0,
            ExpiresAt = expiresAt ?? DateTime.UtcNow.AddDays(30),
            IsActive = true
        };
        promo.Rules.Add(rule);
        promo.Vouchers.Add(voucher);

        db.Promotions.Add(promo);
        await db.SaveChangesAsync();
        return (promo, rule, voucher);
    }
}
