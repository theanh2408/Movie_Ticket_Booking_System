using Backend.Data;
using Backend.DTOs;
using Backend.Models;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories;

public interface IPromotionRepository
{
    // Promotions
    Task<(List<Promotion> Items, int Total)> SearchPromotionsAsync(string? keyword, bool? isActive, PageQuery paging, CancellationToken ct = default);
    Task<Promotion?> GetPromotionByIdAsync(int id, bool includeDetails = true, CancellationToken ct = default);
    Task<bool> PromotionHasUsagesAsync(int promotionId, CancellationToken ct = default);
    Task AddPromotionAsync(Promotion promotion, CancellationToken ct = default);
    Task RemovePromotionAsync(Promotion promotion, CancellationToken ct = default);

    // Promotion Rules
    Task<PromotionRule?> GetRuleByIdAsync(int promotionId, int ruleId, CancellationToken ct = default);
    Task AddRuleAsync(PromotionRule rule, CancellationToken ct = default);
    Task RemoveRuleAsync(PromotionRule rule, CancellationToken ct = default);

    // Vouchers
    Task<(List<Voucher> Items, int Total)> SearchVouchersAsync(string? keyword, int? promotionId, bool? isActive, PageQuery paging, CancellationToken ct = default);
    Task<Voucher?> GetVoucherByIdAsync(int id, bool includeDetails = true, CancellationToken ct = default);
    Task<Voucher?> GetVoucherByCodeAsync(string code, CancellationToken ct = default);
    Task<bool> VoucherCodeExistsAsync(string code, int? exceptId = null, CancellationToken ct = default);
    Task<bool> VoucherHasUsagesAsync(int voucherId, CancellationToken ct = default);
    Task AddVoucherAsync(Voucher voucher, CancellationToken ct = default);
    Task RemoveVoucherAsync(Voucher voucher, CancellationToken ct = default);

    // Voucher Usages
    Task<List<VoucherUsage>> GetVoucherUsagesAsync(int voucherId, CancellationToken ct = default);
    Task<List<VoucherUsage>> GetBookingVoucherUsagesAsync(int bookingId, CancellationToken ct = default);

    // Showtime helper for rule evaluation
    Task<(DateOnly? Date, TimeOnly? StartHour)?> GetShowtimeScheduleAsync(int showtimeId, CancellationToken ct = default);

    Task SaveAsync(CancellationToken ct = default);
}

public class PromotionRepository : IPromotionRepository
{
    private readonly ApplicationDbContext _db;

    public PromotionRepository(ApplicationDbContext db) => _db = db;

    public async Task<(List<Promotion> Items, int Total)> SearchPromotionsAsync(string? keyword, bool? isActive, PageQuery paging, CancellationToken ct = default)
    {
        var q = _db.Promotions
            .AsNoTracking()
            .AsSplitQuery()
            .Include(p => p.Rules)
            .Include(p => p.Vouchers)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(keyword))
        {
            var k = keyword.Trim();
            q = q.Where(p => p.Name.Contains(k) || p.Vouchers.Any(v => v.Code.Contains(k)));
        }

        if (isActive.HasValue)
            q = q.Where(p => p.IsActive == isActive.Value);

        var desc = paging.IsDesc(true);
        IOrderedQueryable<Promotion> ordered = paging.GetSortKey() switch
        {
            null or "id" => q.By(p => p.PromotionId, desc),
            "name"       => q.By(p => p.Name, desc),
            "startdate"  => q.By(p => p.StartDate, desc),
            "enddate"    => q.By(p => p.EndDate, desc),
            "isactive"   => q.By(p => p.IsActive, desc),
            _ => throw PagingExtensions.UnknownSort("id, name, startDate, endDate, isActive")
        };

