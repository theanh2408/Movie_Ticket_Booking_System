using Backend.Common;
using Backend.Constants;
using Backend.DTOs;
using Backend.Models;
using Backend.Repositories;
using Backend.Services;
using Moq;

namespace Backend.Tests.Services;

public class PromotionServiceTests
{
    private static PromotionRule MakeRule(
        string discountType,
        decimal discountValue,
        decimal? maxDiscount = null) => new()
        {
            RuleId = 1,
            PromotionId = 1,
            DiscountType = discountType,
            DiscountValue = discountValue,
            MaxDiscount = maxDiscount
        };

    private static PromotionService CreateService(Mock<IPromotionRepository> repoMock) =>
        new(repoMock.Object, db: null!);

    // ==================== CalculateRuleDiscount ====================

    [Fact]
    public void CalculateRuleDiscount_PercentWithoutMaxDiscount_CalculatesExactPercentage()
    {
        var rule = MakeRule(DiscountTypes.Percent, 20m);

        var discount = PromotionService.CalculateRuleDiscount(rule, subtotal: 250_000m, ticketCount: 2);

        Assert.Equal(50_000m, discount);
    }

    [Theory]
    [InlineData(100_003, 15, 15_000)] // 15000.45 -> rounds to 15000
    [InlineData(100_010, 15, 15_002)] // 15001.50 -> AwayFromZero rounds to 15002
    public void CalculateRuleDiscount_Percent_RoundsAwayFromZeroToWholeVnd(
        decimal subtotal, decimal percent, decimal expected)
    {
        var rule = MakeRule(DiscountTypes.Percent, percent);

        var discount = PromotionService.CalculateRuleDiscount(rule, subtotal, ticketCount: 1);

        Assert.Equal(expected, discount);
    }

    [Fact]
    public void CalculateRuleDiscount_PercentExceedingMaxDiscount_CapsAtMaxDiscount()
    {
        var rule = MakeRule(DiscountTypes.Percent, 25m, maxDiscount: 50_000m);

        // 25% of 400,000 = 100,000 -> capped at 50,000
        var discount = PromotionService.CalculateRuleDiscount(rule, subtotal: 400_000m, ticketCount: 4);

        Assert.Equal(50_000m, discount);
    }

    [Fact]
    public void CalculateRuleDiscount_PercentBelowMaxDiscount_ReturnsCalculatedDiscount()
    {
        var rule = MakeRule(DiscountTypes.Percent, 10m, maxDiscount: 50_000m);

        // 10% of 200,000 = 20,000 (< 50,000)
        var discount = PromotionService.CalculateRuleDiscount(rule, subtotal: 200_000m, ticketCount: 2);

        Assert.Equal(20_000m, discount);
    }

    [Fact]
    public void CalculateRuleDiscount_FixedAmountWithinSubtotal_ReturnsFixedAmount()
    {
        var rule = MakeRule(DiscountTypes.Fixed, 30_000m);

        var discount = PromotionService.CalculateRuleDiscount(rule, subtotal: 150_000m, ticketCount: 2);

        Assert.Equal(30_000m, discount);
    }

    [Fact]
    public void CalculateRuleDiscount_FixedAmountExceedingSubtotal_ClampsToSubtotal()
    {
        var rule = MakeRule(DiscountTypes.Fixed, 100_000m);

        var discount = PromotionService.CalculateRuleDiscount(rule, subtotal: 75_000m, ticketCount: 1);

        Assert.Equal(75_000m, discount);
    }

    [Fact]
    public void CalculateRuleDiscount_FixedPricePerTicket_ComputesDifferenceFromSubtotal()
    {
        var rule = MakeRule(DiscountTypes.FixedPrice, 60_000m);

        // 3 tickets * 90,000 = 270,000; fixed price 3 * 60,000 = 180,000 -> discount = 90,000
        var discount = PromotionService.CalculateRuleDiscount(rule, subtotal: 270_000m, ticketCount: 3);

        Assert.Equal(90_000m, discount);
    }

    [Fact]
    public void CalculateRuleDiscount_FixedPriceHigherThanTicketAverage_ReturnsZero()
    {
        var rule = MakeRule(DiscountTypes.FixedPrice, 100_000m);

        // 2 tickets total 150,000; fixed price 2 * 100,000 = 200,000 -> no negative discount
        var discount = PromotionService.CalculateRuleDiscount(rule, subtotal: 150_000m, ticketCount: 2);

        Assert.Equal(0m, discount);
    }

