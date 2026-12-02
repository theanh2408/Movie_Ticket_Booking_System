namespace Backend.Models;

public class Promotion
{
    public int PromotionId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? BannerUrl { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public bool IsActive { get; set; } = true;
    public bool IsStackable { get; set; } = false;

    public ICollection<PromotionRule> Rules { get; set; } = new List<PromotionRule>();
    public ICollection<Voucher> Vouchers { get; set; } = new List<Voucher>();
}
