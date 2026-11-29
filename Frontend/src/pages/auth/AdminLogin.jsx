import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CineLogo } from '../../components/CineLogo';
import { ToastContainer } from '../../components/admin/ToastContainer';
import { FormField } from '../../components/admin/FormField';
import { ErrorSummary } from '../../components/admin/ErrorSummary';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useToast } from '../../context/toastContextValue';
import { isValidEmail } from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';
import '../../styles/admin.css';

const DEMO_ACCOUNTS = [
  {
    label: 'Admin Hệ thống',
    role: 'ADMIN',
    email: 'admin@vibecinema.vn',
    password: 'Admin123!',
    badge: 'Toàn quyền chuỗi rạp',
  },
  {
    label: 'Quản lý Rạp Q1',
    role: 'MANAGER',
    email: 'manager.q1@vibecinema.vn',
    password: 'Manager123!',
    badge: 'CGV Đồng Khởi',
  },
  {
    label: 'Nhân viên Quầy Q1',
    role: 'STAFF',
    email: 'staff.q1@vibecinema.vn',
    password: 'Staff123!',
    badge: 'POS & Tra cứu',
  },
  {
    label: 'Test Tài khoản Khóa',
    role: 'LOCKED',
    email: 'staff.locked@vibecinema.vn',
    password: 'Staff123!',
    badge: 'Edge Case Khóa',
  },
  {
    label: 'Test Khách hàng (Chặn)',
    role: 'CUSTOMER',
    email: 'a@example.com',
    password: 'Example123!',
    badge: 'Edge Case Phân quyền',
  },
];

export const AdminLogin = () => {
  const { isAuthenticated, role, login } = useAdminAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [touched, setTouched] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitCount, setSubmitCount] = useState(0);
  const [authAlert, setAuthAlert] = useState(() =>
    location.state?.message ? { type: 'info', message: location.state.message } : null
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

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setFieldErrors(validateFields(email, password));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setAuthAlert(null);
    setTouched({ email: true, password: true });
    const errs = validateFields(email, password);
    setFieldErrors(errs);
    setSubmitCount((c) => c + 1);

    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    setTimeout(() => {
      const res = login(email, password);
      setSubmitting(false);

      if (!res.ok) {
        setAuthAlert({ type: res.code || 'ERROR', message: res.message });
        toastError(res.message, 'Đăng nhập thất bại');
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
    }, 220);
  };

  const handleQuickFill = (demo) => {
    setEmail(demo.email);
    setPassword(demo.password);
    setFieldErrors({});
    setAuthAlert(null);
    setTouched({});
  };

  const visibleErrors = {
    email: touched.email ? fieldErrors.email : '',
    password: touched.password ? fieldErrors.password : '',
  };

  return (
    <div className="min-h-screen w-full bg-surface-lowest flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <ToastContainer />

      {/* Background ambient glow */}
      <div className="pointer-events-none absolute -top-24 -left-24 size-96 rounded-full bg-primary/15 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 size-96 rounded-full bg-secondary/10 blur-[120px]" />

      <div className="relative z-10 w-full max-w-lg space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex justify-center">
            <CineLogo size="lg" />
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-secondary/30 bg-amber-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-secondary">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              admin_panel_settings
            </span>
            <span>Cổng Quản Trị & Vận Hành Rạp (MVP Mock)</span>
          </div>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-white">
            Đăng nhập Hệ thống Nội bộ
          </h1>
          <p className="text-xs text-slate-400">
            Dành riêng cho Quản trị viên, Quản lý rạp và Nhân viên quầy vé.
          </p>
        </div>

        {/* Form Card */}
        <div className="rounded-3xl border border-white/10 bg-surface-low p-6 sm:p-8 shadow-2xl space-y-5">
          {authAlert && (
            <div
              role="alert"
              className="rounded-2xl border border-red-500/45 bg-red-950/35 p-3.5 text-xs text-red-100 flex items-start gap-2.5"
            >
              <span className="material-symbols-outlined text-[18px] text-red-400 shrink-0 mt-0.5" aria-hidden="true">
                {authAlert.type === 'ACCOUNT_LOCKED' ? 'lock' : 'error'}
              </span>
              <div className="space-y-1.5">
                <p>{authAlert.message}</p>
                {authAlert.type === 'ROLE_FORBIDDEN' && (
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1 font-semibold text-secondary underline hover:text-amber-300"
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
                  className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]"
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
                    if (touched.email) {
                      setFieldErrors(validateFields(e.target.value, password));
                    }
                  }}
                  onBlur={() => handleBlur('email')}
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
                  className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]"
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
                    if (touched.password) {
                      setFieldErrors(validateFields(email, e.target.value));
                    }
                  }}
                  onBlur={() => handleBlur('password')}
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
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-white cursor-pointer admin-focus-ring"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </FormField>

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="size-4 accent-primary rounded cursor-pointer"
                />
                <span>Duy trì phiên làm việc (Local State)</span>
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
                className="text-secondary hover:underline cursor-pointer"
              >
                Quên mật khẩu?
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-glow-primary hover:bg-primary-hover disabled:opacity-60 transition-all cursor-pointer admin-focus-ring"
            >
              {submitting ? 'Đang xác thực...' : 'Đăng nhập Quản trị'}
            </button>
          </form>

          {/* Demo Accounts Switcher */}
          <div className="border-t border-white/10 pt-4 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Điền nhanh tài khoản Mock Demo (Không cần Backend):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((demo) => (
                <button
                  key={demo.email}
                  type="button"
                  onClick={() => handleQuickFill(demo)}
                  className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-white/15 bg-surface px-3 py-2 text-left hover:border-secondary/50 hover:bg-surface-container transition-colors cursor-pointer admin-focus-ring"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{demo.label}</p>
                    <p className="text-[10px] text-slate-400 truncate">{demo.badge}</p>
                  </div>
                  <span className="material-symbols-outlined text-[16px] text-secondary shrink-0" aria-hidden="true">
                    bolt
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="text-center text-xs text-slate-400 pt-1">
            <Link to="/" className="hover:text-white underline underline-offset-2">
              Quay về Trang chủ Khách hàng
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
