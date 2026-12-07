using Backend.Constants;
using Backend.DTOs;
using Backend.Models;
using Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Controllers;

/// <summary>UC-2.x Quản lý khách hàng (Admin, Quản lý; Staff được tìm & tạo nhanh khách hàng tại quầy). Route dùng UserId.</summary>
[ApiController]
[Route("api/admin/customers")]
[Authorize(Roles = AppRoles.AdminManagerStaff)]
public class CustomersController : ControllerBase
{
    private readonly ICustomerService _service;
    private readonly IInvoiceService _invoices;

    public CustomersController(ICustomerService service, IInvoiceService invoices)
    {
        _service = service;
        _invoices = invoices;
    }

    /// <summary>Phân trang: page, pageSize; sắp xếp: sortBy (id, fullName, email, role, status), sortDir.</summary>
    [HttpGet]
    public async Task<ActionResult<PagedResult<AccountResponseDto>>> Search(
        [FromQuery] string? keyword, [FromQuery] string? status, [FromQuery] PageQuery paging, CancellationToken ct = default) =>
        Ok(await _service.SearchAsync(keyword, status, paging, ct: ct));

    [HttpGet("{userId:int}")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<ActionResult<AccountResponseDto>> Get(int userId, CancellationToken ct = default) => Ok(await _service.GetAsync(userId, ct: ct));

    /// <summary>Lấy danh sách hóa đơn (lịch sử đặt vé đã phát hành hóa đơn) của khách hàng theo UserId.</summary>
    [HttpGet("{userId:int}/invoices")]
    public async Task<ActionResult<PagedResult<InvoiceListItemDto>>> GetInvoices(
        int userId, [FromQuery] PageQuery paging, CancellationToken ct = default) =>
        Ok(await _invoices.GetByCustomerUserIdAsync(userId, paging, ct: ct));

    /// <summary>Thêm khách hàng. Password không bắt buộc (khách có thể tự đăng ký mật khẩu sau).</summary>
    [HttpPost]
    public async Task<ActionResult<AccountResponseDto>> Create([FromBody] CreateAccountDto dto, CancellationToken ct = default)
    {
        var created = await _service.CreateAsync(dto, ct: ct);
        return CreatedAtAction(nameof(Get), new { userId = created.UserId }, created);
    }

    [HttpPut("{userId:int}")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<ActionResult<AccountResponseDto>> Update(int userId, [FromBody] UpdateAccountDto dto, CancellationToken ct = default) =>
        Ok(await _service.UpdateAsync(userId, dto, ct: ct));

    [HttpDelete("{userId:int}")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<IActionResult> Delete(int userId, CancellationToken ct = default)
    {
        await _service.DeleteAsync(userId, ct: ct);
        return NoContent();
    }
}
