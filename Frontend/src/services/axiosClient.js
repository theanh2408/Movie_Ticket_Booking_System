import axios from 'axios';
import {
  TOKEN_KEY,
  AUTH_UNAUTHORIZED_EVENT,
  SESSION_EXPIRED_MESSAGE,
  FORBIDDEN_MESSAGE,
  clearAuthStorage,
  beginUnauthorizedRedirect,
  resolveCurrentBookingData,
  saveAuthRedirectState,
} from '../utils/auth.js';

const baseURL =
  import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5231/api';

const isPublicAuthRequest = (url = '') => {
  const normalized = String(url || '').split('?')[0].toLowerCase();
  return (
    normalized.endsWith('/auth/login') ||
    normalized.endsWith('/auth/register')
  );
};

const axiosClient = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// 1. Request Interceptor: Tự động đính kèm JWT Bearer Token và Idempotency-Key
axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Tự động gắn Idempotency-Key dạng GUID khi tạo đơn đặt vé nếu chưa có
    if (
      config.method === 'post' &&
      config.url?.includes('/bookings') &&
      !config.headers['Idempotency-Key']
    ) {
      try {
        config.headers['Idempotency-Key'] = crypto.randomUUID();
      } catch {
        config.headers['Idempotency-Key'] =
          'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            const v = c === 'x' ? r : (r & 0x3) | 0x8;
            return v.toString(16);
          });
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// 2. Response Interceptor: Chuẩn hóa dữ liệu trả về và xử lý 401/403 toàn cục
axiosClient.interceptors.response.use(
  (response) => (response.config?.returnFullResponse ? response : response.data),
  (error) => {
    // Giữ nguyên lỗi khi request bị hủy chủ động bởi AbortController
    if (
      axios.isCancel(error) ||
      error?.name === 'CanceledError' ||
      error?.code === 'ERR_CANCELED'
    ) {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    const requestUrl = error.config?.url || '';

    // 401 Unauthorized: xóa token/user và điều hướng /login 1 lần (bỏ qua login/register để tránh lặp)
    if (status === 401 && !isPublicAuthRequest(requestUrl)) {
      clearAuthStorage();

      if (beginUnauthorizedRedirect() && typeof window !== 'undefined') {
        const currentPath = window.location.pathname || '/';
        const currentSearch = window.location.search || '';
        const returnUrl = `${currentPath}${currentSearch}`;
        const bookingData = resolveCurrentBookingData(currentPath);
        const serverData =
          error.response?.data && typeof error.response.data === 'object'
            ? error.response.data
            : null;

        const redirectPayload = {
          returnUrl,
          bookingData,
          code: serverData?.code,
          message: serverData?.message || SESSION_EXPIRED_MESSAGE,
        };

        saveAuthRedirectState(redirectPayload);
        window.dispatchEvent(
          new CustomEvent(AUTH_UNAUTHORIZED_EVENT, {
            detail: redirectPayload,
          })
        );
      }
    }

    // 403 Forbidden: KHÔNG xóa token, chỉ báo không có quyền
    if (status === 403) {
      const serverData =
        error.response?.data && typeof error.response.data === 'object'
          ? error.response.data
          : {};
      return Promise.reject({
        ...serverData,
        status: 403,
        message: serverData.message || FORBIDDEN_MESSAGE,
      });
    }

    if (error.response) {
      const serverData = error.response.data;
      if (serverData && typeof serverData === 'object' && !Array.isArray(serverData)) {
        return Promise.reject({
          ...serverData,
          status,
        });
      }
      return Promise.reject({
        status,
        message: typeof serverData === 'string' && serverData.trim()
          ? serverData
          : error.message || 'Đã xảy ra lỗi từ máy chủ.',
      });
    }

    return Promise.reject(error);
  }
);

export default axiosClient;
