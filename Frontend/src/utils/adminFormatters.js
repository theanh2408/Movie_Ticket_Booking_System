import { formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from './dateFormatter';

export const CLEANUP_BUFFER_MINUTES = 15;

export function formatCurrencyVND(value) {
  const num = Number(value) || 0;
  return `${Math.round(num).toLocaleString('vi-VN')} đ`;
}

export function formatDateVN(dateStr) {
  return formatDateDDMMYYYY(dateStr, '—');
}

export function formatDateTimeVN(dateTimeStr) {
  return formatDateTimeDDMMYYYY(dateTimeStr, '—');
}

export function formatDateTimeSlashVN(value, fallback = '—') {
  if (!value) return fallback;

  if (typeof value === 'string') {
    const str = value.trim();
    if (!str) return fallback;

    const dmyTime = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s+(\d{1,2}):(\d{2})/);
    if (dmyTime) {
      const [, dd, mm, yyyy, hh, min] = dmyTime;
      return `${dd.padStart(2, '0')}/${mm.padStart(2, '0')}/${yyyy} ${hh.padStart(2, '0')}:${min}`;
    }

    const ymdOnly = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymdOnly) {
      const [, yyyy, mm, dd] = ymdOnly;
      return `${dd}/${mm}/${yyyy} 00:00`;
    }
  }

  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    return typeof value === 'string' ? value : fallback;
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${map.day}/${map.month}/${map.year} ${hour}:${map.minute}`;
}

export function formatTimeShort(timeStr) {
  if (!timeStr) return '00:00';
  return String(timeStr).slice(0, 5);
}

export function timeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const [hh, mm] = String(timeStr).split(':').map((n) => parseInt(n, 10) || 0);
  return hh * 60 + mm;
}

export function minutesToTime(totalMinutes) {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hh = Math.floor(normalized / 60);
  const mm = normalized % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function computeEndHour(startHour, durationMinutes, bufferMinutes = CLEANUP_BUFFER_MINUTES) {
  const startMins = timeToMinutes(startHour);
  const dur = Number(durationMinutes) || 0;
  return minutesToTime(startMins + dur + bufferMinutes);
}

export function computeScreeningEndHour(startHour, durationMinutes) {
  return computeEndHour(startHour, durationMinutes, 0);
}

export function getTodayISO() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function addDaysISO(baseIso, offsetDays) {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + offsetDays);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function maskEmail(email) {
  if (!email || !email.includes('@')) return '***';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

export function maskPhonePartial(phone) {
  if (!phone) return '—';
  const str = String(phone).trim();
  if (str.length < 7) return str;
  return `${str.slice(0, 3)}****${str.slice(-3)}`;
}

export function formatBookingCode(bookingId) {
  return `BK-${String(bookingId).padStart(5, '0')}`;
}

export function formatInvoiceCode(invoiceId) {
  return `INV-${String(invoiceId).padStart(5, '0')}`;
}

export function generateRandomCode(prefix = 'TKT') {
  const rand = Math.random().toString(36).substring(2, 10).toUpperCase();
  const ts = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${ts}${rand}`;
}

export function getYoutubeEmbedUrl(url) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      return v ? `https://www.youtube.com/embed/${v}` : null;
    }
    if (parsed.hostname.includes('youtu.be')) {
      const id = parsed.pathname.replace('/', '');
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    return null;
  } catch {
    return null;
  }
}

