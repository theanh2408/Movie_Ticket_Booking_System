import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CineLogo } from '../../components/CineLogo';
import { ToastContainer } from '../../components/admin/ToastContainer';
import { FormField } from '../../components/admin/FormField';
import { ErrorSummary } from '../../components/admin/ErrorSummary';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useToast } from '../../context/toastContextValue';
import { consumeAdminAuthRedirectAlert } from '../../services/adminAxiosClient';
import { isValidEmail } from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';
import '../../styles/admin.css';

export const AdminLogin = () => {
  const { isAuthenticated, role, login } = useAdminAuth();
  const { success } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitCount, setSubmitCount] = useState(0);
  const [authAlert, setAuthAlert] = useState(
    () => location.state?.authAlert || consumeAdminAuthRedirectAlert() || null
  );
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    const defaultDest = role === 'STAFF' ? '/admin/bookings' : '/admin/dashboard';
    return <Navigate to={defaultDest} replace />;
  }

  const validateFields = (nextEmail, nextPwd) => {
    const errs = {};
    if (!String(nextEmail || '').trim()) {
      errs.email = 'Vui lòng nhập Email tài khoản.';
    } else if (!isValidEmail(nextEmail)) {
      errs.email = 'Email không đúng định dạng.';
    }
    if (!String(nextPwd || '').trim()) {
      errs.password = 'Vui lòng nhập mật khẩu.';
    }
    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setAuthAlert(null);
    const errs = validateFields(email, password);
    setFieldErrors(errs);
    setSubmitCount((c) => c + 1);

    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const res = await login(email, password, rememberMe);
      if (!res.ok) {
        setAuthAlert({ type: res.code || 'ERROR', message: res.message });
        if (res.code !== 'ROLE_FORBIDDEN') {
          setPassword('');
        }
        return;
      }

      success(`Chào mừng ${res.user.FullName}!`, 'Đăng nhập thành công');
      const requestedUrl = location.state?.returnUrl;
      const safeUrl =
        requestedUrl &&
        !(res.user.Role === 'STAFF' && requestedUrl.includes('/admin/dashboard'))
          ? requestedUrl
          : res.defaultRoute;
      navigate(safeUrl, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const visibleErrors = fieldErrors;

  return (
    <div className="admin-scope min-h-screen w-full bg-[#F8F8F8] flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <ToastContainer />

      <div className="relative z-10 w-full max-w-lg space-y-6">
        {/* Header */}
        <div className="text-center space-y-2.5">
          <div className="flex flex-col items-center gap-2.5">
            <CineLogo size="lg" theme="light" />
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200/70 bg-sky-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#005198]">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                admin_panel_settings
              </span>
              <span>Cổng Quản Trị & Vận Hành Rạp</span>
            </div>
          </div>
          <h1 className="font-headline text-2xl sm:text-3xl font-semibold text-gray-900">
            Đăng nhập Hệ thống Nội bộ
          </h1>
          <p className="text-xs text-gray-500">
            Dành riêng cho Quản trị viên, Quản lý rạp và Nhân viên quầy vé.
          </p>
        </div>

        {/* Form Card */}
        <div className="rounded-2xl border border-gray-100 bg-white p-6 sm:p-8 shadow-sm space-y-5">
          {authAlert && (
            <div
              role="alert"
              className={`rounded-2xl border p-3.5 text-xs flex items-start gap-2.5 ${
                authAlert.type === 'INFO'
                  ? 'border-sky-200/70 bg-sky-50 text-[#005198]'
                  : 'border-rose-200/70 bg-rose-50 text-rose-700'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[18px] shrink-0 mt-0.5 ${
                  authAlert.type === 'INFO' ? 'text-[#005198]' : 'text-rose-600'
                }`}
                aria-hidden="true"
              >
                {authAlert.type === 'ACCOUNT_LOCKED'
                  ? 'lock'
                  : authAlert.type === 'INFO'
                    ? 'info'
                    : 'error'}
              </span>
              <div className="space-y-1.5">
                <p>{authAlert.message}</p>
                {authAlert.type === 'ROLE_FORBIDDEN' && (
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1 font-semibold text-[#005198] underline hover:text-[#337ABF]"
                  >
                    <span>Chuyển sang trang Đăng nhập Khách hàng</span>
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      arrow_forward
                    </span>
                  </Link>
                )}
              </div>
            </div>
          )}

          <ErrorSummary
            errors={visibleErrors}
            fieldLabels={{ email: 'Email', password: 'Mật khẩu' }}
            submitCount={submitCount}
          />

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <FormField id="email" label="Email nội bộ" required error={visibleErrors.email}>
              <div className="relative">
                <span
                  className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-[18px]"
                  aria-hidden="true"
                >
                  mail
                </span>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: '' }));
                    }
                  }}
                  placeholder="admin@vibecinema.vn"
                  autoComplete="email"
                  aria-invalid={Boolean(visibleErrors.email)}
                  aria-describedby={visibleErrors.email ? 'email-error' : undefined}
                  className={`${adminInputClasses(Boolean(visibleErrors.email))} pl-10`}
                />
              </div>
            </FormField>

            <FormField id="password" label="Mật khẩu" required error={visibleErrors.password}>
              <div className="relative">
                <span
                  className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-[18px]"
                  aria-hidden="true"
                >
                  lock
                </span>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: '' }));
                    }
                  }}
                  placeholder="Nhập mật khẩu..."
                  autoComplete="current-password"
                  aria-invalid={Boolean(visibleErrors.password)}
                  aria-describedby={visibleErrors.password ? 'password-error' : undefined}
                  className={`${adminInputClasses(Boolean(visibleErrors.password))} pl-10 pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-gray-400 hover:text-gray-700 cursor-pointer admin-focus-ring"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </FormField>

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 text-gray-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="size-4 accent-[#005198] rounded cursor-pointer"
                />
                <span>Duy trì phiên đăng nhập</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  setAuthAlert({
                    type: 'INFO',
                    message:
                      'Vui lòng liên hệ Quản trị viên (Admin) hoặc Quản lý rạp để được cấp lại mật khẩu.',
                  })
                }
                className="text-[#005198] hover:text-[#337ABF] hover:underline cursor-pointer"
              >
                Quên mật khẩu?
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#005198] px-5 py-3 text-sm font-semibold text-white hover:bg-[#337ABF] disabled:opacity-60 transition-colors cursor-pointer admin-focus-ring"
            >
              {submitting ? 'Đang xác thực...' : 'Đăng nhập Quản trị'}
            </button>
          </form>

          <div className="text-center text-xs text-gray-500 pt-1">
            <Link to="/" className="hover:text-[#005198] underline underline-offset-2">
              Quay về Trang chủ Khách hàng
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
