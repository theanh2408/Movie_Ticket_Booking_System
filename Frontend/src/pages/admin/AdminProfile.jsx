import { useState } from 'react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { FormField } from '../../components/admin/FormField';
import { ErrorSummary } from '../../components/admin/ErrorSummary';
import { DateInput } from '../../components/DateInput';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useToast } from '../../context/toastContextValue';
import { ROLE_LABELS } from '../../data/adminNavConfig';
import { validateAccountForm, validatePasswordChangeForm } from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';

export const AdminProfile = () => {
  const { currentUser, role, updateOwnProfile, changeOwnPassword } = useAdminAuth();
  const { success, error: toastError } = useToast();

  const [profileForm, setProfileForm] = useState({
    FullName: currentUser?.FullName || '',
    Phone: currentUser?.Phone || '',
    Email: currentUser?.Email || '',
    DOB: currentUser?.DOB || '',
    Gender: currentUser?.Gender || 'Male',
  });
  const [profileTouched, setProfileTouched] = useState({});
  const [profileErrors, setProfileErrors] = useState({});
  const [profileSubmitCount, setProfileSubmitCount] = useState(0);

  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwdTouched, setPwdTouched] = useState({});
  const [pwdErrors, setPwdErrors] = useState({});
  const [pwdSubmitCount, setPwdSubmitCount] = useState(0);
  const [showPwd, setShowPwd] = useState({ current: false, next: false, confirm: false });

  if (!currentUser) return null;

  const validateProfile = (vals) =>
    validateAccountForm(
      { ...vals, Role: role, cinemaId: currentUser.assignedCinemaId },
      [],
      currentUser.UserID,
      false
    );

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setProfileTouched({ FullName: true, Phone: true, Email: true, DOB: true });
    const errs = validateProfile(profileForm);
    setProfileErrors(errs);
    setProfileSubmitCount((c) => c + 1);
    if (Object.keys(errs).length > 0) return;

    const res = await updateOwnProfile(profileForm);
    if (res.ok) {
      success('Đã cập nhật thông tin tài khoản cá nhân.');
    } else {
      toastError(res.message);
    }
  };

  const handlePwdSubmit = async (e) => {
    e.preventDefault();
    setPwdTouched({ currentPassword: true, newPassword: true, confirmPassword: true });
    const errs = validatePasswordChangeForm(pwdForm, null);
    setPwdErrors(errs);
    setPwdSubmitCount((c) => c + 1);
    if (Object.keys(errs).length > 0) return;

    const res = await changeOwnPassword(pwdForm.currentPassword, pwdForm.newPassword);
    if (res.ok) {
      success('Đổi mật khẩu thành công.');
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwdTouched({});
      setPwdErrors({});
      setPwdSubmitCount(0);
    } else {
      toastError(res.message);
    }
  };

  return (
    <AdminLayout
      title="Hồ sơ Cá nhân & Bảo mật"
      subtitle="Xem và cập nhật thông tin tài khoản nội bộ đang đăng nhập"
    >
      {/* Identity Overview Card */}
      <div className="rounded-2xl border border-gray-100 bg-white shadow-sm p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-[#005198]/10 border border-[#005198]/20 font-headline text-xl font-black text-[#005198]">
            {currentUser.FullName?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <div>
            <h2 className="font-headline text-lg font-semibold text-gray-900">{currentUser.FullName}</h2>
            <p className="text-xs text-gray-500">
              {currentUser.Email} ·{' '}
              {currentUser.assignedCinemaName || (role === 'ADMIN' ? 'Toàn hệ thống' : 'Chưa được gán rạp')}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={role} />
          <StatusBadge status={currentUser.accountStatus} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Form 1: Profile Info */}
        <form
          onSubmit={handleProfileSubmit}
          noValidate
          className="rounded-2xl border border-gray-100 bg-white shadow-sm p-5 space-y-4"
        >
          <h3 className="font-headline text-base font-semibold text-gray-900 border-b border-gray-100 pb-2.5">
            Thông tin cá nhân
          </h3>

          <ErrorSummary
            errors={profileErrors}
            fieldLabels={{ FullName: 'Họ và tên', Email: 'Email', Phone: 'SĐT', DOB: 'Ngày sinh' }}
            submitCount={profileSubmitCount}
          />

          <FormField
            id="prof-fullname"
            label="Họ và tên"
            required
            error={profileTouched.FullName ? profileErrors.FullName : ''}
          >
            <input
              id="prof-fullname"
              type="text"
              value={profileForm.FullName}
              onChange={(e) => {
                const next = { ...profileForm, FullName: e.target.value };
                setProfileForm(next);
              }}
              onBlur={() => {
                setProfileTouched((p) => ({ ...p, FullName: true }));
              }}
              className={adminInputClasses(Boolean(profileTouched.FullName && profileErrors.FullName))}
            />
          </FormField>

          <FormField
            id="prof-email"
            label="Email liên hệ"
            required
            error={profileTouched.Email ? profileErrors.Email : ''}
          >
            <input
              id="prof-email"
              type="email"
              value={profileForm.Email}
              onChange={(e) => {
                const next = { ...profileForm, Email: e.target.value };
                setProfileForm(next);
              }}
              onBlur={() => {
                setProfileTouched((p) => ({ ...p, Email: true }));
              }}
              className={adminInputClasses(Boolean(profileTouched.Email && profileErrors.Email))}
            />
          </FormField>

          <FormField
            id="prof-phone"
            label="Số điện thoại"
            required
            error={profileTouched.Phone ? profileErrors.Phone : ''}
          >
            <input
              id="prof-phone"
              type="tel"
              value={profileForm.Phone}
              onChange={(e) => {
                const next = { ...profileForm, Phone: e.target.value };
                setProfileForm(next);
              }}
              onBlur={() => {
                setProfileTouched((p) => ({ ...p, Phone: true }));
              }}
              className={adminInputClasses(Boolean(profileTouched.Phone && profileErrors.Phone))}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField
              id="prof-dob"
              label="Ngày sinh"
              error={profileTouched.DOB ? profileErrors.DOB : ''}
            >
              <DateInput
                id="prof-dob"
                theme="light"
                value={profileForm.DOB || ''}
                onChange={(e) => setProfileForm((p) => ({ ...p, DOB: e.target.value }))}
                className={adminInputClasses(Boolean(profileTouched.DOB && profileErrors.DOB))}
              />
            </FormField>

            <FormField id="prof-gender" label="Giới tính">
              <select
                id="prof-gender"
                value={profileForm.Gender || 'Other'}
                onChange={(e) => setProfileForm((p) => ({ ...p, Gender: e.target.value }))}
                className={adminInputClasses()}
              >
                <option value="Male">Nam</option>
                <option value="Female">Nữ</option>
                <option value="Other">Khác</option>
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <FormField id="prof-role-ro" label="Vai trò (Khóa)" hint="Không thể tự thay đổi">
              <input
                id="prof-role-ro"
                disabled
                value={ROLE_LABELS[role] || role}
                className={adminInputClasses(false, true)}
              />
            </FormField>
            <FormField id="prof-cinema-ro" label="Rạp (Khóa)">
              <input
                id="prof-cinema-ro"
                disabled
                value={
                  currentUser.assignedCinemaName ||
                  (role === 'ADMIN' ? 'Toàn hệ thống' : 'Chưa được gán rạp')
                }
                className={adminInputClasses(false, true)}
              />
            </FormField>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-[#005198] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#337ABF] transition-colors cursor-pointer"
            >
              Lưu thông tin cá nhân
            </button>
          </div>
        </form>

        {/* Form 2: Change Password */}
        <form
          onSubmit={handlePwdSubmit}
          noValidate
          className="rounded-2xl border border-gray-100 bg-white shadow-sm p-5 space-y-4"
        >
          <h3 className="font-headline text-base font-semibold text-gray-900 border-b border-gray-100 pb-2.5">
            Đổi mật khẩu
          </h3>

          <ErrorSummary
            errors={pwdErrors}
            fieldLabels={{
              currentPassword: 'Mật khẩu hiện tại',
              newPassword: 'Mật khẩu mới',
              confirmPassword: 'Xác nhận mật khẩu',
            }}
            submitCount={pwdSubmitCount}
          />

          <FormField
            id="currentPassword"
            label="Mật khẩu hiện tại"
            required
            error={pwdTouched.currentPassword ? pwdErrors.currentPassword : ''}
          >
            <div className="relative">
              <input
                id="currentPassword"
                type={showPwd.current ? 'text' : 'password'}
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm((p) => ({ ...p, currentPassword: e.target.value }))}
                className={`${adminInputClasses(
                  Boolean(pwdTouched.currentPassword && pwdErrors.currentPassword)
                )} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPwd((s) => ({ ...s, current: !s.current }))}
                aria-label={showPwd.current ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {showPwd.current ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </FormField>

          <FormField
            id="newPassword"
            label="Mật khẩu mới"
            required
            hint="Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số"
            error={pwdTouched.newPassword ? pwdErrors.newPassword : ''}
          >
            <div className="relative">
              <input
                id="newPassword"
                type={showPwd.next ? 'text' : 'password'}
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm((p) => ({ ...p, newPassword: e.target.value }))}
                className={`${adminInputClasses(
                  Boolean(pwdTouched.newPassword && pwdErrors.newPassword)
                )} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPwd((s) => ({ ...s, next: !s.next }))}
                aria-label={showPwd.next ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {showPwd.next ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </FormField>

          <FormField
            id="confirmPassword"
            label="Xác nhận mật khẩu mới"
            required
            error={pwdTouched.confirmPassword ? pwdErrors.confirmPassword : ''}
          >
            <div className="relative">
              <input
                id="confirmPassword"
                type={showPwd.confirm ? 'text' : 'password'}
                value={pwdForm.confirmPassword}
                onChange={(e) => setPwdForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                className={`${adminInputClasses(
                  Boolean(pwdTouched.confirmPassword && pwdErrors.confirmPassword)
                )} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPwd((s) => ({ ...s, confirm: !s.confirm }))}
                aria-label={showPwd.confirm ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {showPwd.confirm ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </FormField>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              Cập nhật mật khẩu
            </button>
          </div>
        </form>
      </div>
    </AdminLayout>
  );
};

export default AdminProfile;
