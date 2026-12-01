using Backend.Models;

namespace Backend.Common;

/// <summary>
/// Quy tắc thời gian check-in và hết hạn sử dụng vé (dùng giờ địa phương rạp UTC+7):
/// - Cho phép check-in sớm tối đa 30 phút trước giờ bắt đầu chiếu.
/// - Hết hạn sử dụng từ mốc StartTime + 15 phút trở đi (now >= start + 15 phút).
/// </summary>
public static class TicketCheckInPolicy
{
    public const int EarlyEntryMinutes = 30;
    public const int CheckInGraceMinutes = 15;

    public const string TooEarlyMessage =
        "Chưa tới giờ vào phòng (chỉ cho vào sớm tối đa 30 phút trước giờ chiếu)";

    public const string ExpiredMessage =
        "Vé đã hết thời hạn sử dụng. Thời gian check-in đã kết thúc.";

    /// <summary>
    /// Mốc thời gian bắt đầu chiếu tối đa để vé còn hiệu lực tại thời điểm <paramref name="localNow"/>:
    /// vé hết hạn khi start + 15 phút &lt;= localNow &lt;=&gt; start &lt;= localNow - 15 phút.
    /// </summary>
    public static DateTime GetCheckInCutoffLocal(DateTime localNow) =>
        localNow.AddMinutes(-CheckInGraceMinutes);

    /// <summary>
    /// Trả về true nếu thời điểm <paramref name="localNow"/> đã đạt hoặc vượt StartTime + 15 phút.
    /// </summary>
    public static bool IsCheckInExpired(Showtime? showtime, DateTime localNow)
    {
        if (showtime?.Date == null || showtime.StartHour == null)
            return false;

        var start = showtime.Date.Value.ToDateTime(showtime.StartHour.Value);
        return localNow >= start.AddMinutes(CheckInGraceMinutes);
    }

    /// <summary>
    /// Kiểm tra cửa sổ thời gian check-in: [start - 30 phút, start + 15 phút).
    /// Trả về null nếu hợp lệ, ngược lại trả về thông báo lỗi.
    /// </summary>
    public static string? ValidateCheckInWindow(Showtime? showtime, DateTime localNow)
    {
        if (showtime?.Date == null || showtime.StartHour == null)
            return null;

        var start = showtime.Date.Value.ToDateTime(showtime.StartHour.Value);
        if (localNow < start.AddMinutes(-EarlyEntryMinutes))
            return TooEarlyMessage;

        if (localNow >= start.AddMinutes(CheckInGraceMinutes))
            return ExpiredMessage;

        return null;
    }
}
