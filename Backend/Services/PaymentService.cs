using System.Data;
using Backend.Common;
using Backend.Constants;
using Backend.Data;
using Backend.DTOs;
using Backend.Models;
using Backend.Options;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

namespace Backend.Services;

public sealed class SeatHoldConflictException : InvalidOperationException
{
    public List<int> ConflictedSeatIds { get; }
    public List<string> ConflictedSeatNumbers { get; }

    public SeatHoldConflictException(
        string message,
        List<int>? conflictedSeatIds = null,
        List<string>? conflictedSeatNumbers = null)
        : base(message)
    {
        ConflictedSeatIds = conflictedSeatIds ?? new List<int>();
        ConflictedSeatNumbers = conflictedSeatNumbers ?? new List<string>();
    }
}

public sealed class BookingExpiredException : InvalidOperationException
{
    public int BookingId { get; }

    public BookingExpiredException(string message, int bookingId) : base(message)
    {
        BookingId = bookingId;
    }
}

public sealed class BookingCancelledException : InvalidOperationException
{
    public int BookingId { get; }

    public BookingCancelledException(string message, int bookingId) : base(message)
    {
        BookingId = bookingId;
    }
}

public sealed class PaymentFailedException : InvalidOperationException
{
    public int BookingId { get; }
    public string BookingStatus { get; }
    public string? PaymentStatus { get; }

    public PaymentFailedException(
        string message,
        int bookingId,
        string bookingStatus,
        string? paymentStatus)
        : base(message)
    {
        BookingId = bookingId;
        BookingStatus = bookingStatus;
        PaymentStatus = paymentStatus;
    }
}

public sealed record ReleaseBookingResult(
    int BookingId,
    string Status,
    bool Released,
    List<int> ReleasedSeatIds);

public class PaymentService
{
    private readonly ApplicationDbContext _context;
    private readonly IPromotionService _promotions;

    public PaymentService(
        ApplicationDbContext context,
        IPromotionService promotions)
    {
        _context = context;
        _promotions = promotions;
    }

    public static async Task<bool> IsAccountActiveAsync(
        ApplicationDbContext context,
        int userId,
        CancellationToken cancellationToken = default)
    {
        var connection = context.Database.GetDbConnection();
        var shouldClose = connection.State != ConnectionState.Open;
        if (shouldClose)
        {
            await connection.OpenAsync(cancellationToken);
        }

        try
        {
            var currentTx = context.Database.CurrentTransaction?.GetDbTransaction();

            await using var cmd = connection.CreateCommand();
            cmd.Transaction = currentTx;
            cmd.CommandText = """
                SELECT CASE WHEN EXISTS (
                    SELECT 1 FROM dbo.Account
                    WHERE UserID = @UserId
                      AND Status = @ActiveStatus
                ) THEN 1 ELSE 0 END;
                """;

            var pUser = cmd.CreateParameter();
            pUser.ParameterName = "@UserId";
            pUser.Value = userId;
            cmd.Parameters.Add(pUser);

            var pStatus = cmd.CreateParameter();
            pStatus.ParameterName = "@ActiveStatus";
            pStatus.Value = AccountStatus.Active;
            cmd.Parameters.Add(pStatus);

            var result = await cmd.ExecuteScalarAsync(cancellationToken);
            return Convert.ToInt32(result) == 1;
        }
        finally
        {
            if (shouldClose)
            {
                await connection.CloseAsync();
            }
        }
    }

    public static bool IsShowtimeStarted(Showtime? showtime, DateTime localNow)
    {
        if (showtime?.Date == null || showtime.StartHour == null)
            return false;

        var start = showtime.Date.Value.ToDateTime(showtime.StartHour.Value);
        return localNow >= start;
    }

