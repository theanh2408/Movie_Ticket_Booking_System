using Backend.Constants;
using Backend.Data;
using Backend.Models;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories;

public interface ISeatRepository
{
    Task<List<Seat>> GetByRoomAsync(int roomId, CancellationToken ct = default);
    Task<Seat?> GetByIdAsync(int seatId, CancellationToken ct = default);   // có tracking, kèm Room
    Task<bool> ExistsAsync(int roomId, string row, string column, int? exceptSeatId, CancellationToken ct = default);
    Task<int> CountByRoomAsync(int roomId, CancellationToken ct = default);
    Task<bool> HasShowtimeSeatsAsync(int seatId, CancellationToken ct = default);
    Task AddRangeAsync(IEnumerable<Seat> seats, CancellationToken ct = default);
    Task RemoveAsync(Seat seat, CancellationToken ct = default);
    Task SaveAsync(CancellationToken ct = default);
}

public class SeatRepository : ISeatRepository
{
    private readonly ApplicationDbContext _db;

    public SeatRepository(ApplicationDbContext db) => _db = db;

    public Task<List<Seat>> GetByRoomAsync(int roomId, CancellationToken ct = default) =>
        _db.Seats.AsNoTracking().Where(s => s.RoomId == roomId).ToListAsync(ct);

    public Task<Seat?> GetByIdAsync(int seatId, CancellationToken ct = default) =>
        _db.Seats.Include(s => s.Room).FirstOrDefaultAsync(s => s.SeatId == seatId, ct);

    public Task<bool> ExistsAsync(int roomId, string row, string column, int? exceptSeatId, CancellationToken ct = default) =>
        _db.Seats.AnyAsync(s => s.RoomId == roomId && s.Row == row && s.Column == column
                                && (exceptSeatId == null || s.SeatId != exceptSeatId), ct);

    public Task<int> CountByRoomAsync(int roomId, CancellationToken ct = default) => _db.Seats.CountAsync(s => s.RoomId == roomId, ct);

    public Task<bool> HasShowtimeSeatsAsync(int seatId, CancellationToken ct = default) => _db.ShowtimeSeats.AnyAsync(x => x.SeatId == seatId, ct);

    public async Task AddRangeAsync(IEnumerable<Seat> seats, CancellationToken ct = default)
    {
        _db.Seats.AddRange(seats);
        await _db.SaveChangesAsync(ct);
    }

    public async Task RemoveAsync(Seat seat, CancellationToken ct = default)
    {
        _db.Seats.Remove(seat);
        await _db.SaveChangesAsync(ct);
    }

    public Task SaveAsync(CancellationToken ct = default) => _db.SaveChangesAsync(ct);
}
