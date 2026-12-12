import { FormModal } from './FormModal';
import {
  formatBookingCode,
  formatCurrencyVND,
  formatDateTimeVN,
  formatDateVN,
  formatInvoiceCode,
  formatTimeShort,
} from '../../utils/adminFormatters';

export const InvoicePrintPreview = ({
  isOpen,
  onClose,
  bundle,
  subtitle = 'Bản in chuẩn hóa tại quầy (POS) — Dữ liệu mô phỏng MVP',
}) => {
  if (!isOpen || !bundle) return null;

  const {
    booking,
    invoice,
    payment,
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
      subtitle={subtitle}
      size="lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer admin-focus-ring"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#005198] px-4 py-2 text-xs font-semibold text-white hover:bg-[#337ABF] transition-colors cursor-pointer admin-focus-ring"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              print
            </span>
            <span>In Hóa đơn & Vé</span>
          </button>
        </>
      }
    >
      <div className="admin-print-area rounded-2xl border border-gray-200 bg-white text-gray-900 p-6 space-y-5 shadow-sm">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-200 pb-4">
          <div>
            <p className="font-headline text-xl font-black tracking-tight text-gray-900">
              VIBE<span className="text-[#005198]">CINEMA</span>
            </p>
            <p className="text-xs font-semibold text-gray-700 mt-1">
              {cinema?.CinemaName || 'Hệ thống rạp Vibe Cinema'}
            </p>
            <p className="text-[11px] text-gray-500">{cinema?.Address || ''}</p>
          </div>
          <div className="text-right text-xs space-y-0.5 text-gray-700">
            <p className="font-bold text-gray-900 uppercase">HÓA ĐƠN BÁN VÉ</p>
            <p>
              Mã HĐ:{' '}
              <span className="font-mono font-bold text-gray-900">
                {invoice ? formatInvoiceCode(invoice.InvoiceID) : 'CHƯA XUẤT'}
              </span>
            </p>
            <p>
              Mã ĐV: <span className="font-mono font-bold text-gray-900">{formatBookingCode(booking.BookingID)}</span>
            </p>
            <p className="text-gray-500">Ngày lập: {formatDateTimeVN(invoice?.CreateDate || booking.CreatedDate)}</p>
          </div>
        </div>

        {/* Customer & Showtime Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-gray-50/80 rounded-xl p-3.5 border border-gray-200 text-gray-700">
          <div className="space-y-1">
            <p className="font-bold text-gray-600 uppercase text-[11px]">Thông tin phim & suất</p>
            <p className="font-bold text-gray-900 text-sm">{movie?.Title || '—'}</p>
            <p>
              Phòng: <strong className="text-gray-900">{room?.RoomName || '—'}</strong> · Ngày:{' '}
              <strong className="text-gray-900">{formatDateVN(showtime?.Date)}</strong> · Giờ:{' '}
              <strong className="text-gray-900">{formatTimeShort(showtime?.Start_hour)}</strong>
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-bold text-gray-600 uppercase text-[11px]">Khách hàng & Thanh toán</p>
            <p>
              Khách: <strong className="text-gray-900">{customerAccount?.FullName || 'Khách vãng lai tại quầy'}</strong>
            </p>
            <p>SĐT: {customerAccount?.Phone || '—'}</p>
            <p>
              Phương thức: <strong className="text-gray-900">{payment?.PaymentMethod || 'CASH'}</strong> ({payment?.TransactionNo || '—'})
            </p>
          </div>
        </div>

        {/* Ticket Line Items */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500 uppercase text-[11px] font-medium">
                <th className="py-2 text-left font-medium">Vé / Mã vạch</th>
                <th className="py-2 text-center font-medium">Ghế</th>
                <th className="py-2 text-center font-medium">Trạng thái</th>
                <th className="py-2 text-right font-medium">Đơn giá</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700">
              {tickets.map((t) => (
                <tr key={t.TicketID}>
                  <td className="py-2 font-mono text-[11px] text-gray-600">{t.Barcode || `TKT-${t.TicketID}`}</td>
                  <td className="py-2 text-center font-bold text-gray-900">{t.seatLabel || '—'}</td>
                  <td className="py-2 text-center">{t.Status}</td>
                  <td className="py-2 text-right font-semibold text-gray-900">{formatCurrencyVND(t.Price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="flex justify-end border-t border-gray-200 pt-4">
          <div className="text-right text-xs space-y-1 min-w-[200px]">
            <div className="flex justify-between gap-6 text-gray-600">
              <span>Tạm tính:</span>
              <span>{formatCurrencyVND(booking.SubTotal)}</span>
            </div>
            <div className="flex justify-between gap-6 text-emerald-700">
              <span>Giảm giá:</span>
              <span>-{formatCurrencyVND(booking.DiscountAmount)}</span>
            </div>
            <div className="flex justify-between gap-6 border-t border-gray-200 pt-1 text-sm font-bold text-gray-900">
              <span>Tổng thanh toán:</span>
              <span>{formatCurrencyVND(booking.TotalAmount)}</span>
            </div>
          </div>
        </div>
      </div>
    </FormModal>
  );
};
