using System.ComponentModel.DataAnnotations;

namespace Backend.DTOs;

public class BookingListItemDto
{
    public int BookingId { get; set; }
    public int? CustomerId { get; set; }
    public string? CustomerName { get; set; }
    public string? CustomerPhone { get; set; }
    public DateTime? CreatedDate { get; set; }
    public decimal? DiscountAmount { get; set; }
    public decimal? TotalAmount { get; set; }
    public string? Status { get; set; }
    public string? Channel { get; set; }
    public string? PaymentMethod { get; set; }
    public string? VoucherCode { get; set; }
    public string? MovieTitle { get; set; }
    public string? CinemaName { get; set; }
    public string? RoomName { get; set; }
    public DateOnly? ShowDate { get; set; }
    public TimeOnly? StartTime { get; set; }
    public int TicketCount { get; set; }
}

public class TicketDto
{
    public int TicketId { get; set; }
    public string? SeatCode { get; set; }
    public decimal? Price { get; set; }
    public string? Status { get; set; }
}
public class BookingDetailDto
{
    public int BookingId { get; set; }
    public string? Status { get; set; }
    public DateTime? CreatedDate { get; set; }
    public DateTime? ExpiredAt { get; set; }
    public decimal? SubTotal { get; set; }
    public decimal? DiscountAmount { get; set; }
    public decimal? TotalAmount { get; set; }

    public int? CustomerId { get; set; }
    public string? CustomerName { get; set; }
    public string? CustomerPhone { get; set; }
    public string? CustomerEmail { get; set; }

    public string? MovieTitle { get; set; }
    public string? CinemaName { get; set; }
    public string? RoomName { get; set; }
    public DateOnly? ShowDate { get; set; }
    public TimeOnly? StartTime { get; set; }

    public List<TicketDto> Tickets { get; set; } = new();
    public List<PaymentDto> Payments { get; set; } = new();
    public int? InvoiceId { get; set; }
    public string? VoucherCode { get; set; }
    public string? PromotionName { get; set; }
    public List<string> VoucherCodes { get; set; } = new();
    public List<BookingVoucherDto> AppliedVouchers { get; set; } = new();
}

public class BookingVoucherDto
{
    public string Code { get; set; } = string.Empty;
    public string? PromotionName { get; set; }
    public decimal DiscountAmount { get; set; }
}

public class LoginDto
{
    [Required(ErrorMessage = "Email không được để trống"), EmailAddress(ErrorMessage = "Email không hợp lệ")]
    public string Email { get; set; } = string.Empty;

    [Required(ErrorMessage = "Mật khẩu không được để trống")]
    public string Password { get; set; } = string.Empty;
}

public class LoginResponseDto
{
    public string Token { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
    public int UserId { get; set; }
    public string? FullName { get; set; }
    public string Role { get; set; } = string.Empty;
    public int? CinemaId { get; set; }
}

public class CreateAccountDto
{
    [Required(ErrorMessage = "Họ tên không được để trống"), StringLength(100)]
    public string FullName { get; set; } = string.Empty;

    // MinimumLength = 9 để chặn chuỗi rỗng "" (RegularExpression bỏ qua chuỗi rỗng); null (không nhập) vẫn hợp lệ
    [StringLength(15, MinimumLength = 9, ErrorMessage = "Số điện thoại phải từ 9 đến 15 chữ số")]
    [RegularExpression(@"^\+?\d{9,15}$", ErrorMessage = "Số điện thoại không hợp lệ")]
    public string? Phone { get; set; }

    [Required(ErrorMessage = "Email không được để trống"), EmailAddress(ErrorMessage = "Email không hợp lệ"), StringLength(255)]
    public string Email { get; set; } = string.Empty;

    public DateOnly? Dob { get; set; }

    [StringLength(20)]
    public string? Gender { get; set; }

    [MinLength(6, ErrorMessage = "Mật khẩu tối thiểu 6 ký tự")]
    public string? Password { get; set; }

