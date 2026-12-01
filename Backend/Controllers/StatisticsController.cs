using Backend.Constants;
using Backend.DTOs;
using Backend.Models;
using Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Controllers;

/// <summary>UC-11.x Thống kê báo cáo. Mặc định 30 ngày gần nhất; from/to dạng yyyy-MM-dd.</summary>
[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = AppRoles.AdminManagerStaff)]
public class StatisticsController : ControllerBase
{
    private readonly IStatisticsService _service;

    public StatisticsController(IStatisticsService service) => _service = service;

    /// <summary>UC-11.9 Xuất báo cáo ra file CSV. type: revenue | tickets-sold | bookings | occupancy | revenue-by-movie | showtime-performance</summary>
    [HttpGet("export")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<IActionResult> Export(
        [FromQuery] string type, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] int? cinemaId, CancellationToken ct = default)
    {
        var (content, fileName) = await _service.ExportCsvAsync(type, from, to, cinemaId, ct: ct);
        return File(content, "text/csv", fileName);
    }

    /// <summary>Xuất báo cáo Excel (.xlsx) cho Xu hướng Doanh thu theo ngày.</summary>
    [HttpGet("export-excel")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<IActionResult> ExportExcel(
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] int? cinemaId, CancellationToken ct = default)
    {
        var (content, fileName) = await _service.ExportRevenueTrendExcelAsync(from, to, cinemaId, ct: ct);
        return File(content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
    }

    [HttpGet("revenue")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<ActionResult<RevenueStatsDto>> Revenue(
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] int? cinemaId, CancellationToken ct = default) =>
        Ok(await _service.RevenueAsync(from, to, cinemaId, ct: ct));

    [HttpGet("tickets-sold")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<ActionResult<TicketStatsDto>> TicketsSold(
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] int? cinemaId, CancellationToken ct = default) =>
        Ok(await _service.TicketsSoldAsync(from, to, cinemaId, ct: ct));

    [HttpGet("occupancy")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<ActionResult<OccupancyStatsDto>> Occupancy(
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] int? cinemaId, CancellationToken ct = default) =>
        Ok(await _service.OccupancyAsync(from, to, cinemaId, ct: ct));

    [HttpGet("revenue-by-movie")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<ActionResult<MovieRevenueStatsDto>> RevenueByMovie(
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] int? cinemaId, CancellationToken ct = default) =>
        Ok(await _service.RevenueByMovieAsync(from, to, cinemaId, ct: ct));

    [HttpGet("showtime-performance")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<ActionResult<List<ShowtimePerformanceDto>>> ShowtimePerformance(
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] int? cinemaId, CancellationToken ct = default) =>
        Ok(await _service.ShowtimePerformanceAsync(from, to, cinemaId, ct: ct));

    [HttpGet("quarterly")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<ActionResult<QuarterlyRevenueStatsDto>> Quarterly(
        [FromQuery] int? year, [FromQuery] string? groupBy, [FromQuery] int? cinemaId, CancellationToken ct = default) =>
        Ok(await _service.QuarterlyRevenueAsync(year, groupBy, cinemaId, ct: ct));

    [HttpGet("staff-quarterly")]
    [Authorize(Roles = AppRoles.AdminManagerStaff)]
    public async Task<ActionResult<StaffQuarterlyStatsDto>> StaffQuarterly(
        [FromQuery] int? year, CancellationToken ct = default) =>
        Ok(await _service.StaffQuarterlyRevenueAsync(year, ct: ct));

    [HttpGet("monthly")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<ActionResult<MonthlyRevenueStatsDto>> Monthly(
        [FromQuery] int? year, [FromQuery] int? cinemaId, CancellationToken ct = default) =>
        Ok(await _service.MonthlyRevenueAsync(year, cinemaId, ct: ct));

    [HttpGet("yearly")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<ActionResult<YearlyRevenueStatsDto>> Yearly(
        [FromQuery] int? cinemaId, CancellationToken ct = default) =>
        Ok(await _service.YearlyRevenueAsync(cinemaId, ct: ct));

    [HttpGet("top-movies")]
    [Authorize(Roles = AppRoles.AdminOrManager)]
    public async Task<ActionResult<TopMoviesStatsDto>> TopMovies(
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] int? cinemaId, [FromQuery] int limit = 10, CancellationToken ct = default) =>
        Ok(await _service.TopMoviesAsync(from, to, cinemaId, limit, ct: ct));
}
