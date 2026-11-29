import { useState } from 'react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { FormField } from '../../components/admin/FormField';
import { ErrorSummary } from '../../components/admin/ErrorSummary';
import { DateInput } from '../../components/DateInput';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useAdminMock } from '../../context/adminMockContextValue';
import { useToast } from '../../context/toastContextValue';
import { ROLE_LABELS } from '../../data/adminNavConfig';
import { validateAccountForm, validatePasswordChangeForm } from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';

export const AdminProfile = () => {
  const { currentUser, role, updateOwnProfile, changeOwnPassword } = useAdminAuth();
  const { db } = useAdminMock();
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

  if (!currentUser) return null;

  const validateProfile = (vals) =>
    validateAccountForm(
      { ...vals, Role: role, cinemaId: currentUser.assignedCinemaId },
      db.accounts,
      currentUser.UserID,
      false
    );

  const handleProfileSubmit = (e) => {
    e.preventDefault();
    setProfileTouched({ FullName: true, Phone: true, Email: true, DOB: true });
    const errs = validateProfile(profileForm);
    setProfileErrors(errs);
    setProfileSubmitCount((c) => c + 1);
    if (Object.keys(errs).length > 0) return;

    const res = updateOwnProfile(profileForm);
    if (res.ok) {
      success('Đã cập nhật thông tin tài khoản cá nhân.');
    } else {
      toastError(res.message);
    }
  };

  const handlePwdSubmit = (e) => {
    e.preventDefault();
    setPwdTouched({ currentPassword: true, newPassword: true, confirmPassword: true });
    const errs = validatePasswordChangeForm(pwdForm, currentUser.PasswordHash);
    setPwdErrors(errs);
    setPwdSubmitCount((c) => c + 1);
    if (Object.keys(errs).length > 0) return;

    const res = changeOwnPassword(pwdForm.currentPassword, pwdForm.newPassword);
    if (res.ok) {
      success('Đổi mật khẩu thành công.');
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwdTouched({});
      setPwdErrors({});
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
      <div className="rounded-2xl border border-white/10 bg-surface-low p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/20 border border-primary/40 font-headline text-xl font-black text-primary-light">
            {currentUser.FullName?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <div>
            <h2 className="font-headline text-lg font-bold text-white">{currentUser.FullName}</h2>
            <p className="text-xs text-slate-400">
              {currentUser.Email} · {currentUser.assignedCinemaName || 'Toàn hệ thống'}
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
          className="rounded-2xl border border-white/10 bg-surface-low p-5 space-y-4"
        >
          <h3 className="font-headline text-base font-bold text-white border-b border-white/10 pb-2.5">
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
                if (profileTouched.FullName) setProfileErrors(validateProfile(next));
              }}
              onBlur={() => {
                setProfileTouched((p) => ({ ...p, FullName: true }));
                setProfileErrors(validateProfile(profileForm));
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
                if (profileTouched.Email) setProfileErrors(validateProfile(next));
              }}
              onBlur={() => {
                setProfileTouched((p) => ({ ...p, Email: true }));
                setProfileErrors(validateProfile(profileForm));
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
                if (profileTouched.Phone) setProfileErrors(validateProfile(next));
              }}
              onBlur={() => {
                setProfileTouched((p) => ({ ...p, Phone: true }));
                setProfileErrors(validateProfile(profileForm));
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
            <FormField id="prof-cinema-ro" label="Cụm rạp (Khóa)">
              <input
                id="prof-cinema-ro"
                disabled
                value={currentUser.assignedCinemaName || 'Toàn hệ thống'}
                className={adminInputClasses(false, true)}
              />
            </FormField>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-white shadow-glow-primary hover:bg-primary-hover cursor-pointer"
            >
              Lưu thông tin cá nhân
            </button>
          </div>
        </form>

        {/* Form 2: Change Password */}
        <form
          onSubmit={handlePwdSubmit}
          noValidate
          className="rounded-2xl border border-white/10 bg-surface-low p-5 space-y-4"
        >
          <h3 className="font-headline text-base font-bold text-white border-b border-white/10 pb-2.5">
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
            <input
              id="currentPassword"
              type="password"
              value={pwdForm.currentPassword}
              onChange={(e) => setPwdForm((p) => ({ ...p, currentPassword: e.target.value }))}
              className={adminInputClasses(
                Boolean(pwdTouched.currentPassword && pwdErrors.currentPassword)
              )}
            />
          </FormField>

          <FormField
            id="newPassword"
            label="Mật khẩu mới"
            required
            hint="Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số"
            error={pwdTouched.newPassword ? pwdErrors.newPassword : ''}
          >
            <input
              id="newPassword"
              type="password"
              value={pwdForm.newPassword}
              onChange={(e) => setPwdForm((p) => ({ ...p, newPassword: e.target.value }))}
              className={adminInputClasses(Boolean(pwdTouched.newPassword && pwdErrors.newPassword))}
            />
          </FormField>

          <FormField
            id="confirmPassword"
            label="Xác nhận mật khẩu mới"
            required
            error={pwdTouched.confirmPassword ? pwdErrors.confirmPassword : ''}
          >
            <input
              id="confirmPassword"
              type="password"
              value={pwdForm.confirmPassword}
              onChange={(e) => setPwdForm((p) => ({ ...p, confirmPassword: e.target.value }))}
              className={adminInputClasses(
                Boolean(pwdTouched.confirmPassword && pwdErrors.confirmPassword)
              )}
            />
          </FormField>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="rounded-xl border border-white/15 bg-surface-container px-5 py-2.5 text-xs font-bold text-white hover:bg-surface-high cursor-pointer"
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
