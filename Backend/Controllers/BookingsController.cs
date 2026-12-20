using Backend.Constants;
using Backend.DTOs;
using Backend.Models;
using Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Controllers;

/// <summary>UC-6.2, 6.6 Xem / tìm kiếm đơn đặt vé (Admin: toàn chuỗi; Quản lý: rạp của mình)</summary>
[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = AppRoles.AdminOrManager)]
public class BookingsController : ControllerBase
{
    private readonly IBookingService _service;

    public BookingsController(IBookingService service) => _service = service;

    /// <summary>Tìm kiếm & lọc nâng cao đơn đặt vé (keyword, rạp, trạng thái, khoảng ngày, phim, khoảng tiền, PTTT, kênh bán, voucher).</summary>
    [HttpGet]
    public async Task<ActionResult<PagedResult<BookingListItemDto>>> Search(
        [FromQuery] int? cinemaId,
        [FromQuery] string? keyword,
        [FromQuery] string? status,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        [FromQuery] int? movieId,
        [FromQuery] decimal? minAmount,
        [FromQuery] decimal? maxAmount,
        [FromQuery] string? paymentMethod,
        [FromQuery] string? channel,
        [FromQuery] bool? hasVoucher,
        [FromQuery] PageQuery paging,
        CancellationToken ct = default) =>
        Ok(await _service.SearchAsync(
            cinemaId,
            keyword,
            status,
            from,
            to,
            movieId,
            minAmount,
            maxAmount,
            paymentMethod,
            channel,
            hasVoucher,
            paging,
            ct: ct));

    [HttpGet("{id:int}")]
    public async Task<ActionResult<BookingDetailDto>> Get(int id, CancellationToken ct = default) => Ok(await _service.GetAsync(id, ct: ct));

    [HttpPost("{id:int}/cancel")]
    [Authorize(Roles = AppRoles.AdminOnly)]
    public async Task<ActionResult<BookingDetailDto>> CancelPending(int id, CancellationToken ct = default) =>
        Ok(await _service.CancelPendingAsync(id, ct: ct));

    [HttpPost("{id:int}/refund")]
    [Authorize(Roles = AppRoles.AdminOnly)]
    public async Task<ActionResult<BookingDetailDto>> Refund(int id, CancellationToken ct = default) =>
        Ok(await _service.RefundAsync(id, ct: ct));
}
