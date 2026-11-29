import { FormModal } from './FormModal';
import {
  formatBookingCode,
  formatCurrencyVND,
  formatDateTimeVN,
  formatDateVN,
  formatInvoiceCode,
  formatTimeShort,
} from '../../utils/adminFormatters';

export const InvoicePrintPreview = ({ isOpen, onClose, bundle }) => {
  if (!isOpen || !bundle) return null;

  const {
    booking,
    invoice,
    payment,
    qr,
    tickets = [],
    movie,
    cinema,
    room,
    showtime,
    customerAccount,
  } = bundle;

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      title="Xem trước Hóa đơn & Vé xem phim"
      subtitle="Bản in chuẩn hóa tại quầy (POS) — Dữ liệu mô phỏng MVP"
      size="lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-high cursor-pointer admin-focus-ring"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary-hover shadow-glow-primary cursor-pointer admin-focus-ring"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              print
            </span>
            <span>In Hóa đơn & Vé</span>
          </button>
        </>
      }
    >
      <div className="admin-print-area rounded-2xl bg-white text-slate-900 p-6 space-y-5 shadow-inner">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="font-headline text-xl font-black tracking-tight text-slate-900">
              VIBE<span className="text-red-600">CINEMA</span>
            </p>
            <p className="text-xs font-semibold text-slate-700 mt-1">
              {cinema?.CinemaName || 'Hệ thống rạp Vibe Cinema'}
            </p>
            <p className="text-[11px] text-slate-500">{cinema?.Address || ''}</p>
          </div>
          <div className="text-right text-xs space-y-0.5">
            <p className="font-bold text-slate-900 uppercase">HÓA ĐƠN BÁN VÉ</p>
            <p>
              Mã HĐ:{' '}
              <span className="font-mono font-bold">
                {invoice ? formatInvoiceCode(invoice.InvoiceID) : 'CHƯA XUẤT'}
              </span>
            </p>
            <p>
              Mã ĐV: <span className="font-mono font-bold">{formatBookingCode(booking.BookingID)}</span>
            </p>
            <p className="text-slate-500">Ngày lập: {formatDateTimeVN(invoice?.CreateDate || booking.CreatedDate)}</p>
          </div>
        </div>

        {/* Customer & Showtime Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-slate-50 rounded-xl p-3.5 border border-slate-200">
          <div className="space-y-1">
            <p className="font-bold text-slate-700 uppercase text-[11px]">Thông tin phim & suất</p>
            <p className="font-bold text-slate-900 text-sm">{movie?.Title || '—'}</p>
            <p>
              Phòng: <strong>{room?.RoomName || '—'}</strong> · Ngày:{' '}
              <strong>{formatDateVN(showtime?.Date)}</strong> · Giờ:{' '}
              <strong>{formatTimeShort(showtime?.Start_hour)}</strong>
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-bold text-slate-700 uppercase text-[11px]">Khách hàng & Thanh toán</p>
            <p>
              Khách: <strong>{customerAccount?.FullName || 'Khách vãng lai tại quầy'}</strong>
            </p>
            <p>SĐT: {customerAccount?.Phone || '—'}</p>
            <p>
              Phương thức: <strong>{payment?.PaymentMethod || 'CASH'}</strong> ({payment?.TransactionNo || '—'})
            </p>
          </div>
        </div>

        {/* Ticket Line Items */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-300 text-slate-600 uppercase text-[11px]">
                <th className="py-2 text-left">Vé / Mã vạch</th>
                <th className="py-2 text-center">Ghế</th>
                <th className="py-2 text-center">Trạng thái</th>
                <th className="py-2 text-right">Đơn giá</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {tickets.map((t) => (
                <tr key={t.TicketID}>
                  <td className="py-2 font-mono text-[11px]">{t.Barcode || `TKT-${t.TicketID}`}</td>
                  <td className="py-2 text-center font-bold">{t.seatLabel || '—'}</td>
                  <td className="py-2 text-center">{t.Status}</td>
                  <td className="py-2 text-right font-semibold">{formatCurrencyVND(t.Price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals + QR */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
          <div className="flex items-center gap-3">
            <div className="flex size-16 items-center justify-center rounded-xl border-2 border-slate-800 bg-slate-100">
              <span className="material-symbols-outlined text-[38px] text-slate-900" aria-hidden="true">
                qr_code_2
              </span>
            </div>
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-slate-800">Mã Check-in QR</p>
              <p className="font-mono text-[11px] text-slate-600 break-all">
                {qr?.Token || 'Chưa cấp QR'}
              </p>
              <p className="text-[11px] text-slate-500">Trạng thái QR: {qr?.Status || '—'}</p>
            </div>
          </div>

          <div className="text-right text-xs space-y-1 min-w-[200px]">
            <div className="flex justify-between gap-6 text-slate-600">
              <span>Tạm tính:</span>
              <span>{formatCurrencyVND(booking.SubTotal)}</span>
            </div>
            <div className="flex justify-between gap-6 text-emerald-700">
              <span>Giảm giá:</span>
              <span>-{formatCurrencyVND(booking.DiscountAmount)}</span>
            </div>
            <div className="flex justify-between gap-6 border-t border-slate-300 pt-1 text-sm font-bold text-slate-900">
              <span>Tổng thanh toán:</span>
              <span>{formatCurrencyVND(booking.TotalAmount)}</span>
            </div>
          </div>
        </div>
      </div>
    </FormModal>
  );
};