    [Fact]
    public void CalculateRuleDiscount_FixedPriceWithMaxDiscount_CapsAtMaxDiscount()
    {
        var rule = MakeRule(DiscountTypes.FixedPrice, 45_000m, maxDiscount: 100_000m);

        // 4 tickets total 400,000; 4 * 45,000 = 180,000 -> raw discount 220,000 -> capped at 100,000
        var discount = PromotionService.CalculateRuleDiscount(rule, subtotal: 400_000m, ticketCount: 4);

        Assert.Equal(100_000m, discount);
    }

    [Fact]
    public void CalculateRuleDiscount_ZeroOrNegativeTicketCount_TreatsAsOneTicket()
    {
        var rule = MakeRule(DiscountTypes.FixedPrice, 50_000m);

        var discount = PromotionService.CalculateRuleDiscount(rule, subtotal: 90_000m, ticketCount: 0);

        Assert.Equal(40_000m, discount);
    }

    [Fact]
    public void CalculateRuleDiscount_UnsupportedDiscountType_ThrowsArgumentException()
    {
        var rule = MakeRule("BUY_ONE_GET_ONE", 10m);

        Assert.Throws<ArgumentException>(() =>
            PromotionService.CalculateRuleDiscount(rule, subtotal: 100_000m, ticketCount: 1));
    }

    // ==================== Rule Validation (AddRuleAsync) ====================

