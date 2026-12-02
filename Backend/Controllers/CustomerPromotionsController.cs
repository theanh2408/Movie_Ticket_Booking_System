using Backend.Common;
using Backend.DTOs;
using Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Controllers;

/// <summary>API công khai (chỉ đọc) để khách hàng khám phá chương trình khuyến mãi.</summary>
[ApiController]
[Route("api/public/promotions")]
[AllowAnonymous]
public class CustomerPromotionsController : ControllerBase
{
    private readonly IPromotionService _service;

    public CustomerPromotionsController(IPromotionService service) => _service = service;

    /// <summary>Danh sách chương trình khuyến mãi công khai (lọc theo trạng thái all/ongoing/upcoming/ended và từ khóa).</summary>
    [HttpGet]
    public async Task<ActionResult<PagedResult<CustomerPromotionDto>>> List(
        [FromQuery] string? keyword,
        [FromQuery] string? status,
        [FromQuery] PageQuery paging,
        CancellationToken ct = default) =>
        Ok(await _service.SearchPublicPromotionsAsync(keyword, status, paging, ct));

    /// <summary>Chi tiết một chương trình khuyến mãi công khai theo ID.</summary>
    [HttpGet("{id:int}")]
    public async Task<ActionResult<CustomerPromotionDto>> Get(int id, CancellationToken ct = default) =>
        Ok(await _service.GetPublicPromotionAsync(id, ct));
}
