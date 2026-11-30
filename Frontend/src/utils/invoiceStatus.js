import { CheckCircle2, Ban, Clock, CheckCheck } from 'lucide-react';

/**
 * Xác định trạng thái tổng hợp của hóa đơn & khối QR dựa trên dữ liệu từ Backend API.
 * Lưu ý: BookingQR.Revoked dùng cho cả "đã check-in" lẫn "bị hủy", nên phải kết hợp
 * Invoice.Status, Booking.Status và Ticket.Status để phân biệt chính xác.
 */
export function resolveInvoiceVisualState(invoice) {
  if (!invoice) {
    return {
      key: 'unknown',
      label: 'Không xác định',
      badgeClass: 'bg-gray-100 text-gray-700 border border-gray-200',
      icon: Clock,
      canDownloadQr: false,
      canPrint: false,
      shouldPoll: false,
      overlayText: '',
    };
  }

  const invoiceStatus = String(invoice.status || '').trim().toLowerCase();
  const bookingStatus = String(invoice.bookingStatus || '').trim().toLowerCase();
  const qrStatus = String(invoice.qrStatus || '').trim().toLowerCase();
  const seats = Array.isArray(invoice.seats) ? invoice.seats : [];

  const hasCancelledTicket = seats.some(
    (s) => String(s.ticketStatus || '').trim().toLowerCase() === 'cancelled'
  );
  const hasExpiredTicket = seats.some(
    (s) => String(s.ticketStatus || '').trim().toLowerCase() === 'expired'
  );
  const hasUsedTicket = seats.some(
    (s) => String(s.ticketStatus || '').trim().toLowerCase() === 'used'
  );

  // 1. Đã hủy (Invoice / Booking / Ticket = Cancelled)
  if (
    invoiceStatus === 'cancelled' ||
    bookingStatus === 'cancelled' ||
    hasCancelledTicket
  ) {
    return {
      key: 'cancelled',
      label: 'Đã hủy',
      badgeClass: 'bg-red-50 text-red-700 border border-red-200',
      icon: Ban,
      canDownloadQr: false,
      canPrint: false,
      shouldPoll: false,
      overlayText: '',
    };
  }

  // 2. Hết hạn (Ticket = Expired hoặc Booking = Expired)
  if (bookingStatus === 'expired' || hasExpiredTicket) {
    return {
      key: 'expired',
      label: 'Hết hạn',
      badgeClass: 'bg-amber-50 text-amber-700 border border-amber-200',
      icon: Clock,
      canDownloadQr: false,
      canPrint: false,
      shouldPoll: false,
      overlayText: '',
    };
  }

  // 3. Đã check-in (qrStatus = Revoked và Ticket = Used)
  if ((qrStatus === 'revoked' && hasUsedTicket) || hasUsedTicket) {
    return {
      key: 'used',
      label: 'Đã check-in',
      badgeClass: 'bg-gray-100 text-gray-700 border border-gray-300',
      icon: CheckCheck,
      canDownloadQr: false,
      canPrint: false,
      shouldPoll: false,
      overlayText: 'ĐÃ SỬ DỤNG',
    };
  }

  // 4. QR bị thu hồi nhưng Ticket chưa chuyển Used (ví dụ cập nhật tay BookingQR.Status = Revoked)
  if (qrStatus === 'revoked') {
    return {
      key: 'revoked',
      label: 'Đã check-in',
      badgeClass: 'bg-gray-100 text-gray-700 border border-gray-300',
      icon: CheckCheck,
      canDownloadQr: false,
      canPrint: false,
      shouldPoll: false,
      overlayText: 'ĐÃ SỬ DỤNG',
    };
  }

  // 5. Hợp lệ & đang Active (Invoice Issued + qrStatus Active + có qrToken/qrPayload)
  const hasQrToken = Boolean(invoice.qrToken || invoice.qrPayload?.token);
  if (invoiceStatus === 'issued' && qrStatus === 'active' && hasQrToken) {
    return {
      key: 'active',
      label: 'Đã thanh toán',
      badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
      icon: CheckCircle2,
      canDownloadQr: true,
      canPrint: true,
      shouldPoll: true,
      overlayText: '',
    };
  }

  // Fallback: đã thanh toán nhưng chưa có QR Active
  return {
    key: 'no_qr',
    label: 'Đã thanh toán',
    badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    icon: CheckCircle2,
    canDownloadQr: false,
    canPrint: true,
    shouldPoll: false,
    overlayText: '',
  };
}
