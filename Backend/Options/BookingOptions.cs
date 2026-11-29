namespace Backend.Options;

public sealed class BookingOptions
{
    public const string SectionName = "Booking";
    public const int DefaultBookingCutoffMinutes = 10;

    /// <summary>
    /// Số phút trước giờ chiếu mà hệ thống ngừng nhận đặt vé (mặc định 10 phút).
    /// </summary>
    public int BookingCutoffMinutes { get; set; } = DefaultBookingCutoffMinutes;
}
