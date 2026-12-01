using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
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
    private readonly ISeatHoldService _seatHoldService;

    public CustomerShowtimesController(
        ApplicationDbContext context,
        IOptions<BookingOptions> bookingOptions,
        ISeatHoldService seatHoldService)
    {
        _context = context;
        _bookingOptions = bookingOptions.Value;
        _seatHoldService = seatHoldService;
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
                .ThenInclude(m => m!.Genres)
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

        var genres = s.Movie?.Genres?
            .Select(g => g.GenreName?.Trim())
            .Where(name => !string.IsNullOrWhiteSpace(name))
            .Select(name => name!)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList() ?? new List<string>();

        var showtime = new
        {
            showtimeId = s.ShowtimeId,
            movieId = s.MovieId,
            movieTitle = s.Movie?.Title,
            movieDuration = s.Movie?.Duration,
            duration = s.Movie?.Duration,
            ageRating = s.Movie?.AgeRating,
            posterUrl = s.Movie?.PosterUrl,
            genres,
            cinemaId = s.Room?.CinemaId,
            cinemaName = s.Room?.Cinema?.CinemaName,
            roomId = s.RoomId,
            roomName = s.Room?.RoomName,
            date = s.Date?.ToString("yyyy-MM-dd"),
            startHour = s.StartHour?.ToString("HH:mm"),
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
        // Nếu client gửi Bearer token nhưng JWT hết hạn / không hợp lệ -> trả 401 để Frontend chuyển /login kèm returnUrl
        if (Request.Headers.TryGetValue("Authorization", out var authHeader) &&
            !string.IsNullOrWhiteSpace(authHeader.ToString()) &&
            !(User.Identity?.IsAuthenticated ?? false))
        {
            return Unauthorized(new
            {
                success = false,
                data = (object?)null,
                message = "Phiên đăng nhập đã hết hạn hoặc không hợp lệ."
            });
        }

        var showtime = await _context.Showtimes
            .AsNoTracking()
            .Include(s => s.Movie)
                .ThenInclude(m => m!.Genres)
            .Include(s => s.Room)
                .ThenInclude(r => r!.Cinema)
            .FirstOrDefaultAsync(s => s.ShowtimeId == showtimeId, cancellationToken);

        if (showtime == null)
        {
            return NotFound(new
            {
                success = false,
                data = (object?)null,
                message = "Không tìm thấy suất chiếu."
            });
        }

        var now = DateTime.UtcNow;
        await _seatHoldService.ExpireStaleBookingsAsync(now, cancellationToken);

        // Xác định trạng thái hiệu lực của suất chiếu (giữ nguyên tập Active / Inactive / Cancelled)
        var effectiveShowtimeStatus = ShowtimeStatus.Normalize(showtime.Status) ?? ShowtimeStatus.Inactive;
        if (effectiveShowtimeStatus == ShowtimeStatus.Active)
        {
            var isOpenByCutoff = VietnamTime.IsShowtimeOpenForBooking(
                showtime.Date,
                showtime.StartHour,
                _bookingOptions.BookingCutoffMinutes);

            var isHierarchyOpen =
                showtime.Movie != null &&
                MovieStatus.Normalize(showtime.Movie.Status) == MovieStatus.NowShowing &&
                showtime.Room != null &&
                RoomStatus.Normalize(showtime.Room.Status) == RoomStatus.Active &&
                showtime.Room.Cinema != null &&
                CinemaStatus.Normalize(showtime.Room.Cinema.Status) == CinemaStatus.Opened;

            if (!isOpenByCutoff || !isHierarchyOpen)
            {
                effectiveShowtimeStatus = ShowtimeStatus.Inactive;
            }
        }

        int? currentCustomerId = null;
        if (int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var currentUserId))
        {
            currentCustomerId = await _context.Customers
                .AsNoTracking()
                .Where(c => c.UserId == currentUserId)
                .Select(c => (int?)c.CustomerId)
                .FirstOrDefaultAsync(cancellationToken);
        }

        var rawSeats = await _context.ShowtimeSeats
            .AsNoTracking()
            .Where(ss =>
                ss.ShowtimeId == showtimeId &&
                ss.Seat != null)
            .OrderBy(ss => ss.Seat!.Row)
            .ThenBy(ss => ss.Seat!.Column)
            .Select(ss => new
            {
                seatId = ss.SeatId,
                row = ss.Seat!.Row!.Trim(),
                column = ss.Seat!.Column!.Trim(),
                seatNumber = $"{ss.Seat!.Row!.Trim()}{ss.Seat.Column!.Trim()}",
                // Priority:
                // 1. Booked: Showtime_Seat.Status == Booked hoặc có Ticket (chưa hủy) thuộc Booking Confirmed
                // 2. Held: có Ticket thuộc Booking Pending với ExpiredAt > now
                // 3. Disabled: Showtime_Seat.Status == Disabled (ghế bảo trì / tạm khóa)
                // 4. Available
                isBooked = ss.Status == ShowtimeSeatStatus.Booked ||
                    _context.Tickets.Any(t =>
                        t.ShowtimeSeatId == ss.ShowtimeSeatId &&
                        t.Status != TicketStatus.Cancelled &&
                        t.Status != "CANCELLED" &&
                        t.Booking != null &&
                        (t.Booking.Status == BookingStatus.Confirmed || t.Booking.Status == "PAID")),
                isHeld = _context.Tickets.Any(t =>
                    t.ShowtimeSeatId == ss.ShowtimeSeatId &&
                    (t.Status == TicketStatus.Unused || t.Status == "HELD") &&
                    t.Booking != null &&
                    (t.Booking.Status == BookingStatus.Pending || t.Booking.Status == "PENDING") &&
                    t.Booking.ExpiredAt > now),
                isHeldByMe = currentCustomerId.HasValue && _context.Tickets.Any(t =>
                    t.ShowtimeSeatId == ss.ShowtimeSeatId &&
                    (t.Status == TicketStatus.Unused || t.Status == "HELD") &&
                    t.Booking != null &&
                    t.Booking.CustomerId == currentCustomerId.Value &&
                    (t.Booking.Status == BookingStatus.Pending || t.Booking.Status == "PENDING") &&
                    t.Booking.ExpiredAt > now),
                isDisabled = ss.Status == ShowtimeSeatStatus.Disabled,
                price = ss.Price
            })
            .ToListAsync(cancellationToken);

        // Không trả expiredAt, bookingId, customerId hay bất kỳ thông tin nhận diện nào cho ghế Held của người khác
        var seats = rawSeats.Select(s =>
        {
            var status = s.isBooked
                ? ShowtimeSeatStatus.Booked
                : s.isHeld
                    ? ShowtimeSeatStatus.Held
                    : s.isDisabled
                        ? ShowtimeSeatStatus.Disabled
                        : ShowtimeSeatStatus.Available;

            return new
            {
                seatId = s.seatId,
                row = s.row,
                column = s.column,
                seatNumber = s.seatNumber,
                status,
                heldByMe = status == ShowtimeSeatStatus.Held && s.isHeldByMe,
                price = s.price
            };
        }).ToList();

        // Tính ETag từ (showtimeStatus, seatId, status, heldByMe, price) — không gộp serverTime để tránh miss cache mỗi giây
        var etagBuilder = new StringBuilder();
        etagBuilder.Append(showtimeId).Append('|').Append(effectiveShowtimeStatus);
        foreach (var seat in seats)
        {
            etagBuilder.Append('|')
                .Append(seat.seatId).Append(':')
                .Append(seat.status).Append(':')
                .Append(seat.heldByMe ? '1' : '0').Append(':')
                .Append(seat.price);
        }

        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(etagBuilder.ToString()));
        var etag = $"W/\"{Convert.ToHexString(hashBytes, 0, 12)}\"";

        Response.Headers.CacheControl = "no-cache";
        Response.Headers.ETag = etag;

        var ifNoneMatch = Request.Headers.IfNoneMatch.ToString();
        if (!string.IsNullOrWhiteSpace(ifNoneMatch) &&
            string.Equals(ifNoneMatch.Trim(), etag, StringComparison.Ordinal))
        {
            return StatusCode(StatusCodes.Status304NotModified);
        }

        var genres = showtime.Movie?.Genres?
            .Select(g => g.GenreName?.Trim())
            .Where(name => !string.IsNullOrWhiteSpace(name))
            .Select(name => name!)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList() ?? new List<string>();

        return Ok(new
        {
            success = true,
            data = new
            {
                showtimeId,
                showtimeStatus = effectiveShowtimeStatus,
                serverTime = DateTime.SpecifyKind(now, DateTimeKind.Utc),
                movieId = showtime.MovieId,
                movieTitle = showtime.Movie?.Title,
                genres,
                duration = showtime.Movie?.Duration,
                ageRating = showtime.Movie?.AgeRating,
                posterUrl = showtime.Movie?.PosterUrl,
                cinemaId = showtime.Room?.CinemaId,
                cinemaName = showtime.Room?.Cinema?.CinemaName,
                roomId = showtime.RoomId,
                roomName = showtime.Room?.RoomName,
                date = showtime.Date?.ToString("yyyy-MM-dd"),
                startHour = showtime.StartHour?.ToString("HH:mm"),
                startTime = showtime.Date.HasValue && showtime.StartHour.HasValue
                    ? showtime.Date.Value.ToDateTime(showtime.StartHour.Value)
                    : (DateTime?)null,
                basePrice = showtime.BasePrice,
                seats
            },
            message = "Lấy sơ đồ ghế thành công."
        });
    }
}
