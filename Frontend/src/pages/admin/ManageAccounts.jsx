import { useMemo, useState } from 'react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { PermissionGate } from '../../components/admin/PermissionGate';
import { FilterBar } from '../../components/admin/FilterBar';
import { DataTable } from '../../components/admin/DataTable';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { FormModal } from '../../components/admin/FormModal';
import { DetailDrawer } from '../../components/admin/DetailDrawer';
import { FormField } from '../../components/admin/FormField';
import { ErrorSummary } from '../../components/admin/ErrorSummary';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import { DateInput } from '../../components/DateInput';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useAdminMock } from '../../context/adminMockContextValue';
import { useToast } from '../../context/toastContextValue';
import {
  formatBookingCode,
  formatCurrencyVND,
  formatDateTimeVN,
  formatDateVN,
  maskEmail,
} from '../../utils/adminFormatters';
import { validateAccountForm } from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';

const ACCOUNT_FIELD_LABELS = {
  FullName: 'Họ và tên',
  Email: 'Email',
  Phone: 'Số điện thoại',
  DOB: 'Ngày sinh',
  cinemaId: 'Cụm rạp trực thuộc',
  password: 'Mật khẩu',
};

export const ManageAccounts = () => {
  const { currentUser, role, assignedCinemaId } = useAdminAuth();
  const { db, createAccount, updateAccount, toggleAccountLock, resetAccountPassword } =
    useAdminMock();
  const { success, error: toastError } = useToast();

  const isAdmin = role === 'ADMIN';
  const isManager = role === 'MANAGER';
  const isStaff = role === 'STAFF';

  const availableTabs = useMemo(() => {
    const tabs = [{ id: 'CUSTOMER', label: 'Khách hàng' }];
    if (isAdmin || isManager) {
      tabs.push({ id: 'STAFF', label: 'Nhân viên rạp' });
    }
    if (isAdmin) {
      tabs.push({ id: 'MANAGER', label: 'Quản lý rạp' });
      tabs.push({ id: 'ADMIN', label: 'Quản trị viên' });
    }
    return tabs;
  }, [isAdmin, isManager]);

  const [activeTab, setActiveTab] = useState('CUSTOMER');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [formValues, setFormValues] = useState({
    FullName: '',
    Email: '',
    Phone: '',
    DOB: '',
    Gender: 'Male',
    Role: 'CUSTOMER',
    cinemaId: '',
    password: '',
  });
  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState({});
  const [submitCount, setSubmitCount] = useState(0);

  const [detailAccount, setDetailAccount] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);

  const safeTab = availableTabs.some((t) => t.id === activeTab) ? activeTab : 'CUSTOMER';

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.accounts
      .filter((a) => a.Role === safeTab)
      .filter((a) => {
        if (isManager && safeTab === 'STAFF' && assignedCinemaId) {
          return Number(a.cinemaId) === Number(assignedCinemaId);
        }
        return true;
      })
      .filter((a) => {
        if (statusFilter !== 'ALL' && a.accountStatus !== statusFilter) return false;
        if (!q) return true;
        return (
          String(a.FullName).toLowerCase().includes(q) ||
          String(a.Phone).toLowerCase().includes(q) ||
          String(a.Email).toLowerCase().includes(q)
        );
      })
      .map((a) => {
        const managerRec = db.managers.find((m) => m.UserID === a.UserID);
        const effCinemaId = managerRec?.CinemaID ?? a.cinemaId ?? null;
        const cinema = effCinemaId
          ? db.cinemas.find((c) => c.CinemaID === effCinemaId)
          : null;
        const custRec = db.customers.find((c) => c.UserID === a.UserID);
        const bookingsCount = custRec
          ? db.bookings.filter((b) => b.CustomerID === custRec.CustomerID).length
          : 0;
        return {
          ...a,
          cinemaId: effCinemaId,
          cinemaName: cinema?.CinemaName || 'Toàn hệ thống',
          customerId: custRec?.CustomerID || null,
          bookingsCount,
        };
      });
  }, [
    assignedCinemaId,
    db.accounts,
    db.bookings,
    db.cinemas,
    db.customers,
    db.managers,
    isManager,
    safeTab,
    search,
    statusFilter,
  ]);

  const openCreateModal = () => {
    const targetRole = isStaff ? 'CUSTOMER' : safeTab;
    const defaultCinema =
      isManager && assignedCinemaId
        ? String(assignedCinemaId)
        : String(db.cinemas[0]?.CinemaID || '');

    setEditingAccount(null);
    setFormValues({
      FullName: '',
      Email: '',
      Phone: '',
      DOB: '',
      Gender: 'Male',
      Role: targetRole,
      cinemaId: targetRole === 'MANAGER' || targetRole === 'STAFF' ? defaultCinema : '',
      password: '',
    });
    setTouched({});
    setErrors({});
    setSubmitCount(0);
    setFormOpen(true);
  };

  const openEditModal = (acc) => {
    setEditingAccount(acc);
    setFormValues({
      FullName: acc.FullName || '',
      Email: acc.Email || '',
      Phone: acc.Phone || '',
      DOB: acc.DOB || '',
      Gender: acc.Gender || 'Other',
      Role: acc.Role,
      cinemaId: acc.cinemaId ? String(acc.cinemaId) : '',
      password: '',
    });
    setTouched({});
    setErrors({});
    setSubmitCount(0);
    setFormOpen(true);
  };

  const handleFieldChange = (name, val) => {
    const next = { ...formValues, [name]: val };
    setFormValues(next);
    if (touched[name] || submitCount > 0) {
      setErrors(
        validateAccountForm(next, db.accounts, editingAccount?.UserID || null, !editingAccount)
      );
    }
  };

  const handleFieldBlur = (name) => {
    setTouched((p) => ({ ...p, [name]: true }));
    setErrors(
      validateAccountForm(
        formValues,
        db.accounts,
        editingAccount?.UserID || null,
        !editingAccount
      )
    );
  };

  const handleSubmitAccount = (e) => {
    e.preventDefault();
    setTouched({
      FullName: true,
      Email: true,
      Phone: true,
      DOB: true,
      cinemaId: true,
      password: true,
    });
    const errs = validateAccountForm(
      formValues,
      db.accounts,
      editingAccount?.UserID || null,
      !editingAccount
    );
    setErrors(errs);
    setSubmitCount((c) => c + 1);
    if (Object.keys(errs).length > 0) return;

    const res = editingAccount
      ? updateAccount(editingAccount.UserID, formValues)
      : createAccount(formValues);
    if (res.ok) {
      success(res.message);
      setFormOpen(false);
    } else {
      toastError(res.message);
    }
  };

  const handleConfirmSecurityAction = () => {
    if (!confirmAction) return;
    if (confirmAction.type === 'LOCK') {
      const res = toggleAccountLock(confirmAction.account.UserID, currentUser?.UserID);
      if (res.ok) success(res.message);
      else toastError(res.message);
    } else if (confirmAction.type === 'RESET_PWD') {
      const res = resetAccountPassword(confirmAction.account.UserID);
      if (res.ok) success(res.message);
      else toastError(res.message);
    }
    setConfirmAction(null);
  };

  const customerBookings = useMemo(() => {
    if (!detailAccount?.customerId) return [];
    return db.bookings.filter((b) => b.CustomerID === detailAccount.customerId);
  }, [db.bookings, detailAccount]);

  return (
    <AdminLayout
      title="Quản lý Tài khoản & Nhân sự"
      subtitle={
        isAdmin
          ? 'Quản trị toàn bộ tài khoản Khách hàng, Nhân viên, Quản lý rạp và Admin'
          : isManager
            ? 'Quản lý nhân viên tại rạp phụ trách và thông tin khách hàng'
            : 'Tra cứu thông tin khách hàng tại quầy (Thông tin nhạy cảm được che bảo mật)'
      }
    >
      {/* Tabs & Add Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/10 bg-surface-low p-1">
          {availableTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                safeTab === t.id
                  ? 'bg-primary text-white shadow-glow-primary'
                  : 'text-slate-300 hover:bg-surface-container'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {(isAdmin || isManager || (isStaff && safeTab === 'CUSTOMER')) && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-glow-primary hover:bg-primary-hover cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              person_add
            </span>
            <span>
              {safeTab === 'CUSTOMER'
                ? 'Thêm khách hàng'
                : safeTab === 'STAFF'
                  ? 'Thêm nhân viên'
                  : safeTab === 'MANAGER'
                    ? 'Thêm Quản lý rạp'
                    : 'Thêm Admin'}
            </span>
          </button>
        )}
      </div>

      {isStaff && (
        <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200 flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-sky-300" aria-hidden="true">
            shield
          </span>
          <span>
            Nhân viên quầy chỉ được tra cứu thông tin Khách hàng trong giới hạn (Email được che bảo mật, không có quyền khóa/sửa quyền tài khoản).
          </span>
        </div>
      )}

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Tìm họ tên, SĐT hoặc email..."
        activeCount={(search ? 1 : 0) + (statusFilter !== 'ALL' ? 1 : 0)}
        onReset={() => {
          setSearch('');
          setStatusFilter('ALL');
        }}
      >
        <select
          aria-label="Lọc theo trạng thái tài khoản"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`${adminInputClasses()} w-auto py-2 text-xs`}
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="LOCKED">Đã khóa</option>
        </select>
      </FilterBar>

      <DataTable
        rowKey="UserID"
        data={filteredAccounts}
        columns={[
          {
            key: 'FullName',
            label: 'Họ tên & Email',
            sortable: true,
            render: (row) => (
              <div>
                <p className="font-headline font-bold text-white">{row.FullName}</p>
                <p className="text-[11px] text-slate-400">
                  {isStaff && row.Role === 'CUSTOMER' ? maskEmail(row.Email) : row.Email}
                </p>
              </div>
            ),
          },
          { key: 'Phone', label: 'Số điện thoại' },
          {
            key: 'Role',
            label: safeTab === 'CUSTOMER' ? 'Lịch sử vé' : 'Phạm vi Rạp',
            render: (row) =>
              safeTab === 'CUSTOMER' ? (
                <span className="text-xs text-slate-300">{row.bookingsCount} đơn đặt vé</span>
              ) : (
                <span className="text-xs text-slate-300">{row.cinemaName}</span>
              ),
          },
          {
            key: 'accountStatus',
            label: 'Trạng thái',
            render: (row) => <StatusBadge status={row.accountStatus} size="xs" />,
          },
          {
            key: 'actions',
            label: 'Thao tác',
            align: 'right',
            render: (row) => (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDetailAccount(row)}
                  title="Xem chi tiết"
                  className="rounded-lg border border-white/10 bg-surface-container p-1.5 text-slate-200 hover:bg-surface-high cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    visibility
                  </span>
                </button>
                <PermissionGate allowedRoles={['ADMIN', 'MANAGER']}>
                  <button
                    type="button"
                    onClick={() => openEditModal(row)}
                    title="Chỉnh sửa thông tin"
                    className="rounded-lg border border-white/10 bg-surface-container p-1.5 text-sky-300 hover:bg-surface-high cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      edit
                    </span>
                  </button>
                  {row.Role !== 'CUSTOMER' && (
                    <button
                      type="button"
                      onClick={() => setConfirmAction({ type: 'RESET_PWD', account: row })}
                      title="Cấp lại mật khẩu mặc định"
                      className="rounded-lg border border-white/10 bg-surface-container p-1.5 text-secondary hover:bg-surface-high cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        key
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmAction({ type: 'LOCK', account: row })}
                    title={row.accountStatus === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa'}
                    className={`rounded-lg border p-1.5 cursor-pointer ${
                      row.accountStatus === 'ACTIVE'
                        ? 'border-red-500/30 bg-red-950/30 text-red-300 hover:bg-red-900/40'
                        : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      {row.accountStatus === 'ACTIVE' ? 'lock' : 'lock_open'}
                    </span>
                  </button>
                </PermissionGate>
              </div>
            ),
          },
        ]}
      />

      {/* Account Form Modal */}
      <FormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingAccount ? `Cập nhật: ${editingAccount.FullName}` : 'Tạo Tài khoản Mới'}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-white/15 bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="account-crud-form"
              className="rounded-xl bg-primary px-5 py-2 text-xs font-bold text-white shadow-glow-primary cursor-pointer"
            >
              {editingAccount ? 'Lưu cập nhật' : 'Tạo tài khoản'}
            </button>
          </>
        }
      >
        <form id="account-crud-form" onSubmit={handleSubmitAccount} noValidate className="space-y-4">
          <ErrorSummary
            errors={errors}
            fieldLabels={ACCOUNT_FIELD_LABELS}
            submitCount={submitCount}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              id="FullName"
              label="Họ và tên"
              required
              error={touched.FullName ? errors.FullName : ''}
            >
              <input
                id="FullName"
                type="text"
                value={formValues.FullName}
                onChange={(e) => handleFieldChange('FullName', e.target.value)}
                onBlur={() => handleFieldBlur('FullName')}
                className={adminInputClasses(Boolean(touched.FullName && errors.FullName))}
              />
            </FormField>

            <FormField
              id="Phone"
              label="Số điện thoại"
              required
              error={touched.Phone ? errors.Phone : ''}
            >
              <input
                id="Phone"
                type="tel"
                value={formValues.Phone}
                onChange={(e) => handleFieldChange('Phone', e.target.value)}
                onBlur={() => handleFieldBlur('Phone')}
                className={adminInputClasses(Boolean(touched.Phone && errors.Phone))}
              />
            </FormField>

            <FormField
              id="Email"
              label="Email"
              required
              error={touched.Email ? errors.Email : ''}
              className="sm:col-span-2"
            >
              <input
                id="Email"
                type="email"
                value={formValues.Email}
                onChange={(e) => handleFieldChange('Email', e.target.value)}
                onBlur={() => handleFieldBlur('Email')}
                className={adminInputClasses(Boolean(touched.Email && errors.Email))}
              />
            </FormField>

            <FormField id="DOB" label="Ngày sinh" error={touched.DOB ? errors.DOB : ''}>
              <DateInput
                id="DOB"
                value={formValues.DOB}
                onChange={(e) => handleFieldChange('DOB', e.target.value)}
                onBlur={() => handleFieldBlur('DOB')}
                className={adminInputClasses(Boolean(touched.DOB && errors.DOB))}
              />
            </FormField>

            <FormField id="Gender" label="Giới tính">
              <select
                id="Gender"
                value={formValues.Gender}
                onChange={(e) => handleFieldChange('Gender', e.target.value)}
                className={adminInputClasses()}
              >
                <option value="Male">Nam</option>
                <option value="Female">Nữ</option>
                <option value="Other">Khác</option>
              </select>
            </FormField>

            {(formValues.Role === 'MANAGER' || formValues.Role === 'STAFF') && (
              <FormField
                id="cinemaId"
                label="Cụm rạp trực thuộc"
                required
                error={touched.cinemaId ? errors.cinemaId : ''}
                className="sm:col-span-2"
              >
                <select
                  id="cinemaId"
                  disabled={!isAdmin}
                  value={formValues.cinemaId}
                  onChange={(e) => handleFieldChange('cinemaId', e.target.value)}
                  className={adminInputClasses(Boolean(touched.cinemaId && errors.cinemaId), !isAdmin)}
                >
                  <option value="">-- Chọn cụm rạp --</option>
                  {db.cinemas.map((c) => (
                    <option key={c.CinemaID} value={String(c.CinemaID)}>
                      {c.CinemaName}
                    </option>
                  ))}
                </select>
              </FormField>
            )}

            <FormField
              id="password"
              label={editingAccount ? 'Mật khẩu mới (Để trống nếu giữ nguyên)' : 'Mật khẩu khởi tạo'}
              required={!editingAccount}
              error={touched.password ? errors.password : ''}
              className="sm:col-span-2"
            >
              <input
                id="password"
                type="password"
                value={formValues.password}
                onChange={(e) => handleFieldChange('password', e.target.value)}
                onBlur={() => handleFieldBlur('password')}
                placeholder="Tối thiểu 8 ký tự..."
                className={adminInputClasses(Boolean(touched.password && errors.password))}
              />
            </FormField>
          </div>
        </form>
      </FormModal>

      {/* Account Detail Drawer */}
      <DetailDrawer
        isOpen={Boolean(detailAccount)}
        onClose={() => setDetailAccount(null)}
        title={detailAccount?.FullName || ''}
        subtitle={detailAccount ? `UserID #${detailAccount.UserID}` : ''}
      >
        {detailAccount && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={detailAccount.Role} />
              <StatusBadge status={detailAccount.accountStatus} />
            </div>

            <div className="rounded-2xl border border-white/10 bg-surface p-4 space-y-2">
              <p>
                <span className="text-slate-400">Email:</span>{' '}
                <strong className="text-white">
                  {isStaff && detailAccount.Role === 'CUSTOMER'
                    ? maskEmail(detailAccount.Email)
                    : detailAccount.Email}
                </strong>
              </p>
              <p>
                <span className="text-slate-400">SĐT:</span>{' '}
                <strong className="text-white">{detailAccount.Phone}</strong>
              </p>
              {detailAccount.DOB && (
                <p>
                  <span className="text-slate-400">Ngày sinh:</span>{' '}
                  <strong className="text-white">{formatDateVN(detailAccount.DOB)}</strong>
                </p>
              )}
              {detailAccount.Role !== 'CUSTOMER' && (
                <p>
                  <span className="text-slate-400">Phạm vi rạp:</span>{' '}
                  <strong className="text-white">{detailAccount.cinemaName}</strong>
                </p>
              )}
            </div>

            {detailAccount.Role === 'CUSTOMER' && (
              <div className="rounded-2xl border border-white/10 bg-surface p-4 space-y-2.5">
                <p className="font-bold uppercase tracking-wider text-slate-400 text-[11px]">
                  Lịch sử đặt vé ({customerBookings.length} đơn)
                </p>
                {customerBookings.length === 0 ? (
                  <p className="text-slate-500 italic">Khách hàng chưa có đơn đặt vé nào.</p>
                ) : (
                  customerBookings.map((b) => (
                    <div
                      key={b.BookingID}
                      className="flex items-center justify-between border-b border-white/5 py-2 last:border-none"
                    >
                      <div>
                        <p className="font-mono font-bold text-white">
                          {formatBookingCode(b.BookingID)}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {formatDateTimeVN(b.CreatedDate)}
                        </p>
                      </div>
                      <div className="text-right space-y-1">
                        <p className="font-semibold text-secondary">
                          {formatCurrencyVND(b.TotalAmount)}
                        </p>
                        <StatusBadge status={b.Status} size="xs" />
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </DetailDrawer>

      <ConfirmDialog
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmSecurityAction}
        variant={confirmAction?.type === 'LOCK' ? 'danger' : 'warning'}
        title={
          confirmAction?.type === 'LOCK'
            ? confirmAction.account.accountStatus === 'ACTIVE'
              ? 'Xác nhận khóa tài khoản'
              : 'Xác nhận mở khóa tài khoản'
            : 'Cấp lại mật khẩu mặc định'
        }
        message={
          confirmAction?.type === 'LOCK'
            ? `Thay đổi trạng thái hoạt động của tài khoản "${confirmAction.account.FullName}"?`
            : `Cấp lại mật khẩu mặc định "Vibe1234!" cho tài khoản "${confirmAction?.account?.FullName}"?`
        }
      />
    </AdminLayout>
  );
};

export default ManageAccounts;
