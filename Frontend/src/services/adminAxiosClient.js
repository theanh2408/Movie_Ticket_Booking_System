import axios from 'axios';

export const ADMIN_TOKEN_KEY = 'vibe_cinema_admin_access_token';
export const ADMIN_USER_KEY = 'vibe_cinema_admin_user';
export const ADMIN_AUTH_UNAUTHORIZED_EVENT = 'adminAuthUnauthorized';
const ADMIN_AUTH_REDIRECT_ALERT_KEY = 'vibe_cinema_admin_auth_redirect_alert';

export function saveAdminAuthRedirectAlert(alert) {
  if (typeof window === 'undefined' || !alert?.message) return;
  try {
    sessionStorage.setItem(ADMIN_AUTH_REDIRECT_ALERT_KEY, JSON.stringify(alert));
  } catch {
    // Ignore storage errors
  }
}

export function consumeAdminAuthRedirectAlert() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(ADMIN_AUTH_REDIRECT_ALERT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(ADMIN_AUTH_REDIRECT_ALERT_KEY);
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const baseURL =
  import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5231/api';

export function getAdminToken() {
  try {
    return (
      localStorage.getItem(ADMIN_TOKEN_KEY) ||
      sessionStorage.getItem(ADMIN_TOKEN_KEY) ||
      ''
    );
  } catch {
    return '';
  }
}

export function clearAdminAuthStorage() {
  try {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    localStorage.removeItem(ADMIN_USER_KEY);
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_USER_KEY);
  } catch {
    // ignore
  }
}

export function saveAdminAuthStorage({ token, user, rememberMe = true }) {
  clearAdminAuthStorage();
  const storage = rememberMe ? localStorage : sessionStorage;
  try {
    if (token) storage.setItem(ADMIN_TOKEN_KEY, token);
    if (user) storage.setItem(ADMIN_USER_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

export function loadStoredAdminUser() {
  try {
    const raw =
      localStorage.getItem(ADMIN_USER_KEY) ||
      sessionStorage.getItem(ADMIN_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const isPublicLoginRequest = (url = '') => {
  const normalized = String(url || '').split('?')[0].toLowerCase();
  return normalized.endsWith('/auth/login');
};

const adminAxiosClient = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

adminAxiosClient.interceptors.request.use(
  (config) => {
    const token = getAdminToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

adminAxiosClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (
      axios.isCancel(error) ||
      error?.name === 'CanceledError' ||
      error?.code === 'ERR_CANCELED'
    ) {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    const requestUrl = error.config?.url || '';

    if (status === 401 && !isPublicLoginRequest(requestUrl)) {
      clearAdminAuthStorage();
      const serverData =
        error.response?.data && typeof error.response.data === 'object'
          ? error.response.data
          : null;
      const alertPayload = {
        type: serverData?.code === 'ACCOUNT_LOCKED' ? 'ACCOUNT_LOCKED' : 'SESSION_EXPIRED',
        message:
          serverData?.message ||
          'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.',
      };
      saveAdminAuthRedirectAlert(alertPayload);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent(ADMIN_AUTH_UNAUTHORIZED_EVENT, {
            detail: alertPayload,
          })
        );
      }
    }

    const serverData = error.response?.data;
    if (serverData && typeof serverData === 'object') {
      return Promise.reject({
        ...serverData,
        status,
        message:
          serverData.message ||
          serverData.title ||
          error.message ||
          'Đã xảy ra lỗi khi kết nối máy chủ.',
      });
    }

    return Promise.reject({
      status,
      message: error.message || 'Không thể kết nối tới máy chủ.',
    });
  }
);

export function getApiErrorMessage(err, fallback = 'Thao tác thất bại.') {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  if (err.errors && typeof err.errors === 'object') {
    const firstKey = Object.keys(err.errors)[0];
    const firstVal = err.errors[firstKey];
    if (Array.isArray(firstVal) && firstVal[0]) return firstVal[0];
  }
  return err.message || err.title || fallback;
}

export default adminAxiosClient;
