using Backend.Constants;
using Backend.Common;
using Backend.DTOs;
using Backend.Models;
using Backend.Repositories;

namespace Backend.Services;

public interface IAccountService
{
    Task<PagedResult<AccountResponseDto>> SearchAsync(string? keyword, string? role, string? status, int? cinemaId, PageQuery paging, CancellationToken ct = default);
    Task<AccountResponseDto> GetAsync(int userId, CancellationToken ct = default);
    Task<AccountResponseDto> CreateAsync(CreateAccountDto dto, bool requirePassword, CancellationToken ct = default);
    Task<AccountResponseDto> UpdateAsync(int userId, UpdateAccountDto dto, CancellationToken ct = default);
    Task SoftDeleteAsync(int userId, CancellationToken ct = default);
    Task<AccountResponseDto> SetStatusAsync(int userId, string status, CancellationToken ct = default);
    Task<AccountResponseDto> ChangeRoleAsync(int userId, ChangeRoleDto dto, CancellationToken ct = default);
    Task<AccountResponseDto> GetMeAsync(CancellationToken ct = default);
    Task<AccountResponseDto> UpdateMeAsync(UpdateAccountDto dto, CancellationToken ct = default);
}

public class AccountService : IAccountService
{
    private readonly IAccountRepository _repo;
    private readonly ICinemaRepository _cinemas;
    private readonly ICurrentUser _current;

    public AccountService(IAccountRepository repo, ICinemaRepository cinemas, ICurrentUser current)
    {
        _repo = repo;
        _cinemas = cinemas;
        _current = current;
    }

    public async Task<PagedResult<AccountResponseDto>> SearchAsync(string? keyword, string? role, string? status, int? cinemaId, PageQuery paging, CancellationToken ct = default)
    {
        var (items, total) = await _repo.SearchAsync(keyword, role, status, cinemaId, paging, ct: ct);
        var dtos = items.Select(ToDto).ToList();
        var customerIds = dtos
            .Where(d => string.Equals(d.Role, AppRoles.Customer, StringComparison.OrdinalIgnoreCase))
            .Select(d => d.UserId)
            .ToList();
        if (customerIds.Count > 0)
        {
            var counts = await _repo.GetCustomerBookingCountsAsync(customerIds, ct);
            foreach (var dto in dtos.Where(d => string.Equals(d.Role, AppRoles.Customer, StringComparison.OrdinalIgnoreCase)))
            {
                dto.BookingsCount = counts.GetValueOrDefault(dto.UserId, 0);
            }
        }
        return PagedResult<AccountResponseDto>.Create(dtos, total, paging);
    }

    public async Task<AccountResponseDto> GetAsync(int userId, CancellationToken ct = default)
    {
        var acc = await _repo.GetDetailAsync(userId, ct: ct)
                  ?? throw new NotFoundException("Không tìm thấy tài khoản");
        var dto = ToDto(acc);
        if (string.Equals(dto.Role, AppRoles.Customer, StringComparison.OrdinalIgnoreCase))
        {
            var counts = await _repo.GetCustomerBookingCountsAsync(new[] { dto.UserId }, ct);
            dto.BookingsCount = counts.GetValueOrDefault(dto.UserId, 0);
        }
        return dto;
    }

