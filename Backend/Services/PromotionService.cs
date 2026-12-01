using Backend.Common;
using Backend.Constants;
using Backend.Data;
using Backend.DTOs;
using Backend.Models;
using Backend.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Backend.Services;

public sealed record VoucherValidationResult(
    bool IsValid,
    int StatusCode,
    string? ErrorMessage,
    Voucher? Voucher,
    Promotion? Promotion,
    PromotionRule? MatchedRule,
    decimal DiscountAmount,
    decimal FinalAmount);

public interface IPromotionService
{
    // Promotions
    Task<PagedResult<PromotionResponseDto>> SearchAsync(string? keyword, bool? isActive, string? status, PageQuery paging, CancellationToken ct = default);
    Task<PromotionResponseDto> GetAsync(int id, CancellationToken ct = default);
    Task<PromotionResponseDto> CreateAsync(PromotionUpsertDto dto, CancellationToken ct = default);
    Task<PromotionResponseDto> UpdateAsync(int id, PromotionUpsertDto dto, CancellationToken ct = default);
    Task DeleteAsync(int id, CancellationToken ct = default);
    Task<PromotionResponseDto> UpdateStatusAsync(int id, bool isActive, CancellationToken ct = default);

    // Promotion Rules
    Task<PromotionRuleResponseDto> AddRuleAsync(int promotionId, PromotionRuleUpsertDto dto, CancellationToken ct = default);
    Task<PromotionRuleResponseDto> UpdateRuleAsync(int promotionId, int ruleId, PromotionRuleUpsertDto dto, CancellationToken ct = default);
    Task DeleteRuleAsync(int promotionId, int ruleId, CancellationToken ct = default);

    // Vouchers
    Task<PagedResult<VoucherResponseDto>> SearchVouchersAsync(string? keyword, int? promotionId, bool? isActive, string? status, PageQuery paging, CancellationToken ct = default);
    Task<VoucherResponseDto> GetVoucherAsync(int id, CancellationToken ct = default);
    Task<VoucherResponseDto> CreateVoucherAsync(VoucherUpsertDto dto, CancellationToken ct = default);
    Task<VoucherResponseDto> UpdateVoucherAsync(int id, VoucherUpsertDto dto, CancellationToken ct = default);
    Task DeleteVoucherAsync(int id, CancellationToken ct = default);
    Task<VoucherResponseDto> UpdateVoucherStatusAsync(int id, bool isActive, CancellationToken ct = default);
    Task<List<VoucherUsageResponseDto>> GetVoucherUsagesAsync(int voucherId, CancellationToken ct = default);

    // Validation (preview / POS)
    Task<ApplyPromotionResultDto> ApplyAsync(ApplyPromotionDto dto, CancellationToken ct = default);

    // Atomic redemption inside an active database transaction
    Task<VoucherUsage> RedeemVoucherAtomicallyAsync(
        int voucherId,
        int? customerId,
        int bookingId,
        decimal discountAmount,
        DateTime utcNow,
        CancellationToken ct = default);
}

public class PromotionService : IPromotionService
{
    private readonly IPromotionRepository _repo;
    private readonly ApplicationDbContext _db;

    public PromotionService(IPromotionRepository repo, ApplicationDbContext db)
    {
        _repo = repo;
        _db = db;
    }

    // ==================== PROMOTIONS ====================

    public async Task<PagedResult<PromotionResponseDto>> SearchAsync(string? keyword, bool? isActive, string? status, PageQuery paging, CancellationToken ct = default)
    {
        var activeFilter = ResolveActiveFilter(isActive, status);
        var (items, total) = await _repo.SearchPromotionsAsync(keyword, activeFilter, paging, ct: ct);
        return PagedResult<PromotionResponseDto>.Create(items.Select(ToPromotionDto).ToList(), total, paging);
    }

    public async Task<PromotionResponseDto> GetAsync(int id, CancellationToken ct = default)
    {
        var promo = await _repo.GetPromotionByIdAsync(id, includeDetails: true, ct: ct)
            ?? throw new NotFoundException("Không tìm thấy chương trình khuyến mãi.");
        return ToPromotionDto(promo);
    }

    public async Task<PromotionResponseDto> CreateAsync(PromotionUpsertDto dto, CancellationToken ct = default)
    {
        ValidatePromotionDates(dto.StartDate, dto.EndDate, dto.IsActive);

        var promo = new Promotion
        {
            Name = dto.Name.Trim(),
            StartDate = dto.StartDate,
            EndDate = dto.EndDate,
            IsActive = dto.IsActive,
            IsStackable = dto.IsStackable
        };

        if (dto.Rules != null && dto.Rules.Count > 0)
        {
            foreach (var r in dto.Rules)
            {
                var normalizedType = ValidateAndNormalizeRule(r);
                promo.Rules.Add(BuildRule(r, normalizedType));
            }
        }

        if (dto.Voucher != null && !string.IsNullOrWhiteSpace(dto.Voucher.Code))
        {
            var code = NormalizeVoucherCode(dto.Voucher.Code);
            if (await _repo.VoucherCodeExistsAsync(code, ct: ct))
                throw new ConflictException($"Mã voucher \"{code}\" đã tồn tại.");

            ValidateVoucherLimits(dto.Voucher.MaxUses, dto.Voucher.MaxUsesPerCustomer, 0);
            var expiresAtUtc = NormalizeUtc(dto.Voucher.ExpiresAt);
            if (dto.Voucher.IsActive && expiresAtUtc < AppClock.UtcNow)
                throw new BadRequestException("Không thể tạo voucher đang hoạt động với thời hạn đã qua.");

            promo.Vouchers.Add(new Voucher
            {
                Code = code,
                MaxUses = dto.Voucher.MaxUses,
                MaxUsesPerCustomer = dto.Voucher.MaxUsesPerCustomer,
                UsedCount = 0,
                ExpiresAt = expiresAtUtc,
                IsActive = dto.Voucher.IsActive
            });
        }

        await _repo.AddPromotionAsync(promo, ct: ct);
        return ToPromotionDto(promo);
    }

