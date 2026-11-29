/**
 * Tiện ích tạo danh sách ngày chiếu, trích xuất khóa ngày và kiểm tra mốc đóng đặt vé theo giờ Việt Nam (UTC+7).
 */

export const BOOKING_CUTOFF_MINUTES = 10;
const VN_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;

export const WEEKDAY_LABELS = [
  'Chủ nhật',
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
];

/**
 * Tạo khóa ngày yyyy-MM-dd theo giờ địa phương từ đối tượng Date
 */
export function toLocalDateKey(dateObj) {
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Lấy Date đại diện cho 00:00 hôm nay theo giờ Việt Nam (UTC+7), độc lập với múi giờ trình duyệt.
 */
export function getVietnamTodayDate(nowMs = Date.now()) {
  const vnNow = new Date(nowMs + VN_UTC_OFFSET_MS);
  return new Date(
    vnNow.getUTCFullYear(),
    vnNow.getUTCMonth(),
    vnNow.getUTCDate()
  );
}

/**
 * Tạo đối tượng ngày chuẩn cho thanh ShowtimeDateTabs
 */
export function buildScheduleDateItem(dateObj) {
  const key = toLocalDateKey(dateObj);
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();

  return {
    id: key,
    weekday: WEEKDAY_LABELS[dateObj.getDay()],
    dayMonth: `${dd}/${mm}`,
    fullDateSlash: `${dd}/${mm}/${yyyy}`,
    fullDateDash: `${dd}-${mm}-${yyyy}`,
  };
}

/**
 * Tính khoảng ngày lịch chiếu trong tuần (dùng cho MovieDetail):
 * - Từ hôm nay (giờ VN) đến Chủ nhật tuần này.
 * - Nếu hôm nay là Chủ nhật (getDay() === 0) thì lấy đến Chủ nhật tuần sau.
 */
export function getWeekScheduleWindow(nowMs = Date.now()) {
  const today = getVietnamTodayDate(nowMs);
  const dayOfWeek = today.getDay();
  const daysUntilTargetSunday = dayOfWeek === 0 ? 7 : 7 - dayOfWeek;

  const map = new Map();
  const list = [];

  for (let i = 0; i <= daysUntilTargetSunday; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);

    const item = buildScheduleDateItem(d);
    map.set(item.id, item);
    list.push(item);
  }

  return {
    startKey: list[0].id,
    endKey: list[list.length - 1].id,
    byKey: map,
    list,
  };
}

/**
 * Tạo danh sách N ngày liên tiếp kể từ hôm nay theo giờ Việt Nam (mặc định 7 ngày)
 */
export function generateScheduleDates(daysCount = 7, nowMs = Date.now()) {
  const today = getVietnamTodayDate(nowMs);
  const list = [];
  for (let i = 0; i < daysCount; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    list.push(buildScheduleDateItem(d));
  }
  return list;
}

/**
 * Trích xuất khóa ngày yyyy-MM-dd từ object Showtime
 */
export function extractShowtimeDateKey(st) {
  const raw = st?.date || st?.startTime;
  if (!raw) return null;
  const str = String(raw).trim();
  const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];

  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) {
    return toLocalDateKey(d);
  }
  return null;
}

/**
 * Chuyển thời điểm bắt đầu của suất chiếu (giờ VN) sang epoch ms (đã dịch UTC+7) để so sánh chính xác,
 * xử lý đúng cả trường hợp ranh giới nửa đêm (VD: 23:57 + 10 phút -> 00:07 hôm sau).
 */
export function parseShowtimeStartVnMs(st) {
  const dateKey = extractShowtimeDateKey(st);
  if (!dateKey) return null;

  const dateMatch = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);

  let hh = null;
  let mm = null;
  let ss = 0;

  const rawHour = st?.startHour ? String(st.startHour).trim() : '';
  const rawStart = st?.startTime ? String(st.startTime).trim() : '';

  const hmMatch = rawHour.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (hmMatch) {
    hh = Number(hmMatch[1]);
    mm = Number(hmMatch[2]);
    ss = hmMatch[3] ? Number(hmMatch[3]) : 0;
  } else {
    const isoTimeMatch = rawStart.match(/T(\d{2}):(\d{2})(?::(\d{2}))?/);
    if (isoTimeMatch) {
      hh = Number(isoTimeMatch[1]);
      mm = Number(isoTimeMatch[2]);
      ss = isoTimeMatch[3] ? Number(isoTimeMatch[3]) : 0;
    }
  }

  if (hh === null || mm === null || Number.isNaN(hh) || Number.isNaN(mm)) {
    return null;
  }

  return Date.UTC(year, month - 1, day, hh, mm, ss);
}

/**
 * Kiểm tra dự phòng ở client: suất chiếu chỉ còn mở đặt vé khi
 * thời điểm bắt đầu (giờ VN) > bây giờ (giờ VN) + cutoffMinutes (mặc định 10 phút).
 */
export function isShowtimeOpenForBookingClient(
  st,
  nowMs = Date.now(),
  cutoffMinutes = BOOKING_CUTOFF_MINUTES
) {
  const startVnMs = parseShowtimeStartVnMs(st);
  if (startVnMs === null) return false;

  const nowVnMs = nowMs + VN_UTC_OFFSET_MS;
  const cutoffVnMs = nowVnMs + cutoffMinutes * 60 * 1000;
  return startVnMs > cutoffVnMs;
}
