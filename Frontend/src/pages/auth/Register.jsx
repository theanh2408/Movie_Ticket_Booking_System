import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { MainLayout } from '../../layouts/MainLayout';
import { Button } from '../../components/Button';
import { DateInput } from '../../components/DateInput';
import authApi from '../../api/authApi';

const FULL_NAME_REGEX = /^\p{L}+(?: \p{L}+)*$/u;
const PHONE_REGEX = /^\d{10}$/;
const EMAIL_REGEX =
  /^[a-zA-Z0-9_%+-]+(?:\.[a-zA-Z0-9_%+-]+)*@(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;
const PASSWORD_MIN_LENGTH = 6;
const PASSWORD_MAX_BYTES = 72;

const normalizeFullName = (value) =>
  String(value || '')
    .trim()
    .normalize('NFC')
    .replace(/ {2,}/g, ' ');

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

const getUtf8ByteLength = (value) => new TextEncoder().encode(String(value || '')).length;

const BACKEND_FIELD_MAP = {
  fullname: 'fullName',
  phone: 'phone',
  email: 'email',
  password: 'password',
  dob: 'dob',
  gender: 'gender',
};

export const Register = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTimerRef = useRef(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('Nam');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);

  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const validateField = (field, values) => {
    switch (field) {
      case 'fullName': {
        const normalized = normalizeFullName(values.fullName);
        if (!normalized) return 'Vui lòng nhập họ và tên.';
        if (normalized.length > 100) return 'Họ và tên không được vượt quá 100 ký tự.';
        if (!FULL_NAME_REGEX.test(normalized)) {
          return 'Họ tên không được chứa số hoặc ký tự đặc biệt.';
        }
        return '';
      }
      case 'phone': {
        const raw = String(values.phone || '');
        if (!raw.trim()) return 'Vui lòng nhập số điện thoại.';
        if (!PHONE_REGEX.test(raw)) return 'Số điện thoại phải gồm đúng 10 chữ số.';
        return '';
      }
      case 'email': {
        const normalized = normalizeEmail(values.email);
        if (!normalized) return 'Vui lòng nhập email.';
        if (normalized.length > 255) return 'Email không được vượt quá 255 ký tự.';
        if (!EMAIL_REGEX.test(normalized)) return 'Email không đúng định dạng.';
        return '';
      }
      case 'dob': {
        if (!values.dob) return 'Vui lòng chọn Ngày sinh.';
        return '';
      }
      case 'password': {
        const pwd = String(values.password || '');
        if (!pwd.trim()) return 'Vui lòng nhập mật khẩu.';
        if (pwd.length < PASSWORD_MIN_LENGTH) return 'Mật khẩu phải có ít nhất 6 ký tự.';
        if (pwd.length > PASSWORD_MAX_BYTES || getUtf8ByteLength(pwd) > PASSWORD_MAX_BYTES) {
          return 'Mật khẩu không được vượt quá 72 ký tự (tối đa 72 byte theo chuẩn BCrypt).';
        }
        return '';
      }
      case 'confirmPassword': {
        if (values.confirmPassword !== values.password) {
          return 'Mật khẩu xác nhận không khớp.';
        }
        return '';
      }
      case 'agreeTerms': {
        if (!values.agreeTerms) {
          return 'Bạn cần đồng ý với Điều khoản và Quy định của Vibe Cinema.';
        }
        return '';
      }
      default:
        return '';
    }
  };

  const validateAll = (values) => {
    const fields = ['fullName', 'email', 'phone', 'dob', 'password', 'confirmPassword', 'agreeTerms'];
    const errors = {};
    for (const field of fields) {
      const msg = validateField(field, values);
      if (msg) {
        errors[field] = msg;
      }
    }
    return errors;
  };

  const clearFieldError = (field) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleBlur = (field) => {
    const currentValues = { fullName, phone, email, dob, password, confirmPassword, agreeTerms };
    const msg = validateField(field, currentValues);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (msg) {
        next[field] = msg;
      } else {
        delete next[field];
      }
      return next;
    });
  };

  const handlePhoneChange = (e) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
    setPhone(digitsOnly);
    clearFieldError('phone');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLoading || successMsg) return;

    setErrorMsg('');
    setSuccessMsg('');

    const currentValues = { fullName, phone, email, dob, password, confirmPassword, agreeTerms };
    const errors = validateAll(currentValues);
    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    const normalizedFullName = normalizeFullName(fullName);
    const normalizedEmail = normalizeEmail(email);
    const trimmedPhone = phone.trim();

    setIsLoading(true);

    try {
      await authApi.register({
        fullName: normalizedFullName,
        phone: trimmedPhone,
        email: normalizedEmail,
        dob: dob,
        gender: gender,
        password: password,
      });

      setFieldErrors({});
      setSuccessMsg('Đăng ký tài khoản thành công! Đang chuyển hướng...');
      redirectTimerRef.current = setTimeout(() => {
        navigate('/login', {
          state: {
            returnUrl: location.state?.returnUrl || '/',
            bookingData: location.state?.bookingData,
            message: 'Đăng ký thành công! Vui lòng đăng nhập với tài khoản vừa tạo.',
          },
        });
      }, 1000);
    } catch (err) {
      console.error('Lỗi đăng ký:', err);

      if (err?.errors && typeof err.errors === 'object') {
        const backendFieldErrors = {};
        const unmappedErrors = [];

        for (const [rawKey, messages] of Object.entries(err.errors)) {
          const firstMsg = Array.isArray(messages) ? messages[0] : String(messages || '');
          if (!firstMsg) continue;
          const mappedKey = BACKEND_FIELD_MAP[rawKey.toLowerCase()];
          if (mappedKey) {
            backendFieldErrors[mappedKey] = firstMsg;
          } else {
            unmappedErrors.push(firstMsg);
          }
        }

        if (Object.keys(backendFieldErrors).length > 0) {
          setFieldErrors(backendFieldErrors);
        }
        if (unmappedErrors.length > 0) {
          setErrorMsg(unmappedErrors.join(' '));
        } else if (Object.keys(backendFieldErrors).length === 0) {
          setErrorMsg(err?.message || err?.title || 'Dữ liệu đăng ký không hợp lệ.');
        }
      } else {
        setErrorMsg(err?.message || 'Không thể đăng ký tài khoản. Vui lòng kiểm tra lại.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const getInputClass = (hasError, extra = '') =>
    `w-full bg-white text-gray-900 placeholder:text-black/50 text-xs sm:text-sm px-3.5 py-2 rounded-none border ${
      hasError
        ? 'border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/20'
        : 'border-gray-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20'
    } outline-none transition-all ${extra}`;

  return (
    <MainLayout
      className="bg-[#F8F8F8]"
      mainClassName="flex items-center justify-center"
      footerClassName="mt-0"
    >
      <div className="w-full flex items-center justify-center px-4 py-6 sm:px-6 sm:py-8 bg-[#F8F8F8] text-gray-900">
        <div className="w-full max-w-lg bg-white border border-gray-200 rounded-[4px] p-5 sm:p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
          <div className="text-center">
            <h1 className="font-headline text-xl sm:text-2xl font-bold text-gray-900">
              Đăng Ký Thành Viên Vibe Cinema
            </h1>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">error</span>
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-900 uppercase tracking-wider block">
                  Họ và tên
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    clearFieldError('fullName');
                  }}
                  onBlur={() => handleBlur('fullName')}
                  placeholder="Nguyễn Văn A"
                  aria-invalid={Boolean(fieldErrors.fullName)}
                  className={getInputClass(Boolean(fieldErrors.fullName))}
                />
                {fieldErrors.fullName && (
                  <p className="text-[11px] text-red-600">{fieldErrors.fullName}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-900 uppercase tracking-wider block">
                  Email đăng nhập
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                  }}
                  onBlur={() => handleBlur('email')}
                  placeholder="name@example.com"
                  aria-invalid={Boolean(fieldErrors.email)}
                  className={getInputClass(Boolean(fieldErrors.email))}
                />
                {fieldErrors.email && (
                  <p className="text-[11px] text-red-600">{fieldErrors.email}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-900 uppercase tracking-wider block">
                  Số điện thoại
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={handlePhoneChange}
                  onBlur={() => handleBlur('phone')}
                  placeholder="0912345678"
                  aria-invalid={Boolean(fieldErrors.phone)}
                  className={getInputClass(Boolean(fieldErrors.phone))}
                />
                {fieldErrors.phone && (
                  <p className="text-[11px] text-red-600">{fieldErrors.phone}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-900 uppercase tracking-wider block">
                  Ngày sinh
                </label>
                <DateInput
                  theme="light"
                  value={dob}
                  onChange={(e) => {
                    setDob(e.target.value);
                    clearFieldError('dob');
                  }}
                  className={getInputClass(Boolean(fieldErrors.dob))}
                />
                {fieldErrors.dob && (
                  <p className="text-[11px] text-red-600">{fieldErrors.dob}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-4 pt-0.5">
              <label className="text-xs font-semibold text-gray-900 uppercase tracking-wider shrink-0">
                Giới tính:
              </label>
              <div className="flex gap-4">
                {['Nam', 'Nữ', 'Khác'].map((g) => (
                  <label key={g} className="flex items-center gap-1.5 text-xs text-gray-900 cursor-pointer">
                    <input
                      type="radio"
                      name="gender"
                      value={g}
                      checked={gender === g}
                      onChange={(e) => setGender(e.target.value)}
                      className="accent-orange-500"
                    />
                    <span>{g}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-900 uppercase tracking-wider block">
                  Mật khẩu (Tối thiểu 6 ký tự)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFieldError('password');
                      if (confirmPassword) clearFieldError('confirmPassword');
                    }}
                    onBlur={() => handleBlur('password')}
                    placeholder="••••••••"
                    aria-invalid={Boolean(fieldErrors.password)}
                    className={getInputClass(Boolean(fieldErrors.password), 'pr-9')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-gray-900 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="text-[11px] text-red-600">{fieldErrors.password}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-900 uppercase tracking-wider block">
                  Xác nhận mật khẩu
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    clearFieldError('confirmPassword');
                  }}
                  onBlur={() => handleBlur('confirmPassword')}
                  placeholder="••••••••"
                  aria-invalid={Boolean(fieldErrors.confirmPassword)}
                  className={getInputClass(Boolean(fieldErrors.confirmPassword))}
                />
                {fieldErrors.confirmPassword && (
                  <p className="text-[11px] text-red-600">{fieldErrors.confirmPassword}</p>
                )}
              </div>
            </div>

            <div className="space-y-1 pt-1">
              <label className="flex items-start gap-2 text-xs text-gray-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => {
                    setAgreeTerms(e.target.checked);
                    clearFieldError('agreeTerms');
                  }}
                  className="mt-0.5 accent-orange-500"
                />
                <span>
                  Tôi đã đọc và đồng ý với{' '}
                  <a href="#" className="text-orange-600 hover:text-orange-700 font-medium hover:underline">
                    Điều khoản &amp; Điều kiện
                  </a>{' '}
                  của Vibe Cinema.
                </span>
              </label>
              {fieldErrors.agreeTerms && (
                <p className="text-[11px] text-red-600">{fieldErrors.agreeTerms}</p>
              )}
            </div>

            <Button
              type="submit"
              variant="orange"
              size="md"
              className="w-full justify-center font-bold"
              disabled={isLoading || Boolean(successMsg)}
            >
              {isLoading ? 'Đang khởi tạo tài khoản...' : 'Tạo Tài Khoản Thành Viên'}
            </Button>
          </form>

          <div className="text-center text-xs text-gray-600 pt-3 border-t border-gray-200">
            Đã có tài khoản?{' '}
            <Link to="/login" className="text-orange-600 font-semibold hover:underline">
              Đăng nhập ngay
            </Link>
          </div>
        </div>
      </div>
    </MainLayout>
  );
};

export default Register;