    public static bool IsShowtimeEnded(Showtime? showtime, DateTime localNow)
    {
        if (showtime?.Date == null || showtime.StartHour == null)
            return false;

        var start = showtime.Date.Value.ToDateTime(showtime.StartHour.Value);
        var durationMinutes = showtime.Movie?.Duration is > 0 ? showtime.Movie.Duration.Value : 120;
        return localNow > start.AddMinutes(durationMinutes);
    }

    public static async Task<int> ExpirePastUnusedTicketsAsync(
        ApplicationDbContext context,
        int? customerId = null,
        int? bookingId = null,
        CancellationToken cancellationToken = default,
        DateTime? localNowOverride = null)
    {
        var localNow = localNowOverride ?? AppClock.LocalNow;
        var cutoffLocal = TicketCheckInPolicy.GetCheckInCutoffLocal(localNow);
        var cutoffDate = DateOnly.FromDateTime(cutoffLocal);
        var cutoffTime = TimeOnly.FromDateTime(cutoffLocal);

        // Chỉ xét các vé Unused/VALID thuộc đơn đã thanh toán thành công (Booking.Status = Confirmed/PAID)
        // và đã đạt hoặc vượt mốc StartTime + 15 phút (tức StartTime <= localNow - 15 phút).
        var query = context.Tickets
            .Where(t =>
                (t.Status == TicketStatus.Unused || t.Status == "VALID") &&
                t.Booking != null &&
                (t.Booking.Status == BookingStatus.Confirmed || t.Booking.Status == "PAID") &&
                t.ShowtimeSeat != null &&
                t.ShowtimeSeat.Showtime != null &&
                t.ShowtimeSeat.Showtime.Date != null &&
                t.ShowtimeSeat.Showtime.StartHour != null &&
                (t.ShowtimeSeat.Showtime.Date < cutoffDate ||
                 (t.ShowtimeSeat.Showtime.Date == cutoffDate &&
                  t.ShowtimeSeat.Showtime.StartHour <= cutoffTime)));

        if (customerId.HasValue)
            query = query.Where(t => t.Booking!.CustomerId == customerId.Value);

        if (bookingId.HasValue)
            query = query.Where(t => t.BookingId == bookingId.Value);

        return await query.ExecuteUpdateAsync(
            setters => setters.SetProperty(t => t.Status, TicketStatus.Expired),
            cancellationToken);
    }

