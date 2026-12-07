using System.ComponentModel.DataAnnotations;

namespace Backend.DTOs;

public class PromotionRuleUpsertDto
{
    /// <summary>PERCENT | FIXED | FIXED_PRICE</summary>
    [Required(ErrorMessage = "Loại giảm giá không được để trống")]
    public string DiscountType { get; set; } = string.Empty;

    [Range(0.01, 1000000000, ErrorMessage = "Giá trị giảm phải lớn hơn 0")]
    public decimal DiscountValue { get; set; }

    [Range(0, 1000000000, ErrorMessage = "Mức giảm tối đa không hợp lệ")]
    public decimal? MaxDiscount { get; set; }

    [Range(1, 100, ErrorMessage = "Số vé tối thiểu phải lớn hơn 0")]
    public int? MinTickets { get; set; }

    [Range(0, 1000000000, ErrorMessage = "Đơn tối thiểu không được âm")]
    public decimal? MinOrderAmount { get; set; }

    /// <summary>1 = Thứ 2 .. 7 = Chủ nhật (ISO-8601), null = mọi ngày</summary>
    [Range(1, 7, ErrorMessage = "Thứ trong tuần phải từ 1 đến 7")]
    public byte? DayOfWeek { get; set; }

    /// <summary>Khung giờ chiếu bắt đầu (HH:mm hoặc HH:mm:ss)</summary>
    public TimeOnly? StartTime { get; set; }

    /// <summary>Khung giờ chiếu kết thúc (HH:mm hoặc HH:mm:ss)</summary>
    public TimeOnly? EndTime { get; set; }
}

public class PromotionRuleResponseDto
{
    public int RuleId { get; set; }
    public int PromotionId { get; set; }
    public string DiscountType { get; set; } = string.Empty;
    public decimal DiscountValue { get; set; }
    public decimal? MaxDiscount { get; set; }
    public int? MinTickets { get; set; }
    public decimal? MinOrderAmount { get; set; }
    public byte? DayOfWeek { get; set; }
    public TimeOnly? StartTime { get; set; }
    public TimeOnly? EndTime { get; set; }
}

public class PromotionInlineVoucherDto
{
    public int? VoucherId { get; set; }

    [Required(ErrorMessage = "Mã voucher không được để trống"), StringLength(30, MinimumLength = 3, ErrorMessage = "Mã voucher từ 3 đến 30 ký tự")]
    public string Code { get; set; } = string.Empty;

    [Range(1, int.MaxValue, ErrorMessage = "Số lượt sử dụng tối đa phải lớn hơn 0")]
    public int MaxUses { get; set; }

    [Range(1, int.MaxValue, ErrorMessage = "Giới hạn lượt mỗi khách hàng phải lớn hơn 0")]
    public int? MaxUsesPerCustomer { get; set; }

    [Required(ErrorMessage = "Thời hạn sử dụng không được để trống")]
    public DateTime ExpiresAt { get; set; }

    public bool IsActive { get; set; } = true;
}

public class PromotionUpsertDto
{
    [Required(ErrorMessage = "Tên chương trình không được để trống"), StringLength(200)]
    public string Name { get; set; } = string.Empty;

    [StringLength(2000, ErrorMessage = "Mô tả tối đa 2000 ký tự")]
    public string? Description { get; set; }

    [StringLength(500, ErrorMessage = "Đường dẫn banner tối đa 500 ký tự")]
    public string? BannerUrl { get; set; }

    [Required(ErrorMessage = "Ngày bắt đầu không được để trống")]
    public DateOnly StartDate { get; set; }

    [Required(ErrorMessage = "Ngày kết thúc không được để trống")]
    public DateOnly EndDate { get; set; }

    public bool IsActive { get; set; } = true;

    public bool IsStackable { get; set; } = false;

    /// <summary>Tùy chọn: danh sách điều kiện khuyến mãi khi tạo mới hoặc cập nhật đồng thời.</summary>
    public List<PromotionRuleUpsertDto>? Rules { get; set; }

    /// <summary>Tùy chọn: mã voucher đi kèm khi tạo mới hoặc cập nhật đồng thời.</summary>
    public PromotionInlineVoucherDto? Voucher { get; set; }
}

public class PromotionStatusDto
{
    public bool? IsActive { get; set; }
    public string? Status { get; set; }
}

