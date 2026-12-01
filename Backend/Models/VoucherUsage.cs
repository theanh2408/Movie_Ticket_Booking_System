namespace Backend.Models;

public class VoucherUsage
{
    public int UsageId { get; set; }
    public int VoucherId { get; set; }
    public int? CustomerId { get; set; }
    public int BookingId { get; set; }
    public decimal DiscountAmount { get; set; }
    public DateTime UsedAt { get; set; }

    public Voucher? Voucher { get; set; }
    public Customer? Customer { get; set; }
    public Booking? Booking { get; set; }
}
