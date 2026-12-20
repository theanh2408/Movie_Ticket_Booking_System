import { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Copy,
  CreditCard,
  Download,
  MapPin,
  MousePointerClick,
  Printer,
  ReceiptText,
  Ticket,
  User,
  X,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import {
  formatBookingCode,
  formatCurrencyVND,
  formatDateTimeSlashVN,
  formatInvoiceCode,
  maskEmail,
} from '../../utils/adminFormatters';
import { resolveMediaUrl } from '../../utils/mediaUrl';

function formatShowDateVN(dateStr) {
  if (!dateStr) return '—';
  const raw = String(dateStr).slice(0, 10);
  const parts = raw.split('-');
  if (parts.length !== 3) return raw;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const InvoiceDetailPanel = ({
  selectedInvoiceId,
  invoice,
  loading = false,
  error = '',
  isStaff = false,
  onRetry,
  onClose,
  onPrint,
  onExportPdf,
}) => {
  const [copiedTx, setCopiedTx] = useState(null);

  const handleCopyTransaction = async (txNo) => {
    if (!txNo) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(txNo);
      }
      setCopiedTx(txNo);
      window.setTimeout(() => {
        setCopiedTx((curr) => (curr === txNo ? null : curr));
      }, 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  if (!selectedInvoiceId) {
    return (
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-white p-8 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#005198]/10 text-[#005198]">
          <MousePointerClick className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="font-headline text-base font-bold text-gray-900">
          Chưa chọn hóa đơn
        </h3>
        <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-gray-500">
          Chọn một hóa đơn ở bảng danh sách bên trái để xem chi tiết suất chiếu, danh sách vé, thanh toán và thông tin khách hàng.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="h-6 w-40 animate-pulse rounded bg-gray-200" />
            <div className="h-7 w-7 animate-pulse rounded-lg bg-gray-100" />
          </div>
          <div className="h-3.5 w-64 animate-pulse rounded bg-gray-100" />
          <div className="flex gap-2 pt-1">
            <div className="h-8 w-28 animate-pulse rounded-lg bg-gray-100" />
            <div className="h-8 w-24 animate-pulse rounded-lg bg-gray-200" />
          </div>
        </div>
        <div className="p-5 space-y-3">
          <div className="h-14 animate-pulse rounded-lg bg-gray-100" />
          <div className="h-32 animate-pulse rounded-lg bg-gray-100" />
        </div>
        <div className="p-5">
          <div className="h-16 animate-pulse rounded-lg bg-gray-100" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-white p-8 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="font-headline text-sm font-bold text-gray-900">
          Không thể tải chi tiết hóa đơn
        </h3>
        <p className="mt-1 max-w-xs text-xs text-gray-500">{error}</p>
        <div className="mt-4 flex items-center gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-50 cursor-pointer"
            >
              Thử lại
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-2 text-xs font-medium text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 cursor-pointer"
            >
              Đóng
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-gray-200 bg-white p-8 text-center">
        <ReceiptText className="mb-2.5 h-8 w-8 text-gray-400" aria-hidden="true" />
        <p className="font-headline text-sm font-semibold text-gray-900">
          Không có dữ liệu chi tiết
        </p>
        <p className="mt-1 text-xs text-gray-500">
          Hóa đơn này hiện chưa có thông tin chi tiết từ hệ thống.
        </p>
      </div>
    );
  }

  const booking = invoice.booking || null;
  const tickets = Array.isArray(booking?.tickets) ? booking.tickets : [];
  const payments = Array.isArray(booking?.payments) ? booking.payments : [];
  const isCancelled = String(invoice.status || '').toUpperCase() === 'CANCELLED';

  const issueDateFormatted = formatDateTimeSlashVN(invoice.createDate ?? invoice.createdDate);
  const bookingCode = booking?.bookingId ? formatBookingCode(booking.bookingId) : null;
  const posterUrl = booking?.posterUrl || booking?.moviePoster || null;

  const subTotalAmount =
    booking?.subTotal != null
      ? Number(booking.subTotal)
      : tickets.length > 0
        ? tickets.reduce((sum, t) => sum + Number(t.price || 0), 0)
        : Number(invoice.totalPrice ?? 0);
  const discountAmount = Number(booking?.discountAmount || 0);
  const discountLabel = booking?.voucherCode || booking?.promotionName || null;
  const finalTotalAmount = Number(invoice.totalPrice ?? booking?.totalAmount ?? 0);

  return (
    <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
      {/* Header Panel */}
      <div className="px-5 py-4">
        {/* Dòng 1: Mã hóa đơn + Badge trạng thái + Nút đóng */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h3 className="font-mono text-lg font-bold tracking-tight text-[#005198]">
              {formatInvoiceCode(invoice.invoiceId)}
            </h3>
            <StatusBadge status={invoice.status} size="xs" />
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Đóng chi tiết (Esc)"
              aria-label="Đóng chi tiết hóa đơn"
              className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Dòng 2: Metadata nhỏ màu xám */}
        <p className="mt-1 text-xs leading-relaxed text-gray-500">
          <span>Phát hành: {issueDateFormatted}</span>
          {bookingCode && (
            <>
              <span className="mx-1.5 text-gray-300">·</span>
              <span>
                Mã booking:{' '}
                <span className="font-mono font-medium text-gray-700">{bookingCode}</span>
              </span>
            </>
          )}
          <span className="hidden lg:inline">
            <span className="mx-1.5 text-gray-300">·</span>
            <span>dùng ↑ ↓ để chuyển, Esc để đóng</span>
          </span>
        </p>

        {/* Dòng 3: Thanh thao tác */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {booking?.bookingId && !isCancelled && onPrint && (
            <button
              type="button"
              onClick={() => onPrint(booking.bookingId)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-50 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              In hóa đơn
            </button>
          )}
          {onExportPdf && (
            <button
              type="button"
              onClick={() => onExportPdf(invoice)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#005198] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#003D73] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Xuất PDF
            </button>
          )}
        </div>
      </div>

      {/* Khối 1: Thông tin suất chiếu, Danh sách vé & Tổng kết tài chính */}
      <div className="px-5 py-4 space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-500">
          <Ticket className="h-3.5 w-3.5 text-[#005198]" aria-hidden="true" />
          <span>Vé đã đặt ({tickets.length})</span>
        </div>

        {/* Thẻ tóm tắt suất chiếu (compact) */}
        {booking && (
          <div className="flex items-center gap-3 rounded-lg border border-gray-200/80 bg-[#F8F8F8] px-3 py-2.5">
            {posterUrl && (
              <img
                src={resolveMediaUrl(posterUrl)}
                alt={booking.movieTitle || 'Poster phim'}
                className="h-11 w-8 shrink-0 rounded object-cover border border-gray-200"
              />
            )}
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="truncate text-sm font-bold text-gray-900" title={booking.movieTitle || ''}>
                {booking.movieTitle || '—'}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-gray-600">
                <span className="inline-flex items-center gap-1 min-w-0">
                  <MapPin className="h-3 w-3 shrink-0 text-gray-400" aria-hidden="true" />
                  <span className="truncate">
                    {booking.cinemaName || '—'}
                    {booking.roomName ? ` · ${booking.roomName}` : ''}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Calendar className="h-3 w-3 shrink-0 text-gray-400" aria-hidden="true" />
                  <span>
                    {formatShowDateVN(booking.showDate)}
                    {booking.startTime ? ` ${String(booking.startTime).slice(0, 5)}` : ''}
                  </span>
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Danh sách vé gọn theo từng dòng */}
        {tickets.length > 0 ? (
          <div
            className={`rounded-lg border border-gray-200/80 bg-white ${
              tickets.length > 4 ? 'max-h-56 overflow-y-auto' : ''
            }`}
          >
            <div className="divide-y divide-gray-100">
              {tickets.map((t) => (
                <div
                  key={t.ticketId}
                  className="grid grid-cols-[minmax(56px,auto)_minmax(36px,auto)_1fr_auto] items-center gap-2.5 px-3 py-2 text-xs transition-colors hover:bg-[#F8F8F8]"
                >
                  <span className="font-mono text-gray-500 whitespace-nowrap">
                    TK-{t.ticketId}
                  </span>
                  <span className="font-bold text-gray-900 whitespace-nowrap">
                    {t.seatCode || '—'}
                  </span>
                  <div className="min-w-0">
                    <StatusBadge status={t.status} size="xs" />
                  </div>
                  <span className="text-right font-medium text-gray-800 tabular-nums whitespace-nowrap">
                    {formatCurrencyVND(t.price)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-gray-200 bg-[#F8F8F8] py-4 text-center text-xs text-gray-500">
            Hóa đơn này chưa có thông tin vé.
          </p>
        )}

        {/* Bảng tổng kết tài chính */}
        <div className="space-y-1.5 pt-1 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-gray-500">Tạm tính</span>
            <span className="font-medium text-gray-900 tabular-nums">
              {formatCurrencyVND(subTotalAmount)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex flex-wrap items-center gap-1.5 text-gray-500">
              <span>Giảm giá</span>
              {discountLabel && (
                <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-emerald-700 border border-emerald-200/70">
                  {discountLabel}
                </span>
              )}
            </span>
            <span className="font-medium text-emerald-600 tabular-nums">
              {discountAmount > 0 ? `-${formatCurrencyVND(discountAmount)}` : '0 đ'}
            </span>
          </div>

          <div className="border-t border-gray-100 pt-2 mt-2 flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-gray-900">Tổng cộng</span>
            <span className="text-base font-bold text-[#005198] tabular-nums">
              {formatCurrencyVND(finalTotalAmount)}
            </span>
          </div>
        </div>
      </div>

      {/* Khối 2: Thanh toán (KHÔNG hiển thị lại số tiền tổng cộng) */}
      <div className="px-5 py-4 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-500">
          <CreditCard className="h-3.5 w-3.5 text-[#005198]" aria-hidden="true" />
          <span>Thanh toán</span>
        </div>

        {payments.length > 0 ? (
          <div className="space-y-2.5">
            {payments.map((p) => {
              const isCopied = copiedTx && copiedTx === p.transactionNo;
              return (
                <div
                  key={p.paymentId}
                  className="rounded-lg border border-gray-200/80 bg-[#F8F8F8] px-3 py-2.5 text-xs space-y-1.5"
                >
                  {/* Dòng 1: Phương thức thanh toán + Badge trạng thái */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-gray-900">
                      {p.paymentMethod || '—'}
                    </span>
                    <StatusBadge status={p.paymentStatus} size="xs" />
                  </div>

                  {/* Dòng 2: Mã GD (+ nút copy nhanh) & Thời gian thanh toán */}
                  <div className="space-y-1 text-[11px] text-gray-500">
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate">
                        Mã GD:{' '}
                        <span className="font-mono text-gray-800" title={p.transactionNo || ''}>
                          {p.transactionNo || '—'}
                        </span>
                      </span>
                      {p.transactionNo && (
                        <button
                          type="button"
                          onClick={() => handleCopyTransaction(p.transactionNo)}
                          title="Sao chép mã giao dịch"
                          aria-label="Sao chép mã giao dịch"
                          className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#337ABF] transition-colors hover:bg-white hover:text-[#005198] cursor-pointer"
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                              <span className="text-emerald-600">Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    <div>
                      Thời gian thanh toán:{' '}
                      <span className="text-gray-700 tabular-nums">
                        {p.paymentDate ? formatDateTimeSlashVN(p.paymentDate) : 'Chưa ghi nhận'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-gray-200 bg-[#F8F8F8] py-3.5 text-center text-xs text-gray-500">
            Chưa có giao dịch thanh toán cho hóa đơn này.
          </p>
        )}
      </div>

      {/* Khối 3: Thông tin Khách hàng & Đơn đặt (Grid 2 cột) */}
      <div className="px-5 py-4 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-500">
          <User className="h-3.5 w-3.5 text-[#005198]" aria-hidden="true" />
          <span>Khách hàng & Đơn đặt</span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          {/* Cột 1: Khách hàng / Mã Booking */}
          <div className="space-y-2">
            <div>
              <span className="block text-[11px] text-gray-500">Khách hàng</span>
              <span className="font-semibold text-gray-900">
                {booking?.customerName || 'Khách vãng lai'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-gray-500">Mã Booking</span>
              <span className="font-mono font-semibold text-[#337ABF]">
                {bookingCode || '—'}
              </span>
            </div>
          </div>

          {/* Cột 2: Email / SĐT */}
          <div className="space-y-2">
            <div>
              <span className="block text-[11px] text-gray-500">Email</span>
              <span
                className="block truncate text-gray-800"
                title={
                  booking?.customerEmail && !isStaff ? booking.customerEmail : undefined
                }
              >
                {booking?.customerEmail
                  ? isStaff
                    ? maskEmail(booking.customerEmail)
                    : booking.customerEmail
                  : '—'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-gray-500">Số điện thoại</span>
              <span className="font-mono text-gray-800">
                {booking?.customerPhone || '—'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
