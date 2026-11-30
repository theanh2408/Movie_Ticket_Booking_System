using Backend.Constants;
using Backend.Data;
using Backend.Options;
using Backend.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Backend.Controllers;

[ApiController]
[Route("api/showtimes")]
public class CustomerShowtimesController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly BookingOptions _bookingOptions;

    public CustomerShowtimesController(
        ApplicationDbContext context,
        IOptions<BookingOptions> bookingOptions)
    {
        _context = context;
        _bookingOptions = bookingOptions.Value;
    }

    // GET: api/showtimes
    // GET: api/showtimes?movieId=1&cinemaId=1&date=2026-11-03
    [HttpGet]
    public async Task<IActionResult> GetShowtimes(
        [FromQuery] int? movieId,
        [FromQuery] int? cinemaId,
        [FromQuery] DateOnly? date,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10)
    {
        if (page < 1 || pageSize < 1 || pageSize > 100)
        {
            return BadRequest(new
            {
                success = false,
                data = (object?)null,
                message = "Tham số phân trang không hợp lệ."
            });
        }

        var (_, cutoffDate, cutoffTime) = VietnamTime.GetBookingCutoff(_bookingOptions.BookingCutoffMinutes);

        var query = _context.Showtimes
            .AsNoTracking()
            .Include(s => s.Movie)
            .Include(s => s.Room)
                .ThenInclude(r => r!.Cinema)
            .Where(s =>
                s.Movie != null &&
                (s.Movie.Status == MovieStatus.NowShowing || s.Movie.Status == "NOW_SHOWING") &&
                s.Room != null &&
                s.Room.Cinema != null &&
                s.Status == ShowtimeStatus.Active &&
                s.Room.Status == RoomStatus.Active &&
                (s.Room.Cinema.Status == CinemaStatus.Opened || s.Room.Cinema.Status == "ACTIVE") &&
                s.Date != null &&
                s.StartHour != null &&
                (s.Date > cutoffDate ||
                 (s.Date == cutoffDate && s.StartHour > cutoffTime)));

        if (movieId.HasValue)
        {
            query = query.Where(s => s.MovieId == movieId.Value);
        }

        if (cinemaId.HasValue)
        {
            query = query.Where(s =>
                s.Room!.CinemaId == cinemaId.Value);
        }

        if (date.HasValue)
        {
            query = query.Where(s => s.Date == date.Value);
        }

        var totalItems = await query.CountAsync();

        var rawItems = await query
            .OrderBy(s => s.Date)
            .ThenBy(s => s.StartHour)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var showtimeIds = rawItems.Select(s => s.ShowtimeId).ToList();
        var seatStatsByShowtime = new Dictionary<int, (int totalSeats, int availableSeats)>();

        if (showtimeIds.Count > 0)
        {
            var now = DateTime.UtcNow;
            var seatRows = await _context.ShowtimeSeats
                .AsNoTracking()
                .Where(ss =>
                    ss.ShowtimeId.HasValue &&
                    showtimeIds.Contains(ss.ShowtimeId.Value) &&
                    ss.Seat != null)
                .Select(ss => new
                {
                    ShowtimeId = ss.ShowtimeId!.Value,
                    IsAvailable =
                        ss.Status != ShowtimeSeatStatus.Booked &&
                        ss.Status != ShowtimeSeatStatus.Disabled &&
                        !_context.Tickets.Any(t =>
                            t.ShowtimeSeatId == ss.ShowtimeSeatId &&
                            t.Status != TicketStatus.Cancelled &&
                            t.Status != "CANCELLED" &&
                            t.Booking != null &&
                            (t.Booking.Status == BookingStatus.Confirmed || t.Booking.Status == "PAID")) &&
                        !_context.Tickets.Any(t =>
                            t.ShowtimeSeatId == ss.ShowtimeSeatId &&
                            (t.Status == TicketStatus.Unused || t.Status == "HELD") &&
                            t.Booking != null &&
                            (t.Booking.Status == BookingStatus.Pending || t.Booking.Status == "PENDING") &&
                            t.Booking.ExpiredAt > now)
                })
                .GroupBy(x => x.ShowtimeId)
                .Select(g => new
                {
                    ShowtimeId = g.Key,
                    TotalSeats = g.Count(),
                    AvailableSeats = g.Count(x => x.IsAvailable)
                })
                .ToListAsync();

            seatStatsByShowtime = seatRows.ToDictionary(
                x => x.ShowtimeId,
                x => (x.TotalSeats, x.AvailableSeats));
        }

        var items = rawItems.Select(s =>
        {
            var hasStats = seatStatsByShowtime.TryGetValue(s.ShowtimeId, out var stats);
            return new
            {
                showtimeId = s.ShowtimeId,
                movieId = s.MovieId,
                movieTitle = s.Movie!.Title,
                cinemaId = s.Room!.CinemaId,
                cinemaName = s.Room.Cinema!.CinemaName,
                roomId = s.RoomId,
                roomName = s.Room.RoomName,
                startTime = s.Date.HasValue && s.StartHour.HasValue
                    ? s.Date.Value.ToDateTime(s.StartHour.Value)
                    : (DateTime?)null,
                basePrice = s.BasePrice,
                status = ShowtimeStatus.Normalize(s.Status) ?? ShowtimeStatus.Active,
                availableSeats = hasStats ? stats.availableSeats : 0,
                totalSeats = hasStats ? stats.totalSeats : 0
            };
        }).ToList();

        return Ok(new
        {
            success = true,
            data = new
            {
                items,
                page,
                pageSize,
                totalItems,
                totalPages = (int)Math.Ceiling(
                    totalItems / (double)pageSize)
            },
            message = "Lấy danh sách suất chiếu thành công."
        });
    }

    // GET: api/showtimes/1
    [HttpGet("{showtimeId:int}")]
    public async Task<IActionResult> GetShowtimeById(int showtimeId)
    {
        var s = await _context.Showtimes
            .AsNoTracking()
            .Include(x => x.Movie)
            .Include(x => x.Room)
                .ThenInclude(r => r!.Cinema)
            .FirstOrDefaultAsync(x => x.ShowtimeId == showtimeId);

        if (s == null)
        {
            return NotFound(new
            {
                success = false,
                data = (object?)null,
                message = "Không tìm thấy suất chiếu."
            });
        }

        var showtime = new
        {
            showtimeId = s.ShowtimeId,
            movieId = s.MovieId,
            movieTitle = s.Movie?.Title,
            movieDuration = s.Movie?.Duration,
            cinemaId = s.Room?.CinemaId,
            cinemaName = s.Room?.Cinema?.CinemaName,
            roomId = s.RoomId,
            roomName = s.Room?.RoomName,
            startTime = s.Date.HasValue && s.StartHour.HasValue
                ? s.Date.Value.ToDateTime(s.StartHour.Value)
                : (DateTime?)null,
            basePrice = s.BasePrice,
            status = ShowtimeStatus.Normalize(s.Status) ?? s.Status
        };

        return Ok(new
        {
            success = true,
            data = showtime,
            message = "Lấy chi tiết suất chiếu thành công."
        });
    }

    // GET: api/showtimes/1/seats
    [HttpGet("{showtimeId:int}/seats")]
    public async Task<IActionResult> GetShowtimeSeats(int showtimeId, CancellationToken cancellationToken)
    {
        var exists = await _context.Showtimes
            .AnyAsync(s => s.ShowtimeId == showtimeId, cancellationToken);

        if (!exists)
        {
            return NotFound(new
            {
                success = false,
                data = (object?)null,
                message = "Không tìm thấy suất chiếu."
            });
        }

        var now = DateTime.UtcNow;
        await PaymentService.ExpireStaleBookingsAsync(_context, now, cancellationToken);

        var seats = await _context.ShowtimeSeats
            .AsNoTracking()
            .Where(ss =>
                ss.ShowtimeId == showtimeId &&
                ss.Seat != null)
            .OrderBy(ss => ss.Seat!.Row)
            .ThenBy(ss => ss.Seat!.Column)
            .Select(ss => new
            {
                seatId = ss.SeatId,

                seatNumber =
                    $"{ss.Seat!.Row!.Trim()}{ss.Seat.Column!.Trim()}",

                // Priority:
                // 1. Booked: Showtime_Seat.Status == Booked hoặc có Ticket (chưa hủy) thuộc Booking Confirmed
                // 2. Held: có Ticket thuộc Booking Pending với ExpiredAt > now
                // 3. Available
                status = ss.Status == ShowtimeSeatStatus.Booked ||
                    _context.Tickets.Any(t =>
                        t.ShowtimeSeatId == ss.ShowtimeSeatId &&
                        t.Status != TicketStatus.Cancelled &&
                        t.Status != "CANCELLED" &&
                        t.Booking != null &&
                        (t.Booking.Status == BookingStatus.Confirmed || t.Booking.Status == "PAID"))
                    ? ShowtimeSeatStatus.Booked

                    : _context.Tickets.Any(t =>
                        t.ShowtimeSeatId == ss.ShowtimeSeatId &&
                        (t.Status == TicketStatus.Unused || t.Status == "HELD") &&
                        t.Booking != null &&
                        (t.Booking.Status == BookingStatus.Pending || t.Booking.Status == "PENDING") &&
                        t.Booking.ExpiredAt > now)
                        ? ShowtimeSeatStatus.Held

                    : ss.Status == ShowtimeSeatStatus.Disabled
                        ? ShowtimeSeatStatus.Disabled

                        : ShowtimeSeatStatus.Available,

                price = ss.Price
            })
            .ToListAsync(cancellationToken);

        return Ok(new
        {
            success = true,
            data = new
            {
                showtimeId,
                seats
            },
            message = "Lấy sơ đồ ghế thành công."
        });
    }
}
