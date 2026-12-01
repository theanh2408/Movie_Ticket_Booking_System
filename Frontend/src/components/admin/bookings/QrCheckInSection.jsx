import { useState } from 'react';
import { QrCheckInTab } from './QrCheckInTab';
import adminApi from '../../../api/adminApi';
import { getApiErrorMessage } from '../../../services/adminAxiosClient';
import { extractQrToken } from '../../../utils/qrPayload';
import { useToast } from '../../../context/toastContextValue';

export const QrCheckInSection = () => {
  const { success, warning, error: toastError } = useToast();

  const [qrResult, setQrResult] = useState(null);
  const [qrScanning, setQrScanning] = useState(false);
  const [qrPrinting, setQrPrinting] = useState(false);
  const [qrPrintStatus, setQrPrintStatus] = useState(null);

  const handleScanQr = async (e, overrideToken) => {
    if (e?.preventDefault) e.preventDefault();
    const token = extractQrToken(overrideToken);
    if (!token) {
      warning('Không đọc được mã QR hợp lệ.', 'Kiểm tra QR');
      return;
    }
    setQrScanning(true);
    setQrPrintStatus(null);
    try {
      const res = await adminApi.scanQr(token);
      const data = res?.data || res;
      const firstTicket = (data.tickets || [])[0];
      const mapped = {
        ok: true,
        message: res?.message || 'Xác thực QR thành công.',
        data: {
          qr: { Token: token, Status: data.qrStatus || 'Active' },
          booking: { BookingID: data.bookingId, TotalAmount: data.totalAmount ?? 0 },
          movie: { Title: data.movieTitle || firstTicket?.movieTitle || '—' },
          showtime: {
            Date: data.showDate
              ? String(data.showDate).slice(0, 10)
              : firstTicket?.showDate
                ? String(firstTicket.showDate).slice(0, 10)
                : '',
            Start_hour: data.startTime
              ? String(data.startTime).slice(0, 5)
              : firstTicket?.startTime
                ? String(firstTicket.startTime).slice(0, 5)
                : '',
            RoomName: data.roomName || firstTicket?.roomName || '',
            CinemaName: data.cinemaName || '',
          },
          customerAccount: {
            FullName: data.customerName || data.customer?.fullName || 'Khách hàng',
            Phone: data.customerPhone || data.customer?.phone || '',
            Email: data.customerEmail || data.customer?.email || '',
          },
          tickets: (data.tickets || []).map((t) => ({
            TicketID: t.ticketId,
            seatLabel: t.seatCode || '—',
            Barcode: t.barcode || '',
            Price: t.price ?? 0,
            Status: t.status,
          })),
        },
      };
      setQrResult(mapped);
      success(mapped.message);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Không tìm thấy hoặc QR không hợp lệ.');
      setQrResult({ ok: false, message: msg });
      warning(msg, 'Kiểm tra QR');
    } finally {
      setQrScanning(false);
    }
  };

  const handleConfirmQrPrint = async () => {
    const token = qrResult?.data?.qr?.Token;
    if (!token) return;
    setQrPrinting(true);
    setQrPrintStatus(null);
    try {
      const res = await adminApi.printQrTickets(token);
      const okMsg = res?.message || 'Đã xác nhận in vé thành công và thu hồi mã QR.';
      success(okMsg);
      setQrPrintStatus({ ok: true, message: okMsg });
      setQrResult((prev) =>
        prev
          ? {
              ...prev,
              data: {
                ...prev.data,
                qr: { ...prev.data.qr, Status: 'Revoked' },
                tickets: (res?.data?.tickets || prev.data.tickets).map((t) => ({
                  TicketID: t.ticketId || t.TicketID,
                  seatLabel: t.seatCode || t.seatLabel || '—',
                  Status: t.status || t.Status || 'Used',
                })),
              },
            }
          : null
      );
    } catch (err) {
      const errMsg = getApiErrorMessage(err, 'Không thể xác nhận in vé.');
      setQrPrintStatus({ ok: false, message: errMsg });
      toastError(errMsg);
    } finally {
      setQrPrinting(false);
    }
  };

  const handleResetQr = () => {
    setQrResult(null);
    setQrPrintStatus(null);
  };

  return (
    <QrCheckInTab
      onScanQr={handleScanQr}
      qrResult={qrResult}
      qrScanning={qrScanning}
      qrPrinting={qrPrinting}
      qrPrintStatus={qrPrintStatus}
      onConfirmQrPrint={handleConfirmQrPrint}
      onResetQr={handleResetQr}
    />
  );
};