public class PromotionResponseDto
{
    public int PromotionId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? BannerUrl { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public bool IsActive { get; set; }
    public bool IsStackable { get; set; }
    public int VoucherCount { get; set; }
    public int TotalUsedCount { get; set; }
    public List<PromotionRuleResponseDto> Rules { get; set; } = new();
    public List<VoucherSummaryDto> Vouchers { get; set; } = new();
}

public class VoucherSummaryDto
{
    public int VoucherId { get; set; }
    public string Code { get; set; } = string.Empty;
    public int MaxUses { get; set; }
    public int? MaxUsesPerCustomer { get; set; }
    public int UsedCount { get; set; }
    public DateTime ExpiresAt { get; set; }
    public bool IsActive { get; set; }
}

public class VoucherUpsertDto
{
    [Required(ErrorMessage = "Mã voucher không được để trống"), StringLength(30, MinimumLength = 3, ErrorMessage = "Mã voucher từ 3 đến 30 ký tự")]
    public string Code { get; set; } = string.Empty;

    [Range(1, int.MaxValue, ErrorMessage = "Vui lòng chọn chương trình khuyến mãi")]
    public int PromotionId { get; set; }

    [Range(1, int.MaxValue, ErrorMessage = "Số lượt sử dụng tối đa phải lớn hơn 0")]
    public int MaxUses { get; set; }

    [Range(1, int.MaxValue, ErrorMessage = "Giới hạn lượt mỗi khách hàng phải lớn hơn 0")]
    public int? MaxUsesPerCustomer { get; set; }

    [Required(ErrorMessage = "Thời hạn sử dụng không được để trống")]
    public DateTime ExpiresAt { get; set; }

    public bool IsActive { get; set; } = true;
}

public class VoucherResponseDto
{
    public int VoucherId { get; set; }
    public string Code { get; set; } = string.Empty;
    public int PromotionId { get; set; }
    public string PromotionName { get; set; } = string.Empty;
    public DateOnly PromotionStartDate { get; set; }
    public DateOnly PromotionEndDate { get; set; }
    public bool PromotionIsActive { get; set; }
    public bool PromotionIsStackable { get; set; }
    public int MaxUses { get; set; }
    public int? MaxUsesPerCustomer { get; set; }
    public int UsedCount { get; set; }
    public DateTime ExpiresAt { get; set; }
    public bool IsActive { get; set; }
    public List<PromotionRuleResponseDto> Rules { get; set; } = new();
}

public class VoucherUsageResponseDto
{
    public int UsageId { get; set; }
    public int VoucherId { get; set; }
    public string VoucherCode { get; set; } = string.Empty;
    public int? CustomerId { get; set; }
    public string? CustomerName { get; set; }
    public string? CustomerPhone { get; set; }
    public int BookingId { get; set; }
    public decimal DiscountAmount { get; set; }
    public DateTime UsedAt { get; set; }
}

public class ApplyPromotionDto
{
    [StringLength(30)]
    public string? Code { get; set; }

    /// <summary>Danh sách mã voucher áp dụng cộng dồn (tối đa 5 mã). Nếu truyền sẽ ưu tiên dùng thay cho Code đơn lẻ.</summary>
    public List<string>? Codes { get; set; }

    [Range(0.01, 1000000000, ErrorMessage = "Giá trị đơn phải lớn hơn 0")]
    public decimal OrderAmount { get; set; }

    [Range(1, 100)]
    public int TicketCount { get; set; } = 1;

    /// <summary>Suất chiếu đang đặt (dùng để kiểm tra điều kiện DayOfWeek & StartTime/EndTime).</summary>
    public int? ShowtimeId { get; set; }

    /// <summary>Ngày chiếu (tùy chọn nếu không truyền ShowtimeId).</summary>
    public DateOnly? ShowDate { get; set; }

    /// <summary>Giờ bắt đầu chiếu (tùy chọn nếu không truyền ShowtimeId).</summary>
    public TimeOnly? ShowStartTime { get; set; }

    public int? CustomerId { get; set; }

    public int? BookingId { get; set; }
}

public class AppliedPromotionItemDto
{
    public int VoucherId { get; set; }
    public int PromotionId { get; set; }
    public int RuleId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string PromotionName { get; set; } = string.Empty;
    public string DiscountType { get; set; } = string.Empty;
    public decimal DiscountValue { get; set; }
    public bool IsStackable { get; set; }
    public decimal DiscountAmount { get; set; }
}

public class ApplyPromotionResultDto
{
    public int VoucherId { get; set; }
    public int PromotionId { get; set; }
    public int RuleId { get; set; }
    public string Code { get; set; } = string.Empty;
    public List<string> Codes { get; set; } = new();
    public string PromotionName { get; set; } = string.Empty;
    public string DiscountType { get; set; } = string.Empty;
    public decimal DiscountValue { get; set; }
    public bool IsStackable { get; set; }
    public decimal OrderAmount { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal FinalAmount { get; set; }
    public List<AppliedPromotionItemDto> AppliedVouchers { get; set; } = new();
}
