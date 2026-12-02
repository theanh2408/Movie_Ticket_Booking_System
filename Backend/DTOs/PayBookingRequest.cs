using System.ComponentModel.DataAnnotations;

namespace Backend.DTOs;

public class PayBookingRequest
{
    [Required]
    public string PaymentMethod { get; set; } = string.Empty;

    public string? PromoCode { get; set; }

    /// <summary>Danh sách mã voucher áp dụng cộng dồn (nếu dùng nhiều mã).</summary>
    public List<string>? PromoCodes { get; set; }

    /// <summary>
    /// Kết quả thanh toán mô phỏng: "Success" (mặc định) hoặc "Failed".
    /// </summary>
    public string? Result { get; set; }
}
