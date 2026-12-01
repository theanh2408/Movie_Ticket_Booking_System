namespace Backend.Models;

public class Voucher
{
    public int VoucherId { get; set; }
    public string Code { get; set; } = string.Empty;
    public int PromotionId { get; set; }
    public int MaxUses { get; set; }
    public int? MaxUsesPerCustomer { get; set; }
    public int UsedCount { get; set; }
    public DateTime ExpiresAt { get; set; }
    public bool IsActive { get; set; } = true;

    public Promotion? Promotion { get; set; }
    public ICollection<VoucherUsage> VoucherUsages { get; set; } = new List<VoucherUsage>();
}
