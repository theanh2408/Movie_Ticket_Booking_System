namespace Backend.DTOs;

public sealed class InvoiceDetailResponse
{
    public int InvoiceId { get; set; }
    public string InvoiceCode { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public DateTime? CreateDate { get; set; }
    public decimal TotalPrice { get; set; }

    public int BookingId { get; set; }
    public string BookingStatus { get; set; } = string.Empty;
    public decimal SubTotal { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal TotalAmount { get; set; }
    public InvoicePromotionDto? Promotion { get; set; }
    public List<InvoicePromotionDto> Promotions { get; set; } = new();

    public string? PaymentMethod { get; set; }
    public DateTime? PaymentDate { get; set; }
    public string? TransactionNo { get; set; }
    public string? PaymentStatus { get; set; }
    public string Note { get; set; } = string.Empty;

    public string? CustomerName { get; set; }
    public string? CustomerPhone { get; set; }
    public string? CustomerEmail { get; set; }

    public InvoiceMovieDto? Movie { get; set; }
    public InvoiceShowtimeDto? Showtime { get; set; }
    public List<InvoiceSeatItemDto> Seats { get; set; } = new();

    public string? QrStatus { get; set; }
    public string? QrToken { get; set; }
    public InvoiceQrPayloadDto? QrPayload { get; set; }

    public bool CanCancel { get; set; }
    public DateTime? CancelDeadline { get; set; }
}

public sealed class InvoiceQrPayloadDto
{
    public int V { get; set; } = 1;
    public string Token { get; set; } = string.Empty;
    public string InvoiceCode { get; set; } = string.Empty;
    public int BookingId { get; set; }
    public string Movie { get; set; } = string.Empty;
    public string Cinema { get; set; } = string.Empty;
    public string Room { get; set; } = string.Empty;
    public string Date { get; set; } = string.Empty;
    public string Time { get; set; } = string.Empty;
    public List<string> Seats { get; set; } = new();
    public decimal Total { get; set; }
}

public sealed class InvoicePromotionDto
{
    public string Code { get; set; } = string.Empty;
    public string? PromotionName { get; set; }
    public decimal DiscountAmount { get; set; }
}

public sealed class InvoiceMovieDto
{
    public string Title { get; set; } = string.Empty;
    public string? PosterUrl { get; set; }
    public string? AgeRating { get; set; }
    public int? Duration { get; set; }
}

public sealed class InvoiceShowtimeDto
{
    public int ShowtimeId { get; set; }
    public string? Date { get; set; }
    public string? StartHour { get; set; }
    public string? EndTime { get; set; }
    public string? RoomName { get; set; }
    public string? CinemaName { get; set; }
    public string? CinemaAddress { get; set; }
}

public sealed class InvoiceSeatItemDto
{
    public int TicketId { get; set; }
    public string SeatLabel { get; set; } = string.Empty;
    public string Row { get; set; } = string.Empty;
    public string Column { get; set; } = string.Empty;
    public decimal Price { get; set; }
    public string TicketStatus { get; set; } = string.Empty;
    public string? Barcode { get; set; }
}