    public async Task<PromotionResponseDto> UpdateAsync(int id, PromotionUpsertDto dto, CancellationToken ct = default)
    {
        var promo = await _repo.GetPromotionByIdAsync(id, includeDetails: true, ct: ct)
            ?? throw new NotFoundException("Không tìm thấy chương trình khuyến mãi.");

        ValidatePromotionDates(dto.StartDate, dto.EndDate, dto.IsActive);

        var hasUsages = await _repo.PromotionHasUsagesAsync(id, ct: ct) || promo.Vouchers.Any(v => v.UsedCount > 0);

        if (dto.Rules != null)
        {
            var incomingRules = dto.Rules.Select(r => BuildRule(r, ValidateAndNormalizeRule(r))).ToList();
            if (hasUsages)
            {
                if (!AreRuleListsEquivalent(promo.Rules, incomingRules))
                    throw new ConflictException("Chương trình đã phát sinh lượt sử dụng nên không thể sửa hoặc xóa điều kiện giảm giá. Hãy tạo chương trình mới.");
            }
            else
            {
                if (promo.Rules.Count > 0)
                {
                    _db.PromotionRules.RemoveRange(promo.Rules);
                    promo.Rules.Clear();
                }
                foreach (var rule in incomingRules)
                {
                    rule.PromotionId = promo.PromotionId;
                    promo.Rules.Add(rule);
                }
            }
        }

        if (dto.Voucher != null && !string.IsNullOrWhiteSpace(dto.Voucher.Code))
        {
            var code = NormalizeVoucherCode(dto.Voucher.Code);
            var existingVoucher = dto.Voucher.VoucherId.HasValue
                ? promo.Vouchers.FirstOrDefault(v => v.VoucherId == dto.Voucher.VoucherId.Value)
                : null;

            if (existingVoucher != null)
            {
                if (await _repo.VoucherCodeExistsAsync(code, existingVoucher.VoucherId, ct: ct))
                    throw new ConflictException($"Mã voucher \"{code}\" đã tồn tại.");

                var voucherUsed = existingVoucher.UsedCount > 0 || await _repo.VoucherHasUsagesAsync(existingVoucher.VoucherId, ct: ct);
                if (voucherUsed && !string.Equals(code, existingVoucher.Code, StringComparison.OrdinalIgnoreCase))
                    throw new ConflictException("Voucher đã có lượt sử dụng nên không được đổi mã voucher.");

                ValidateVoucherLimits(dto.Voucher.MaxUses, dto.Voucher.MaxUsesPerCustomer, existingVoucher.UsedCount);
                var expiresAtUtc = NormalizeUtc(dto.Voucher.ExpiresAt);
                if (dto.Voucher.IsActive && expiresAtUtc < AppClock.UtcNow)
                    throw new BadRequestException("Không thể bật hoạt động cho voucher đã hết hạn.");

                existingVoucher.Code = code;
                existingVoucher.MaxUses = dto.Voucher.MaxUses;
                existingVoucher.MaxUsesPerCustomer = dto.Voucher.MaxUsesPerCustomer;
                existingVoucher.ExpiresAt = expiresAtUtc;
                existingVoucher.IsActive = dto.Voucher.IsActive;
            }
            else
            {
                if (await _repo.VoucherCodeExistsAsync(code, ct: ct))
                    throw new ConflictException($"Mã voucher \"{code}\" đã tồn tại.");

                ValidateVoucherLimits(dto.Voucher.MaxUses, dto.Voucher.MaxUsesPerCustomer, 0);
                var expiresAtUtc = NormalizeUtc(dto.Voucher.ExpiresAt);
                if (dto.Voucher.IsActive && expiresAtUtc < AppClock.UtcNow)
                    throw new BadRequestException("Không thể tạo voucher đang hoạt động với thời hạn đã qua.");

                promo.Vouchers.Add(new Voucher
                {
                    Code = code,
                    PromotionId = promo.PromotionId,
                    MaxUses = dto.Voucher.MaxUses,
                    MaxUsesPerCustomer = dto.Voucher.MaxUsesPerCustomer,
                    UsedCount = 0,
                    ExpiresAt = expiresAtUtc,
                    IsActive = dto.Voucher.IsActive
                });
            }
        }

        promo.Name = dto.Name.Trim();
        promo.StartDate = dto.StartDate;
        promo.EndDate = dto.EndDate;
        promo.IsActive = dto.IsActive;
        promo.IsStackable = dto.IsStackable;

        await _repo.SaveAsync(ct: ct);
        return ToPromotionDto(promo);
    }

    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        var promo = await _repo.GetPromotionByIdAsync(id, includeDetails: true, ct: ct)
            ?? throw new NotFoundException("Không tìm thấy chương trình khuyến mãi.");

        if (await _repo.PromotionHasUsagesAsync(id, ct: ct) || promo.Vouchers.Any(v => v.UsedCount > 0))
            throw new ConflictException("Chương trình đã có lượt sử dụng voucher nên không thể xóa. Hãy tắt trạng thái hoạt động.");