    [Fact]
    public async Task AddRuleAsync_ValidRule_NormalizesTypeAndPersists()
    {
        var repo = new Mock<IPromotionRepository>();
        repo.Setup(r => r.GetPromotionByIdAsync(10, false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Promotion { PromotionId = 10, Name = "Weekend" });
        repo.Setup(r => r.AddRuleAsync(It.IsAny<PromotionRule>(), It.IsAny<CancellationToken>()))
            .Callback<PromotionRule, CancellationToken>((rule, _) => rule.RuleId = 99)
            .Returns(Task.CompletedTask);

        var svc = CreateService(repo);
        var dto = new PromotionRuleUpsertDto
        {
            DiscountType = "percent",
            DiscountValue = 20m,
            MaxDiscount = 50_000m,
            MinTickets = 2,
            MinOrderAmount = 150_000m,
            DayOfWeek = 6,
            StartTime = new TimeOnly(9, 0),
            EndTime = new TimeOnly(12, 0)
        };

        var result = await svc.AddRuleAsync(10, dto);

        Assert.Equal(99, result.RuleId);
        Assert.Equal(DiscountTypes.Percent, result.DiscountType);
        Assert.Equal(20m, result.DiscountValue);
        Assert.Equal(50_000m, result.MaxDiscount);
        Assert.Equal(2, result.MinTickets);
        Assert.Equal(150_000m, result.MinOrderAmount);
        Assert.Equal((byte)6, result.DayOfWeek);
        repo.Verify(r => r.AddRuleAsync(It.IsAny<PromotionRule>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Theory]
    [InlineData("UNKNOWN", 10)]
    [InlineData("PERCENT", 0)]
    [InlineData("PERCENT", -5)]
    [InlineData("PERCENT", 101)]
    [InlineData("FIXED", 0)]
    public async Task AddRuleAsync_InvalidDiscountTypeOrValue_ThrowsBadRequest(string type, decimal value)
    {
        var repo = new Mock<IPromotionRepository>();
        repo.Setup(r => r.GetPromotionByIdAsync(1, false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Promotion { PromotionId = 1 });
        var svc = CreateService(repo);

        var dto = new PromotionRuleUpsertDto { DiscountType = type, DiscountValue = value };

        await Assert.ThrowsAsync<BadRequestException>(() => svc.AddRuleAsync(1, dto));
    }

    [Fact]
    public async Task AddRuleAsync_NegativeMaxDiscount_ThrowsBadRequest()
    {
        var repo = new Mock<IPromotionRepository>();
        repo.Setup(r => r.GetPromotionByIdAsync(1, false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Promotion { PromotionId = 1 });
        var svc = CreateService(repo);

        var dto = new PromotionRuleUpsertDto { DiscountType = DiscountTypes.Percent, DiscountValue = 15m, MaxDiscount = -1m };

        await Assert.ThrowsAsync<BadRequestException>(() => svc.AddRuleAsync(1, dto));
    }

    [Fact]
    public async Task AddRuleAsync_MinTicketsLessThanOne_ThrowsBadRequest()
    {
        var repo = new Mock<IPromotionRepository>();
        repo.Setup(r => r.GetPromotionByIdAsync(1, false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Promotion { PromotionId = 1 });
        var svc = CreateService(repo);

        var dto = new PromotionRuleUpsertDto { DiscountType = DiscountTypes.Fixed, DiscountValue = 20_000m, MinTickets = 0 };

        await Assert.ThrowsAsync<BadRequestException>(() => svc.AddRuleAsync(1, dto));
    }

    [Fact]
    public async Task AddRuleAsync_NegativeMinOrderAmount_ThrowsBadRequest()
    {
        var repo = new Mock<IPromotionRepository>();
        repo.Setup(r => r.GetPromotionByIdAsync(1, false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Promotion { PromotionId = 1 });
        var svc = CreateService(repo);

        var dto = new PromotionRuleUpsertDto { DiscountType = DiscountTypes.Fixed, DiscountValue = 20_000m, MinOrderAmount = -100m };

        await Assert.ThrowsAsync<BadRequestException>(() => svc.AddRuleAsync(1, dto));
    }

    [Theory]
    [InlineData((byte)0)]
    [InlineData((byte)8)]
    public async Task AddRuleAsync_DayOfWeekOutOfIsoRange_ThrowsBadRequest(byte invalidDow)
    {
        var repo = new Mock<IPromotionRepository>();
        repo.Setup(r => r.GetPromotionByIdAsync(1, false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Promotion { PromotionId = 1 });
        var svc = CreateService(repo);

        var dto = new PromotionRuleUpsertDto { DiscountType = DiscountTypes.Percent, DiscountValue = 10m, DayOfWeek = invalidDow };

        await Assert.ThrowsAsync<BadRequestException>(() => svc.AddRuleAsync(1, dto));
    }

    [Fact]
    public async Task AddRuleAsync_IncompleteOrInvertedTimeWindow_ThrowsBadRequest()
    {
        var repo = new Mock<IPromotionRepository>();
        repo.Setup(r => r.GetPromotionByIdAsync(1, false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Promotion { PromotionId = 1 });
        var svc = CreateService(repo);

        var onlyStart = new PromotionRuleUpsertDto
        {
            DiscountType = DiscountTypes.Percent,
            DiscountValue = 10m,
            StartTime = new TimeOnly(10, 0)
        };
        await Assert.ThrowsAsync<BadRequestException>(() => svc.AddRuleAsync(1, onlyStart));

        var inverted = new PromotionRuleUpsertDto
        {
            DiscountType = DiscountTypes.Percent,
            DiscountValue = 10m,
            StartTime = new TimeOnly(18, 0),
            EndTime = new TimeOnly(18, 0)
        };
        await Assert.ThrowsAsync<BadRequestException>(() => svc.AddRuleAsync(1, inverted));
    }

    // ==================== Promotion Date Validation ====================

    [Fact]
    public async Task CreateAsync_EndDateBeforeStartDate_ThrowsBadRequest()
    {
        var repo = new Mock<IPromotionRepository>();
        var svc = CreateService(repo);

        var dto = new PromotionUpsertDto
        {
            Name = "Invalid Dates",
            StartDate = new DateOnly(2026, 12, 10),
            EndDate = new DateOnly(2026, 12, 1),
            IsActive = false
        };

        await Assert.ThrowsAsync<BadRequestException>(() => svc.CreateAsync(dto));
    }

    [Fact]
    public async Task CreateAsync_ActivePromotionWithPastEndDate_ThrowsBadRequest()
    {
        var repo = new Mock<IPromotionRepository>();
        var svc = CreateService(repo);
        var yesterday = AppClock.LocalToday.AddDays(-1);

        var dto = new PromotionUpsertDto
        {
            Name = "Expired Active",
            StartDate = yesterday.AddDays(-5),
            EndDate = yesterday,
            IsActive = true
        };

        await Assert.ThrowsAsync<BadRequestException>(() => svc.CreateAsync(dto));
    }
}
