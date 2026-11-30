namespace Backend.Options;

public sealed class BookingOptions
{
    public const string SectionName = "Booking";
    public const int DefaultBookingCutoffMinutes = 10;
    public const bool DefaultOrphanRuleEnabled = true;
    public const int DefaultOrphanRuleWaiveWhenAvailableSeatsAtMost = 2;

    /// <summary>
    /// Số phút trước giờ chiếu mà hệ thống ngừng nhận đặt vé (mặc định 10 phút).
    /// </summary>
    public int BookingCutoffMinutes { get; set; } = DefaultBookingCutoffMinutes;

    /// <summary>
    /// Bật/tắt luật chống ghế lẻ ở Backend khi giữ ghế.
    /// </summary>
    public bool OrphanRuleEnabled { get; set; } = DefaultOrphanRuleEnabled;

    /// <summary>
    /// Bỏ qua luật chống ghế lẻ khi tổng số ghế Available (trước khi chọn) của suất chiếu nhỏ hơn hoặc bằng ngưỡng này (mặc định 2).
    /// </summary>
    public int OrphanRuleWaiveWhenAvailableSeatsAtMost { get; set; } = DefaultOrphanRuleWaiveWhenAvailableSeatsAtMost;
}