        await _repo.RemovePromotionAsync(promo, ct: ct);
    }

    public async Task<PromotionResponseDto> UpdateStatusAsync(int id, bool isActive, CancellationToken ct = default)
    {
        var promo = await _repo.GetPromotionByIdAsync(id, includeDetails: true, ct: ct)
            ?? throw new NotFoundException("Không tìm thấy chương trình khuyến mãi.");

        if (isActive && promo.EndDate < AppClock.LocalToday)
            throw new ConflictException("Chương trình khuyến mãi đã hết hạn nên không thể bật hoạt động.");

        promo.IsActive = isActive;
        await _repo.SaveAsync(ct: ct);
        return ToPromotionDto(promo);
    }

    // ==================== PROMOTION RULES ====================

    public async Task<PromotionRuleResponseDto> AddRuleAsync(int promotionId, PromotionRuleUpsertDto dto, CancellationToken ct = default)
    {
        var promo = await _repo.GetPromotionByIdAsync(promotionId, includeDetails: false, ct: ct)
            ?? throw new NotFoundException("Không tìm thấy chương trình khuyến mãi.");

        if (await _repo.PromotionHasUsagesAsync(promotionId, ct: ct))
            throw new ConflictException("Chương trình đã phát sinh lượt sử dụng nên không thể thêm điều kiện giảm giá. Hãy tạo chương trình mới.");

        var normalizedType = ValidateAndNormalizeRule(dto);
        var rule = BuildRule(dto, normalizedType);
        rule.PromotionId = promo.PromotionId;

        await _repo.AddRuleAsync(rule, ct: ct);
        return ToRuleDto(rule);
    }

    public async Task<PromotionRuleResponseDto> UpdateRuleAsync(int promotionId, int ruleId, PromotionRuleUpsertDto dto, CancellationToken ct = default)
    {
        var rule = await _repo.GetRuleByIdAsync(promotionId, ruleId, ct: ct)
            ?? throw new NotFoundException("Không tìm thấy điều kiện khuyến mãi.");

        if (await _repo.PromotionHasUsagesAsync(promotionId, ct: ct))
            throw new ConflictException("Chương trình đã có lượt sử dụng voucher nên không thể sửa điều kiện giảm giá. Hãy tạo chương trình mới.");

        var normalizedType = ValidateAndNormalizeRule(dto);
        rule.DiscountType = normalizedType;
        rule.DiscountValue = dto.DiscountValue;
        rule.MaxDiscount = dto.MaxDiscount;
        rule.MinTickets = dto.MinTickets;
        rule.MinOrderAmount = dto.MinOrderAmount;
        rule.DayOfWeek = dto.DayOfWeek;
        rule.StartTime = dto.StartTime;
        rule.EndTime = dto.EndTime;

        await _repo.SaveAsync(ct: ct);
        return ToRuleDto(rule);
    }

    public async Task DeleteRuleAsync(int promotionId, int ruleId, CancellationToken ct = default)
    {
        var rule = await _repo.GetRuleByIdAsync(promotionId, ruleId, ct: ct)
            ?? throw new NotFoundException("Không tìm thấy điều kiện khuyến mãi.");

        if (await _repo.PromotionHasUsagesAsync(promotionId, ct: ct))
            throw new ConflictException("Chương trình đã có lượt sử dụng voucher nên không thể xóa điều kiện giảm giá.");

        await _repo.RemoveRuleAsync(rule, ct: ct);
    }

    // ==================== VOUCHERS ====================

    public async Task<PagedResult<VoucherResponseDto>> SearchVouchersAsync(string? keyword, int? promotionId, bool? isActive, string? status, PageQuery paging, CancellationToken ct = default)
    {
        var activeFilter = ResolveActiveFilter(isActive, status);
        var (items, total) = await _repo.SearchVouchersAsync(keyword, promotionId, activeFilter, paging, ct: ct);
        return PagedResult<VoucherResponseDto>.Create(items.Select(ToVoucherDto).ToList(), total, paging);
    }

    public async Task<VoucherResponseDto> GetVoucherAsync(int id, CancellationToken ct = default)
    {
        var voucher = await _repo.GetVoucherByIdAsync(id, includeDetails: true, ct: ct)
            ?? throw new NotFoundException("Không tìm thấy mã voucher.");
        return ToVoucherDto(voucher);
    }

    public async Task<VoucherResponseDto> CreateVoucherAsync(VoucherUpsertDto dto, CancellationToken ct = default)
    {
        var code = NormalizeVoucherCode(dto.Code);
        if (await _repo.VoucherCodeExistsAsync(code, ct: ct))
            throw new ConflictException($"Mã voucher \"{code}\" đã tồn tại.");

        var promo = await _repo.GetPromotionByIdAsync(dto.PromotionId, includeDetails: true, ct: ct)
            ?? throw new NotFoundException("Không tìm thấy chương trình khuyến mãi.");

        if (dto.MaxUses <= 0)
            throw new BadRequestException("Số lượt sử dụng tối đa phải lớn hơn 0.");

        if (dto.MaxUsesPerCustomer.HasValue && dto.MaxUsesPerCustomer.Value <= 0)
            throw new BadRequestException("Giới hạn lượt sử dụng mỗi khách hàng phải lớn hơn 0.");

        if (dto.MaxUsesPerCustomer.HasValue && dto.MaxUsesPerCustomer.Value > dto.MaxUses)
            throw new BadRequestException("Giới hạn lượt mỗi khách hàng không được lớn hơn tổng số lượt tối đa.");

        var expiresAtUtc = NormalizeUtc(dto.ExpiresAt);
        if (dto.IsActive && expiresAtUtc < AppClock.UtcNow)
            throw new BadRequestException("Không thể tạo voucher đang hoạt động với thời hạn đã qua.");

        var voucher = new Voucher
        {
            Code = code,
            PromotionId = promo.PromotionId,
            MaxUses = dto.MaxUses,
            MaxUsesPerCustomer = dto.MaxUsesPerCustomer,
            UsedCount = 0,
            ExpiresAt = expiresAtUtc,
            IsActive = dto.IsActive
        };

        await _repo.AddVoucherAsync(voucher, ct: ct);
        voucher.Promotion = promo;
        return ToVoucherDto(voucher);
    }

    public async Task<VoucherResponseDto> UpdateVoucherAsync(int id, VoucherUpsertDto dto, CancellationToken ct = default)
    {
        var voucher = await _repo.GetVoucherByIdAsync(id, includeDetails: true, ct: ct)
            ?? throw new NotFoundException("Không tìm thấy mã voucher.");

        var code = NormalizeVoucherCode(dto.Code);
        if (await _repo.VoucherCodeExistsAsync(code, id, ct: ct))
            throw new ConflictException($"Mã voucher \"{code}\" đã tồn tại.");

        var hasUsages = voucher.UsedCount > 0 || await _repo.VoucherHasUsagesAsync(id, ct: ct);
        if (hasUsages)
        {
            if (!string.Equals(code, voucher.Code, StringComparison.OrdinalIgnoreCase) || dto.PromotionId != voucher.PromotionId)
                throw new ConflictException("Voucher đã có lượt sử dụng nên không được đổi mã hoặc chương trình khuyến mãi liên kết.");
        }

        if (dto.MaxUses <= 0)
            throw new BadRequestException("Số lượt sử dụng tối đa phải lớn hơn 0.");

        if (dto.MaxUses < voucher.UsedCount)
            throw new BadRequestException($"Số lượt sử dụng tối đa ({dto.MaxUses}) không được nhỏ hơn số lượt đã sử dụng ({voucher.UsedCount}).");

        if (dto.MaxUsesPerCustomer.HasValue && dto.MaxUsesPerCustomer.Value <= 0)
            throw new BadRequestException("Giới hạn lượt sử dụng mỗi khách hàng phải lớn hơn 0.");

        if (dto.MaxUsesPerCustomer.HasValue && dto.MaxUsesPerCustomer.Value > dto.MaxUses)
            throw new BadRequestException("Giới hạn lượt mỗi khách hàng không được lớn hơn tổng số lượt tối đa.");

        var promo = dto.PromotionId == voucher.PromotionId && voucher.Promotion != null
            ? voucher.Promotion
            : await _repo.GetPromotionByIdAsync(dto.PromotionId, includeDetails: true, ct: ct)
              ?? throw new NotFoundException("Không tìm thấy chương trình khuyến mãi.");

        var expiresAtUtc = NormalizeUtc(dto.ExpiresAt);
        if (dto.IsActive && expiresAtUtc < AppClock.UtcNow)
            throw new BadRequestException("Không thể bật hoạt động cho voucher đã hết hạn.");

        voucher.Code = code;
        voucher.PromotionId = promo.PromotionId;
        voucher.MaxUses = dto.MaxUses;
        voucher.MaxUsesPerCustomer = dto.MaxUsesPerCustomer;
        voucher.ExpiresAt = expiresAtUtc;
        voucher.IsActive = dto.IsActive;

        await _repo.SaveAsync(ct: ct);
        voucher.Promotion = promo;
        return ToVoucherDto(voucher);
    }

    public async Task DeleteVoucherAsync(int id, CancellationToken ct = default)
    {
        var voucher = await _repo.GetVoucherByIdAsync(id, includeDetails: false, ct: ct)
            ?? throw new NotFoundException("Không tìm thấy mã voucher.");

        if (voucher.UsedCount > 0 || await _repo.VoucherHasUsagesAsync(id, ct: ct))
            throw new ConflictException("Voucher đã có lượt sử dụng nên không thể xóa. Hãy tắt trạng thái hoạt động.");

        await _repo.RemoveVoucherAsync(voucher, ct: ct);
    }

    public async Task<VoucherResponseDto> UpdateVoucherStatusAsync(int id, bool isActive, CancellationToken ct = default)
    {
        var voucher = await _repo.GetVoucherByIdAsync(id, includeDetails: true, ct: ct)
            ?? throw new NotFoundException("Không tìm thấy mã voucher.");

        if (isActive && voucher.ExpiresAt < AppClock.UtcNow)
            throw new ConflictException("Voucher đã hết hạn nên không thể kích hoạt.");

        voucher.IsActive = isActive;
        await _repo.SaveAsync(ct: ct);
        return ToVoucherDto(voucher);
    }

    public async Task<List<VoucherUsageResponseDto>> GetVoucherUsagesAsync(int voucherId, CancellationToken ct = default)
    {
        var exists = await _repo.GetVoucherByIdAsync(voucherId, includeDetails: false, ct: ct);
        if (exists == null)
            throw new NotFoundException("Không tìm thấy mã voucher.");

        var usages = await _repo.GetVoucherUsagesAsync(voucherId, ct: ct);
        return usages.Select(u => new VoucherUsageResponseDto
        {
            UsageId = u.UsageId,
            VoucherId = u.VoucherId,
            VoucherCode = u.Voucher?.Code ?? exists.Code,
            CustomerId = u.CustomerId,
            CustomerName = u.Customer?.User?.FullName,
            CustomerPhone = u.Customer?.User?.Phone,
            BookingId = u.BookingId,
            DiscountAmount = u.DiscountAmount,
            UsedAt = EnsureUtc(u.UsedAt)
        }).ToList();
    }

    // ==================== VALIDATION & EVALUATION ====================

    public async Task<ApplyPromotionResultDto> ApplyAsync(ApplyPromotionDto dto, CancellationToken ct = default)
    {
        DateOnly? showDate = dto.ShowDate;
        TimeOnly? showStartTime = dto.ShowStartTime;
        if (dto.ShowtimeId.HasValue && (!showDate.HasValue || !showStartTime.HasValue))
        {
            var schedule = await _repo.GetShowtimeScheduleAsync(dto.ShowtimeId.Value, ct: ct);
            if (schedule.HasValue)
            {
                showDate ??= schedule.Value.Date;
                showStartTime ??= schedule.Value.StartHour;
            }
        }

        var result = await ValidateVoucherAsync(
            _db,
            dto.Code,
            dto.OrderAmount,
            dto.TicketCount,
            showDate,
            showStartTime,
            dto.CustomerId,
            dto.BookingId,
            ct);

        if (!result.IsValid)
        {
            if (result.StatusCode == 404) throw new NotFoundException(result.ErrorMessage!);
            if (result.StatusCode == 409) throw new ConflictException(result.ErrorMessage!);
            throw new BadRequestException(result.ErrorMessage!);
        }

        return new ApplyPromotionResultDto
        {
            VoucherId = result.Voucher!.VoucherId,
            PromotionId = result.Promotion!.PromotionId,
            RuleId = result.MatchedRule!.RuleId,
            Code = result.Voucher.Code,
            PromotionName = result.Promotion.Name,
            DiscountType = result.MatchedRule.DiscountType,
            DiscountValue = result.MatchedRule.DiscountValue,
            IsStackable = result.Promotion.IsStackable,
            OrderAmount = dto.OrderAmount,
            DiscountAmount = result.DiscountAmount,
            FinalAmount = result.FinalAmount
        };
    }

    /// <summary>
    /// Kiểm tra điều kiện Voucher + Promotion + PromotionRule và tính số tiền giảm.
    /// KHÔNG ghi DB. Dùng chung cho /validate, /promotion/preview, /pay và POS counter-booking.
    /// </summary>
    public static async Task<VoucherValidationResult> ValidateVoucherAsync(
        ApplicationDbContext context,
        string? rawCode,
        decimal subtotal,
        int ticketCount,
        DateOnly? showDate,
        TimeOnly? showStartTime,
        int? customerId = null,
        int? bookingId = null,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(rawCode))
            return new(false, 400, "Vui lòng nhập mã voucher.", null, null, null, 0m, subtotal);

        var trimmed = rawCode.Trim();
        var upperCode = trimmed.ToUpperInvariant();
        if (upperCode.Length > 30)
            return new(false, 400, "Mã voucher không hợp lệ (tối đa 30 ký tự).", null, null, null, 0m, subtotal);

        var voucher = await context.Vouchers
            .AsNoTracking()
            .AsSplitQuery()
            .Include(v => v.Promotion)
                .ThenInclude(p => p!.Rules)
            .FirstOrDefaultAsync(v => v.Code == upperCode, ct);

        if (voucher == null)
            return new(false, 400, $"Mã voucher \"{trimmed}\" không tồn tại.", null, null, null, 0m, subtotal);

        if (!voucher.IsActive)
            return new(false, 400, "Mã voucher hiện không khả dụng.", null, null, null, 0m, subtotal);

        var utcNow = AppClock.UtcNow;
        if (voucher.ExpiresAt < utcNow)
            return new(false, 400, "Mã voucher đã hết hạn sử dụng.", null, null, null, 0m, subtotal);

        if (voucher.UsedCount >= voucher.MaxUses)
            return new(false, 409, "Mã voucher đã hết lượt sử dụng.", null, null, null, 0m, subtotal);

        // Giới hạn số lần sử dụng trên mỗi khách hàng (chỉ áp dụng khi có customerId; khách vãng lai vẫn dùng được)
        if (voucher.MaxUsesPerCustomer.HasValue && customerId.HasValue)
        {
            var customerUsedCount = await context.VoucherUsages
                .AsNoTracking()
                .CountAsync(u => u.VoucherId == voucher.VoucherId && u.CustomerId == customerId.Value, ct);
            if (customerUsedCount >= voucher.MaxUsesPerCustomer.Value)
                return new(false, 409, $"Bạn đã sử dụng hết {voucher.MaxUsesPerCustomer.Value} lượt cho phép của mã voucher này.", null, null, null, 0m, subtotal);
        }

        var promo = voucher.Promotion;
        if (promo == null || !promo.IsActive)
            return new(false, 400, "Chương trình khuyến mãi của voucher này hiện không hoạt động.", null, null, null, 0m, subtotal);

        var todayLocal = AppClock.LocalToday;
        if (promo.StartDate > todayLocal)
            return new(false, 400, "Chương trình khuyến mãi chưa đến thời gian áp dụng.", null, null, null, 0m, subtotal);

        if (promo.EndDate < todayLocal)
            return new(false, 400, "Chương trình khuyến mãi đã kết thúc.", null, null, null, 0m, subtotal);

        // Kiểm tra trùng lặp và quy tắc cộng dồn trên cùng 1 Booking
        if (bookingId.HasValue)
        {
            var existingUsages = await context.VoucherUsages
                .AsNoTracking()
                .Include(u => u.Voucher)
                    .ThenInclude(v => v!.Promotion)
                .Where(u => u.BookingId == bookingId.Value)
                .ToListAsync(ct);

            if (existingUsages.Any(u => u.VoucherId == voucher.VoucherId))
                return new(false, 409, "Mã voucher này đã được áp dụng cho đơn đặt vé.", null, null, null, 0m, subtotal);

            if (existingUsages.Count > 0)
            {
                var allExistingStackable = existingUsages.All(u => u.Voucher?.Promotion?.IsStackable == true);
                if (!promo.IsStackable || !allExistingStackable)
                    return new(false, 409, "Đơn đặt vé đã áp dụng khuyến mãi không cho phép cộng dồn.", null, null, null, 0m, subtotal);
            }
        }

        if (promo.Rules == null || promo.Rules.Count == 0)
            return new(false, 400, "Chương trình khuyến mãi chưa được cấu hình điều kiện giảm giá.", null, null, null, 0m, subtotal);

        var effectiveTickets = Math.Max(1, ticketCount);
        var effectiveDate = showDate ?? AppClock.LocalToday;
        var effectiveDow = ToIsoDayOfWeek(effectiveDate);
        var effectiveTime = showStartTime ?? TimeOnly.FromDateTime(AppClock.LocalNow);

        PromotionRule? bestRule = null;
        decimal bestDiscount = -1m;
        var reasons = new List<string>();

        foreach (var rule in promo.Rules)
        {
            if (rule.MinTickets.HasValue && effectiveTickets < rule.MinTickets.Value)
            {
                reasons.Add($"yêu cầu tối thiểu {rule.MinTickets.Value} vé");
                continue;
            }

            if (rule.MinOrderAmount.HasValue && subtotal < rule.MinOrderAmount.Value)
            {
                reasons.Add($"đơn hàng tối thiểu {rule.MinOrderAmount.Value:N0}đ");
                continue;
            }

            if (rule.DayOfWeek.HasValue && effectiveDow != rule.DayOfWeek.Value)
            {
                reasons.Add($"chỉ áp dụng vào {FormatVietnameseDayOfWeek(rule.DayOfWeek.Value)}");
                continue;
            }

            if (rule.StartTime.HasValue && rule.EndTime.HasValue)
            {
                if (effectiveTime < rule.StartTime.Value || effectiveTime > rule.EndTime.Value)
                {
                    reasons.Add($"chỉ áp dụng khung giờ chiếu {rule.StartTime.Value:HH\\:mm}–{rule.EndTime.Value:HH\\:mm}");
                    continue;
                }
            }

            var discount = CalculateRuleDiscount(rule, subtotal, effectiveTickets);
            if (discount > bestDiscount)
            {
                bestDiscount = discount;
                bestRule = rule;
            }
        }

        if (bestRule == null)
        {
            var reasonText = reasons.Count > 0
                ? $"Đơn hàng không đáp ứng điều kiện áp dụng voucher ({string.Join("; ", reasons.Distinct())})."
                : "Đơn hàng không đáp ứng điều kiện áp dụng của chương trình khuyến mãi.";
            return new(false, 400, reasonText, null, null, null, 0m, subtotal);
        }

        var finalDiscount = Math.Clamp(bestDiscount, 0m, subtotal);
        var finalAmount = Math.Max(0m, subtotal - finalDiscount);
        return new(true, 200, null, voucher, promo, bestRule, finalDiscount, finalAmount);
    }

    public static decimal CalculateRuleDiscount(PromotionRule rule, decimal subtotal, int ticketCount)
    {
        var type = DiscountTypes.Normalize(rule.DiscountType);
        decimal discount = type switch
        {
            DiscountTypes.Percent => Math.Round(subtotal * rule.DiscountValue / 100m, 0, MidpointRounding.AwayFromZero),
            DiscountTypes.Fixed => rule.DiscountValue,
            DiscountTypes.FixedPrice => Math.Max(0m, subtotal - Math.Max(1, ticketCount) * rule.DiscountValue),
            _ => throw new ArgumentException("Loại giảm giá không được hỗ trợ.")
        };

        if (rule.MaxDiscount.HasValue && rule.MaxDiscount.Value > 0)
            discount = Math.Min(discount, rule.MaxDiscount.Value);

        return Math.Round(Math.Clamp(discount, 0m, subtotal), 2);
    }

    /// <summary>
    /// Tăng Voucher.UsedCount một cách nguyên tử (concurrency-safe) và ghi nhận VoucherUsage.
    /// Hỗ trợ cả khách vãng lai (customerId = null). Kiểm tra lại MaxUsesPerCustomer nếu có customerId.
    /// PHẢI được gọi bên trong một database transaction đang mở trên cùng scoped ApplicationDbContext.
    /// </summary>
    public async Task<VoucherUsage> RedeemVoucherAtomicallyAsync(
        int voucherId,
        int? customerId,
        int bookingId,
        decimal discountAmount,
        DateTime utcNow,
        CancellationToken ct = default)
    {
        if (customerId.HasValue)
        {
            var maxPerCustomer = await _db.Vouchers
                .AsNoTracking()
                .Where(v => v.VoucherId == voucherId)
                .Select(v => v.MaxUsesPerCustomer)
                .FirstOrDefaultAsync(ct);

            if (maxPerCustomer.HasValue)
            {
                var usedByCustomer = await _db.VoucherUsages
                    .CountAsync(u => u.VoucherId == voucherId && u.CustomerId == customerId.Value, ct);
                if (usedByCustomer >= maxPerCustomer.Value)
                    throw new ConflictException($"Bạn đã sử dụng hết {maxPerCustomer.Value} lượt cho phép của mã voucher này.");
            }
        }

        var updatedRows = await _db.Vouchers
            .Where(v => v.VoucherId == voucherId
                        && v.IsActive
                        && v.ExpiresAt >= utcNow
                        && v.UsedCount < v.MaxUses)
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(v => v.UsedCount, v => v.UsedCount + 1),
                ct);

        if (updatedRows == 0)
            throw new ConflictException("Mã voucher đã hết lượt sử dụng hoặc không còn hiệu lực.");

        var usage = new VoucherUsage
        {
            VoucherId = voucherId,
            CustomerId = customerId,
            BookingId = bookingId,
            DiscountAmount = Math.Max(0m, discountAmount),
            UsedAt = utcNow
        };
        _db.VoucherUsages.Add(usage);
        return usage;
    }

    /// <summary>
    /// Hoàn lượt voucher khi hủy vé hoặc hoàn tiền: xóa VoucherUsage của đơn và giảm Voucher.UsedCount nguyên tử (>= 0).
    /// PHẢI được gọi bên trong một database transaction đang mở.
    /// </summary>
    public static async Task<int> RestoreVoucherUsagesForBookingAsync(
        ApplicationDbContext context,
        int bookingId,
        CancellationToken ct = default)
    {
        var usages = await context.VoucherUsages
            .Where(u => u.BookingId == bookingId)
            .ToListAsync(ct);

        if (usages.Count == 0)
            return 0;

        var countsByVoucher = usages
            .GroupBy(u => u.VoucherId)
            .Select(g => new { VoucherId = g.Key, Count = g.Count() })
            .ToList();

        context.VoucherUsages.RemoveRange(usages);

        foreach (var item in countsByVoucher)
        {
            var dec = item.Count;
            await context.Vouchers
                .Where(v => v.VoucherId == item.VoucherId && v.UsedCount > 0)
                .ExecuteUpdateAsync(
                    setters => setters.SetProperty(
                        v => v.UsedCount,
                        v => v.UsedCount > dec ? v.UsedCount - dec : 0),
                    ct);
        }

        return usages.Count;
    }

    // ==================== HELPERS ====================

    private static byte ToIsoDayOfWeek(DateOnly date) =>
        date.DayOfWeek == System.DayOfWeek.Sunday ? (byte)7 : (byte)date.DayOfWeek;

    private static string FormatVietnameseDayOfWeek(byte dow) => dow switch
    {
        1 => "Thứ 2",
        2 => "Thứ 3",
        3 => "Thứ 4",
        4 => "Thứ 5",
        5 => "Thứ 6",
        6 => "Thứ 7",
        7 => "Chủ nhật",
        _ => $"Thứ {dow}"
    };

    private static void ValidatePromotionDates(DateOnly startDate, DateOnly endDate, bool isActive)
    {
        if (endDate < startDate)
            throw new BadRequestException("Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.");

        if (isActive && endDate < AppClock.LocalToday)
            throw new BadRequestException("Không thể để chương trình ở trạng thái hoạt động khi ngày kết thúc đã qua.");
    }

    private static string ValidateAndNormalizeRule(PromotionRuleUpsertDto dto)
    {
        var type = DiscountTypes.Normalize(dto.DiscountType)
            ?? throw new BadRequestException("Loại giảm giá chỉ nhận PERCENT, FIXED hoặc FIXED_PRICE.");

        if (dto.DiscountValue <= 0)
            throw new BadRequestException("Giá trị giảm phải lớn hơn 0.");

        if (type == DiscountTypes.Percent && dto.DiscountValue > 100)
            throw new BadRequestException("Giảm theo phần trăm không được vượt quá 100%.");

        if (dto.MaxDiscount.HasValue && dto.MaxDiscount.Value < 0)
            throw new BadRequestException("Mức giảm tối đa không được âm.");

        if (dto.MinTickets.HasValue && dto.MinTickets.Value < 1)
            throw new BadRequestException("Số lượng vé tối thiểu phải lớn hơn hoặc bằng 1.");

        if (dto.MinOrderAmount.HasValue && dto.MinOrderAmount.Value < 0)
            throw new BadRequestException("Giá trị đơn tối thiểu không được âm.");

        if (dto.DayOfWeek.HasValue && (dto.DayOfWeek.Value < 1 || dto.DayOfWeek.Value > 7))
            throw new BadRequestException("Thứ trong tuần chỉ nhận giá trị từ 1 (Thứ 2) đến 7 (Chủ nhật).");

        if (dto.StartTime.HasValue != dto.EndTime.HasValue)
            throw new BadRequestException("Phải nhập đầy đủ cả giờ bắt đầu và giờ kết thúc khung giờ chiếu (hoặc để trống cả hai).");

        if (dto.StartTime.HasValue && dto.EndTime.HasValue && dto.EndTime.Value <= dto.StartTime.Value)
            throw new BadRequestException("Giờ kết thúc khung giờ chiếu phải sau giờ bắt đầu.");

        return type;
    }

    private static PromotionRule BuildRule(PromotionRuleUpsertDto dto, string normalizedType) => new()
    {
        DiscountType = normalizedType,
        DiscountValue = dto.DiscountValue,
        MaxDiscount = dto.MaxDiscount,
        MinTickets = dto.MinTickets,
        MinOrderAmount = dto.MinOrderAmount,
        DayOfWeek = dto.DayOfWeek,
        StartTime = dto.StartTime,
        EndTime = dto.EndTime
    };

    private static string NormalizeVoucherCode(string raw)
    {
        var code = raw.Trim().ToUpperInvariant();
        if (code.Length is < 3 or > 30)
            throw new BadRequestException("Mã voucher phải có độ dài từ 3 đến 30 ký tự.");
        return code;
    }

    private static void ValidateVoucherLimits(int maxUses, int? maxUsesPerCustomer, int currentUsedCount)
    {
        if (maxUses <= 0)
            throw new BadRequestException("Số lượt sử dụng tối đa phải lớn hơn 0.");

        if (maxUses < currentUsedCount)
            throw new BadRequestException($"Số lượt sử dụng tối đa ({maxUses}) không được nhỏ hơn số lượt đã sử dụng ({currentUsedCount}).");

        if (maxUsesPerCustomer.HasValue && maxUsesPerCustomer.Value <= 0)
            throw new BadRequestException("Giới hạn lượt sử dụng mỗi khách hàng phải lớn hơn 0.");

        if (maxUsesPerCustomer.HasValue && maxUsesPerCustomer.Value > maxUses)
            throw new BadRequestException("Giới hạn lượt mỗi khách hàng không được lớn hơn tổng số lượt tối đa.");
    }

    private static bool AreRuleListsEquivalent(ICollection<PromotionRule> existing, List<PromotionRule> incoming)
    {
        if (existing.Count != incoming.Count) return false;
        var a = existing.OrderBy(r => r.RuleId).ToList();
        for (int i = 0; i < a.Count; i++)
        {
            var x = a[i];
            var y = incoming[i];
            if (!string.Equals(x.DiscountType, y.DiscountType, StringComparison.OrdinalIgnoreCase)
                || x.DiscountValue != y.DiscountValue
                || x.MaxDiscount != y.MaxDiscount
                || x.MinTickets != y.MinTickets
                || x.MinOrderAmount != y.MinOrderAmount
                || x.DayOfWeek != y.DayOfWeek
                || x.StartTime != y.StartTime
                || x.EndTime != y.EndTime)
            {
                return false;
            }
        }
        return true;
    }

    private static DateTime NormalizeUtc(DateTime dt) => dt.Kind switch
    {
        DateTimeKind.Utc => dt,
        DateTimeKind.Local => dt.ToUniversalTime(),
        _ => DateTime.SpecifyKind(dt, DateTimeKind.Utc)
    };

    private static DateTime EnsureUtc(DateTime dt) =>
        dt.Kind == DateTimeKind.Utc ? dt : DateTime.SpecifyKind(dt, DateTimeKind.Utc);

    private static bool? ResolveActiveFilter(bool? isActive, string? status)
    {
        if (isActive.HasValue) return isActive;
        if (string.IsNullOrWhiteSpace(status)) return null;
        if (string.Equals(status.Trim(), PromotionStatus.Active, StringComparison.OrdinalIgnoreCase)) return true;
        if (string.Equals(status.Trim(), PromotionStatus.Inactive, StringComparison.OrdinalIgnoreCase)) return false;
        return null;
    }

    private static PromotionRuleResponseDto ToRuleDto(PromotionRule r) => new()
    {
        RuleId = r.RuleId,
        PromotionId = r.PromotionId,
        DiscountType = r.DiscountType,
        DiscountValue = r.DiscountValue,
        MaxDiscount = r.MaxDiscount,
        MinTickets = r.MinTickets,
        MinOrderAmount = r.MinOrderAmount,
        DayOfWeek = r.DayOfWeek,
        StartTime = r.StartTime,
        EndTime = r.EndTime
    };

    private static PromotionResponseDto ToPromotionDto(Promotion p) => new()
    {
        PromotionId = p.PromotionId,
        Name = p.Name,
        StartDate = p.StartDate,
        EndDate = p.EndDate,
        IsActive = p.IsActive,
        IsStackable = p.IsStackable,
        VoucherCount = p.Vouchers.Count,
        TotalUsedCount = p.Vouchers.Sum(v => v.UsedCount),
        Rules = p.Rules.OrderBy(r => r.RuleId).Select(ToRuleDto).ToList(),
        Vouchers = p.Vouchers.OrderByDescending(v => v.VoucherId).Select(v => new VoucherSummaryDto
        {
            VoucherId = v.VoucherId,
            Code = v.Code,
            MaxUses = v.MaxUses,
            MaxUsesPerCustomer = v.MaxUsesPerCustomer,
            UsedCount = v.UsedCount,
            ExpiresAt = EnsureUtc(v.ExpiresAt),
            IsActive = v.IsActive
        }).ToList()
    };

    private static VoucherResponseDto ToVoucherDto(Voucher v) => new()
    {
        VoucherId = v.VoucherId,
        Code = v.Code,
        PromotionId = v.PromotionId,
        PromotionName = v.Promotion?.Name ?? string.Empty,
        PromotionStartDate = v.Promotion?.StartDate ?? default,
        PromotionEndDate = v.Promotion?.EndDate ?? default,
        PromotionIsActive = v.Promotion?.IsActive ?? false,
        PromotionIsStackable = v.Promotion?.IsStackable ?? false,
        MaxUses = v.MaxUses,
        MaxUsesPerCustomer = v.MaxUsesPerCustomer,
        UsedCount = v.UsedCount,
        ExpiresAt = EnsureUtc(v.ExpiresAt),
        IsActive = v.IsActive,
        Rules = v.Promotion?.Rules.OrderBy(r => r.RuleId).Select(ToRuleDto).ToList() ?? new()
    };
}