        return await ordered.ThenBy(p => p.PromotionId).ToPagedAsync(paging, ct);
    }

    public Task<Promotion?> GetPromotionByIdAsync(int id, bool includeDetails = true, CancellationToken ct = default)
    {
        IQueryable<Promotion> q = _db.Promotions;
        if (includeDetails)
        {
            q = q.AsSplitQuery()
                 .Include(p => p.Rules)
                 .Include(p => p.Vouchers);
        }
        return q.FirstOrDefaultAsync(p => p.PromotionId == id, ct);
    }

    public Task<bool> PromotionHasUsagesAsync(int promotionId, CancellationToken ct = default) =>
        _db.VoucherUsages.AnyAsync(u => u.Voucher != null && u.Voucher.PromotionId == promotionId, ct);

    public async Task AddPromotionAsync(Promotion promotion, CancellationToken ct = default)
    {
        _db.Promotions.Add(promotion);
        await _db.SaveChangesAsync(ct);
    }

    public async Task RemovePromotionAsync(Promotion promotion, CancellationToken ct = default)
    {
        if (promotion.Rules.Count > 0)
            _db.PromotionRules.RemoveRange(promotion.Rules);
        if (promotion.Vouchers.Count > 0)
            _db.Vouchers.RemoveRange(promotion.Vouchers);
        _db.Promotions.Remove(promotion);
        await _db.SaveChangesAsync(ct);
    }

    public Task<PromotionRule?> GetRuleByIdAsync(int promotionId, int ruleId, CancellationToken ct = default) =>
        _db.PromotionRules.FirstOrDefaultAsync(r => r.PromotionId == promotionId && r.RuleId == ruleId, ct);

    public async Task AddRuleAsync(PromotionRule rule, CancellationToken ct = default)
    {
        _db.PromotionRules.Add(rule);
        await _db.SaveChangesAsync(ct);
    }

    public async Task RemoveRuleAsync(PromotionRule rule, CancellationToken ct = default)
    {
        _db.PromotionRules.Remove(rule);
        await _db.SaveChangesAsync(ct);
    }

    public async Task<(List<Voucher> Items, int Total)> SearchVouchersAsync(string? keyword, int? promotionId, bool? isActive, PageQuery paging, CancellationToken ct = default)
    {
        var q = _db.Vouchers
            .AsNoTracking()
            .AsSplitQuery()
            .Include(v => v.Promotion)
                .ThenInclude(p => p!.Rules)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(keyword))
        {
            var k = keyword.Trim();
            q = q.Where(v => v.Code.Contains(k) || (v.Promotion != null && v.Promotion.Name.Contains(k)));
        }

        if (promotionId.HasValue)
            q = q.Where(v => v.PromotionId == promotionId.Value);

        if (isActive.HasValue)
            q = q.Where(v => v.IsActive == isActive.Value);

        var desc = paging.IsDesc(true);
        IOrderedQueryable<Voucher> ordered = paging.GetSortKey() switch
        {
            null or "id" => q.By(v => v.VoucherId, desc),
            "code"       => q.By(v => v.Code, desc),
            "expiresat"  => q.By(v => v.ExpiresAt, desc),
            "usedcount"  => q.By(v => v.UsedCount, desc),
            "isactive"   => q.By(v => v.IsActive, desc),
            _ => throw PagingExtensions.UnknownSort("id, code, expiresAt, usedCount, isActive")
        };

        return await ordered.ThenBy(v => v.VoucherId).ToPagedAsync(paging, ct);
    }

    public Task<Voucher?> GetVoucherByIdAsync(int id, bool includeDetails = true, CancellationToken ct = default)
    {
        IQueryable<Voucher> q = _db.Vouchers;
        if (includeDetails)
        {
            q = q.AsSplitQuery()
                 .Include(v => v.Promotion)
                     .ThenInclude(p => p!.Rules);
        }
        return q.FirstOrDefaultAsync(v => v.VoucherId == id, ct);
    }

    public Task<Voucher?> GetVoucherByCodeAsync(string code, CancellationToken ct = default) =>
        _db.Vouchers
            .AsNoTracking()
            .AsSplitQuery()
            .Include(v => v.Promotion)
                .ThenInclude(p => p!.Rules)
            .FirstOrDefaultAsync(v => v.Code == code, ct);

    public Task<bool> VoucherCodeExistsAsync(string code, int? exceptId = null, CancellationToken ct = default) =>
        _db.Vouchers.AnyAsync(v => v.Code == code && (exceptId == null || v.VoucherId != exceptId), ct);

    public Task<bool> VoucherHasUsagesAsync(int voucherId, CancellationToken ct = default) =>
        _db.VoucherUsages.AnyAsync(u => u.VoucherId == voucherId, ct);

    public async Task AddVoucherAsync(Voucher voucher, CancellationToken ct = default)
    {
        _db.Vouchers.Add(voucher);
        await _db.SaveChangesAsync(ct);
    }

    public async Task RemoveVoucherAsync(Voucher voucher, CancellationToken ct = default)
    {
        _db.Vouchers.Remove(voucher);
        await _db.SaveChangesAsync(ct);
    }

    public Task<List<VoucherUsage>> GetVoucherUsagesAsync(int voucherId, CancellationToken ct = default) =>
        _db.VoucherUsages
            .AsNoTracking()
            .Include(u => u.Voucher)
            .Include(u => u.Customer)
                .ThenInclude(c => c!.User)
            .Where(u => u.VoucherId == voucherId)
            .OrderByDescending(u => u.UsedAt)
            .ToListAsync(ct);

    public Task<List<VoucherUsage>> GetBookingVoucherUsagesAsync(int bookingId, CancellationToken ct = default) =>
        _db.VoucherUsages
            .AsNoTracking()
            .Include(u => u.Voucher)
                .ThenInclude(v => v!.Promotion)
            .Where(u => u.BookingId == bookingId)
            .ToListAsync(ct);

    public async Task<(DateOnly? Date, TimeOnly? StartHour)?> GetShowtimeScheduleAsync(int showtimeId, CancellationToken ct = default)
    {
        var row = await _db.Showtimes
            .AsNoTracking()
            .Where(s => s.ShowtimeId == showtimeId)
            .Select(s => new { s.Date, s.StartHour })
            .FirstOrDefaultAsync(ct);

        return row == null ? null : (row.Date, row.StartHour);
    }

    public Task SaveAsync(CancellationToken ct = default) => _db.SaveChangesAsync(ct);
}
