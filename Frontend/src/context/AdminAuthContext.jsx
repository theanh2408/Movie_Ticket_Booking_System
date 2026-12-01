import { useCallback, useEffect, useMemo, useState } from 'react';
import adminApi from '../api/adminApi';
import {
  ADMIN_AUTH_UNAUTHORIZED_EVENT,
  clearAdminAuthStorage,
  getAdminToken,
  getApiErrorMessage,
  loadStoredAdminUser,
  saveAdminAuthRedirectAlert,
  saveAdminAuthStorage,
} from '../services/adminAxiosClient';
import { AdminAuthContext } from './adminAuthContextValue';

function normalizeAdminUser(raw) {
  if (!raw) return null;
  const role = String(raw.role || raw.Role || '').toUpperCase();
  const statusRaw = raw.status || raw.Status || raw.accountStatus || 'Active';
  const statusUpper = String(statusRaw).toUpperCase();
  const dobRaw = raw.dob ?? raw.DOB ?? '';
  const dob = dobRaw ? String(dobRaw).slice(0, 10) : '';

  return {
    UserID: raw.userId ?? raw.UserID,
    userId: raw.userId ?? raw.UserID,
    FullName: raw.fullName ?? raw.FullName ?? '',
    fullName: raw.fullName ?? raw.FullName ?? '',
    Email: raw.email ?? raw.Email ?? '',
    email: raw.email ?? raw.Email ?? '',
    Phone: raw.phone ?? raw.Phone ?? '',
    phone: raw.phone ?? raw.Phone ?? '',
    DOB: dob,
    dob,
    Gender: raw.gender ?? raw.Gender ?? '',
    gender: raw.gender ?? raw.Gender ?? '',
    Role: role,
    role,
    accountStatus: statusUpper === 'ACTIVE' ? 'ACTIVE' : 'LOCKED',
    status: statusRaw,
    assignedCinemaId: raw.cinemaId ?? raw.assignedCinemaId ?? null,
    assignedCinemaName: raw.cinemaName ?? raw.assignedCinemaName ?? null,
  };
}

