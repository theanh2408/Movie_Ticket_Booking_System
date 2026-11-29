using Backend.Constants;
using Backend.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Backend.Controllers;

[ApiController]
[Route("api/cinemas")]
public class CustomerCinemasController : ControllerBase
{
    private readonly ApplicationDbContext _context;

    public CustomerCinemasController(ApplicationDbContext context)
    {
        _context = context;
    }

    // GET: /api/cinemas
    [HttpGet]
    public async Task<IActionResult> GetCinemas(
        CancellationToken cancellationToken)
    {
        var rawCinemas = await _context.Cinemas
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var cinemas = rawCinemas.Select(c => new
        {
            cinemaId = c.CinemaId,
            cinemaName = c.CinemaName,
            address = c.Address,
            status = CinemaStatus.Normalize(c.Status) ?? c.Status
        }).ToList();

        return Ok(new
        {
            success = true,
            data = cinemas,
            message = "Lấy danh sách rạp thành công."
        });
    }

    // GET: /api/cinemas/{cinemaId}
    [HttpGet("{cinemaId:int}")]
    public async Task<IActionResult> GetCinemaById(
        int cinemaId,
        CancellationToken cancellationToken)
    {
        var c = await _context.Cinemas
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.CinemaId == cinemaId, cancellationToken);

        if (c == null)
        {
            return NotFound(new
            {
                success = false,
                data = (object?)null,
                message = "Không tìm thấy rạp."
            });
        }

        return Ok(new
        {
            success = true,
            data = new
            {
                cinemaId = c.CinemaId,
                cinemaName = c.CinemaName,
                address = c.Address,
                status = CinemaStatus.Normalize(c.Status) ?? c.Status
            },
            message = "Lấy thông tin rạp thành công."
        });
    }

    // GET: /api/cinemas/{cinemaId}/rooms
    [HttpGet("{cinemaId:int}/rooms")]
    public async Task<IActionResult> GetRoomsByCinema(
        int cinemaId,
        CancellationToken cancellationToken)
    {
        var cinemaExists = await _context.Cinemas
            .AnyAsync(c => c.CinemaId == cinemaId, cancellationToken);

        if (!cinemaExists)
        {
            return NotFound(new
            {
                success = false,
                data = (object?)null,
                message = "Không tìm thấy rạp."
            });
        }

        var rawRooms = await _context.Rooms
            .AsNoTracking()
            .Where(r => r.CinemaId == cinemaId)
            .ToListAsync(cancellationToken);

        var rooms = rawRooms.Select(r => new
        {
            roomId = r.RoomId,
            roomName = r.RoomName,
            status = RoomStatus.Normalize(r.Status) ?? r.Status,
            cinemaId = r.CinemaId
        }).ToList();

        return Ok(new
        {
            success = true,
            data = rooms,
            message = "Lấy danh sách phòng chiếu thành công."
        });
    }
}
