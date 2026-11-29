import { useCallback, useMemo, useState } from 'react';
import { AdminAuthContext } from './adminAuthContextValue';
import { useAdminMock } from './adminMockContextValue';

const SESSION_KEY = 'vibe_cinema_admin_session_v1';

function loadSessionUserId() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.userId ?? null;
  } catch {
    return null;
  }
}

export const AdminAuthProvider = ({ children }) => {
  const { db, updateAccount } = useAdminMock();
  const [sessionUserId, setSessionUserId] = useState(() => loadSessionUserId());

  const currentUser = useMemo(() => {
    if (!sessionUserId) return null;
    const found = db.accounts.find((a) => a.UserID === Number(sessionUserId));
    if (!found || found.Role === 'CUSTOMER' || found.accountStatus === 'LOCKED') {
      return null;
    }
    const managerRec = db.managers.find((m) => m.UserID === found.UserID);
    const assignedCinemaId =
      found.Role === 'MANAGER'
        ? managerRec?.CinemaID ?? found.cinemaId ?? null
        : found.Role === 'STAFF'
          ? found.cinemaId ?? null
          : null;
    const assignedCinema = assignedCinemaId
      ? db.cinemas.find((c) => c.CinemaID === assignedCinemaId)
      : null;

    return {
      ...found,
      assignedCinemaId,
      assignedCinemaName: assignedCinema?.CinemaName || null,
    };
  }, [db.accounts, db.cinemas, db.managers, sessionUserId]);

  const login = useCallback(
    (emailInput, passwordInput) => {
      const email = String(emailInput || '').trim().toLowerCase();
      const account = db.accounts.find(
        (a) => String(a.Email || '').trim().toLowerCase() === email
      );

      if (!account || account.PasswordHash !== passwordInput) {
        return { ok: false, message: 'Email hoặc mật khẩu không chính xác.' };
      }

      if (account.Role === 'CUSTOMER') {
        return {
          ok: false,
          code: 'ROLE_FORBIDDEN',
          message:
            'Tài khoản khách hàng (CUSTOMER) không có quyền truy cập phân hệ Quản trị. Vui lòng đăng nhập tại cổng Khách hàng.',
        };
      }

      if (account.accountStatus === 'LOCKED') {
        return {
          ok: false,
          code: 'ACCOUNT_LOCKED',
          message: 'Tài khoản này đang bị khóa. Vui lòng liên hệ Quản lý rạp hoặc Admin.',
        };
      }

      setSessionUserId(account.UserID);
      try {
        localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: account.UserID }));
      } catch {
        // ignore
      }

      const defaultRoute = account.Role === 'STAFF' ? '/admin/bookings' : '/admin/dashboard';
      return { ok: true, user: account, defaultRoute };
    },
    [db.accounts]
  );

  const logout = useCallback(() => {
    setSessionUserId(null);
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  }, []);

  const updateOwnProfile = useCallback(
    (payload) => {
      if (!currentUser) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      return updateAccount(currentUser.UserID, {
        ...payload,
        cinemaId: currentUser.assignedCinemaId,
      });
    },
    [currentUser, updateAccount]
  );

  const changeOwnPassword = useCallback(
    (currentPassword, newPassword) => {
      if (!currentUser) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      if (currentUser.PasswordHash !== currentPassword) {
        return { ok: false, message: 'Mật khẩu hiện tại không chính xác.' };
      }
      return updateAccount(currentUser.UserID, {
        FullName: currentUser.FullName,
        Phone: currentUser.Phone,
        Email: currentUser.Email,
        DOB: currentUser.DOB,
        Gender: currentUser.Gender,
        cinemaId: currentUser.assignedCinemaId,
        password: newPassword,
      });
    },
    [currentUser, updateAccount]
  );

  const value = useMemo(
    () => ({
      currentUser,
      role: currentUser?.Role || null,
      assignedCinemaId: currentUser?.assignedCinemaId || null,
      isAuthenticated: Boolean(currentUser),
      login,
      logout,
      updateOwnProfile,
      changeOwnPassword,
    }),
    [changeOwnPassword, currentUser, login, logout, updateOwnProfile]
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
};
