/**
 * Tiện ích chuẩn hóa & hiển thị ngày tháng theo định dạng Việt Nam: dd-mm-yyyy
 * Lưu ý: Dữ liệu nội bộ state / API vẫn giữ chuẩn ISO (yyyy-mm-dd) để tương thích Backend .NET.
 */

/**
 * Chuyển chuỗi ngày (yyyy-mm-dd, ISO datetime, dd/mm/yyyy, Date) sang dd-mm-yyyy
 */
export function formatDateDDMMYYYY(value, fallback = '—') {
  if (!value) return fallback;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return fallback;
    const dd = String(value.getDate()).padStart(2, '0');
    const mm = String(value.getMonth() + 1).padStart(2, '0');
    const yyyy = value.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  }

  const str = String(value).trim();
  if (!str) return fallback;

  // Đã ở dạng dd-mm-yyyy
  const dmyDash = str.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (dmyDash) {
    const [, dd, mm, yyyy] = dmyDash;
    return `${dd.padStart(2, '0')}-${mm.padStart(2, '0')}-${yyyy}`;
  }

  // Dạng dd/mm/yyyy (VD từ toLocaleDateString('vi-VN'))
  const dmySlash = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmySlash) {
    const [, dd, mm, yyyy] = dmySlash;
    return `${dd.padStart(2, '0')}-${mm.padStart(2, '0')}-${yyyy}`;
  }

  // Dạng nguyên ngày ISO yyyy-mm-dd (tránh lệch múi giờ UTC khi dùng new Date('yyyy-mm-dd'))
  const ymdOnly = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymdOnly) {
    const [, yyyy, mm, dd] = ymdOnly;
    return `${dd}-${mm}-${yyyy}`;
  }

  // Dạng chuỗi có chứa nhãn như "Hôm nay (25/11)" hoặc "Hôm nay (2026-11-25)" -> đổi ngày bên trong nếu là yyyy-mm-dd hoặc d/m/yyyy
  const embeddedYmd = str.match(/^(.*?\()(\d{4})-(\d{2})-(\d{2})(\).*)$/);
  if (embeddedYmd) {
    const [, prefix, yyyy, mm, dd, suffix] = embeddedYmd;
    return `${prefix}${dd}-${mm}-${yyyy}${suffix}`;
  }

  // Dạng ISO có thời gian (yyyy-mm-ddTHH:mm:ss...)
  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  }

  return str;
}

/**
 * Chuyển chuỗi ngày giờ sang dd-mm-yyyy HH:mm
 */
export function formatDateTimeDDMMYYYY(value, fallback = '—') {
  if (!value) return fallback;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return fallback;
    const dd = String(value.getDate()).padStart(2, '0');
    const mm = String(value.getMonth() + 1).padStart(2, '0');
    const yyyy = value.getFullYear();
    const hh = String(value.getHours()).padStart(2, '0');
    const min = String(value.getMinutes()).padStart(2, '0');
    return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
  }

  const str = String(value).trim();
  if (!str) return fallback;

  // Nếu đã ở dạng dd/mm/yyyy HH:mm hoặc dd-mm-yyyy HH:mm
  const dmyTime = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s+(\d{1,2}):(\d{2})/);
  if (dmyTime) {
    const [, dd, mm, yyyy, hh, min] = dmyTime;
    return `${dd.padStart(2, '0')}-${mm.padStart(2, '0')}-${yyyy} ${hh.padStart(2, '0')}:${min}`;
  }

  // Nếu chỉ có yyyy-mm-dd không kèm giờ
  const ymdOnly = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymdOnly) {
    const [, yyyy, mm, dd] = ymdOnly;
    return `${dd}-${mm}-${yyyy} 00:00`;
  }

  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
  }

  return str;
}

/**
 * Trích xuất giờ chiếu HH:mm từ chuỗi thời gian ("19:30:00" hoặc ISO "2026-11-03T19:30:00")
 */
export function formatShowtimeTime(value, fallback = '00:00') {
  if (!value) return fallback;
  const str = String(value).trim();

  // Dạng HH:mm hoặc HH:mm:ss
  const hmMatch = str.match(/^(\d{2}):(\d{2})(?::\d{2})?$/);
  if (hmMatch) {
    return `${hmMatch[1]}:${hmMatch[2]}`;
  }

  // Dạng ISO yyyy-mm-ddTHH:mm...
  const isoTimeMatch = str.match(/T(\d{2}):(\d{2})/);
  if (isoTimeMatch && !str.endsWith('Z') && !/[+-]\d{2}:\d{2}$/.test(str)) {
    return `${isoTimeMatch[1]}:${isoTimeMatch[2]}`;
  }

  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) {
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  return str.slice(0, 5) || fallback;
}

/**
 * Kiểm tra năm, tháng, ngày có tạo thành ngày lịch hợp lệ không
 */
export function isValidCalendarDate(yyyy, mm, dd) {
  if (yyyy < 1900 || yyyy > 2100) return false;
  if (mm < 1 || mm > 12) return false;
  if (dd < 1 || dd > 31) return false;
  const check = new Date(yyyy, mm - 1, dd);
  return (
    check.getFullYear() === yyyy &&
    check.getMonth() === mm - 1 &&
    check.getDate() === dd
  );
}

/**
 * Chuyển chuỗi người dùng nhập (dd-mm-yyyy hoặc dd/mm/yyyy) sang ISO yyyy-mm-dd.
 * Trả về '' nếu rỗng, hoặc null nếu sai định dạng / ngày không hợp lệ.
 */
export function parseDDMMYYYYToISO(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';

  const m = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!m) {
    const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) {
      const yyyy = Number(iso[1]);
      const mm = Number(iso[2]);
      const dd = Number(iso[3]);
      return isValidCalendarDate(yyyy, mm, dd)
        ? `${String(yyyy)}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`
        : null;
    }
    return null;
  }

  const dd = Number(m[1]);
  const mm = Number(m[2]);
  const yyyy = Number(m[3]);
  if (!isValidCalendarDate(yyyy, mm, dd)) return null;

  return `${String(yyyy)}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

/**
 * Chuyển chuỗi người dùng nhập (dd-mm-yyyy HH:mm) sang ISO local yyyy-mm-ddTHH:mm
 */
export function parseDDMMYYYYTimeToISO(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';

  const m = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s+(\d{1,2}):(\d{2})$/);
  if (!m) {
    const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (iso) {
      const yyyy = Number(iso[1]);
      const mm = Number(iso[2]);
      const dd = Number(iso[3]);
      const hh = Number(iso[4]);
      const min = Number(iso[5]);
      if (!isValidCalendarDate(yyyy, mm, dd) || hh < 0 || hh > 23 || min < 0 || min > 59) {
        return null;
      }
      return `${iso[1]}-${iso[2]}-${iso[3]}T${iso[4]}:${iso[5]}`;
    }
    return null;
  }

  const dd = Number(m[1]);
  const mm = Number(m[2]);
  const yyyy = Number(m[3]);
  const hh = Number(m[4]);
  const min = Number(m[5]);
  if (!isValidCalendarDate(yyyy, mm, dd) || hh < 0 || hh > 23 || min < 0 || min > 59) {
    return null;
  }

  return `${String(yyyy)}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}T${String(hh).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}
