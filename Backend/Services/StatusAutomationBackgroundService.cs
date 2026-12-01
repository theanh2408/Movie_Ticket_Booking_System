using Backend.Data;

namespace Backend.Services;

/// <summary>
/// Tác vụ nền chạy tự động cập nhật trạng thái Phim (ComingSoon -> NowShowing),
/// Suất chiếu (Active -> Inactive trước giờ chiếu BookingCutoffMinutes),
/// và giải phóng các đơn Pending đã quá hạn giữ ghế (10 phút):
/// - Chạy 1 lần ngay khi Backend khởi động.
/// - Lặp định kỳ mỗi 1 phút bằng PeriodicTimer.
/// </summary>
public sealed class StatusAutomationBackgroundService : BackgroundService
{
    private static readonly TimeSpan PollingInterval = TimeSpan.FromMinutes(1);

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<StatusAutomationBackgroundService> _logger;

    public StatusAutomationBackgroundService(
        IServiceScopeFactory scopeFactory,
        ILogger<StatusAutomationBackgroundService> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("StatusAutomationBackgroundService đã khởi động (chu kỳ 1 phút).");

        // 1. Chạy ngay một lần khi backend khởi động
        await RunCycleAsync(stoppingToken);

        // 2. Chạy lặp mỗi 1 phút
        using var timer = new PeriodicTimer(PollingInterval);
        try
        {
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                await RunCycleAsync(stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            _logger.LogInformation("StatusAutomationBackgroundService đang dừng theo tín hiệu shutdown.");
        }
    }

    private async Task RunCycleAsync(CancellationToken cancellationToken)
    {
        try
        {
            await using var scope = _scopeFactory.CreateAsyncScope();

            try
            {
                var movieStatusService = scope.ServiceProvider.GetRequiredService<MovieStatusService>();
                await movieStatusService.PromoteComingSoonMoviesAsync(cancellationToken: cancellationToken);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Lỗi khi chạy PromoteComingSoonMoviesAsync trong tác vụ nền.");
            }

            try
            {
                var showtimeStatusService = scope.ServiceProvider.GetRequiredService<ShowtimeStatusService>();
                await showtimeStatusService.DeactivateClosedShowtimesAsync(cancellationToken: cancellationToken);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Lỗi khi chạy DeactivateClosedShowtimesAsync trong tác vụ nền.");
            }

            try
            {
                var seatHoldService = scope.ServiceProvider.GetRequiredService<ISeatHoldService>();
                var expiredCount = await seatHoldService.ExpireStaleBookingsAsync(DateTime.UtcNow, cancellationToken);
                if (expiredCount > 0)
                {
                    _logger.LogInformation("Đã tự động giải phóng {ExpiredCount} đơn giữ ghế quá hạn.", expiredCount);
                }
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Lỗi khi chạy ExpireStaleBookingsAsync trong tác vụ nền.");
            }

            try
            {
                var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                var expiredTicketCount = await PaymentService.ExpirePastUnusedTicketsAsync(
                    dbContext,
                    cancellationToken: cancellationToken);
                if (expiredTicketCount > 0)
                {
                    _logger.LogInformation("Đã tự động chuyển {ExpiredTicketCount} vé Unused quá hạn check-in sang Expired.", expiredTicketCount);
                }
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Lỗi khi chạy ExpirePastUnusedTicketsAsync trong tác vụ nền.");
            }
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            // Bỏ qua khi host đang shutdown
        }
        catch (ObjectDisposedException) when (cancellationToken.IsCancellationRequested)
        {
            // Bỏ qua khi DI container / logger đã bị dispose trong lúc host đang shutdown
        }
        catch (Exception ex)
        {
            if (cancellationToken.IsCancellationRequested)
            {
                return;
            }

            try
            {
                _logger.LogError(ex, "Lỗi ngoài dự kiến trong chu kỳ StatusAutomationBackgroundService.");
            }
            catch (ObjectDisposedException)
            {
                // Tránh crash nền nếu EventLogLogger đã dispose khi ứng dụng đang dừng
            }
            catch (AggregateException)
            {
                // Tránh crash nền nếu một logger provider đã dispose khi ứng dụng đang dừng
            }
        }
    }
}
