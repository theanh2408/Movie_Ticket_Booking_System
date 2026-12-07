using Backend.Constants;
using Backend.DTOs;
using Backend.Models;
using Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Controllers;

/// <summary>UC-3.x Quản lý nhân viên (Role = Staff; Admin và Quản lý). Route dùng UserId.</summary>
[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = AppRoles.AdminOrManager)]
public class StaffController : ControllerBase
{
    private readonly IStaffService _service;
    private readonly IBookingService _bookings;

    public StaffController(IStaffService service, IBookingService bookings)
    {
        _service = service;
        _bookings = bookings;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<AccountResponseDto>>> Search(
        [FromQuery] string? keyword, [FromQuery] string? status, [FromQuery] PageQuery paging, CancellationToken ct = default) =>
        Ok(await _service.SearchAsync(keyword, status, paging, ct: ct));

    [HttpGet("{userId:int}")]
    public async Task<ActionResult<AccountResponseDto>> Get(int userId, CancellationToken ct = default) => Ok(await _service.GetAsync(userId, ct: ct));

    /// <summary>Lấy lịch sử đơn đặt vé do nhân viên tạo hoặc xử lý thanh toán (POS).</summary>
    [HttpGet("{userId:int}/bookings")]
    public async Task<ActionResult<PagedResult<BookingListItemDto>>> GetBookings(
        int userId, [FromQuery] PageQuery paging, CancellationToken ct = default)
    {
        await _service.GetAsync(userId, ct: ct);
        return Ok(await _bookings.GetByStaffUserIdAsync(userId, paging, ct: ct));
    }

    [HttpPost]
    public async Task<ActionResult<AccountResponseDto>> Create([FromBody] CreateAccountDto dto, CancellationToken ct = default)
    {
        var created = await _service.CreateAsync(dto, ct: ct);
        return CreatedAtAction(nameof(Get), new { userId = created.UserId }, created);
    }

    [HttpPut("{userId:int}")]
    public async Task<ActionResult<AccountResponseDto>> Update(int userId, [FromBody] UpdateAccountDto dto, CancellationToken ct = default) =>
        Ok(await _service.UpdateAsync(userId, dto, ct: ct));

    [HttpDelete("{userId:int}")]
    public async Task<IActionResult> Delete(int userId, CancellationToken ct = default)
    {
        await _service.DeleteAsync(userId, ct: ct);
        return NoContent();
    }
}
