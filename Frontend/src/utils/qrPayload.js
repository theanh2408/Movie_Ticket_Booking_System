/**
 * Đóng gói dữ liệu hóa đơn thành chuỗi JSON ngắn gọn (minified) để nhúng vào mã QR.
 * Ưu tiên dùng `invoice.qrPayload` trả từ Backend; chỉ trả chuỗi khi có token hợp lệ.
 */
export function serializeInvoiceQrPayload(invoice) {
  if (!invoice) return '';

  const source =
    invoice.qrPayload && typeof invoice.qrPayload === 'object'
      ? invoice.qrPayload
      : null;

  const rawToken = source?.token ?? invoice.qrToken ?? '';
  const token = String(rawToken).trim();
  if (!token) return '';

  const seats = Array.isArray(source?.seats)
    ? source.seats.map((s) => String(s || '').trim()).filter(Boolean)
    : Array.isArray(invoice.seats)
      ? invoice.seats
          .map((s) => String(s?.seatLabel || '').trim())
          .filter(Boolean)
      : [];

  const totalNum = Number(
    source?.total ?? invoice.totalPrice ?? invoice.totalAmount ?? 0
  );

  const payload = {
    v: Number(source?.v) || 1,
    token,
    invoiceCode: String(source?.invoiceCode ?? invoice.invoiceCode ?? '').trim(),
    bookingId: source?.bookingId ?? invoice.bookingId ?? null,
    movie: String(source?.movie ?? invoice.movie?.title ?? '').trim(),
    cinema: String(source?.cinema ?? invoice.showtime?.cinemaName ?? '').trim(),
    room: String(source?.room ?? invoice.showtime?.roomName ?? '').trim(),
    date: String(source?.date ?? invoice.showtime?.date ?? '').trim(),
    time: String(source?.time ?? invoice.showtime?.startHour ?? '').trim(),
    seats,
    total: Number.isFinite(totalNum) ? Math.round(totalNum) : 0,
  };

  return JSON.stringify(payload);
}

/**
 * Trích xuất mã `token` (BOOKING-...) từ dữ liệu quét QR.
 * Hỗ trợ cả chuỗi JSON nhúng trong mã QR lẫn chuỗi token thuần.
 */
export function extractQrToken(rawInput) {
  const clean = String(rawInput || '').trim();
  if (!clean) return '';

  if (clean.startsWith('{') && clean.endsWith('}')) {
    try {
      const parsed = JSON.parse(clean);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const key = Object.keys(parsed).find((k) => {
          const lower = k.toLowerCase();
          return lower === 'token' || lower === 'qrtoken';
        });
        if (key && typeof parsed[key] === 'string' && parsed[key].trim()) {
          return parsed[key].trim();
        }
      }
    } catch {
      // Không phải JSON hợp lệ -> giữ nguyên chuỗi gốc
    }
  }

  return clean;
}
