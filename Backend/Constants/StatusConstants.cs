namespace Backend.Constants;

public static class CinemaStatus
{
    public const string Opened = "Opened";
    public const string Closed = "Closed";

    public static readonly string[] All = [Opened, Closed];

    public static string? Normalize(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        return value.Trim().ToUpperInvariant() switch
        {
            "OPENED" or "OPEN" or "ACTIVE" => Opened,
            "CLOSED" or "INACTIVE" or "MAINTENANCE" => Closed,
            _ => null
        };
    }
}

public static class InvoiceStatus
{
    public const string Issued = "Issued";
    public const string Cancelled = "Cancelled";

    public static readonly string[] All = [Issued, Cancelled];
}

public static class MovieStatus
{
    public const string ComingSoon = "ComingSoon";
    public const string NowShowing = "NowShowing";
    public const string Ended = "Ended";

    public static readonly string[] All = [ComingSoon, NowShowing, Ended];

    public static string? Normalize(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var normalized = value.Trim().Replace("-", "_").ToUpperInvariant();
        return normalized switch
        {
            "COMINGSOON" or "COMING_SOON" or "UPCOMING" => ComingSoon,
            "NOWSHOWING" or "NOW_SHOWING" => NowShowing,
            "ENDED" => Ended,
            _ => null
        };
    }
}

public static class RoomStatus
{
    public const string Active = "Active";
    public const string Inactive = "Inactive";

    public static readonly string[] All = [Active, Inactive];

    public static string? Normalize(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        return value.Trim().ToUpperInvariant() switch
        {
            "ACTIVE" => Active,
            "INACTIVE" or "MAINTENANCE" or "CLOSED" => Inactive,
            _ => null
        };
    }
}

public static class ShowtimeStatus
{
    public const string Active = "Active";
    public const string Inactive = "Inactive";
    public const string Cancelled = "Cancelled";

    public static readonly string[] All = [Active, Inactive, Cancelled];

    public static string? Normalize(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        return value.Trim().ToUpperInvariant() switch
        {
            "ACTIVE" or "OPEN" => Active,
            "INACTIVE" or "CLOSED" => Inactive,
            "CANCELLED" or "CANCELED" => Cancelled,
            _ => null
        };
    }
}

public static class ShowtimeSeatStatus
{
    public const string Available = "Available";
    public const string Held = "Held";
    public const string Booked = "Booked";

    public static readonly string[] All = [Available, Held, Booked];
}

public static class TicketStatus
{
    public const string Unused = "Unused";
    public const string Used = "Used";
    public const string Cancelled = "Cancelled";
    public const string Expired = "Expired";

    public static readonly string[] All = [Unused, Used, Cancelled, Expired];
}

public static class PaymentStatusValues
{
    public const string Pending = "Pending";
    public const string Success = "Success";
    public const string Failed = "Failed";

    public static readonly string[] All = [Pending, Success, Failed];
}

public static class AccountStatus
{
    public const string Active = "Active";
    public const string Inactive = "Inactive";

    public static readonly string[] All = [Active, Inactive];
}

public static class BookingStatus
{
    public const string Pending = "Pending";
    public const string Confirmed = "Confirmed";
    public const string Cancelled = "Cancelled";
    public const string Expired = "Expired";

    public static readonly string[] All = [Pending, Confirmed, Cancelled, Expired];
}
