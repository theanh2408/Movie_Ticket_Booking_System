using Backend.Constants;
using Backend.Services;

namespace Backend.Tests.Services;

public class OrphanSeatValidatorTests
{
    private static List<SeatCell> BuildRow(
        string row,
        int count,
        int startSeatId = 1,
        string defaultStatus = ShowtimeSeatStatus.Available,
        decimal defaultPrice = 90_000m,
        Dictionary<int, (string Status, decimal? Price)>? overrides = null)
    {
        var list = new List<SeatCell>(count);
        for (var col = 1; col <= count; col++)
        {
            var status = defaultStatus;
            var price = defaultPrice;
            if (overrides != null && overrides.TryGetValue(col, out var ov))
            {
                status = ov.Status;
                if (ov.Price.HasValue) price = ov.Price.Value;
            }

            list.Add(new SeatCell(startSeatId + col - 1, row, col.ToString(), status, price));
        }

        return list;
    }

    [Fact]
    public void FindOrphanSeats_SelectingWithOneSeatGapInMiddle_ReturnsMiddleOrphan()
    {
        // Arrange: A1..A5 all Available; select A1 and A3 -> leaves A2 isolated
        var seats = BuildRow("A", 5);

        // Act
        var result = OrphanSeatValidator.FindOrphanSeats(seats, [1, 3]);

        // Assert
        Assert.Empty(result.SkippedRows);
        var orphan = Assert.Single(result.Orphans);
        Assert.Equal(2, orphan.SeatId);
        Assert.Equal("A2", orphan.Label);
    }

    [Fact]
    public void FindOrphanSeats_LeavingSingleSeatAtRowStart_ReturnsStartOrphan()
    {
        // Arrange: A1..A5 Available; select A2 -> leaves A1 isolated against left wall
        var seats = BuildRow("A", 5);

        // Act
        var result = OrphanSeatValidator.FindOrphanSeats(seats, [2]);

        // Assert
        var orphan = Assert.Single(result.Orphans);
        Assert.Equal(1, orphan.SeatId);
        Assert.Equal("A1", orphan.Label);
    }

    [Fact]
    public void FindOrphanSeats_LeavingSingleSeatAtRowEnd_ReturnsEndOrphan()
    {
        // Arrange: A1..A5 Available; select A4 -> leaves A5 isolated against right wall
        var seats = BuildRow("A", 5);

        // Act
        var result = OrphanSeatValidator.FindOrphanSeats(seats, [4]);

        // Assert
        var orphan = Assert.Single(result.Orphans);
        Assert.Equal(5, orphan.SeatId);
        Assert.Equal("A5", orphan.Label);
    }

    [Fact]
    public void FindOrphanSeats_SelectingContiguousSeatsFromEdge_ReturnsNoOrphans()
    {
        // Arrange: A1..A5 Available; select A1, A2 -> A3..A5 (3 free seats) remain
        var seats = BuildRow("A", 5);

        // Act
        var result = OrphanSeatValidator.FindOrphanSeats(seats, [1, 2]);

        // Assert
        Assert.Empty(result.Orphans);
        Assert.Empty(result.SkippedRows);
    }

    [Fact]
    public void FindOrphanSeats_SelectingLeavingSingleSeatBetweenBookedAndSelected_ReturnsOrphan()
    {
        // Arrange: A1 Booked, A2 Available, A3 Selected, A4..A5 Available -> A2 is trapped
        var seats = BuildRow("A", 5, overrides: new Dictionary<int, (string, decimal?)>
        {
            [1] = (ShowtimeSeatStatus.Booked, null)
        });

        // Act
        var result = OrphanSeatValidator.FindOrphanSeats(seats, [3]);

        // Assert
        var orphan = Assert.Single(result.Orphans);
        Assert.Equal(2, orphan.SeatId);
        Assert.Equal("A2", orphan.Label);
    }

    [Fact]
    public void FindOrphanSeats_SelectingLeavingSingleSeatBetweenHeldAndSelected_ReturnsOrphan()
    {
        // Arrange: A1 Held, A2 Available, A3 Selected
        var seats = BuildRow("A", 5, overrides: new Dictionary<int, (string, decimal?)>
        {
            [1] = (ShowtimeSeatStatus.Held, null)
        });

        // Act
        var result = OrphanSeatValidator.FindOrphanSeats(seats, [3]);

        // Assert
        var orphan = Assert.Single(result.Orphans);
        Assert.Equal("A2", orphan.Label);
    }

