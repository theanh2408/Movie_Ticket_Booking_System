namespace Backend.DTOs;

/// <summary>Điều kiện khuyến mãi hiển thị cho Customer (chỉ chứa thông tin công khai).</summary>
public class CustomerPromotionRuleDto
{
    public int RuleId { get; set; }
    public string DiscountType { get; set; } = string.Empty;
    public decimal DiscountValue { get; set; }
    public decimal? MaxDiscount { get; set; }
    public int? MinTickets { get; set; }
    public decimal? MinOrderAmount { get; set; }
    public byte? DayOfWeek { get; set; }
    public TimeOnly? StartTime { get; set; }
    public TimeOnly? EndTime { get; set; }
}

/// <summary>Thông tin voucher công khai đi kèm chương trình khuyến mãi (không lộ thống kê nội bộ).</summary>
public class CustomerPublicVoucherDto
{
    public int VoucherId { get; set; }
    public string Code { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
    public int? MaxUsesPerCustomer { get; set; }
    public bool IsExpired { get; set; }
    public bool IsOutOfStock { get; set; }
    public bool IsAvailable { get; set; }
}

/// <summary>Chương trình khuyến mãi công khai cho Customer (danh sách & chi tiết).</summary>
public class CustomerPromotionDto
{
    public int PromotionId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? BannerUrl { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public bool IsStackable { get; set; }
    /// <summary>Ongoing | Upcoming | Ended</summary>
    public string LifecycleStatus { get; set; } = string.Empty;
    public List<CustomerPromotionRuleDto> Rules { get; set; } = new();
    public List<CustomerPublicVoucherDto> Vouchers { get; set; } = new();
}

/// <summary>Voucher khả dụng / không đủ điều kiện hiển thị trong modal chọn voucher tại Checkout.</summary>
public class CheckoutAvailableVoucherDto
{
    public int VoucherId { get; set; }
    public string Code { get; set; } = string.Empty;
    public int PromotionId { get; set; }
    public string PromotionName { get; set; } = string.Empty;
    public DateOnly PromotionStartDate { get; set; }
    public DateOnly PromotionEndDate { get; set; }
    public bool IsStackable { get; set; }
    public DateTime ExpiresAt { get; set; }
    public int? MaxUsesPerCustomer { get; set; }
    public List<CustomerPromotionRuleDto> Rules { get; set; } = new();

    /// <summary>True nếu đơn đặt vé hiện tại thỏa mãn toàn bộ điều kiện áp dụng.</summary>
    public bool IsEligible { get; set; }
    public decimal EstimatedDiscount { get; set; }
    public decimal EstimatedFinalAmount { get; set; }
    public string? IneligibleReason { get; set; }
}
