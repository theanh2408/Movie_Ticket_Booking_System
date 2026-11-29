/**
 * Tiện ích xác thực JWT, quản lý phiên đăng nhập và khôi phục ngữ cảnh đặt vé khi bị 401.
 */

export const TOKEN_KEY =
  import.meta.env?.VITE_AUTH_TOKEN_KEY || 'vibe_cinema_access_token';
export const USER_KEY =
  import.meta.env?.VITE_AUTH_USER_KEY || 'vibe_cinema_user';
export const LEGACY_USER_KEY = 'Vibe Cinema_user';

export const ACTIVE_CHECKOUT_KEY = 'vibe_active_checkout';
export const PENDING_BOOKING_KEY = 'vibe_pending_booking_data';
export const PENDING_AUTH_REDIRECT_KEY = 'vibe_pending_auth_redirect';

export const AUTH_UNAUTHORIZED_EVENT = 'authUnauthorized';
export const SESSION_EXPIRED_MESSAGE =
  'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.';
export const FORBIDDEN_MESSAGE =
  'Bạn không có quyền thực hiện thao tác này.';

let redirectingToLogin = false;

/**
 * Giải mã phần payload (base64url) của JWT. Trả về null nếu token sai định dạng.
 */
export function decodeJwtPayload(token) {
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  if (!trimmed) return null;

  const parts = trimmed.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return null;
  }

  try {
    const base64Url = parts[1];
    if (!/^[A-Za-z0-9\-_]+$/.test(base64Url)) {
      return null;
    }

    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLength);

    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const jsonStr = new TextDecoder().decode(bytes);
    const payload = JSON.parse(jsonStr);

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/**
 * Lấy token hiện tại từ localStorage.
 */
export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

/**
 * Kiểm tra JWT hiện tại có hợp lệ và chưa hết hạn hay không.
 * Có trừ đệm mặc định 10 giây để tránh gửi request đúng lúc token vừa hết hạn.
 */
export function isTokenValid(bufferSeconds = 10) {
  const token = getAuthToken();
  if (!token) return false;

  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    return false;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  return payload.exp > nowSeconds + bufferSeconds;
}

/**
 * Xóa token và thông tin người dùng khỏi localStorage và phát sự kiện authChange.
 */
export function clearAuthStorage() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(LEGACY_USER_KEY);
  } catch {
    // no-op
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('authChange'));
  }
}

export function savePendingBookingData(bookingData) {
  if (!bookingData || typeof bookingData !== 'object') return;
  try {
    sessionStorage.setItem(PENDING_BOOKING_KEY, JSON.stringify(bookingData));
  } catch {
    // no-op
  }
}

export function readPendingBookingData() {
  try {
    const raw = sessionStorage.getItem(PENDING_BOOKING_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearPendingBookingData() {
  try {
    sessionStorage.removeItem(PENDING_BOOKING_KEY);
  } catch {
    // no-op
  }
}

export function readActiveCheckoutBookingData() {
  try {
    const raw = sessionStorage.getItem(ACTIVE_CHECKOUT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveAuthRedirectState(redirectState) {
  if (!redirectState || typeof redirectState !== 'object') return;
  try {
    sessionStorage.setItem(
      PENDING_AUTH_REDIRECT_KEY,
      JSON.stringify(redirectState)
    );
  } catch {
    // no-op
  }
}

export function readAuthRedirectState() {
  try {
    const raw = sessionStorage.getItem(PENDING_AUTH_REDIRECT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearAuthRedirectState() {
  try {
    sessionStorage.removeItem(PENDING_AUTH_REDIRECT_KEY);
  } catch {
    // no-op
  }
}

/**
 * Lấy bookingData phù hợp theo đường dẫn hiện tại (phục vụ khôi phục sau 401).
 */
export function resolveCurrentBookingData(pathname = '') {
  if (pathname.startsWith('/checkout')) {
    return readActiveCheckoutBookingData() || readPendingBookingData();
  }
  if (/^\/showtime\/\d+\/seats/i.test(pathname)) {
    return readPendingBookingData();
  }
  return null;
}

/**
 * Đảm bảo chỉ điều hướng sang /login một lần duy nhất khi nhiều API cùng trả về 401.
 */
export function beginUnauthorizedRedirect() {
  if (typeof window !== 'undefined') {
    const path = window.location.pathname || '';
    if (path === '/login' || path === '/register' || path.startsWith('/admin')) {
      return false;
    }
  }
  if (redirectingToLogin) {
    return false;
  }
  redirectingToLogin = true;
  return true;
}

export function resetUnauthorizedRedirectGuard() {
  redirectingToLogin = false;
}
