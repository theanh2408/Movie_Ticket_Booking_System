import { formatBookingCode } from '../../../utils/adminFormatters';

export function normalizeBookingStatus(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'CONFIRMED' || s === 'PAID') return 'PAID';
  if (s === 'EXPIRED') return 'EXPIRED';
  if (s === 'CANCELLED') return 'CANCELLED';
  return 'PENDING';
}

export const mapBookingListItem = (b) => ({
  BookingID: b.bookingId,
  CustomerID: b.customerId,
  CreatedDate: b.createdDate,
  DiscountAmount: Number(b.discountAmount || 0),
  TotalAmount: Number(b.totalAmount || 0),
  Status: normalizeBookingStatus(b.status),
  bookingCode: formatBookingCode(b.bookingId),
  customerName: b.customerName || 'Khách vãng lai',
  customerPhone: b.customerPhone || '—',
  customerEmail: '—',
  latestPay: null,
  payList: [],
  invoice: null,
  qr: null,
  tickets: [],
  movieTitle: b.movieTitle || '—',
  roomName: b.roomName || '',
  showDate: b.showDate || null,
  startTime: b.startTime || null,
  ticketCount: Number(b.ticketCount ?? 0),
  showtime: null,
  cinemaName: b.cinemaName || '—',
  channel: b.channel || 'ONLINE',
  paymentMethod: b.paymentMethod || '',
  voucherCode: b.voucherCode || '',
});
