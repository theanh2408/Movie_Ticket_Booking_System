import { useState, useMemo } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { MainLayout } from '../../layouts/MainLayout';
import { Button } from '../../components/Button';
import authApi from '../../api/authApi';
import {
  TOKEN_KEY,
  USER_KEY,
  LEGACY_USER_KEY,
  readAuthRedirectState,
  clearAuthRedirectState,
  resetUnauthorizedRedirectGuard,
} from '../../utils/auth';

export const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const redirectContext = useMemo(() => {
    if (location.state && (location.state.returnUrl || location.state.message || location.state.bookingData)) {
      return location.state;
    }
    return readAuthRedirectState() || {};
  }, [location.state]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const errorMsg = formError !== null ? formError : (redirectContext?.message || '');
  const setErrorMsg = (msg) => setFormError(msg);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email.trim() || !password.trim()) {
      setErrorMsg('Vui lòng điền đầy đủ Email và Mật khẩu.');
      return;
    }

    if (!/\S+@\S+\.\S+/.test(email)) {
      setErrorMsg('Email không đúng định dạng.');
      return;
    }

    setIsLoading(true);

    try {
      const res = await authApi.login({
        email: email.trim(),
        password: password,
      });

      if (res && res.data) {
        const { accessToken, user } = res.data;

        // Lưu JWT token và thông tin người dùng vào localStorage
        if (accessToken) {
          localStorage.setItem(TOKEN_KEY, accessToken);
        }
        if (user) {
          localStorage.setItem(USER_KEY, JSON.stringify(user));
          localStorage.setItem(LEGACY_USER_KEY, JSON.stringify(user));
        }

        resetUnauthorizedRedirectGuard();
        clearAuthRedirectState();
        window.dispatchEvent(new Event('authChange'));

        const rawReturnUrl = redirectContext?.returnUrl || '/';
        const returnUrl =
          rawReturnUrl && !rawReturnUrl.startsWith('/login')
            ? rawReturnUrl
            : '/';
        const bookingData = redirectContext?.bookingData;
        navigate(returnUrl, { state: bookingData, replace: true });
      } else {
        setErrorMsg('Không thể đăng nhập. Vui lòng thử lại.');
      }
    } catch (err) {
      console.error('Lỗi đăng nhập:', err);
      setErrorMsg(err?.message || 'Email hoặc mật khẩu không chính xác.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDemoLogin = () => {
    setEmail('a@example.com');
    setPassword('Example123!');
  };

  return (
    <MainLayout
      className="bg-[#F8F8F8]"
      mainClassName="flex items-center justify-center"
      footerClassName="mt-0"
    >
      <div className="w-full bg-[#F8F8F8] text-gray-900 flex items-center justify-center px-4 py-6 sm:px-6 sm:py-8">
        <div className="w-full max-w-[400px]">
          {/* Login Form Card */}
          <div className="p-5 sm:p-6 rounded-[4px] bg-white border border-gray-200 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
            {/* Error Notification */}
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">error</span>
                <span>{errorMsg}</span>
              </div>
            )}
            <h2 className="font-headline text-xl sm:text-2xl font-bold text-gray-900 text-center">
              Đăng nhập tài khoản
            </h2>

            <form onSubmit={handleSubmit} className="space-y-3">
              {/* Email Field */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-900 uppercase tracking-wider block">
                  Email tài khoản
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600 text-[18px]">
                    mail
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full bg-white text-gray-900 placeholder:text-black/50 text-xs sm:text-sm pl-9 pr-3.5 py-2.5 rounded-none border border-gray-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 outline-none transition-all"
                    autoComplete="email"
                  />
                </div>
              </div>

              {/* Password Field */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-gray-900 uppercase tracking-wider block">
                    Mật khẩu
                  </label>
                </div>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600 text-[18px]">
                    lock
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                    className="w-full bg-white text-gray-900 placeholder:text-black/50 text-xs sm:text-sm pl-9 pr-9 py-2.5 rounded-none border border-gray-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 outline-none transition-all"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-gray-900 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
                <Link
                  to="#"
                  onClick={(e) => {
                    e.preventDefault();
                    alert('Tính năng quên mật khẩu đang được phát triển.');
                  }}
                  className="inline-block text-xs text-orange-600 hover:text-orange-700 font-medium hover:underline"
                >
                  Quên mật khẩu?
                </Link>
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                variant="orange"
                size="md"
                className="w-full justify-center font-bold"
                disabled={isLoading}
              >
                {isLoading ? 'Đang xác thực...' : 'Đăng nhập ngay'}
              </Button>
            </form>

            {/* Demo account autofill */}
            <button
              type="button"
              onClick={handleDemoLogin}
              className="w-full py-2 rounded-xl border border-dashed border-gray-300 text-xs text-gray-700 hover:bg-orange-50 hover:border-orange-300 transition-colors cursor-pointer text-center"
            >
              Điền tài khoản mẫu (Khách hàng)
            </button>

            {/* Register Link */}
            <div className="pt-3 border-t border-gray-200 text-center text-xs text-gray-600">
              Chưa có tài khoản Vibe Cinema?{' '}
              <Link to="/register" className="text-orange-600 font-semibold hover:underline">
                Đăng ký thành viên mới
              </Link>
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
};

export default Login;