    public async Task<AccountResponseDto> CreateAsync(CreateAccountDto dto, bool requirePassword, CancellationToken ct = default)
    {
        var role = NormalizeRole(dto.Role);
        if (role == AppRoles.Admin)
            throw new BadRequestException("Không được tạo thêm tài khoản Admin");

        var email = dto.Email.Trim();

        if (requirePassword && string.IsNullOrWhiteSpace(dto.Password))
            throw new BadRequestException("Mật khẩu khởi tạo không được để trống");

        if (await _repo.EmailExistsAsync(email, ct: ct))
            throw new ConflictException("Email đã được sử dụng");

        if (role is AppRoles.Manager or AppRoles.Staff)
        {
            if (dto.CinemaId == null) throw new BadRequestException("Vui lòng chọn rạp mà quản lý / nhân viên thuộc về");
            await EnsureCinemaExistsAsync(dto.CinemaId.Value, ct: ct);
        }

        var acc = new Account
        {
            FullName = dto.FullName.Trim(),
            Phone = dto.Phone?.Trim(),
            Email = email,
            Dob = dto.Dob,
            Gender = dto.Gender?.Trim(),
            Role = role,
            Status = AccountStatus.Active,
            PasswordHash = string.IsNullOrWhiteSpace(dto.Password) ? null : PasswordHasher.Hash(dto.Password)
        };

        switch (role)
        {
            case AppRoles.Manager:  acc.Manager = new Manager { CinemaId = dto.CinemaId }; break;
            case AppRoles.Staff:    acc.Staff = new Staff { CinemaId = dto.CinemaId }; break;
            case AppRoles.Customer: acc.Customer = new Customer(); break;
        }

        await _repo.AddAsync(acc, ct: ct);
        return await GetAsync(acc.UserId, ct: ct);
    }

    public async Task<AccountResponseDto> UpdateAsync(int userId, UpdateAccountDto dto, CancellationToken ct = default)
    {
        var acc = await GetEntityAsync(userId, ct: ct);

        acc.FullName = dto.FullName.Trim();
        acc.Phone = dto.Phone?.Trim();
        acc.Dob = dto.Dob;
        acc.Gender = dto.Gender?.Trim();

        if (dto.CinemaId.HasValue)
        {
            if (acc.Manager == null && acc.Staff == null)
                throw new BadRequestException("Chỉ quản lý và nhân viên mới gắn với rạp nên không thể đổi rạp");
            await EnsureCinemaExistsAsync(dto.CinemaId.Value, ct: ct);
            if (acc.Manager != null) acc.Manager.CinemaId = dto.CinemaId;
            if (acc.Staff != null) acc.Staff.CinemaId = dto.CinemaId;
        }

        await _repo.SaveAsync(ct: ct);
        return await GetAsync(userId, ct: ct);
    }

    /// <summary>
    /// Xóa mềm: giữ nguyên mọi dữ liệu liên quan, chỉ đặt Status = Inactive
    /// và xóa thông tin đăng nhập (PasswordHash) để tài khoản không đăng nhập được nữa.
    /// </summary>
    public async Task SoftDeleteAsync(int userId, CancellationToken ct = default)
    {
        var acc = await GetEntityAsync(userId, ct: ct);

        if (acc.UserId == _current.UserId)
            throw new ConflictException("Không thể tự xóa tài khoản của chính mình");
        if (acc.Status == AccountStatus.Inactive)
            throw new ConflictException("Tài khoản này đã bị vô hiệu hóa trước đó");

        acc.Status = AccountStatus.Inactive;
        await _repo.SaveAsync(ct: ct);
    }

    public async Task<AccountResponseDto> SetStatusAsync(int userId, string status, CancellationToken ct = default)
    {
        var normalized = AccountStatus.All.FirstOrDefault(
            s => string.Equals(s, status?.Trim(), StringComparison.OrdinalIgnoreCase))
            ?? throw new BadRequestException($"Trạng thái không hợp lệ. Chỉ chấp nhận: {string.Join(", ", AccountStatus.All)}");

        var acc = await GetEntityAsync(userId, ct: ct);

        if (acc.UserId == _current.UserId && normalized != AccountStatus.Active)
            throw new ConflictException("Không thể tự khóa hoặc xóa tài khoản của chính mình");

        if (normalized == AccountStatus.Inactive)
        {
            await SoftDeleteAsync(userId, ct);
            return await GetAsync(userId, ct: ct);
        }

        acc.Status = normalized;
        if (normalized == AccountStatus.Active && string.IsNullOrWhiteSpace(acc.PasswordHash))
        {
            acc.PasswordHash = PasswordHasher.Hash("Vibe1234!");
        }
        await _repo.SaveAsync(ct: ct);
        return await GetAsync(userId, ct: ct);
    }