    /// <summary>
    /// Luồng E (Bước 3 -> 4: "Xác nhận & Thanh toán"):
    /// Lúc này mới tạo Payment, tăng Voucher.UsedCount & ghi VoucherUsage (nếu có voucher và SUCCESS), cấp Barcode, tạo BookingQR (Active), Invoice (Issued) + Invoice_Detail.
    /// Nếu FAILED: tạo Payment (Failed), Booking -> Cancelled, Showtime_Seat -> Available, XÓA Ticket (không tiêu thụ voucher).
    /// </summary>
    public async Task<PaymentAttemptResponse> PayBookingAsync(
        int userId,
        int customerId,
        int bookingId,
        PayBookingRequest request,
        CancellationToken cancellationToken = default)
    {
        var paymentMethod = request.PaymentMethod?.Trim();
        if (string.IsNullOrWhiteSpace(paymentMethod))
            throw new ArgumentException("Vui lòng chọn phương thức thanh toán.");
        if (paymentMethod.Length > 50)
            paymentMethod = paymentMethod[..50];

        var normalizedResult = string.IsNullOrWhiteSpace(request.Result)
            ? "SUCCESS"
            : request.Result.Trim().ToUpperInvariant();
        if (normalizedResult is not ("SUCCESS" or "FAILED"))
            throw new ArgumentException("Kết quả thanh toán phải là Success hoặc Failed.");

        await using var transaction = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        try
        {
            var booking = await _context.Bookings
                .FromSqlInterpolated($"SELECT * FROM dbo.Booking WITH (UPDLOCK, ROWLOCK) WHERE BookingID = {bookingId} AND CustomerID = {customerId}")
                .FirstOrDefaultAsync(cancellationToken);

            if (booking == null)
                throw new KeyNotFoundException("Không tìm thấy đơn đặt vé.");

            var ownsCustomer = await _context.Customers
                .AsNoTracking()
                .AnyAsync(c => c.CustomerId == customerId && c.UserId == userId, cancellationToken);
            if (!ownsCustomer)
                throw new UnauthorizedAccessException("Bạn không có quyền thực hiện thanh toán cho đơn này.");

            if (string.Equals(booking.Status, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) ||
                string.Equals(booking.Status, "PAID", StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("Đơn đặt vé này đã được thanh toán trước đó.");
            }

            if (string.Equals(booking.Status, BookingStatus.Expired, StringComparison.OrdinalIgnoreCase))
            {
                throw new BookingExpiredException(
                    "Đơn đặt vé đã hết thời gian giữ ghế (10 phút). Ghế đã được nhả, vui lòng chọn lại ghế.",
                    booking.BookingId);
            }

            if (string.Equals(booking.Status, BookingStatus.Cancelled, StringComparison.OrdinalIgnoreCase))
            {
                throw new BookingCancelledException(
                    "Đơn đặt vé đã bị hủy và ghế đã được nhả. Vui lòng quay lại bước 2 chọn lại ghế.",
                    booking.BookingId);
            }

            if (!string.Equals(booking.Status, BookingStatus.Pending, StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("Đơn đặt vé không còn ở trạng thái chờ thanh toán.");
            }

            var hasExistingPayment = await _context.Payments
                .AnyAsync(p => p.BookingId == bookingId, cancellationToken);
            if (hasExistingPayment)
            {
                throw new InvalidOperationException("Đơn đặt vé này đã có giao dịch thanh toán.");
            }

            var tickets = await _context.Tickets
                .Include(t => t.ShowtimeSeat)
                    .ThenInclude(ss => ss!.Showtime)
                .Where(t => t.BookingId == bookingId)
                .ToListAsync(cancellationToken);

            var now = DateTime.UtcNow;

            // Hết thời gian giữ ghế 10 phút -> Booking = Expired, nhả ghế, xóa Ticket, không tạo Payment
            if (booking.ExpiredAt.HasValue && booking.ExpiredAt.Value <= now)
            {
                foreach (var ticket in tickets)
                {
                    if (ticket.ShowtimeSeat != null &&
                        string.Equals(ticket.ShowtimeSeat.Status?.Trim(), ShowtimeSeatStatus.Held, StringComparison.OrdinalIgnoreCase))
                    {
                        ticket.ShowtimeSeat.Status = ShowtimeSeatStatus.Available;
                    }
                }

                if (tickets.Count > 0) _context.Tickets.RemoveRange(tickets);

                booking.Status = BookingStatus.Expired;
                booking.DiscountAmount = 0m;
                booking.TotalAmount = booking.SubTotal;

                await _context.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);

                throw new BookingExpiredException(
                    "Đơn đặt vé đã hết thời gian giữ ghế (10 phút). Ghế đã được nhả, vui lòng chọn lại ghế.",
                    booking.BookingId);
            }

            // Kiểm tra đủ ghế đang Held và Ticket tạm hợp lệ
            if (tickets.Count == 0 ||
                tickets.Any(t =>
                    t.ShowtimeSeat == null ||
                    t.ShowtimeSeat.Price is null or <= 0 ||
                    !string.Equals(t.ShowtimeSeat.Status?.Trim(), ShowtimeSeatStatus.Held, StringComparison.OrdinalIgnoreCase)))
            {
                await transaction.RollbackAsync(cancellationToken);
                throw new PaymentFailedException(
                    "Trạng thái ghế đang giữ không còn hợp lệ. Vui lòng quay lại chọn ghế.",
                    booking.BookingId,
                    booking.Status ?? BookingStatus.Pending,
                    null);
            }

            var firstShowtime = tickets[0].ShowtimeSeat!.Showtime;
            var showtimeId = tickets[0].ShowtimeSeat!.ShowtimeId ?? 0;
            var seatIds = tickets
                .Where(t => t.ShowtimeSeat?.SeatId != null)
                .Select(t => t.ShowtimeSeat!.SeatId!.Value)
                .ToList();

            // 1. Tính lại giá từ đầu ở Backend + kiểm tra lại điều kiện danh sách mã voucher (hỗ trợ cộng dồn IsStackable) TRONG transaction
            var subTotal = tickets.Sum(t => t.ShowtimeSeat!.Price!.Value);
            var discountAmount = 0m;
            var appliedVouchers = new List<AppliedVoucherValidationItem>();

            var requestedPromoCodes = request.PromoCodes is { Count: > 0 }
                ? request.PromoCodes.Where(c => !string.IsNullOrWhiteSpace(c)).ToList()
                : (!string.IsNullOrWhiteSpace(request.PromoCode)
                    ? new List<string> { request.PromoCode }
                    : new List<string>());

            if (requestedPromoCodes.Count > 0)
            {
                var voucherCheck = await PromotionService.ValidateVouchersAsync(
                    _context,
                    requestedPromoCodes,
                    subTotal,
                    tickets.Count,
                    firstShowtime?.Date,
                    firstShowtime?.StartHour,
                    customerId,
                    booking.BookingId,
                    cancellationToken);

                if (!voucherCheck.IsValid)
                {
                    await transaction.RollbackAsync(cancellationToken);
                    if (voucherCheck.StatusCode == 409)
                        throw new InvalidOperationException(voucherCheck.ErrorMessage);
                    throw new ArgumentException(voucherCheck.ErrorMessage);
                }

                appliedVouchers = voucherCheck.Items;
                discountAmount = voucherCheck.TotalDiscountAmount;
            }

            var totalAmount = Math.Max(0m, subTotal - discountAmount);
            booking.SubTotal = subTotal;
            booking.DiscountAmount = discountAmount;
            booking.TotalAmount = totalAmount;

            // 2. Xử lý FAILED (mock thất bại) trong cùng transaction — KHÔNG tiêu thụ lượt voucher
            if (normalizedResult == "FAILED")
            {
                var failedPayment = new Payment
                {
                    BookingId = booking.BookingId,
                    Amount = totalAmount,
                    PaymentMethod = paymentMethod,
                    PaymentStatus = PaymentStatusValues.Failed,
                    PaymentDate = now,
                    TransactionNo = $"PAY-FAIL-{Guid.NewGuid():N}"
                };
                _context.Payments.Add(failedPayment);

                booking.Status = BookingStatus.Cancelled;
                booking.DiscountAmount = 0m;
                booking.TotalAmount = subTotal;

                foreach (var ticket in tickets)
                {
                    if (ticket.ShowtimeSeat != null &&
                        string.Equals(ticket.ShowtimeSeat.Status?.Trim(), ShowtimeSeatStatus.Held, StringComparison.OrdinalIgnoreCase))
                    {
                        ticket.ShowtimeSeat.Status = ShowtimeSeatStatus.Available;
                    }
                }

                _context.Tickets.RemoveRange(tickets);

                await _context.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);

                throw new PaymentFailedException(
                    "Thanh toán thất bại, ghế đã được nhả. Vui lòng chọn lại ghế.",
                    booking.BookingId,
                    BookingStatus.Cancelled,
                    PaymentStatusValues.Failed);
            }

            // 3. Xử lý SUCCESS: tăng Voucher.UsedCount nguyên tử + ghi VoucherUsage (nếu có voucher),
            // tạo Payment (Success), Booking -> Confirmed, Showtime_Seat -> Booked,
            // cấp Barcode cho Ticket, tạo BookingQR (Active), Invoice (Issued) + Invoice_Detail
            if (appliedVouchers.Count > 0)
            {
                try
                {
                    foreach (var appliedItem in appliedVouchers)
                    {
                        await _promotions.RedeemVoucherAtomicallyAsync(
                            appliedItem.Voucher.VoucherId,
                            customerId,
                            booking.BookingId,
                            appliedItem.DiscountAmount,
                            now,
                            cancellationToken);
                    }
                }
                catch (ConflictException ex)
                {
                    await transaction.RollbackAsync(cancellationToken);
                    throw new InvalidOperationException(ex.Message);
                }
            }

            var transactionNo = $"PAY-{Guid.NewGuid():N}";
            var successPayment = new Payment
            {
                BookingId = booking.BookingId,
                Amount = totalAmount,
                PaymentMethod = paymentMethod,
                PaymentStatus = PaymentStatusValues.Success,
                PaymentDate = now,
                TransactionNo = transactionNo
            };
            _context.Payments.Add(successPayment);

            booking.Status = BookingStatus.Confirmed;

            foreach (var ticket in tickets)
            {
                ticket.Status = TicketStatus.Unused;
                ticket.Price = ticket.ShowtimeSeat!.Price;
                ticket.Barcode = $"TKT-{Guid.NewGuid():N}";
                ticket.ShowtimeSeat.Status = ShowtimeSeatStatus.Booked;
            }

            var qrToken = $"BOOKING-{Guid.NewGuid():N}";
            _context.BookingQRs.Add(new BookingQR
            {
                BookingId = booking.BookingId,
                Token = qrToken,
                Status = "Active"
            });

            var invoice = new Invoice
            {
                BookingId = booking.BookingId,
                CreateDate = now,
                Status = InvoiceStatus.Issued,
                TotalPrice = totalAmount
            };
            _context.Invoices.Add(invoice);

            await _context.SaveChangesAsync(cancellationToken);

            _context.InvoiceDetails.AddRange(tickets.Select(t => new InvoiceDetail
            {
                InvoiceId = invoice.InvoiceId,
                TicketId = t.TicketId
            }));

            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            var response = ToResponse(booking, showtimeId, seatIds);
            response.PaymentStatus = PaymentStatusValues.Success;
            response.PaymentMethod = paymentMethod;
            response.TransactionNo = transactionNo;
            response.PromoCodes = appliedVouchers.Select(v => v.Voucher.Code).ToList();
            response.PromoCode = response.PromoCodes.FirstOrDefault();
            response.InvoiceId = invoice.InvoiceId;
            response.QrToken = qrToken;
            response.Barcodes = tickets
                .Where(t => !string.IsNullOrWhiteSpace(t.Barcode))
                .Select(t => t.Barcode!)
                .ToList();
            return response;
        }
        catch (DbUpdateException ex) when (ex.InnerException is SqlException sqlEx && sqlEx.Number is 1205 or 2601 or 2627)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new InvalidOperationException("Đơn đặt vé đang được xử lý thanh toán hoặc đã hoàn tất.");
        }
    }

    /// <summary>
    /// Tương thích ngược cho endpoint cũ POST /api/payments/mock/{paymentAttemptId}/complete.
    /// </summary>
    public async Task<PaymentAttemptResponse> CompleteAttemptAsync(
        int userId,
        int paymentAttemptId,
        string result,
        CancellationToken cancellationToken = default)
    {
        var customerId = await _context.Bookings
            .AsNoTracking()
            .Where(b => b.BookingId == paymentAttemptId)
            .Select(b => b.CustomerId)
            .FirstOrDefaultAsync(cancellationToken);

        if (!customerId.HasValue)
            throw new KeyNotFoundException("Không tìm thấy lượt thanh toán.");

        var existingPromoCode = await _context.VoucherUsages
            .AsNoTracking()
            .Include(u => u.Voucher)
            .Where(u => u.BookingId == paymentAttemptId)
            .Select(u => u.Voucher != null ? u.Voucher.Code : null)
            .FirstOrDefaultAsync(cancellationToken);

        try
        {
            return await PayBookingAsync(
                userId,
                customerId.Value,
                paymentAttemptId,
                new PayBookingRequest
                {
                    PaymentMethod = "MOCK",
                    PromoCode = existingPromoCode,
                    Result = result
                },
                cancellationToken);
        }
        catch (PaymentFailedException)
        {
            return await GetResponseAsync(paymentAttemptId, cancellationToken);
        }
        catch (BookingExpiredException)
        {
            return await GetResponseAsync(paymentAttemptId, cancellationToken);
        }
        catch (BookingCancelledException)
        {
            return await GetResponseAsync(paymentAttemptId, cancellationToken);
        }
    }

    private async Task<PaymentAttemptResponse> GetResponseAsync(int bookingId, CancellationToken cancellationToken = default)
    {
        var booking = await _context.Bookings
            .AsNoTracking()
            .Include(b => b.Payments)
            .Include(b => b.Invoice)
            .Include(b => b.BookingQRs)
            .Include(b => b.VoucherUsages)
                .ThenInclude(u => u.Voucher)
            .Include(b => b.Tickets)
                .ThenInclude(t => t.ShowtimeSeat)
            .FirstOrDefaultAsync(b => b.BookingId == bookingId, cancellationToken)
            ?? throw new KeyNotFoundException("Không tìm thấy đơn đặt vé.");

        var isConfirmed = string.Equals(booking.Status, BookingStatus.Confirmed, StringComparison.OrdinalIgnoreCase) ||
                          string.Equals(booking.Status, "PAID", StringComparison.OrdinalIgnoreCase);

        var latestPayment = booking.Payments
            .OrderByDescending(p => p.PaymentDate)
            .ThenByDescending(p => p.PaymentId)
            .FirstOrDefault();

        var response = ToResponse(
            booking,
            booking.Tickets.FirstOrDefault()?.ShowtimeSeat?.ShowtimeId ?? 0,
            booking.Tickets.Where(t => t.ShowtimeSeat?.SeatId != null).Select(t => t.ShowtimeSeat!.SeatId!.Value).ToList());

        response.PaymentStatus = latestPayment?.PaymentStatus;
        response.PaymentMethod = latestPayment?.PaymentMethod;
        response.TransactionNo = latestPayment?.TransactionNo;
        response.PromoCodes = booking.VoucherUsages
            .OrderBy(u => u.UsageId)
            .Select(u => u.Voucher?.Code)
            .Where(c => !string.IsNullOrWhiteSpace(c))
            .Select(c => c!)
            .ToList();
        response.PromoCode = response.PromoCodes.FirstOrDefault();
        response.InvoiceId = booking.Invoice?.InvoiceId;
        response.QrToken = isConfirmed
            ? booking.BookingQRs.Where(q => q.Status == "Active").Select(q => q.Token).FirstOrDefault()
            : null;
        response.Barcodes = isConfirmed
            ? booking.Tickets.Where(t => !string.IsNullOrWhiteSpace(t.Barcode)).Select(t => t.Barcode!).ToList()
            : new List<string>();
        return response;
    }

    private static PaymentAttemptResponse ToResponse(Booking booking, int showtimeId, List<int> seatIds) => new()
    {
        PaymentAttemptId = booking.BookingId,
        ShowtimeId = showtimeId,
        SeatIds = seatIds,
        SubTotal = booking.SubTotal ?? booking.TotalAmount ?? 0m,
        DiscountAmount = booking.DiscountAmount ?? 0m,
        Amount = booking.TotalAmount ?? 0m,
        Status = booking.Status ?? BookingStatus.Pending,
        ExpiresAt = booking.ExpiredAt ?? DateTime.UtcNow,
        RemainingSeconds = string.Equals(booking.Status, BookingStatus.Pending, StringComparison.OrdinalIgnoreCase) && booking.ExpiredAt.HasValue
            ? Math.Max(0, (int)Math.Ceiling((booking.ExpiredAt.Value - DateTime.UtcNow).TotalSeconds))
            : 0
    };
}
