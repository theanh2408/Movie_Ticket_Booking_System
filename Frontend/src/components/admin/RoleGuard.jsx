import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useToast } from '../../context/toastContextValue';

export const RoleGuard = ({ allowedRoles = [], children }) => {
  const { isAuthenticated, role } = useAdminAuth();
  const { warning } = useToast();
  const location = useLocation();

  const isForbidden =
    isAuthenticated && allowedRoles.length > 0 && !allowedRoles.includes(role);

  useEffect(() => {
    if (isForbidden) {
      warning('Bạn không có quyền truy cập chức năng này. Đã chuyển về màn hình phù hợp.', 'Phân quyền');
    }
  }, [isForbidden, location.pathname, warning]);

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/admin/login"
        replace
        state={{
          returnUrl: location.pathname,
          message: 'Vui lòng đăng nhập bằng tài khoản Quản trị hoặc Nhân viên.',
        }}
      />
    );
  }

  if (isForbidden) {
    const fallbackRoute = role === 'STAFF' ? '/admin/bookings' : '/admin/dashboard';
    return <Navigate to={fallbackRoute} replace />;
  }

  return children;
};
