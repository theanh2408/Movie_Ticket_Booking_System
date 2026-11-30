import { useState, useEffect } from 'react';
import authApi from '../../api/authApi';
import { MainLayout } from '../../layouts/MainLayout';
import { DateInput } from '../../components/DateInput';
import { normalizeFullName, validateFullName } from '../../utils/nameValidation';

const PASSWORD_MIN_LENGTH = 6;
const PASSWORD_MAX_BYTES = 72;

const getUtf8ByteLength = (value) => new TextEncoder().encode(String(value || '')).length;

const PASSWORD_ERROR_MESSAGE_MAP = {
  'Current password is incorrect': 'Mật khẩu hiện tại không chính xác.',
  'User not found': 'Không tìm thấy tài khoản hoặc tài khoản đang bị khóa.',
  'Invalid user token': 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.',
  'An unexpected error occurred': 'Đã xảy ra lỗi từ máy chủ. Vui lòng thử lại sau.',
};

const PROFILE_ERROR_MESSAGE_MAP = {
  'User not found': 'Không tìm thấy tài khoản hoặc tài khoản đang bị khóa.',
  'Invalid user token': 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.',
  'An unexpected error occurred': 'Đã xảy ra lỗi từ máy chủ. Vui lòng thử lại sau.',
};

const extractProfileError = (err) => {
  let fullNameError = '';
  let generalMessage = '';

  if (err?.errors && typeof err.errors === 'object') {
    const otherMessages = [];
    for (const [rawKey, messages] of Object.entries(err.errors)) {
      const firstMsg = (Array.isArray(messages) ? messages[0] : String(messages || '')).trim();
      if (!firstMsg) continue;
      if (rawKey.toLowerCase() === 'fullname') {
        fullNameError = firstMsg;
      } else {
        otherMessages.push(firstMsg);
      }
    }
    if (otherMessages.length > 0) {
      generalMessage = otherMessages[0];
    }
  }

  if (!fullNameError && !generalMessage) {
    const rawMessage = typeof err?.message === 'string' ? err.message.trim() : '';
    if (rawMessage && PROFILE_ERROR_MESSAGE_MAP[rawMessage]) {
      generalMessage = PROFILE_ERROR_MESSAGE_MAP[rawMessage];
    } else if (err?.status === 401) {
      generalMessage = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    } else {
      generalMessage = rawMessage || err?.title || 'Đã có lỗi xảy ra khi lưu thông tin.';
    }
  }

  return { fullNameError, generalMessage };
};

const extractPasswordErrorMessage = (err) => {
  if (err?.errors && typeof err.errors === 'object') {
    const messages = Object.values(err.errors)
      .flatMap((item) => (Array.isArray(item) ? item : [item]))
      .map((msg) => String(msg || '').trim())
      .filter(Boolean);
    if (messages.length > 0) {
      return messages[0];
    }
  }

  const rawMessage = typeof err?.message === 'string' ? err.message.trim() : '';
  if (rawMessage && PASSWORD_ERROR_MESSAGE_MAP[rawMessage]) {
    return PASSWORD_ERROR_MESSAGE_MAP[rawMessage];
  }

  if (err?.status === 401) {
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  }

  return rawMessage || err?.title || 'Không thể đổi mật khẩu. Vui lòng thử lại.';
};

