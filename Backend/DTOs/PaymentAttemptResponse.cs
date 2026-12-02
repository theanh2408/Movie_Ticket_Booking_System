namespace Backend.DTOs;

public class PaymentAttemptResponse
{
    public int PaymentAttemptId { get; set; }

    public int BookingId => PaymentAttemptId;

    public int ShowtimeId { get; set; }

    public List<int> SeatIds { get; set; } = new();

    public decimal SubTotal { get; set; }

    public decimal DiscountAmount { get; set; }

    public decimal Amount { get; set; }

    public string Status { get; set; } = "Pending";

    public string? PaymentStatus { get; set; }

    public string? PaymentMethod { get; set; }

    public string? TransactionNo { get; set; }

    public string? PromoCode { get; set; }

    public List<string> PromoCodes { get; set; } = new();

    public int? InvoiceId { get; set; }

    public DateTime ExpiresAt { get; set; }

    public int RemainingSeconds { get; set; }

    public string? QrToken { get; set; }

    public List<string> Barcodes { get; set; } = new();
}
