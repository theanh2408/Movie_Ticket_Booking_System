using Backend.Common;
using Backend.Constants;
using Backend.DTOs;
using Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Controllers;

/// <summary>Quản lý mã Voucher và lịch sử sử dụng Voucher</summary>
[ApiController]
[Route("api/[controller]")]
public class VouchersController : ControllerBase
{
    private readonly IPromotionService _service;

    public VouchersController(IPromotionService service) => _service = service;

    [HttpGet]
    [Authorize(Roles = AppRoles.AdminManagerStaff)]
    public async Task<ActionResult<PagedResult<VoucherResponseDto>>> Search(
        [FromQuery] string? keyword,
        [FromQuery] int? promotionId,
        [FromQuery] bool? isActive,
        [FromQuery] string? status,
        [FromQuery] PageQuery paging,
        CancellationToken ct = default) =>
        Ok(await _service.SearchVouchersAsync(keyword, promotionId, isActive, status, paging, ct: ct));

    [HttpGet("{id:int}")]
    [Authorize(Roles = AppRoles.AdminManagerStaff)]
    public async Task<ActionResult<VoucherResponseDto>> Get(int id, CancellationToken ct = default) =>
        Ok(await _service.GetVoucherAsync(id, ct: ct));

    [HttpPost]
    [Authorize(Roles = AppRoles.AdminOnly)]
    public async Task<ActionResult<VoucherResponseDto>> Create([FromBody] VoucherUpsertDto dto, CancellationToken ct = default)
    {
        var created = await _service.CreateVoucherAsync(dto, ct: ct);
        return CreatedAtAction(nameof(Get), new { id = created.VoucherId }, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = AppRoles.AdminOnly)]
    public async Task<ActionResult<VoucherResponseDto>> Update(int id, [FromBody] VoucherUpsertDto dto, CancellationToken ct = default) =>
        Ok(await _service.UpdateVoucherAsync(id, dto, ct: ct));

    [HttpDelete("{id:int}")]
    [Authorize(Roles = AppRoles.AdminOnly)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct = default)
    {
        await _service.DeleteVoucherAsync(id, ct: ct);
        return NoContent();
    }

    [HttpPatch("{id:int}/status")]
    [Authorize(Roles = AppRoles.AdminOnly)]
    public async Task<ActionResult<VoucherResponseDto>> UpdateStatus(int id, [FromBody] PromotionStatusDto dto, CancellationToken ct = default)
    {
        bool isActive;
        if (dto.IsActive.HasValue)
            isActive = dto.IsActive.Value;
        else if (string.Equals(dto.Status?.Trim(), PromotionStatus.Active, StringComparison.OrdinalIgnoreCase))
            isActive = true;
        else if (string.Equals(dto.Status?.Trim(), PromotionStatus.Inactive, StringComparison.OrdinalIgnoreCase))
            isActive = false;
        else
            throw new BadRequestException("Trạng thái phải là IsActive (true/false) hoặc Status (Active/Inactive).");

        return Ok(await _service.UpdateVoucherStatusAsync(id, isActive, ct: ct));
    }

    [HttpGet("{id:int}/usages")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<ActionResult<List<VoucherUsageResponseDto>>> GetUsages(int id, CancellationToken ct = default) =>
        Ok(await _service.GetVoucherUsagesAsync(id, ct: ct));

    [HttpPost("validate")]
    [Authorize]
    public async Task<ActionResult<ApplyPromotionResultDto>> Validate([FromBody] ApplyPromotionDto dto, CancellationToken ct = default) =>
        Ok(await _service.ApplyAsync(dto, ct: ct));
}