    [Fact]
    public void FindOrphanSeats_DisabledOrZeroPriceSeat_TreatedAsBlockedNotOrphan()
    {
        // Arrange: A1 Disabled, A2 Available (Selected), A3 Available (price=0 => blocked), A4..A5 Available
        var seats = BuildRow("A", 5, overrides: new Dictionary<int, (string, decimal?)>
        {
            [1] = (ShowtimeSeatStatus.Disabled, null),
            [3] = (ShowtimeSeatStatus.Available, 0m)
        });

        // Act
        var result = OrphanSeatValidator.FindOrphanSeats(seats, [2]);

        // Assert: A1 and A3 are blocked, not free, so neither is flagged as an orphan
        Assert.Empty(result.Orphans);
        Assert.Empty(result.SkippedRows);
    }

    [Fact]
    public void FindOrphanSeats_ColumnsUpToTen_SortsNumericallyNotLexicographically()
    {
        // Arrange: Row A with 10 seats; select A9 -> A10 is at the right wall and becomes orphan
        var seats = BuildRow("A", 10);

        // Act
        var result = OrphanSeatValidator.FindOrphanSeats(seats, [9]);

        // Assert
        var orphan = Assert.Single(result.Orphans);
        Assert.Equal(10, orphan.SeatId);
        Assert.Equal("A10", orphan.Label);
    }

    [Fact]
    public void FindOrphanSeats_UntouchedRowWithExistingSingleFreeSeat_IsNotFlagged()
    {
        // Arrange: Row A has pre-existing isolated A2 (Booked A1, Available A2, Booked A3).
        // User only selects B1 in Row B.
        var rowA = BuildRow("A", 3, startSeatId: 1, overrides: new Dictionary<int, (string, decimal?)>
        {
            [1] = (ShowtimeSeatStatus.Booked, null),
            [3] = (ShowtimeSeatStatus.Booked, null)
        });
        var rowB = BuildRow("B", 4, startSeatId: 10);
        var seats = rowA.Concat(rowB).ToList();

        // Act
        var result = OrphanSeatValidator.FindOrphanSeats(seats, [10]);

        // Assert
        Assert.Empty(result.Orphans);
        Assert.Empty(result.SkippedRows);
    }

    [Fact]
    public void FindOrphanSeats_NonNumericColumn_SkipsRowWithReason()
    {
        // Arrange
        var seats = new List<SeatCell>
        {
            new(1, "A", "1", ShowtimeSeatStatus.Available, 90_000m),
            new(2, "A", "2B", ShowtimeSeatStatus.Available, 90_000m),
            new(3, "A", "3", ShowtimeSeatStatus.Available, 90_000m),
        };

        // Act
        var result = OrphanSeatValidator.FindOrphanSeats(seats, [1]);

        // Assert
        Assert.Empty(result.Orphans);
        var skipped = Assert.Single(result.SkippedRows);
        Assert.Equal("A", skipped.Row);
        Assert.Equal(OrphanSeatValidator.ReasonNonNumericColumn, skipped.Reason);
    }

    [Fact]
    public void FindOrphanSeats_DuplicateColumnPosition_SkipsRowWithReason()
    {
        // Arrange: "2" and "02" resolve to the same integer column 2
        var seats = new List<SeatCell>
        {
            new(1, "A", "1", ShowtimeSeatStatus.Available, 90_000m),
            new(2, "A", "2", ShowtimeSeatStatus.Available, 90_000m),
            new(3, "A", "02", ShowtimeSeatStatus.Available, 90_000m),
        };

        // Act
        var result = OrphanSeatValidator.FindOrphanSeats(seats, [1]);

        // Assert
        Assert.Empty(result.Orphans);
        var skipped = Assert.Single(result.SkippedRows);
        Assert.Equal("A", skipped.Row);
        Assert.Equal(OrphanSeatValidator.ReasonDuplicatePosition, skipped.Reason);
    }

    [Fact]
    public void FindOrphanSeats_NullOrEmptyInputs_ReturnsEmptyWithoutThrowing()
    {
        var seats = BuildRow("A", 5);

        Assert.Empty(OrphanSeatValidator.FindOrphanSeats(null, [1]).Orphans);
        Assert.Empty(OrphanSeatValidator.FindOrphanSeats(seats, null).Orphans);
        Assert.Empty(OrphanSeatValidator.FindOrphanSeats(seats, Array.Empty<int>()).Orphans);
        Assert.Empty(OrphanSeatValidator.FindOrphanSeats(seats, [999]).Orphans);
    }

    [Fact]
    public void FormatOrphanMessage_FormatsLabelsAndHandlesEmpty()
    {
        var msg = OrphanSeatValidator.FormatOrphanMessage([
            new OrphanSeat(1, "A", "1", "A1"),
            new OrphanSeat(5, "A", "5", "A5")
        ]);
        Assert.Equal("Không được để trống ghế A1, A5.", msg);

        var fallback = OrphanSeatValidator.FormatOrphanMessage(Array.Empty<OrphanSeat>());
        Assert.Equal("Không được để trống ghế lẻ.", fallback);
    }
}
