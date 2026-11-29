namespace Backend.Services;

/// <summary>
/// Chuẩn hóa múi giờ nghiệp vụ Việt Nam (UTC+7: SE Asia Standard Time / Asia/Ho_Chi_Minh)
/// cho mọi phép so sánh ngày/giờ với Movie.ReleaseDate và Showtime.Date + Start_hour.
/// </summary>
public static class VietnamTime
{
    private static readonly TimeZoneInfo VietnamTimeZone = ResolveVietnamTimeZone();

    private static TimeZoneInfo ResolveVietnamTimeZone()
    {
        foreach (var id in new[] { "SE Asia Standard Time", "Asia/Ho_Chi_Minh" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }

        return TimeZoneInfo.CreateCustomTimeZone(
            "Vietnam Standard Time",
            TimeSpan.FromHours(7),
            "Vietnam Standard Time",
            "Vietnam Standard Time");
    }

    public static DateTime Now => ConvertFromUtc(DateTime.UtcNow);

    public static DateOnly Today => DateOnly.FromDateTime(Now);

    public static DateTime ConvertFromUtc(DateTime utcDateTime)
    {
        var utc = DateTime.SpecifyKind(utcDateTime, DateTimeKind.Utc);
        return TimeZoneInfo.ConvertTimeFromUtc(utc, VietnamTimeZone);
    }

    /// <summary>
    /// Tính mốc thời điểm đóng đặt vé theo giờ Việt Nam: bây giờ (VN) + BookingCutoffMinutes.
    /// Trả về cả DateOnly và TimeOnly để so sánh chính xác qua ranh giới nửa đêm.
    /// </summary>
    public static (DateTime CutoffDateTime, DateOnly CutoffDate, TimeOnly CutoffTime) GetBookingCutoff(
        int cutoffMinutes,
        DateTime? nowVnOverride = null)
    {
        var nowVn = nowVnOverride ?? Now;
        var cutoffVn = nowVn.AddMinutes(cutoffMinutes);
        return (cutoffVn, DateOnly.FromDateTime(cutoffVn), TimeOnly.FromDateTime(cutoffVn));
    }

    /// <summary>
    /// Kiểm tra suất chiếu có còn mở đặt vé không: thời điểm bắt đầu (Date + Start_hour) > nowVn + cutoffMinutes.
    /// </summary>
    public static bool IsShowtimeOpenForBooking(
        DateOnly? showDate,
        TimeOnly? startHour,
        int cutoffMinutes,
        DateTime? nowVnOverride = null)
    {
        if (!showDate.HasValue || !startHour.HasValue)
        {
            return false;
        }

        var showtimeStartVn = showDate.Value.ToDateTime(startHour.Value);
        var (cutoffVn, _, _) = GetBookingCutoff(cutoffMinutes, nowVnOverride);
        return showtimeStartVn > cutoffVn;
    }
}