    public async Task<AccountResponseDto> ChangeRoleAsync(int userId, ChangeRoleDto dto, CancellationToken ct = default)
    {
        var acc = await GetEntityAsync(userId, ct: ct);

        if (acc.Role == AppRoles.Admin)
            throw new ForbiddenException("Không thể thay đổi vai trò của Admin");

        var role = NormalizeRole(dto.Role);
        if (role == AppRoles.Admin)
            throw new BadRequestException("Không được gán vai trò Admin");

        int? cinemaId = dto.CinemaId ?? acc.Manager?.CinemaId ?? acc.Staff?.CinemaId;
        if (role is AppRoles.Manager or AppRoles.Staff)
        {
            if (cinemaId == null) throw new BadRequestException("Vui lòng chọn rạp mà quản lý / nhân viên thuộc về");
            await EnsureCinemaExistsAsync(cinemaId.Value, ct: ct);
        }

        // Đồng bộ các bảng hồ sơ theo vai trò mới (không bao giờ xóa hồ sơ Customer vì có thể có đơn đặt vé)
        if (role != AppRoles.Manager && acc.Manager != null) { _repo.RemoveManager(acc.Manager); acc.Manager = null; }
        if (role != AppRoles.Staff && acc.Staff != null)     { _repo.RemoveStaff(acc.Staff); acc.Staff = null; }

        if (role == AppRoles.Manager)
        {
            if (acc.Manager == null) acc.Manager = new Manager { CinemaId = cinemaId };
            else acc.Manager.CinemaId = cinemaId;
        }
        else if (role == AppRoles.Staff)
        {
            if (acc.Staff == null) acc.Staff = new Staff { CinemaId = cinemaId };
            else acc.Staff.CinemaId = cinemaId;
        }
        else if (role == AppRoles.Customer && acc.Customer == null)
        {
            acc.Customer = new Customer();
        }

        acc.Role = role;
        await _repo.SaveAsync(ct: ct);
        return await GetAsync(userId, ct: ct);
    }

    public Task<AccountResponseDto> GetMeAsync(CancellationToken ct = default) => GetAsync(_current.UserId, ct: ct);

    public Task<AccountResponseDto> UpdateMeAsync(UpdateAccountDto dto, CancellationToken ct = default)
    {
        dto.CinemaId = null;   // không tự đổi rạp của mình
        return UpdateAsync(_current.UserId, dto, ct: ct);
    }

    // ---------- helpers ----------
    private async Task<Account> GetEntityAsync(int userId, CancellationToken ct = default) =>
        await _repo.GetByIdAsync(userId, ct: ct) ?? throw new NotFoundException("Không tìm thấy tài khoản");

    private async Task EnsureCinemaExistsAsync(int cinemaId, CancellationToken ct = default)
    {
        if (!await _cinemas.ExistsAsync(cinemaId, ct: ct))
            throw new BadRequestException("Rạp được chọn không tồn tại");
    }

    private static string NormalizeRole(string? role)
    {
        var match = AppRoles.All.FirstOrDefault(r => string.Equals(r, role?.Trim(), StringComparison.OrdinalIgnoreCase));
        return match ?? throw new BadRequestException("Vai trò không hợp lệ (Admin, Manager, Staff hoặc Customer)");
    }

    private static AccountResponseDto ToDto(Account a)
    {
        var cinema = a.Manager?.Cinema ?? a.Staff?.Cinema;
        return new AccountResponseDto
        {
            UserId = a.UserId,
            CustomerId = a.Customer?.CustomerId,
            FullName = a.FullName,
            Phone = a.Phone,
            Email = a.Email,
            Dob = a.Dob,
            Gender = a.Gender,
            Role = a.Role,
            Status = a.Status,
            CinemaId = a.Manager?.CinemaId ?? a.Staff?.CinemaId,
            CinemaName = cinema?.CinemaName
        };
    }
}
