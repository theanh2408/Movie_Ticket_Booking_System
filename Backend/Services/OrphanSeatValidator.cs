using System.Globalization;
using System.Text.RegularExpressions;
using Backend.Constants;

namespace Backend.Services;

public sealed record SeatCell(int SeatId, string Row, string Column, string Status, decimal Price);
public sealed record OrphanSeat(int SeatId, string Row, string Column, string Label);
public sealed record SkippedRow(string Row, string Reason);
public sealed record OrphanResult(IReadOnlyList<OrphanSeat> Orphans, IReadOnlyList<SkippedRow> SkippedRows);

public sealed class OrphanSeatException : InvalidOperationException
{
    public const string DefaultErrorCode = "ORPHAN_SEAT";

    public string ErrorCode { get; }
    public IReadOnlyList<OrphanSeat> OrphanSeats { get; }

    public OrphanSeatException(string message, IReadOnlyList<OrphanSeat> orphanSeats, string errorCode = DefaultErrorCode)
        : base(message)
    {
        ErrorCode = errorCode;
        OrphanSeats = orphanSeats;
    }
}

/// <summary>
/// Hàm thuần kiểm tra ghế lẻ (orphan seats) đồng nhất hành vi với src/utils/findOrphanSeats.js.
/// Không đọc DB, không gọi API, không side effect, không sửa dữ liệu đầu vào, không ném ngoại lệ vì dữ liệu lạ.
/// </summary>
public static partial class OrphanSeatValidator
{
    public const string ReasonNonNumericColumn = "NON_NUMERIC_COLUMN";
    public const string ReasonDuplicatePosition = "DUPLICATE_POSITION";

    private enum SeatKind
    {
        Free,
        Blocked,
        Selected
    }

    [GeneratedRegex(@"^-?\d+$", RegexOptions.CultureInvariant)]
    private static partial Regex StrictIntegerRegex();

    private static bool TryParseStrictInteger(string? value, out int result)
    {
        result = 0;
        if (string.IsNullOrWhiteSpace(value))
            return false;

        var trimmed = value.Trim();
        if (!StrictIntegerRegex().IsMatch(trimmed))
            return false;

        return int.TryParse(trimmed, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out result);
    }

    public static OrphanResult FindOrphanSeats(IEnumerable<SeatCell>? seats, IEnumerable<int>? selectedSeatIds)
    {
        if (seats is null || selectedSeatIds is null)
        {
            return new OrphanResult(Array.Empty<OrphanSeat>(), Array.Empty<SkippedRow>());
        }

        var selectedSet = new HashSet<int>(selectedSeatIds);
        if (selectedSet.Count == 0)
        {
            return new OrphanResult(Array.Empty<OrphanSeat>(), Array.Empty<SkippedRow>());
        }

        // 1. Gom ghế theo row (trim); chỉ xử lý các hàng có ít nhất 1 ghế được chọn
        var rowsMap = new Dictionary<string, List<SeatCell>>(StringComparer.Ordinal);
        var selectedRows = new HashSet<string>(StringComparer.Ordinal);

        foreach (var seat in seats)
        {
            if (seat is null) continue;

            var row = (seat.Row ?? string.Empty).Trim();
            if (!rowsMap.TryGetValue(row, out var list))
            {
                list = new List<SeatCell>();
                rowsMap[row] = list;
            }

            list.Add(seat);

            if (selectedSet.Contains(seat.SeatId))
            {
                selectedRows.Add(row);
            }
        }

        if (selectedRows.Count == 0)
        {
            return new OrphanResult(Array.Empty<OrphanSeat>(), Array.Empty<SkippedRow>());
        }

        var sortedSelectedRows = selectedRows.OrderBy(r => r, StringComparer.Ordinal).ToList();
        var orphans = new List<OrphanSeat>();
        var skippedRows = new List<SkippedRow>();

        foreach (var row in sortedSelectedRows)
        {
            var rawRowSeats = rowsMap[row];
            var parsedSeats = new List<(SeatCell Seat, int ColNum)>(rawRowSeats.Count);
            var seenColumns = new HashSet<int>();
            string? skipReason = null;

            // 2. Kiểm tra cột số nguyên & trùng vị trí cột
            foreach (var seat in rawRowSeats)
            {
                if (!TryParseStrictInteger(seat.Column, out var colNum))
                {
                    skipReason = ReasonNonNumericColumn;
                    break;
                }

                if (!seenColumns.Add(colNum))
                {
                    skipReason = ReasonDuplicatePosition;
                    break;
                }

                parsedSeats.Add((seat, colNum));
            }

            if (skipReason is not null)
            {
                skippedRows.Add(new SkippedRow(row, skipReason));
                continue;
            }

            // Sắp xếp theo số cột tăng dần (cột 10 sau cột 9)
            parsedSeats.Sort((a, b) => a.ColNum.CompareTo(b.ColNum));

            // 3. Phân loại từng ghế: selected / blocked / free
            var kinds = new SeatKind[parsedSeats.Count];
            for (var i = 0; i < parsedSeats.Count; i++)
            {
                var seat = parsedSeats[i].Seat;
                if (selectedSet.Contains(seat.SeatId))
                {
                    kinds[i] = SeatKind.Selected;
                    continue;
                }

                var status = (seat.Status ?? string.Empty).Trim();
                var isBlocked =
                    string.Equals(status, ShowtimeSeatStatus.Booked, StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(status, ShowtimeSeatStatus.Held, StringComparison.OrdinalIgnoreCase) ||
                    !string.Equals(status, ShowtimeSeatStatus.Available, StringComparison.OrdinalIgnoreCase) ||
                    seat.Price <= 0m;

                kinds[i] = isBlocked ? SeatKind.Blocked : SeatKind.Free;
            }

            // Áp dụng điều kiện A.2 theo thứ tự liền kề trong hàng (đầu/cuối hàng là tường)
            for (var i = 0; i < parsedSeats.Count; i++)
            {
                if (kinds[i] != SeatKind.Free)
                    continue;

                var leftNotFree = i == 0 || kinds[i - 1] != SeatKind.Free;
                var rightNotFree = i == parsedSeats.Count - 1 || kinds[i + 1] != SeatKind.Free;
                var adjacentToSelected =
                    (i > 0 && kinds[i - 1] == SeatKind.Selected) ||
                    (i < parsedSeats.Count - 1 && kinds[i + 1] == SeatKind.Selected);

                if (leftNotFree && rightNotFree && adjacentToSelected)
                {
                    var seat = parsedSeats[i].Seat;
                    var colText = (seat.Column ?? string.Empty).Trim();
                    orphans.Add(new OrphanSeat(seat.SeatId, row, seat.Column ?? string.Empty, $"{row}{colText}"));
                }
            }
        }

        return new OrphanResult(orphans, skippedRows);
    }

    public static string FormatOrphanMessage(IEnumerable<OrphanSeat> orphans)
    {
        var labels = orphans
            .Select(o => o.Label)
            .Where(l => !string.IsNullOrWhiteSpace(l))
            .ToList();

        return labels.Count > 0
            ? $"Không được để trống ghế {string.Join(", ", labels)}."
            : "Không được để trống ghế lẻ.";
    }
}
