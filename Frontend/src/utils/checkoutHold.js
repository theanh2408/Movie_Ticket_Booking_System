import {
  ACTIVE_CHECKOUT_KEY,
  TOKEN_KEY,
  USER_KEY,
  LEGACY_USER_KEY,
} from './auth';

const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5231/api';

const RELEASED_BOOKING_IDS_KEY = 'vibe_released_booking_ids';
const MAX_TRACKED_RELEASED_IDS = 30;

// Theo dõi các request nhả ghế đang chạy (tránh gọi trùng và giúp bước 2 chờ nhả xong trước khi tải ghế)
const inFlightReleases = new Map();
const completedReleases = new Set();

const normalizeBookingId = (bookingId) => {
  const num = Number(bookingId);
  return Number.isInteger(num) && num > 0 ? num : null;
};

const normalizeCustomerId = (customerId) => {
  const num = Number(customerId);
  return Number.isInteger(num) && num > 0 ? num : null;
};

const readStoredCustomerId = () => {
  try {
    const raw =
      localStorage.getItem(USER_KEY) ||
      localStorage.getItem('vibe_cinema_user') ||
      localStorage.getItem(LEGACY_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return normalizeCustomerId(parsed?.customerId);
  } catch {
    return null;
  }
};

const readAuthToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
};

