using System.ComponentModel.DataAnnotations;

namespace Backend.DTOs;

public class ApplyPromotionRequest
{
    [StringLength(30)]
    public string? Code { get; set; }

    /// <summary>Danh sách mã voucher muốn áp dụng cộng dồn (tối đa 5 mã mỗi đơn).</summary>
    public List<string>? Codes { get; set; }
}