export const AccountProfile = () => {
  // Load current user from localStorage
  const [user, setUser] = useState(() => {
    try {
      const stored =
        localStorage.getItem(import.meta.env?.VITE_AUTH_USER_KEY || 'vibe_cinema_user') ||
        localStorage.getItem('Vibe Cinema_user');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  // Form states
  const [fullName, setFullName] = useState(user.fullName || user.name || '');
  const [fullNameError, setFullNameError] = useState('');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [phone, setPhone] = useState(user.phone || '0912 345 678');
  const [email, setEmail] = useState(user.email || 'nguyenvanan@vibecinema.vn');
  const [gender, setGender] = useState(user.gender || 'Nam');
  const [dob, setDob] = useState(user.dob || '1995-08-15');

  // Tải thông tin tài khoản thật từ Backend API
  useEffect(() => {
    let cancelled = false;

    const fetchProfile = async () => {
      try {
        const res = await authApi.getMe();
        if (!cancelled && res && res.data) {
          const p = res.data;
          setUser((prev) => {
            const merged = {
              ...prev,
              ...p,
              fullName: p.fullName || prev.fullName || prev.name,
              name: p.fullName || prev.name || prev.fullName,
              phone: p.phone || prev.phone,
            };
            try {
              localStorage.setItem(
                import.meta.env?.VITE_AUTH_USER_KEY || 'vibe_cinema_user',
                JSON.stringify(merged)
              );
              localStorage.setItem('Vibe Cinema_user', JSON.stringify(merged));
            } catch {
              // no-op
            }
            return merged;
          });
          if (p.fullName) {
            setFullName(p.fullName);
            setFullNameError('');
          }
          if (p.phone) setPhone(p.phone);
          if (p.email) setEmail(p.email);
          if (p.gender) setGender(p.gender);
          if (p.dob) setDob(p.dob.split('T')[0]);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Lỗi khi tải thông tin tài khoản:', err);
        }
      }
    };

    fetchProfile();
    return () => {
      cancelled = true;
    };
  }, []);

  // Modal change password state
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const openPasswordModal = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError('');
    setShowPasswordModal(true);
  };

  const closePasswordModal = () => {
    if (isChangingPassword) return;
    setShowPasswordModal(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError('');
  };

  // Toast notification
  const [toastMessage, setToastMessage] = useState(null);
  const [toastType, setToastType] = useState('success'); // 'success' | 'error'

  const showToast = (msg, type = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // Handle profile update
  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    if (isUpdatingProfile) return;

    const nameValidationError = validateFullName(fullName);
    setFullNameError(nameValidationError);
    if (nameValidationError) {
      showToast(nameValidationError, 'error');
      return;
    }

    if (!dob) {
      showToast('Vui lòng chọn Ngày sinh.', 'error');
      return;
    }

    const normalizedFullName = normalizeFullName(fullName);
    setIsUpdatingProfile(true);

    try {
      await authApi.updateProfile({
        fullName: normalizedFullName,
        phone: phone.trim(),
        dob,
        gender,
      });

      setFullName(normalizedFullName);
      setFullNameError('');

      const updatedUser = {
        ...user,
        fullName: normalizedFullName,
        name: normalizedFullName,
        gender,
        dob,
      };

      localStorage.setItem(
        import.meta.env?.VITE_AUTH_USER_KEY || 'vibe_cinema_user',
        JSON.stringify(updatedUser)
      );
      localStorage.setItem('Vibe Cinema_user', JSON.stringify(updatedUser));
      setUser(updatedUser);
      window.dispatchEvent(new Event('authChange'));
      showToast('Cập nhật thông tin tài khoản thành công!', 'success');
    } catch (err) {
      console.error('Lỗi khi cập nhật thông tin tài khoản:', err);
      const { fullNameError: backendFullNameError, generalMessage } = extractProfileError(err);
      if (backendFullNameError) {
        setFullNameError(backendFullNameError);
      }
      showToast(backendFullNameError || generalMessage, 'error');
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  // Handle password change
  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (isChangingPassword) return;

    setPasswordError('');

    if (!currentPassword.trim()) {
      setPasswordError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }

    if (!newPassword.trim()) {
      setPasswordError('Vui lòng nhập mật khẩu mới.');
      return;
    }

    if (newPassword.length < PASSWORD_MIN_LENGTH) {
      setPasswordError(`Mật khẩu mới phải có ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`);
      return;
    }

    if (
      newPassword.length > PASSWORD_MAX_BYTES ||
      getUtf8ByteLength(newPassword) > PASSWORD_MAX_BYTES
    ) {
      setPasswordError(
        `Mật khẩu mới không được vượt quá ${PASSWORD_MAX_BYTES} ký tự (tối đa ${PASSWORD_MAX_BYTES} byte theo chuẩn BCrypt).`
      );
      return;
    }

    if (newPassword === currentPassword) {
      setPasswordError('Mật khẩu mới phải khác mật khẩu hiện tại.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('Mật khẩu xác nhận không khớp với mật khẩu mới.');
      return;
    }

    setIsChangingPassword(true);

    try {
      await authApi.changePassword({
        currentPassword,
        newPassword,
      });

      setShowPasswordModal(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordError('');
      showToast('Đổi mật khẩu thành công!', 'success');
    } catch (err) {
      console.error('Lỗi khi đổi mật khẩu:', err);
      setPasswordError(extractPasswordErrorMessage(err));
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <MainLayout className="bg-[#F8F8F8] text-[#111827]" footerClassName="mt-0">
      <div className="w-full min-h-[calc(100vh-5rem)] bg-[#F8F8F8] px-4 sm:px-8 lg:px-12 py-10">
        <div className="w-full max-w-4xl mx-auto">
          {/* Toast Alert */}
          {toastMessage && (
            <div
              className={`fixed top-24 right-6 z-50 px-4 py-3 rounded-xl shadow-lg text-xs flex items-center gap-2.5 border transition-all animate-bounce-short ${
                toastType === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">
                {toastType === 'success' ? 'check_circle' : 'error'}
              </span>
              <span className="font-medium">{toastMessage}</span>
            </div>
          )}

          {/* Profile Edit Form Card */}
          <div className="p-6 sm:p-8 rounded-2xl bg-white border border-[#E5E7EB] shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#E5E7EB]">
              <div>
                <div className="text-xs font-bold text-[#005198] uppercase tracking-wider">
                  Hồ Sơ Của Tôi
                </div>
                <h1 className="font-headline text-xl sm:text-2xl font-bold text-[#111827] mt-1">
                  Cập Nhật Thông Tin Tài Khoản
                </h1>
              </div>
              <div className="size-11 rounded-xl bg-[#EEF5FC] text-[#005198] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-2xl">
                  manage_accounts
                </span>
              </div>
            </div>

            <form onSubmit={handleUpdateProfile} noValidate className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                {/* 1. Họ và tên */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#374151] block">
                    Họ và tên <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={fullName}
                      disabled={isUpdatingProfile}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (fullNameError) setFullNameError('');
                      }}
                      onBlur={() => setFullNameError(validateFullName(fullName))}
                      placeholder="Nhập họ và tên của bạn"
                      aria-invalid={Boolean(fullNameError)}
                      aria-describedby={fullNameError ? 'profile-fullname-error' : undefined}
                      className={`w-full bg-white border ${
                        fullNameError
                          ? 'border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/20'
                          : 'border-gray-300 hover:border-gray-400 focus:border-[#005198] focus:ring-2 focus:ring-[#005198]/15'
                      } disabled:bg-gray-50 disabled:cursor-not-allowed rounded-xl px-4 py-3 pr-10 text-sm text-[#111827] placeholder:text-gray-400 focus:outline-none transition-all`}
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-400 text-[18px] pointer-events-none">
                      badge
                    </span>
                  </div>
                  {fullNameError && (
                    <p id="profile-fullname-error" className="text-xs text-red-600">
                      {fullNameError}
                    </p>
                  )}
                </div>

                {/* 2. Email (Read-only, cannot edit) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#374151] block">Email</label>
                    <span className="text-[11px] text-[#6B7280] italic">Cố định</span>
                  </div>
                  <div className="relative">
                    <input
                      type="email"
                      value={email}
                      disabled
                      readOnly
                      className="w-full bg-[#F3F4F6] border border-[#E5E7EB] text-[#6B7280] rounded-xl px-4 py-3 pr-10 text-sm cursor-not-allowed select-none"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-400 text-[18px]">
                      mail
                    </span>
                  </div>
                </div>

                {/* 3. Mật khẩu (Read-only masked) + Nút Đổi mật khẩu kế bên */}
                <div className="space-y-2 md:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#374151] block">Mật khẩu</label>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <div className="relative flex-1">
                      <input
                        type="password"
                        value="••••••••••••"
                        disabled
                        readOnly
                        className="w-full bg-[#F3F4F6] border border-[#E5E7EB] text-[#6B7280] rounded-xl px-4 py-3 pr-10 text-sm cursor-not-allowed select-none tracking-widest"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-400 text-[18px]">
                        lock
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={openPasswordModal}
                      className="px-4 py-3 rounded-xl bg-[#EEF5FC] hover:bg-[#DCEBFA] text-[#005198] border border-[#005198]/20 hover:border-[#005198]/35 text-sm font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95"
                    >
                      <span className="material-symbols-outlined text-[18px] text-[#005198]">
                        key
                      </span>
                      <span>Đổi mật khẩu</span>
                    </button>
                  </div>
                </div>

                {/* 4. Số điện thoại (Read-only, cannot edit) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#374151] block">
                      Số điện thoại
                    </label>
                    <span className="text-[11px] text-[#6B7280] italic">Cố định</span>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={phone}
                      disabled
                      readOnly
                      className="w-full bg-[#F3F4F6] border border-[#E5E7EB] text-[#6B7280] rounded-xl px-4 py-3 pr-10 text-sm cursor-not-allowed select-none"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-400 text-[18px]">
                      call
                    </span>
                  </div>
                </div>

                {/* 5. Giới tính (Dropdown với 3 giá trị: Nam, Nữ, Khác) */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#374151] block">
                    Giới tính <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full bg-white border border-gray-300 hover:border-gray-400 focus:border-[#005198] focus:ring-2 focus:ring-[#005198]/15 rounded-xl px-4 py-3 text-sm text-[#111827] focus:outline-none transition-all appearance-none cursor-pointer pr-10"
                    >
                      <option value="Nam" className="bg-white text-[#111827]">
                        Nam
                      </option>
                      <option value="Nữ" className="bg-white text-[#111827]">
                        Nữ
                      </option>
                      <option value="Khác" className="bg-white text-[#111827]">
                        Khác
                      </option>
                    </select>
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-500 pointer-events-none text-[20px]">
                      expand_more
                    </span>
                  </div>
                </div>

                {/* 6. Ngày sinh (Date Picker dd-mm-yyyy) */}
                <div className="space-y-2 md:col-span-2">
                  <label className="text-xs font-semibold text-[#374151] block">
                    Ngày sinh <span className="text-red-500">*</span>
                  </label>
                  <DateInput
                    theme="light"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full bg-white border border-gray-300 hover:border-gray-400 focus:border-[#005198] focus:ring-2 focus:ring-[#005198]/15 rounded-xl px-4 py-3 text-sm text-[#111827] placeholder:text-gray-400 focus:outline-none transition-all"
                  />
                </div>
              </div>

              {/* 7. Nút Cập Nhật */}
              <div className="pt-2 flex justify-center">
                <button
                  type="submit"
                  disabled={isUpdatingProfile}
                  className="w-full sm:w-auto px-8 py-3.5 bg-[#005198] hover:bg-[#337ABF] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold rounded-xl shadow-sm transition-all duration-200 active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[20px]">check</span>
                  <span>{isUpdatingProfile ? 'Đang cập nhật...' : 'Cập Nhật Thông Tin'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Modal Đổi Mật Khẩu */}
          {showPasswordModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs">
              <div className="relative w-full max-w-md bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-7 shadow-xl space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
                  <div className="flex items-center gap-2.5">
                    <div className="size-9 rounded-xl bg-[#EEF5FC] text-[#005198] flex items-center justify-center">
                      <span className="material-symbols-outlined text-[20px]">lock_reset</span>
                    </div>
                    <div>
                      <h3 className="font-headline text-lg font-bold text-[#111827]">
                        Đổi Mật Khẩu
                      </h3>
                      <p className="text-xs text-[#6B7280]">
                        Tạo mật khẩu mới cho tài khoản của bạn
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={closePasswordModal}
                    disabled={isChangingPassword}
                    aria-label="Đóng hộp thoại đổi mật khẩu"
                    className="size-8 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed text-gray-500 hover:text-[#111827] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>

                {passwordError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px]">error</span>
                    <span>{passwordError}</span>
                  </div>
                )}

                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#374151] block">
                      Mật khẩu hiện tại
                    </label>
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      disabled={isChangingPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Nhập mật khẩu hiện tại"
                      className="w-full bg-white border border-gray-300 hover:border-gray-400 focus:border-[#005198] focus:ring-2 focus:ring-[#005198]/15 disabled:bg-gray-50 disabled:cursor-not-allowed rounded-xl px-4 py-2.5 text-sm text-[#111827] placeholder:text-gray-400 focus:outline-none transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#374151] block">
                      Mật khẩu mới
                    </label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={newPassword}
                      disabled={isChangingPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      className="w-full bg-white border border-gray-300 hover:border-gray-400 focus:border-[#005198] focus:ring-2 focus:ring-[#005198]/15 disabled:bg-gray-50 disabled:cursor-not-allowed rounded-xl px-4 py-2.5 text-sm text-[#111827] placeholder:text-gray-400 focus:outline-none transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#374151] block">
                      Xác nhận mật khẩu mới
                    </label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      disabled={isChangingPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu mới"
                      className="w-full bg-white border border-gray-300 hover:border-gray-400 focus:border-[#005198] focus:ring-2 focus:ring-[#005198]/15 disabled:bg-gray-50 disabled:cursor-not-allowed rounded-xl px-4 py-2.5 text-sm text-[#111827] placeholder:text-gray-400 focus:outline-none transition-all"
                    />
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={closePasswordModal}
                      disabled={isChangingPassword}
                      className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed text-[#374151] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Hủy Bỏ
                    </button>
                    <button
                      type="submit"
                      disabled={isChangingPassword}
                      className="px-5 py-2.5 rounded-xl bg-[#005198] hover:bg-[#337ABF] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
                    >
                      {isChangingPassword ? 'Đang xử lý...' : 'Xác Nhận Đổi Mật Khẩu'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
};

export default AccountProfile;