    /// <summary>Manager | Staff | Customer (không được tạo thêm Admin). Bị bỏ qua ở API khách hàng / nhân viên.</summary>
    public string? Role { get; set; }

    /// <summary>Bắt buộc khi vai trò là Manager hoặc Staff (khách hàng không gắn rạp)</summary>
    public int? CinemaId { get; set; }
}

/// <summary>Dùng cho sửa tài khoản / khách hàng / nhân viên. Không cho sửa email.</summary>
public class UpdateAccountDto
{
    [Required(ErrorMessage = "Họ tên không được để trống"), StringLength(100)]
    public string FullName { get; set; } = string.Empty;

    // MinimumLength = 9 để chặn chuỗi rỗng "" (RegularExpression bỏ qua chuỗi rỗng); null (không nhập) vẫn hợp lệ
    [StringLength(15, MinimumLength = 9, ErrorMessage = "Số điện thoại phải từ 9 đến 15 chữ số")]
    [RegularExpression(@"^\+?\d{9,15}$", ErrorMessage = "Số điện thoại không hợp lệ")]
    public string? Phone { get; set; }

    public DateOnly? Dob { get; set; }

    [StringLength(20)]
    public string? Gender { get; set; }

    /// <summary>Chỉ Admin mới đổi được rạp của quản lý/nhân viên</summary>
    public int? CinemaId { get; set; }
}

public class ChangeRoleDto
{
    [Required(ErrorMessage = "Vai trò không được để trống")]
    public string Role { get; set; } = string.Empty;

    public int? CinemaId { get; set; }
}

public class SetAccountStatusDto
{
    [Required(ErrorMessage = "Trạng thái không được để trống")]
    public string Status { get; set; } = string.Empty;
}

public class AccountResponseDto
{
    public int UserId { get; set; }
    public int? CustomerId { get; set; }
    public string? FullName { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public DateOnly? Dob { get; set; }
    public string? Gender { get; set; }
    public string? Role { get; set; }
    public string? Status { get; set; }
    public int? CinemaId { get; set; }
    public string? CinemaName { get; set; }
    public int? BookingsCount { get; set; }
}

/// <summary>Đặt vé tại quầy (Staff): luồng giống Customer nhưng thanh toán ngay tại quầy.</summary>
public class CounterBookingDto
{
    [Range(1, int.MaxValue, ErrorMessage = "Vui lòng chọn suất chiếu")]
    public int ShowtimeId { get; set; }

    /// <summary>Danh sách SeatId (lấy từ GET /api/showtimes/{id}/seat-map), tối đa 8 ghế</summary>
    [Required, MinLength(1, ErrorMessage = "Vui lòng chọn ít nhất 1 ghế")]
    public List<int> SeatIds { get; set; } = new();

    /// <summary>Để trống = khách vãng lai</summary>
    public int? CustomerId { get; set; }

    public string? PromotionCode { get; set; }

    /// <summary>Danh sách mã voucher áp dụng cộng dồn (tối đa 5 mã). Nếu truyền sẽ ưu tiên dùng thay cho PromotionCode.</summary>
    public List<string>? PromotionCodes { get; set; }

    /// <summary>Mặc định Cash (tiền mặt)</summary>
    [StringLength(50)]
    public string? PaymentMethod { get; set; }
}

public class CounterBookingResultDto
{
    public BookingDetailDto Booking { get; set; } = new();
    public int InvoiceId { get; set; }
    public string QrToken { get; set; } = string.Empty;
}

public class TokenDto
{
    [Required(ErrorMessage = "Vui lòng nhập mã QR / mã vé")]
    public string Token { get; set; } = string.Empty;
}

public class TicketCheckResultDto
{
    public bool IsValid { get; set; }
    public string? Reason { get; set; }
    public int? BookingId { get; set; }
    public string? MovieTitle { get; set; }
    public string? CinemaName { get; set; }
    public string? RoomName { get; set; }
    public DateOnly? ShowDate { get; set; }
    public TimeOnly? StartTime { get; set; }
    public List<TicketDto> Tickets { get; set; } = new();
}
