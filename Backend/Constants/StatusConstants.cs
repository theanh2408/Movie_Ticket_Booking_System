namespace Backend.Constants;

public static class AppRoles
{
    public const string Admin = "Admin";
    public const string Manager = "Manager";
    public const string Staff = "Staff";
    public const string Customer = "Customer";
    public const string AdminOnly = "Admin,ADMIN";
    public const string AdminOrManager = "Admin,Manager,ADMIN,MANAGER";
    public const string AdminManagerStaff = "Admin,Manager,Staff,ADMIN,MANAGER,STAFF";
    public static readonly string[] All = [Admin, Manager, Staff, Customer];
}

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
    public const string Inactive = "Inactive";

    public static readonly string[] All = [ComingSoon, NowShowing, Ended, Inactive];

    public static string? Normalize(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var normalized = value.Trim().Replace("-", "_").ToUpperInvariant();
        return normalized switch
        {
            "COMINGSOON" or "COMING_SOON" or "UPCOMING" => ComingSoon,
            "NOWSHOWING" or "NOW_SHOWING" => NowShowing,
            "ENDED" => Ended,
            "INACTIVE" => Inactive,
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
    public const string Disabled = "Disabled";

    public static readonly string[] All = [Available, Held, Booked, Disabled];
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
    public const string Cancelled = "Cancelled";
    public const string Refunded = "Refunded";

    public static readonly string[] All = [Pending, Success, Failed, Cancelled, Refunded];
}

public static class AccountStatus
{
    public const string Active = "Active";
    public const string Inactive = "Inactive";
    public const string Locked = "Locked";

    public static readonly string[] All = [Active, Inactive, Locked];
}

public static class BookingStatus
{
    public const string Pending = "Pending";
    public const string Confirmed = "Confirmed";
    public const string Cancelled = "Cancelled";
    public const string Expired = "Expired";
    public const string RefundPending = "RefundPending";

    public static readonly string[] All = [Pending, Confirmed, Cancelled, Expired, RefundPending];
}

public static class PromotionStatus
{
    public const string Active = "Active";
    public const string Inactive = "Inactive";
}

public static class DiscountTypes
{
    public const string Percent = "PERCENT";
    public const string Fixed = "FIXED";
    public const string FixedPrice = "FIXED_PRICE";

    public static readonly string[] All = [Percent, Fixed, FixedPrice];

    public static string? Normalize(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        return value.Trim().Replace("-", "_").ToUpperInvariant() switch
        {
            "PERCENT" or "PERCENTAGE" or "PERCENT_DISCOUNT" => Percent,
            "FIXED" or "AMOUNT" or "FIXED_AMOUNT" => Fixed,
            "FIXED_PRICE" or "FIXEDPRICE" => FixedPrice,
            _ => null
        };
    }
}

public static class QrStatus
{
    public const string Active = "Active";
    public const string Revoked = "Revoked";
}

public static class PaymentMethods
{
    public const string Cash = "Cash";
}
