using System.Security.Claims;
using Backend.Constants;

namespace Backend.Common;

public interface ICurrentUser
{
    int UserId { get; }
    string Role { get; }
    int? CinemaId { get; }
    bool IsAdmin { get; }
    bool IsManager { get; }
    bool IsStaff { get; }

    /// <summary>Admin -> null (toàn chuỗi). Quản lý / Nhân viên -> id rạp của mình. Vai trò khác -> 403.</summary>
    int? ScopeCinemaId();

    /// <summary>Ném 403 nếu người dùng không được thao tác trên rạp này.</summary>
    void EnsureCinemaAccess(int? cinemaId);
}

public class CurrentUser : ICurrentUser
{
    private readonly ClaimsPrincipal? _user;

    public CurrentUser(IHttpContextAccessor accessor) => _user = accessor.HttpContext?.User;

    public int UserId =>
        int.TryParse(_user?.FindFirst("sub")?.Value ?? _user?.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
            ? id
            : throw new UnauthorizedException("Chưa đăng nhập");

    public string Role => _user?.FindFirst("role")?.Value ?? _user?.FindFirstValue(ClaimTypes.Role) ?? "";

    public int? CinemaId =>
        int.TryParse(_user?.FindFirst("cinemaId")?.Value, out var id) ? id : null;

    public bool IsAdmin => string.Equals(Role, AppRoles.Admin, StringComparison.OrdinalIgnoreCase);
    public bool IsManager => string.Equals(Role, AppRoles.Manager, StringComparison.OrdinalIgnoreCase);
    public bool IsStaff => string.Equals(Role, AppRoles.Staff, StringComparison.OrdinalIgnoreCase);

    public int? ScopeCinemaId()
    {
        if (IsAdmin) return null;
        if (IsManager || IsStaff)
            return CinemaId ?? throw new ForbiddenException("Tài khoản chưa được gán rạp");
        throw new ForbiddenException("Bạn không có quyền thực hiện thao tác này");
    }

    public void EnsureCinemaAccess(int? cinemaId)
    {
        var scope = ScopeCinemaId();
        if (scope != null && scope != cinemaId)
            throw new ForbiddenException("Bạn chỉ được thao tác trong rạp mình phụ trách");
    }
}