export const readActiveCheckout = () => {
  try {
    const raw = sessionStorage.getItem(ACTIVE_CHECKOUT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const saveActiveCheckout = (checkoutState) => {
  if (!checkoutState || typeof checkoutState !== 'object') return;
  try {
    sessionStorage.setItem(ACTIVE_CHECKOUT_KEY, JSON.stringify(checkoutState));
  } catch {
    // no-op
  }
};

export const clearActiveCheckout = (expectedBookingId = null) => {
  try {
    const expectedId = normalizeBookingId(expectedBookingId);
    if (expectedId) {
      const current = readActiveCheckout();
      const currentId = normalizeBookingId(
        current?.bookingId || current?.paymentAttemptId
      );
      if (currentId && currentId !== expectedId) {
        return;
      }
    }
    sessionStorage.removeItem(ACTIVE_CHECKOUT_KEY);
  } catch {
    // no-op
  }
};

export const preserveSeatSelection = (showtimeId, seatIds) => {
  const stId = Number(showtimeId);
  if (!stId || !Array.isArray(seatIds) || seatIds.length === 0) return;
  const normalizedIds = seatIds.map(Number).filter((id) => Number.isInteger(id) && id > 0);
  if (normalizedIds.length === 0) return;

  try {
    sessionStorage.setItem(
      `vibe_selected_seats_${stId}`,
      JSON.stringify(normalizedIds)
    );
  } catch {
    // no-op
  }
};

export const clearSavedSeatSelection = (showtimeId) => {
  if (!showtimeId) return;
  try {
    sessionStorage.removeItem(`vibe_selected_seats_${showtimeId}`);
  } catch {
    // no-op
  }
};

const readReleasedBookingIds = () => {
  try {
    const raw = sessionStorage.getItem(RELEASED_BOOKING_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(Number).filter(Boolean) : [];
  } catch {
    return [];
  }
};

export const markBookingReleased = (bookingId) => {
  const id = normalizeBookingId(bookingId);
  if (!id) return;

  completedReleases.add(id);
  try {
    const existing = readReleasedBookingIds().filter((item) => item !== id);
    const next = [...existing, id].slice(-MAX_TRACKED_RELEASED_IDS);
    sessionStorage.setItem(RELEASED_BOOKING_IDS_KEY, JSON.stringify(next));
  } catch {
    // no-op
  }
};

export const isBookingMarkedReleased = (bookingId) => {
  const id = normalizeBookingId(bookingId);
  if (!id) return false;
  if (completedReleases.has(id)) return true;
  return readReleasedBookingIds().includes(id);
};

export const isReleaseInFlight = (bookingId) => {
  const id = normalizeBookingId(bookingId);
  return Boolean(id && inFlightReleases.has(id));
};

/**
 * Nhả ghế giữ chỗ cho một đơn Pending (idempotent, chống gọi trùng, hỗ trợ keepalive).
 * Sử dụng fetch trực tiếp thay vì axiosClient để tránh kích hoạt redirect 401 nền khi đang thoát trang/đăng xuất.
 */
export const releaseCheckoutHold = ({
  customerId,
  bookingId,
  showtimeId = null,
  seatIds = null,
  keepalive = true,
  preserveSeats = false,
  markImmediately = false,
  tokenOverride = null,
} = {}) => {
  const normalizedBookingId = normalizeBookingId(bookingId);
  const normalizedCustomerId =
    normalizeCustomerId(customerId) || readStoredCustomerId();

  if (preserveSeats && showtimeId && Array.isArray(seatIds) && seatIds.length > 0) {
    preserveSeatSelection(showtimeId, seatIds);
  }

  if (!normalizedBookingId) {
    return Promise.resolve({ released: false, skipped: true });
  }

  if (inFlightReleases.has(normalizedBookingId)) {
    return inFlightReleases.get(normalizedBookingId);
  }

  if (completedReleases.has(normalizedBookingId)) {
    clearActiveCheckout(normalizedBookingId);
    return Promise.resolve({ released: false, alreadyCompleted: true });
  }

  const token = tokenOverride || readAuthToken();
  if (!normalizedCustomerId || !token) {
    clearActiveCheckout(normalizedBookingId);
    return Promise.resolve({ released: false, missingAuth: true });
  }

  if (markImmediately) {
    markBookingReleased(normalizedBookingId);
    clearActiveCheckout(normalizedBookingId);
  }

  const url = `${API_BASE_URL}/customers/${normalizedCustomerId}/bookings/${normalizedBookingId}/release`;

  const requestPromise = fetch(url, {
    method: 'POST',
    keepalive,
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
    .then(async (res) => {
      let body = null;
      try {
        body = await res.json();
      } catch {
        // no-op
      }

      // Các trạng thái kết thúc (200 OK, 404 Not Found, 409 Conflict đã thanh toán, 401/403)
      // đều không cần retry lại nữa.
      if (res.ok || res.status === 404 || res.status === 409 || res.status === 401 || res.status === 403) {
        markBookingReleased(normalizedBookingId);
        clearActiveCheckout(normalizedBookingId);
      }

      return {
        ok: res.ok,
        status: res.status,
        released: Boolean(body?.data?.released),
        data: body?.data ?? null,
      };
    })
    .catch((err) => {
      // Lỗi mạng tạm thời: không đánh dấu hoàn tất để có thể retry khi tải lại bước 2
      // (Lazy Expiration 10 phút vẫn là chốt chặn cuối cùng trên Backend).
      console.warn('Không thể nhả ghế giữ chỗ ngay lập tức:', err);
      return { ok: false, released: false, networkError: true };
    })
    .finally(() => {
      inFlightReleases.delete(normalizedBookingId);
    });

  inFlightReleases.set(normalizedBookingId, requestPromise);
  return requestPromise;
};

/**
 * Chờ toàn bộ request nhả ghế đang chạy hoàn tất (nếu có),
 * đồng thời xử lý nốt phiên giữ ghế còn sót lại trong sessionStorage của tab hiện tại
 * trước khi bước 2 gọi GET /showtimes/{id}/seats (tránh race condition).
 */
export const waitForPendingSeatReleases = async (showtimeId = null) => {
  if (inFlightReleases.size > 0) {
    await Promise.allSettled(Array.from(inFlightReleases.values()));
  }

  const lingering = readActiveCheckout();
  if (!lingering) return;

  const lingeringBookingId = normalizeBookingId(
    lingering.bookingId || lingering.paymentAttemptId
  );
  const lingeringCustomerId =
    normalizeCustomerId(lingering.customerId) || readStoredCustomerId();

  if (!lingeringBookingId) {
    clearActiveCheckout();
    return;
  }

  if (isBookingMarkedReleased(lingeringBookingId)) {
    clearActiveCheckout(lingeringBookingId);
    return;
  }

  const sameShowtime =
    showtimeId && Number(lingering.showtimeId) === Number(showtimeId);

  await releaseCheckoutHold({
    customerId: lingeringCustomerId,
    bookingId: lingeringBookingId,
    showtimeId: lingering.showtimeId,
    seatIds: lingering.seatIds,
    keepalive: true,
    preserveSeats: Boolean(sameShowtime),
  });
};

/**
 * Nhả ghế giữ chỗ còn đang treo khi người dùng bấm Đăng xuất
 * (phải gọi TRƯỚC khi xóa JWT token khỏi localStorage).
 */
export const releaseActiveCheckoutBeforeLogout = () => {
  const active = readActiveCheckout();
  if (!active) return Promise.resolve({ released: false, skipped: true });

  const bookingId = normalizeBookingId(
    active.bookingId || active.paymentAttemptId
  );
  const customerId =
    normalizeCustomerId(active.customerId) || readStoredCustomerId();
  const token = readAuthToken();

  clearActiveCheckout();

  if (!bookingId || !customerId || !token || isBookingMarkedReleased(bookingId)) {
    return Promise.resolve({ released: false, skipped: true });
  }

  return releaseCheckoutHold({
    customerId,
    bookingId,
    showtimeId: active.showtimeId,
    seatIds: active.seatIds,
    keepalive: true,
    preserveSeats: false,
    markImmediately: true,
    tokenOverride: token,
  });
};
