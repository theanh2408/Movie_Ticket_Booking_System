import {
  Calendar,
  CreditCard,
  Film,
  MapPin,
  Printer,
  ReceiptText,
  Ticket,
  User,
  Download,
  AlertCircle,
  MousePointerClick,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import {
  formatBookingCode,
  formatCurrencyVND,
  formatDateTimeVN,
  formatInvoiceCode,
  maskEmail,
} from '../../utils/adminFormatters';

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
  onPrint,
  onExportPdf,
}) => {
  if (!selectedInvoiceId) {
    return (
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-surface-low/60 p-8 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-active/15 text-active">
          <MousePointerClick className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="font-headline text-base font-bold text-white">
          Chưa chọn hóa đơn
        </h3>
        <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-400">
          Chọn một hóa đơn ở bảng danh sách bên trái để xem đầy đủ thông tin khách hàng, đơn đặt vé, danh sách vé và lịch sử thanh toán.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4 rounded-2xl border border-white/10 bg-surface-low p-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="space-y-2">
            <div className="h-5 w-36 animate-pulse rounded bg-surface-high" />
            <div className="h-3.5 w-48 animate-pulse rounded bg-surface-high" />
          </div>
          <div className="h-7 w-24 animate-pulse rounded-full bg-surface-high" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="h-20 animate-pulse rounded-xl bg-surface" />
          <div className="h-20 animate-pulse rounded-xl bg-surface" />
        </div>
        <div className="h-28 animate-pulse rounded-xl bg-surface" />
        <div className="h-36 animate-pulse rounded-xl bg-surface" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-red-500/25 bg-surface-low p-8 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-red-500/15 text-red-400">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="font-headline text-sm font-bold text-white">
          Không thể tải chi tiết hóa đơn
        </h3>
        <p className="mt-1 max-w-xs text-xs text-slate-400">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 rounded-xl border border-white/15 bg-surface px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-surface-high cursor-pointer"
          >
            Thử lại
          </button>
        )}
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-surface-low p-8 text-center">
        <ReceiptText className="mb-2.5 h-8 w-8 text-slate-500" aria-hidden="true" />
        <p className="font-headline text-sm font-semibold text-slate-200">
          Không có dữ liệu chi tiết
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Hóa đơn này hiện chưa có thông tin chi tiết từ hệ thống.
        </p>
      </div>
    );
  }

  const booking = invoice.booking || null;
  const tickets = Array.isArray(booking?.tickets) ? booking.tickets : [];
  const payments = Array.isArray(booking?.payments) ? booking.payments : [];
  const isCancelled = String(invoice.status || '').toUpperCase() === 'CANCELLED';

  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-surface-low p-5">
      {/* Header: Invoice Summary + Quick Actions */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-active/15 text-active">
              <ReceiptText className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-headline text-base font-bold text-white">
                  {formatInvoiceCode(invoice.invoiceId)}
                </h3>
                <StatusBadge status={invoice.status} />
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                Phát hành: {formatDateTimeVN(invoice.createDate)}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {booking?.bookingId && !isCancelled && onPrint && (
            <button
              type="button"
              onClick={() => onPrint(booking.bookingId)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-surface px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-surface-high cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              In hóa đơn
            </button>
          )}
          {onExportPdf && (
            <button
              type="button"
              onClick={() => onExportPdf(invoice)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-active px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-active/90 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Xuất PDF
            </button>
          )}
        </div>
      </div>

      {/* Section 1: Invoice & Customer */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-surface p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <ReceiptText className="h-3.5 w-3.5 text-active" aria-hidden="true" />
            Thông tin hóa đơn
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Mã hóa đơn</span>
              <span className="font-mono font-semibold text-white">
                {formatInvoiceCode(invoice.invoiceId)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Ngày phát hành</span>
              <span className="text-slate-200">{formatDateTimeVN(invoice.createDate)}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Trạng thái</span>
              <StatusBadge status={invoice.status} />
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-white/5 pt-1.5">
              <span className="text-slate-400">Tổng tiền</span>
              <span className="font-headline text-sm font-bold text-amber-400">
                {formatCurrencyVND(invoice.totalPrice)}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-surface p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <User className="h-3.5 w-3.5 text-active" aria-hidden="true" />
            Thông tin khách hàng
          </div>
          {booking ? (
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400 shrink-0">Họ tên</span>
                <span className="truncate font-semibold text-white">
                  {booking.customerName || 'Khách vãng lai'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400 shrink-0">Điện thoại</span>
                <span className="font-mono text-slate-200">
                  {booking.customerPhone || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400 shrink-0">Email</span>
                <span className="truncate text-slate-200">
                  {booking.customerEmail
                    ? isStaff
                      ? maskEmail(booking.customerEmail)
                      : booking.customerEmail
                    : '—'}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400">Không có thông tin khách hàng.</p>
          )}
        </div>
      </div>

      {/* Section 2: Linked Booking */}
      <div className="rounded-xl border border-white/10 bg-surface p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Film className="h-3.5 w-3.5 text-active" aria-hidden="true" />
            Đơn đặt vé liên kết
          </div>
          {booking && <StatusBadge status={booking.status} />}
        </div>

        {booking ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-3">
            <div>
              <span className="block text-[11px] text-slate-400">Mã Booking</span>
              <span className="font-mono font-semibold text-white">
                {formatBookingCode(booking.bookingId)}
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-slate-400">Ngày tạo đơn</span>
              <span className="text-slate-200">{formatDateTimeVN(booking.createdDate)}</span>
            </div>
            <div>
              <span className="block text-[11px] text-slate-400">Tạm tính</span>
              <span className="text-slate-200">{formatCurrencyVND(booking.subTotal)}</span>
            </div>
            <div>
              <span className="block text-[11px] text-slate-400">Giảm giá</span>
              <span className="text-emerald-400">
                {Number(booking.discountAmount || 0) > 0
                  ? `-${formatCurrencyVND(booking.discountAmount)}`
                  : '0 ₫'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-slate-400">Khuyến mãi / Voucher</span>
              <span className="truncate text-slate-200">
                {booking.voucherCode || booking.promotionName || 'Không áp dụng'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-slate-400">Thành tiền đơn</span>
              <span className="font-semibold text-amber-400">
                {formatCurrencyVND(booking.totalAmount)}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400">Không tìm thấy đơn đặt vé liên kết.</p>
        )}
      </div>

      {/* Section 3: Tickets in Invoice */}
      <div className="rounded-xl border border-white/10 bg-surface p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Ticket className="h-3.5 w-3.5 text-active" aria-hidden="true" />
            Danh sách vé ({tickets.length})
          </div>
        </div>

        {booking && (
          <div className="rounded-lg border border-white/5 bg-surface-low/80 px-3 py-2 text-xs space-y-1">
            <p className="font-semibold text-white">{booking.movieTitle || '—'}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 text-slate-400" aria-hidden="true" />
                {booking.cinemaName || '—'}
                {booking.roomName ? ` · ${booking.roomName}` : ''}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3 text-slate-400" aria-hidden="true" />
                {formatShowDateVN(booking.showDate)}
                {booking.startTime ? ` · ${String(booking.startTime).slice(0, 5)}` : ''}
              </span>
            </div>
          </div>
        )}

        {tickets.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-low text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-semibold">Mã vé</th>
                  <th className="px-3 py-2 font-semibold">Ghế</th>
                  <th className="px-3 py-2 text-right font-semibold">Giá vé</th>
                  <th className="px-3 py-2 text-right font-semibold">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {tickets.map((t) => (
                  <tr key={t.ticketId} className="hover:bg-surface-low/50">
                    <td className="px-3 py-2 font-mono text-slate-300">TK-{t.ticketId}</td>
                    <td className="px-3 py-2 font-semibold text-white">{t.seatCode || '—'}</td>
                    <td className="px-3 py-2 text-right text-slate-200">
                      {formatCurrencyVND(t.price)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <StatusBadge status={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-white/10 py-4 text-center text-xs text-slate-400">
            Hóa đơn này chưa có thông tin vé.
          </p>
        )}
      </div>

      {/* Section 4: Payment Info */}
      <div className="rounded-xl border border-white/10 bg-surface p-3.5 space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          <CreditCard className="h-3.5 w-3.5 text-active" aria-hidden="true" />
          Thông tin thanh toán ({payments.length})
        </div>

        {payments.length > 0 ? (
          <div className="space-y-2">
            {payments.map((p) => (
              <div
                key={p.paymentId}
                className="rounded-lg border border-white/10 bg-surface-low/70 p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">
                    {p.paymentMethod || '—'}
                  </span>
                  <StatusBadge status={p.paymentStatus} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>
                    Mã GD:{' '}
                    <span className="font-mono text-slate-200">
                      {p.transactionNo || '—'}
                    </span>
                  </span>
                  <span className="font-semibold text-emerald-400">
                    {formatCurrencyVND(p.amount)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  Thời gian:{' '}
                  <span className="text-slate-300">
                    {p.paymentDate ? formatDateTimeVN(p.paymentDate) : 'Chưa ghi nhận'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-white/10 py-4 text-center text-xs text-slate-400">
            Chưa có giao dịch thanh toán cho hóa đơn này.
          </p>
        )}
      </div>
    </div>
  );
};