export const AdminAuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(() => {
    const token = getAdminToken();
    if (!token) return null;
    return normalizeAdminUser(loadStoredAdminUser());
  });
  const [hydrating, setHydrating] = useState(() => Boolean(getAdminToken()));

  const refreshProfile = useCallback(async () => {
    if (!getAdminToken()) {
      setCurrentUser(null);
      setHydrating(false);
      return null;
    }
    try {
      const profile = await adminApi.getProfile();
      const normalized = normalizeAdminUser(profile);
      if (!normalized || normalized.Role === 'CUSTOMER' || normalized.accountStatus === 'LOCKED') {
        if (normalized?.accountStatus === 'LOCKED') {
          saveAdminAuthRedirectAlert({
            type: 'ACCOUNT_LOCKED',
            message: 'Tài khoản của bạn đã bị khóa hoặc ngừng hoạt động. Vui lòng liên hệ quản trị viên.',
          });
        }
        clearAdminAuthStorage();
        setCurrentUser(null);
        return null;
      }
      setCurrentUser(normalized);
      const rememberMe = Boolean(localStorage.getItem('vibe_cinema_admin_access_token'));
      saveAdminAuthStorage({ token: getAdminToken(), user: normalized, rememberMe });
      return normalized;
    } catch {
      return null;
    } finally {
      setHydrating(false);
    }
  }, []);

  useEffect(() => {
    if (!getAdminToken()) return;
    let active = true;
    adminApi
      .getProfile()
      .then((profile) => {
        if (!active) return;
        const normalized = normalizeAdminUser(profile);
        if (!normalized || normalized.Role === 'CUSTOMER' || normalized.accountStatus === 'LOCKED') {
          clearAdminAuthStorage();
          setCurrentUser(null);
          return;
        }
        setCurrentUser(normalized);
        const rememberMe = Boolean(localStorage.getItem('vibe_cinema_admin_access_token'));
        saveAdminAuthStorage({ token: getAdminToken(), user: normalized, rememberMe });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHydrating(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      clearAdminAuthStorage();
      setCurrentUser(null);
    };
    window.addEventListener(ADMIN_AUTH_UNAUTHORIZED_EVENT, onUnauthorized);
    return () => {
      window.removeEventListener(ADMIN_AUTH_UNAUTHORIZED_EVENT, onUnauthorized);
    };
  }, []);

  const login = useCallback(async (emailInput, passwordInput, rememberMe = true) => {
    const email = String(emailInput || '').trim().toLowerCase();
    try {
      const res = await adminApi.login({ email, password: passwordInput });
      const data = res?.data || res;
      const token = data?.accessToken;
      const rawUser = data?.user;

      if (!token || !rawUser) {
        return { ok: false, message: res?.message || 'Đăng nhập thất bại.' };
      }

      const normalized = normalizeAdminUser(rawUser);
      if (normalized.Role === 'CUSTOMER') {
        return {
          ok: false,
          code: 'ROLE_FORBIDDEN',
          message:
            'Tài khoản khách hàng (CUSTOMER) không có quyền truy cập phân hệ Quản trị. Vui lòng đăng nhập tại cổng Khách hàng.',
        };
      }

      if (normalized.accountStatus === 'LOCKED') {
        return {
          ok: false,
          code: 'ACCOUNT_LOCKED',
          message: 'Tài khoản này đang bị khóa. Vui lòng liên hệ Quản lý rạp hoặc Admin.',
        };
      }

      saveAdminAuthStorage({ token, user: normalized, rememberMe });
      setCurrentUser(normalized);

      let hydrated = normalized;
      try {
        const profile = await adminApi.getProfile();
        if (profile) {
          hydrated = normalizeAdminUser(profile);
          saveAdminAuthStorage({ token, user: hydrated, rememberMe });
          setCurrentUser(hydrated);
        }
      } catch {
        // Keep basic login user if profile fetch fails
      }

      const defaultRoute = hydrated.Role === 'STAFF' ? '/admin/bookings' : '/admin/dashboard';
      return { ok: true, user: hydrated, defaultRoute };
    } catch (err) {
      const status = err?.status;
      if (err?.code === 'ACCOUNT_LOCKED') {
        return {
          ok: false,
          code: 'ACCOUNT_LOCKED',
          message:
            err.message ||
            'Tài khoản này đang bị khóa. Vui lòng liên hệ Quản lý rạp hoặc Admin.',
        };
      }
      if (status === 401) {
        return {
          ok: false,
          message: 'Email, mật khẩu không chính xác hoặc tài khoản đã bị khóa.',
        };
      }
      return {
        ok: false,
        message: getApiErrorMessage(err, 'Không thể đăng nhập lúc này.'),
      };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getAdminToken()) {
        await adminApi.logout();
      }
    } catch {
      // Ignore logout network error
    } finally {
      clearAdminAuthStorage();
      setCurrentUser(null);
    }
  }, []);

  const updateOwnProfile = useCallback(
    async (payload) => {
      if (!currentUser) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      try {
        await adminApi.updateMe({
          fullName: String(payload.FullName ?? payload.fullName ?? '').trim(),
          phone: String(payload.Phone ?? payload.phone ?? '').trim(),
          dob: payload.DOB || payload.dob || null,
          gender: payload.Gender ?? payload.gender ?? null,
        });
        await refreshProfile();
        return { ok: true };
      } catch (err) {
        return { ok: false, message: getApiErrorMessage(err, 'Cập nhật hồ sơ thất bại.') };
      }
    },
    [currentUser, refreshProfile]
  );

  const changeOwnPassword = useCallback(
    async (currentPassword, newPassword) => {
      if (!currentUser) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      try {
        await adminApi.changePassword({ currentPassword, newPassword });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          message: getApiErrorMessage(err, 'Mật khẩu hiện tại không chính xác hoặc đổi mật khẩu thất bại.'),
        };
      }
    },
    [currentUser]
  );

  const value = useMemo(
    () => ({
      currentUser,
      role: currentUser?.Role || null,
      assignedCinemaId: currentUser?.assignedCinemaId || null,
      isAuthenticated: Boolean(currentUser),
      hydrating,
      login,
      logout,
      updateOwnProfile,
      changeOwnPassword,
      refreshProfile,
    }),
    [changeOwnPassword, currentUser, hydrating, login, logout, refreshProfile, updateOwnProfile]
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
};
