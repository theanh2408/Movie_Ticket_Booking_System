import {
  Calendar,
  CreditCard,
  MapPin,
  Printer,
  ReceiptText,
  Ticket,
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
  onRetry,
  onPrint,
  onExportPdf,
}) => {
  if (!selectedInvoiceId) {
    return (
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center shadow-sm">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#005198]/10 text-[#005198]">
          <MousePointerClick className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="font-headline text-base font-bold text-gray-900">
          Chưa chọn hóa đơn
        </h3>
        <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-gray-500">
          Chọn một hóa đơn ở bảng danh sách bên trái để xem đầy đủ thông tin khách hàng, đơn đặt vé, danh sách vé và lịch sử thanh toán.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="space-y-2">
            <div className="h-5 w-36 animate-pulse rounded bg-gray-200" />
            <div className="h-3.5 w-48 animate-pulse rounded bg-gray-100" />
          </div>
          <div className="h-7 w-24 animate-pulse rounded-full bg-gray-200" />
        </div>
        <div className="h-28 animate-pulse rounded-xl bg-gray-100" />
        <div className="h-36 animate-pulse rounded-xl bg-gray-100" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-rose-200/70 bg-white p-8 text-center shadow-sm">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-700">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="font-headline text-sm font-bold text-gray-900">
          Không thể tải chi tiết hóa đơn
        </h3>
        <p className="mt-1 max-w-xs text-xs text-gray-500">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-50 cursor-pointer"
          >
            Thử lại
          </button>
        )}
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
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

  return (
    <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      {/* Header: Invoice Summary + Quick Actions */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#005198]/10 text-[#005198]">
              <ReceiptText className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-headline text-base font-bold text-gray-900">
                  {formatInvoiceCode(invoice.invoiceId)}
                </h3>
                <StatusBadge status={invoice.status} />
              </div>
              <p className="mt-0.5 text-xs text-gray-500">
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-50 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              In hóa đơn
            </button>
          )}
          {onExportPdf && (
            <button
              type="button"
              onClick={() => onExportPdf(invoice)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#005198] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#337ABF] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Xuất PDF
            </button>
          )}
        </div>
      </div>

      {/* Section 1: Tickets in Invoice */}
      <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500">
            <Ticket className="h-3.5 w-3.5 text-[#005198]" aria-hidden="true" />
            Danh sách vé ({tickets.length})
          </div>
        </div>

        {booking && (
          <div className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs space-y-1">
            <p className="font-semibold text-gray-900">{booking.movieTitle || '—'}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-gray-600">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 text-gray-400" aria-hidden="true" />
                {booking.cinemaName || '—'}
                {booking.roomName ? ` · ${booking.roomName}` : ''}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3 text-gray-400" aria-hidden="true" />
                {formatShowDateVN(booking.showDate)}
                {booking.startTime ? ` · ${String(booking.startTime).slice(0, 5)}` : ''}
              </span>
            </div>
          </div>
        )}

        {tickets.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50/80 text-[11px] uppercase tracking-wider text-gray-500 font-medium">
                <tr>
                  <th className="px-3 py-2 font-medium">Mã vé</th>
                  <th className="px-3 py-2 font-medium">Ghế</th>
                  <th className="px-3 py-2 text-right font-medium">Giá vé</th>
                  <th className="px-3 py-2 text-right font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {tickets.map((t) => (
                  <tr key={t.ticketId} className="hover:bg-gray-50/70">
                    <td className="px-3 py-2 font-mono text-gray-600">TK-{t.ticketId}</td>
                    <td className="px-3 py-2 font-semibold text-gray-900">{t.seatCode || '—'}</td>
                    <td className="px-3 py-2 text-right text-gray-700">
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
          <p className="rounded-lg border border-dashed border-gray-200 bg-white py-4 text-center text-xs text-gray-500">
            Hóa đơn này chưa có thông tin vé.
          </p>
        )}
      </div>

      {/* Section 2: Payment & Booking Info */}
      <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 space-y-3">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500">
          <CreditCard className="h-3.5 w-3.5 text-[#005198]" aria-hidden="true" />
          Thông tin thanh toán
        </div>

        {booking ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-3">
            <div>
              <span className="block text-[11px] text-gray-500">Mã Booking</span>
              <span className="font-mono font-semibold text-gray-900">
                {formatBookingCode(booking.bookingId)}
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-gray-500">Ngày tạo đơn</span>
              <span className="text-gray-700">{formatDateTimeVN(booking.createdDate)}</span>
            </div>
            <div>
              <span className="block text-[11px] text-gray-500">Tạm tính</span>
              <span className="text-gray-700">{formatCurrencyVND(booking.subTotal)}</span>
            </div>
            <div>
              <span className="block text-[11px] text-gray-500">Giảm giá</span>
              <span className="font-medium text-emerald-700">
                {Number(booking.discountAmount || 0) > 0
                  ? `-${formatCurrencyVND(booking.discountAmount)}`
                  : '0 ₫'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-gray-500">Khuyến mãi / Voucher</span>
              <span className="truncate text-gray-700">
                {booking.voucherCode || booking.promotionName || 'Không áp dụng'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-gray-500">Thành tiền đơn</span>
              <span className="font-semibold text-[#005198]">
                {formatCurrencyVND(booking.totalAmount)}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-gray-500">Không tìm thấy đơn đặt vé liên kết.</p>
        )}

        <div className="border-t border-gray-200 pt-3">
          {payments.length > 0 ? (
            <div className="space-y-2">
              {payments.map((p) => (
                <div
                  key={p.paymentId}
                  className="rounded-lg border border-gray-200 bg-white p-3 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-gray-900">
                      {p.paymentMethod || '—'}
                    </span>
                    <StatusBadge status={p.paymentStatus} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
                    <span>
                      Mã GD:{' '}
                      <span className="font-mono text-gray-700">
                        {p.transactionNo || '—'}
                      </span>
                    </span>
                    <span className="font-semibold text-emerald-700">
                      {formatCurrencyVND(p.amount)}
                    </span>
                  </div>
                  <div className="text-[11px] text-gray-500">
                    Thời gian:{' '}
                    <span className="text-gray-700">
                      {p.paymentDate ? formatDateTimeVN(p.paymentDate) : 'Chưa ghi nhận'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-gray-200 bg-white py-4 text-center text-xs text-gray-500">
              Chưa có giao dịch thanh toán cho hóa đơn này.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
