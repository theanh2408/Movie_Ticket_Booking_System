import { useEffect, useState } from 'react';
import { DetailDrawer } from '../DetailDrawer';
import { StatusBadge } from '../StatusBadge';
import { PermissionGate } from '../PermissionGate';
import { ConfirmDialog } from '../ConfirmDialog';
import adminApi from '../../../api/adminApi';
import { getApiErrorMessage } from '../../../services/adminAxiosClient';
import { useToast } from '../../../context/toastContextValue';
import {
  formatBookingCode,
  formatCurrencyVND,
  formatDateTimeVN,
  formatDateVN,
  formatInvoiceCode,
} from '../../../utils/adminFormatters';
import { normalizeBookingStatus } from './bookingMappers';

export const BookingDetailDrawer = ({
  bookingId,
  canReconcile,
  onClose,
  onRefunded,
}) => {
  const { success, error: toastError } = useToast();
  const [detail, setDetail] = useState(null);
  const [reconcileConfirm, setReconcileConfirm] = useState(null);

  useEffect(() => {
    if (!bookingId) return undefined;
    let cancelled = false;

    adminApi
      .getBooking(bookingId)
      .then((d) => {
        if (cancelled) return;
        setDetail({
          BookingID: d.bookingId,
          bookingCode: formatBookingCode(d.bookingId),
          Status: normalizeBookingStatus(d.status),
          CreatedDate: d.createdDate,
          SubTotal: Number(d.subTotal || 0),
          DiscountAmount: Number(d.discountAmount || 0),
          TotalAmount: Number(d.totalAmount || 0),
          customerName: d.customerName || 'Khách vãng lai',
          customerPhone: d.customerPhone || '—',
          customerEmail: d.customerEmail || '—',
          movieTitle: d.movieTitle || '—',
          cinemaName: d.cinemaName || '—',
          roomName: d.roomName || '—',
          showtime: d.showDate
            ? { Date: String(d.showDate).slice(0, 10), Start_hour: String(d.startTime || '').slice(0, 5) }
            : null,
          tickets: (d.tickets || []).map((t) => ({
            TicketID: t.ticketId,
            seatLabel: t.seatCode || '—',
            Price: t.price,
            Status: t.status,
            Barcode: `TK-${t.ticketId}`,
          })),
          payList: (d.payments || []).map((p) => ({
            PaymentID: p.paymentId,
            PaymentMethod: p.paymentMethod,
            PaymentStatus: p.paymentStatus,
            PaymentDate: p.paymentDate,
            TransactionNo: p.transactionNo,
            Amount: p.amount,
          })),
          invoice: d.invoiceId ? { InvoiceID: d.invoiceId } : null,
          voucherCode: d.voucherCode || '',
          voucherCodes: Array.isArray(d.voucherCodes) ? d.voucherCodes : [],
          appliedVouchers: Array.isArray(d.appliedVouchers) ? d.appliedVouchers : [],
        });
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      });

    return () => {
      cancelled = true;
    };
  }, [bookingId]);

  const activeDetail = bookingId && detail?.BookingID === bookingId ? detail : null;

  const handleConfirmReconcile = async () => {
    if (!reconcileConfirm) return;
    if (reconcileConfirm.action === 'MARK_REFUNDED' || reconcileConfirm.action === 'REFUND') {
      try {
        await adminApi.refundBooking(reconcileConfirm.bookingId);
        success('Hoàn tiền đơn vé thành công. Ghế đã được giải phóng.');
        setReconcileConfirm(null);
        onClose();
        onRefunded?.();
      } catch (err) {
        toastError(getApiErrorMessage(err, 'Không thể hoàn tiền đơn vé.'));
        setReconcileConfirm(null);
      }
      return;
    }
    if (reconcileConfirm.action === 'CANCEL_RELEASE') {
      try {
        await adminApi.cancelBooking(reconcileConfirm.bookingId);
        success('Đã hủy đơn đặt vé và giải phóng ghế.');
        setReconcileConfirm(null);
        onClose();
        onRefunded?.();
      } catch (err) {
        toastError(getApiErrorMessage(err, 'Không thể hủy đơn đặt vé.'));
        setReconcileConfirm(null);
      }
    }
  };

  return (
    <>
      <DetailDrawer
        isOpen={Boolean(bookingId && activeDetail)}
        onClose={onClose}
        title={activeDetail ? `Chi tiết đơn ${activeDetail.bookingCode}` : ''}
        subtitle={activeDetail ? formatDateTimeVN(activeDetail.CreatedDate) : ''}
        footer={
          activeDetail && (
            <PermissionGate allowedRoles={['ADMIN']}>
              {(activeDetail.Status === 'FAILED' || activeDetail.Status === 'PENDING') && (
                <button
                  type="button"
                  onClick={() =>
                    setReconcileConfirm({
                      bookingId: activeDetail.BookingID,
                      action: 'CANCEL_RELEASE',
                      title: 'Hủy đơn treo & Giải phóng ghế',
                      message: `Đơn ${activeDetail.bookingCode} sẽ chuyển sang CANCELLED và nhả ghế về trống.`,
                      variant: 'danger',
                    })
                  }
                  className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors cursor-pointer"
                >
                  Hủy &amp; Nhả ghế
                </button>
              )}
              {activeDetail.Status === 'PAID' && (
                <button
                  type="button"
                  onClick={() =>
                    setReconcileConfirm({
                      bookingId: activeDetail.BookingID,
                      action: 'MARK_REFUNDED',
                      title: 'Xác nhận Hoàn tiền & Hủy vé',
                      message: `Hoàn tiền ${formatCurrencyVND(activeDetail.TotalAmount)} cho đơn ${activeDetail.bookingCode}, thu hồi QR và nhả ghế về trống?`,
                      variant: 'danger',
                    })
                  }
                  className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors cursor-pointer"
                >
                  Hoàn tiền đơn vé
                </button>
              )}
            </PermissionGate>
          )
        }
      >
        {activeDetail && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
              <div>
                <p className="text-gray-500">
                  Khách hàng: <strong className="text-gray-900">{activeDetail.customerName}</strong>
                </p>
                <p className="text-gray-500 mt-0.5">
                  SĐT: <strong className="text-gray-900">{activeDetail.customerPhone}</strong>
                </p>
              </div>
              <StatusBadge status={activeDetail.Status} />
            </div>

            {!canReconcile &&
              (activeDetail.Status === 'FAILED' || activeDetail.Status === 'PENDING') && (
                <div className="rounded-xl border border-amber-200/70 bg-amber-50 p-3 text-amber-700">
                  Giao dịch này đang gặp lỗi/chờ đối soát. Chỉ <strong>Quản trị viên (Admin)</strong> mới có quyền đối soát và hoàn tiền với cổng thanh toán.
                </div>
              )}

            <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-2">
              <p className="font-bold uppercase tracking-wider text-gray-500 text-[11px]">
                Thông tin Phim &amp; Suất chiếu
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                <div className="sm:col-span-2">
                  <span className="block text-[11px] text-gray-500">Tên phim</span>
                  <strong className="text-sm text-gray-900">{activeDetail.movieTitle}</strong>
                </div>
                <div>
                  <span className="block text-[11px] text-gray-500">Rạp chiếu</span>
                  <strong className="text-gray-900">{activeDetail.cinemaName}</strong>
                </div>
                <div>
                  <span className="block text-[11px] text-gray-500">Phòng chiếu</span>
                  <strong className="text-gray-900">{activeDetail.roomName}</strong>
                </div>
                {activeDetail.showtime && (
                  <div className="sm:col-span-2">
                    <span className="block text-[11px] text-gray-500">Suất chiếu</span>
                    <strong className="text-gray-700">
                      {formatDateVN(activeDetail.showtime.Date)}
                      {activeDetail.showtime.Start_hour ? ` · ${activeDetail.showtime.Start_hour}` : ''}
                    </strong>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-2">
              <p className="font-bold uppercase tracking-wider text-gray-500 text-[11px]">
                Danh sách Vé ({activeDetail.tickets.length})
              </p>
              {activeDetail.tickets.length === 0 ? (
                <p className="text-gray-500 italic">Đơn chưa phát sinh vé (Giao dịch thất bại trước khi cấp vé).</p>
              ) : (
                activeDetail.tickets.map((t) => (
                  <div
                    key={t.TicketID}
                    className="flex items-center justify-between border-b border-gray-100 py-1.5 last:border-none"
                  >
                    <div>
                      <span className="font-bold text-gray-900">Ghế {t.seatLabel || '—'}</span>
                      <span className="block font-mono text-[10px] text-gray-500">
                        {t.Barcode || 'Chưa cấp barcode'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={t.Status} size="xs" />
                      <span className="font-semibold text-[#005198]">
                        {formatCurrencyVND(t.Price)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-2">
              <p className="font-bold uppercase tracking-wider text-gray-500 text-[11px]">
                Lịch sử Thanh toán &amp; Hóa đơn
              </p>
              {activeDetail.payList.length === 0 && !activeDetail.invoice && (
                <p className="text-xs text-gray-500">
                  Chưa ghi nhận giao dịch thanh toán hoặc hóa đơn cho đơn này.
                </p>
              )}
              {activeDetail.payList.map((p) => (
                <div key={p.PaymentID} className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-gray-900">{p.TransactionNo}</p>
                    <p className="text-[10px] text-gray-500">
                      {p.PaymentMethod} · {formatDateTimeVN(p.PaymentDate)}
                    </p>
                  </div>
                  <StatusBadge status={p.PaymentStatus} size="xs" />
                </div>
              ))}
              {activeDetail.appliedVouchers.length > 0 && (
                <div className="pt-2 border-t border-gray-100 space-y-1">
                  <p className="text-gray-700 font-semibold">
                    Voucher áp dụng ({activeDetail.appliedVouchers.length})
                  </p>
                  {activeDetail.appliedVouchers.map((v) => (
                    <div key={v.code} className="flex items-center justify-between gap-2 text-gray-700">
                      <span className="font-mono text-emerald-700">{v.code}</span>
                      <span className="text-emerald-700 font-medium">
                        -{formatCurrencyVND(v.discountAmount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {activeDetail.invoice && (
                <p className="pt-2 border-t border-gray-100 text-gray-700">
                  Hóa đơn:{' '}
                  <strong className="font-mono text-gray-900">
                    {formatInvoiceCode(activeDetail.invoice.InvoiceID)}
                  </strong>
                </p>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>

      <ConfirmDialog
        isOpen={Boolean(reconcileConfirm)}
        onClose={() => setReconcileConfirm(null)}
        onConfirm={handleConfirmReconcile}
        title={reconcileConfirm?.title || ''}
        message={reconcileConfirm?.message || ''}
        variant={reconcileConfirm?.variant || 'warning'}
      />
    </>
  );
};
