using Backend.Common;
using Backend.Constants;
using Backend.DTOs;
using Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Controllers;

/// <summary>UC-10.x Chương trình khuyến mãi & điều kiện khuyến mãi (Promotion & PromotionRule)</summary>
[ApiController]
[Route("api/[controller]")]
public class PromotionsController : ControllerBase
{
    private readonly IPromotionService _service;
    private readonly IFileStorageService _fileStorageService;

    public PromotionsController(IPromotionService service, IFileStorageService fileStorageService)
    {
        _service = service;
        _fileStorageService = fileStorageService;
    }

    /// <summary>Tải lên ảnh banner cho chương trình khuyến mãi (tối đa 5MB, .jpg/.jpeg/.png/.webp)</summary>
    [HttpPost("banner")]
    [Authorize(Roles = AppRoles.AdminOnly)]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(6 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 6 * 1024 * 1024)]
    public async Task<IActionResult> UploadBanner(IFormFile file, CancellationToken ct = default)
    {
        try
        {
            var bannerUrl = await _fileStorageService.SavePromotionBannerAsync(file, ct);
            return Ok(new { bannerUrl });
        }
        catch (ArgumentException ex)
        {
            throw new BadRequestException(ex.Message);
        }
    }

    [HttpGet]
    [Authorize(Roles = AppRoles.AdminManagerStaff)]
    public async Task<ActionResult<PagedResult<PromotionResponseDto>>> Search(
        [FromQuery] string? keyword,
        [FromQuery] bool? isActive,
        [FromQuery] string? status,
        [FromQuery] PageQuery paging,
        CancellationToken ct = default) =>
        Ok(await _service.SearchAsync(keyword, isActive, status, paging, ct: ct));

    [HttpGet("{id:int}")]
    [Authorize(Roles = AppRoles.AdminManagerStaff)]
    public async Task<ActionResult<PromotionResponseDto>> Get(int id, CancellationToken ct = default) =>
        Ok(await _service.GetAsync(id, ct: ct));

    [HttpPost]
    [Authorize(Roles = AppRoles.AdminOnly)]
    public async Task<ActionResult<PromotionResponseDto>> Create([FromBody] PromotionUpsertDto dto, CancellationToken ct = default)
    {
        var created = await _service.CreateAsync(dto, ct: ct);
        return CreatedAtAction(nameof(Get), new { id = created.PromotionId }, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = AppRoles.AdminOnly)]
    public async Task<ActionResult<PromotionResponseDto>> Update(int id, [FromBody] PromotionUpsertDto dto, CancellationToken ct = default) =>
        Ok(await _service.UpdateAsync(id, dto, ct: ct));

    [HttpDelete("{id:int}")]
    [Authorize(Roles = AppRoles.AdminOnly)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct = default)
    {
        await _service.DeleteAsync(id, ct: ct);
        return NoContent();
    }

    /// <summary>Bật/tắt chương trình khuyến mãi (IsActive: true | false, hỗ trợ tương thích ngược Status: Active | Inactive)</summary>
    [HttpPatch("{id:int}/status")]
    [Authorize(Roles = AppRoles.AdminOnly)]
    public async Task<ActionResult<PromotionResponseDto>> UpdateStatus(int id, [FromBody] PromotionStatusDto dto, CancellationToken ct = default)
    {
        var isActive = ResolveIsActive(dto);
        return Ok(await _service.UpdateStatusAsync(id, isActive, ct: ct));
    }

    // ==================== PROMOTION RULES ====================

    [HttpPost("{promotionId:int}/rules")]
    [Authorize(Roles = AppRoles.AdminOnly)]
    public async Task<ActionResult<PromotionRuleResponseDto>> AddRule(
        int promotionId,
        [FromBody] PromotionRuleUpsertDto dto,
        CancellationToken ct = default)
    {
        var created = await _service.AddRuleAsync(promotionId, dto, ct: ct);
        return StatusCode(201, created);
    }

    [HttpPut("{promotionId:int}/rules/{ruleId:int}")]
    [Authorize(Roles = AppRoles.AdminOnly)]
    public async Task<ActionResult<PromotionRuleResponseDto>> UpdateRule(
        int promotionId,
        int ruleId,
        [FromBody] PromotionRuleUpsertDto dto,
        CancellationToken ct = default) =>
        Ok(await _service.UpdateRuleAsync(promotionId, ruleId, dto, ct: ct));

    [HttpDelete("{promotionId:int}/rules/{ruleId:int}")]
    [Authorize(Roles = AppRoles.AdminOnly)]
    public async Task<IActionResult> DeleteRule(int promotionId, int ruleId, CancellationToken ct = default)
    {
        await _service.DeleteRuleAsync(promotionId, ruleId, ct: ct);
        return NoContent();
    }

    /// <summary>Kiểm tra mã voucher và tính số tiền giảm</summary>
    [HttpPost("validate")]
    [Authorize]
    public async Task<ActionResult<ApplyPromotionResultDto>> Validate([FromBody] ApplyPromotionDto dto, CancellationToken ct = default) =>
        Ok(await _service.ApplyAsync(dto, ct: ct));

    private static bool ResolveIsActive(PromotionStatusDto dto)
    {
        if (dto.IsActive.HasValue) return dto.IsActive.Value;
        if (!string.IsNullOrWhiteSpace(dto.Status))
        {
            if (string.Equals(dto.Status.Trim(), PromotionStatus.Active, StringComparison.OrdinalIgnoreCase)) return true;
            if (string.Equals(dto.Status.Trim(), PromotionStatus.Inactive, StringComparison.OrdinalIgnoreCase)) return false;
        }
        throw new BadRequestException("Trạng thái phải là IsActive (true/false) hoặc Status (Active/Inactive).");
    }
}
