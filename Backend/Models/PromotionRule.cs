namespace Backend.Models;

public class PromotionRule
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

    public Promotion? Promotion { get; set; }
}
