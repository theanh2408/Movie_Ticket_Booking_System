import { useState } from 'react';
import { QrCheckInTab } from './QrCheckInTab';
import adminApi from '../../../api/adminApi';
import { getApiErrorMessage } from '../../../services/adminAxiosClient';
import { extractQrToken } from '../../../utils/qrPayload';
import { useToast } from '../../../context/toastContextValue';

export const QrCheckInSection = () => {
  const { success, warning, error: toastError } = useToast();

  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState(null);
  const [qrScanning, setQrScanning] = useState(false);
  const [qrPrinting, setQrPrinting] = useState(false);
  const [qrPrintStatus, setQrPrintStatus] = useState(null);

  const handleScanQr = async (e, overrideToken) => {
    if (e?.preventDefault) e.preventDefault();
    const rawToken = typeof overrideToken === 'string' ? overrideToken : qrInput;
    const token = extractQrToken(rawToken);
    if (typeof overrideToken === 'string') {
      setQrInput(token);
    }
    if (!token) {
      warning('Vui lòng nhập hoặc quét mã QR.', 'Kiểm tra QR');
      return;
    }
    setQrScanning(true);
    setQrPrintStatus(null);
    try {
      const res = await adminApi.scanQr(token);
      const data = res?.data || res;
      const mapped = {
        ok: true,
        message: res?.message || 'Xác thực QR thành công.',
        data: {
          qr: { Token: token, Status: data.qrStatus || 'Active' },
          booking: { BookingID: data.bookingId, TotalAmount: data.totalAmount ?? 0 },
          movie: { Title: data.movieTitle || '—' },
          showtime: {
            Date: data.showDate ? String(data.showDate).slice(0, 10) : '',
            Start_hour: data.startTime ? String(data.startTime).slice(0, 5) : '',
          },
          customerAccount: { FullName: data.customerName || 'Khách hàng' },
          tickets: (data.tickets || []).map((t) => ({
            TicketID: t.ticketId,
            seatLabel: t.seatCode || '—',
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
    setQrInput('');
    setQrResult(null);
    setQrPrintStatus(null);
  };

  return (
    <QrCheckInTab
      qrInput={qrInput}
      onQrInputChange={setQrInput}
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
