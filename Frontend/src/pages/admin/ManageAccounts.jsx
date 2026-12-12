import { useCallback, useEffect, useMemo, useState } from 'react';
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
import adminApi from '../../api/adminApi';
import { getApiErrorMessage } from '../../services/adminAxiosClient';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useToast } from '../../context/toastContextValue';
import {
  formatBookingCode,
  formatCurrencyVND,
  formatDateTimeVN,
  formatDateVN,
  formatInvoiceCode,
  maskEmail,
} from '../../utils/adminFormatters';
import { validateAccountForm } from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';
import { normalizeBookingStatus } from '../../components/admin/bookings/bookingMappers';

function normalizeAccount(a) {
  const role = String(a.role || 'CUSTOMER').toUpperCase();
  const statusUpper = String(a.status || 'Active').toUpperCase();
  return {
    UserID: a.userId,
    FullName: a.fullName || '',
    Phone: a.phone || '',
    Email: a.email || '',
    DOB: a.dob ? String(a.dob).slice(0, 10) : '',
    Gender: a.gender || 'Other',
    Role: role,
    accountStatus:
      statusUpper === 'ACTIVE'
        ? 'ACTIVE'
        : statusUpper === 'LOCKED'
          ? 'LOCKED'
          : 'INACTIVE',
    cinemaId: a.cinemaId ?? null,
    cinemaName: a.cinemaName || 'Toàn hệ thống',
    customerId: a.customerId ?? null,
    bookingsCount: a.bookingsCount ?? null,
  };
}

const ACCOUNT_FIELD_LABELS = {
  FullName: 'Họ và tên',
  Email: 'Email',
  Phone: 'Số điện thoại',
  DOB: 'Ngày sinh',
  cinemaId: 'Rạp trực thuộc',
  password: 'Mật khẩu',
};

export const ManageAccounts = () => {
  const { currentUser, role, assignedCinemaId } = useAdminAuth();
  const { success, error: toastError } = useToast();

  const isAdmin = role === 'ADMIN';
  const isManager = role === 'MANAGER';
  const isStaff = role === 'STAFF';

  const [accounts, setAccounts] = useState([]);
  const [cinemas, setCinemas] = useState([]);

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
  const [accountBookingsState, setAccountBookingsState] = useState({
    userId: null,
    items: [],
    total: 0,
    error: '',
  });
  const [confirmAction, setConfirmAction] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const safeTab = availableTabs.some((t) => t.id === activeTab) ? activeTab : 'CUSTOMER';

  const loadData = useCallback(async () => {
    try {
      const cinemasRes = await adminApi.getCinemas();
      setCinemas(
        (Array.isArray(cinemasRes) ? cinemasRes : []).map((c) => ({
          CinemaID: c.cinemaId,
          CinemaName: c.cinemaName || '',
        }))
      );

      if (isAdmin) {
        const accRes = await adminApi.getAccounts({ page: 1, pageSize: 100 });
        const items = Array.isArray(accRes?.items) ? accRes.items : [];
        setAccounts(items.map(normalizeAccount));
      } else if (isManager) {
        const [staffOutcome, custOutcome] = await Promise.allSettled([
          adminApi.getStaff({ page: 1, pageSize: 100 }),
          adminApi.getCustomers({ page: 1, pageSize: 100 }),
        ]);
        const staffItems =
          staffOutcome.status === 'fulfilled' && Array.isArray(staffOutcome.value?.items)
            ? staffOutcome.value.items
            : [];
        const custItems =
          custOutcome.status === 'fulfilled' && Array.isArray(custOutcome.value?.items)
            ? custOutcome.value.items
            : [];
        if (staffOutcome.status === 'rejected') {
          toastError(getApiErrorMessage(staffOutcome.reason, 'Không thể tải danh sách nhân viên.'));
        }
        if (custOutcome.status === 'rejected') {
          toastError(getApiErrorMessage(custOutcome.reason, 'Không thể tải danh sách khách hàng.'));
        }
        setAccounts([...staffItems, ...custItems].map(normalizeAccount));
      } else {
        setAccounts([]);
      }
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải danh sách tài khoản.'));
    }
  }, [isAdmin, isManager, toastError]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(id);
  }, [loadData]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts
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
      });
  }, [accounts, assignedCinemaId, isManager, safeTab, search, statusFilter]);

  const openCreateModal = () => {
    const targetRole = isStaff ? 'CUSTOMER' : safeTab;
    const defaultCinema =
      isManager && assignedCinemaId
        ? String(assignedCinemaId)
        : String(cinemas[0]?.CinemaID || '');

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
  };

  const handleFieldBlur = (name) => {
    setTouched((p) => ({ ...p, [name]: true }));
  };

  const handleSubmitAccount = async (e) => {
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
      accounts,
      editingAccount?.UserID || null,
      !editingAccount
    );
    setErrors(errs);
    setSubmitCount((c) => c + 1);
    if (Object.keys(errs).length > 0) return;

    const roleNormalized =
      formValues.Role === 'MANAGER'
        ? 'Manager'
        : formValues.Role === 'STAFF'
          ? 'Staff'
          : 'Customer';

    try {
      if (editingAccount) {
        const updatePayload = {
          fullName: formValues.FullName.trim(),
          phone: formValues.Phone?.trim() || null,
          dob: formValues.DOB || null,
          gender: formValues.Gender || null,
          cinemaId:
            (formValues.Role === 'MANAGER' || formValues.Role === 'STAFF') && formValues.cinemaId
              ? Number(formValues.cinemaId)
              : null,
        };
        if (isAdmin) {
          if (formValues.Role !== editingAccount.Role && editingAccount.Role !== 'ADMIN') {
            await adminApi.changeAccountRole(editingAccount.UserID, {
              role: roleNormalized,
              cinemaId: updatePayload.cinemaId,
            });
          }
          await adminApi.updateAccount(editingAccount.UserID, updatePayload);
        } else if (editingAccount.Role === 'STAFF') {
          await adminApi.updateStaff(editingAccount.UserID, updatePayload);
        } else {
          await adminApi.updateCustomer(editingAccount.UserID, updatePayload);
        }
        success('Cập nhật tài khoản thành công.');
      } else {
        const createPayload = {
          fullName: formValues.FullName.trim(),
          email: formValues.Email.trim(),
          phone: formValues.Phone?.trim() || null,
          dob: formValues.DOB || null,
          gender: formValues.Gender || null,
          password: formValues.password || null,
          role: roleNormalized,
          cinemaId:
            (formValues.Role === 'MANAGER' || formValues.Role === 'STAFF') && formValues.cinemaId
              ? Number(formValues.cinemaId)
              : null,
        };
        if (isAdmin) {
          await adminApi.createAccount(createPayload);
        } else if (formValues.Role === 'STAFF') {
          await adminApi.createStaff(createPayload);
        } else {
          await adminApi.createCustomer(createPayload);
        }
        success('Tạo tài khoản mới thành công.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể lưu thông tin tài khoản.'));
    }
  };

  const handleConfirmSecurityAction = async () => {
    if (!confirmAction) return;
    const target = confirmAction.account;
    if (confirmAction.type === 'LOCK') {
      if (target.UserID === currentUser?.UserID) {
        toastError('Không thể tự khóa tài khoản đang đăng nhập.');
        setConfirmAction(null);
        return;
      }
      const nextStatus = target.accountStatus === 'ACTIVE' ? 'Locked' : 'Active';
      try {
        await adminApi.updateAccountStatus(target.UserID, nextStatus);
        success(
          nextStatus === 'Locked'
            ? `Đã khóa tài khoản "${target.FullName}".`
            : `Đã mở khóa tài khoản "${target.FullName}".`
        );
        await loadData();
      } catch (err) {
        toastError(getApiErrorMessage(err, 'Không thể thay đổi trạng thái tài khoản.'));
      }
    } else if (confirmAction.type === 'DELETE') {
      if (target.UserID === currentUser?.UserID) {
        toastError('Không thể tự xóa tài khoản đang đăng nhập.');
        setConfirmAction(null);
        return;
      }
      try {
        if (isAdmin) {
          await adminApi.deleteAccount(target.UserID);
        } else if (target.Role === 'STAFF') {
          await adminApi.deleteStaff(target.UserID);
        } else {
          await adminApi.deleteCustomer(target.UserID);
        }
        success(`Đã xóa tài khoản "${target.FullName}" (chuyển sang Inactive).`);
        await loadData();
      } catch (err) {
        toastError(getApiErrorMessage(err, 'Không thể xóa tài khoản.'));
      }
    } else if (confirmAction.type === 'ACTIVATE') {
      try {
        await adminApi.updateAccountStatus(target.UserID, 'Active');
        success(`Đã kích hoạt lại tài khoản "${target.FullName}".`);
        await loadData();
      } catch (err) {
        toastError(getApiErrorMessage(err, 'Không thể kích hoạt tài khoản.'));
      }
    }
    setConfirmAction(null);
  };

  const canBulkDelete = (isAdmin || isManager) && safeTab !== 'ADMIN';
  const isDeletable = (acc) =>
    canBulkDelete &&
    acc.Role !== 'ADMIN' &&
    acc.UserID !== currentUser?.UserID &&
    acc.accountStatus !== 'INACTIVE';

  const deletableVisible = useMemo(
    () => filteredAccounts.filter(isDeletable),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filteredAccounts, canBulkDelete, currentUser?.UserID]
  );

  const selectedValidIds = useMemo(
    () => selectedIds.filter((id) => deletableVisible.some((a) => a.UserID === id)),
    [selectedIds, deletableVisible]
  );

  const allDeletableSelected =
    deletableVisible.length > 0 && selectedValidIds.length === deletableVisible.length;

  const handleConfirmBulkDelete = async () => {
    const targets = deletableVisible.filter((a) => selectedValidIds.includes(a.UserID));
    if (targets.length === 0) {
      setBulkDeleteConfirm(false);
      return;
    }
    setBulkDeleting(true);
    try {
      const results = await Promise.allSettled(
        targets.map((acc) => {
          if (isAdmin) return adminApi.deleteAccount(acc.UserID);
          if (acc.Role === 'STAFF') return adminApi.deleteStaff(acc.UserID);
          return adminApi.deleteCustomer(acc.UserID);
        })
      );
      const okCount = results.filter((r) => r.status === 'fulfilled').length;
      const failCount = results.length - okCount;
      if (okCount > 0) {
        success(`Đã xóa ${okCount} tài khoản (chuyển sang Inactive).`);
      }
      if (failCount > 0) {
        toastError(`${failCount} tài khoản không thể xóa.`);
      }
      setSelectedIds([]);
      setBulkDeleteConfirm(false);
      await loadData();
    } finally {
      setBulkDeleting(false);
    }
  };

  useEffect(() => {
    if (
      !detailAccount ||
      (detailAccount.Role !== 'CUSTOMER' && detailAccount.Role !== 'STAFF')
    ) {
      return undefined;
    }

    let cancelled = false;
    const targetUserId = detailAccount.UserID;

    const isCustomer = detailAccount.Role === 'CUSTOMER';
    const request = isCustomer
      ? adminApi.getCustomerInvoices(targetUserId, {
          page: 1,
          pageSize: 100,
          sortBy: 'createDate',
          sortDir: 'desc',
        })
      : adminApi.getStaffBookings(targetUserId, {
          page: 1,
          pageSize: 100,
          sortBy: 'createdDate',
          sortDir: 'desc',
        });

    request
      .then((res) => {
        if (cancelled) return;
        const rawItems = Array.isArray(res?.items) ? res.items : [];
        const mapped = isCustomer
          ? rawItems.map((inv) => ({
              RowKey: `inv-${inv.invoiceId}`,
              Code: formatInvoiceCode(inv.invoiceId),
              LinkedBookingCode: inv.bookingId ? formatBookingCode(inv.bookingId) : '',
              CreatedDate: inv.createDate,
              TotalAmount: Number(inv.totalPrice || 0),
              Status: String(inv.status || 'ISSUED').toUpperCase(),
              MovieTitle: inv.movieTitle || '—',
              CinemaName: inv.cinemaName || '—',
              RoomName: inv.roomName || '—',
              TicketCount: Number(inv.ticketCount || 0),
              CustomerName: inv.customerName || 'Khách vãng lai',
            }))
          : rawItems.map((b) => ({
              RowKey: `bk-${b.bookingId}`,
              Code: formatBookingCode(b.bookingId),
              LinkedBookingCode: '',
              CreatedDate: b.createdDate,
              TotalAmount: Number(b.totalAmount || 0),
              Status: normalizeBookingStatus(b.status),
              MovieTitle: b.movieTitle || '—',
              CinemaName: b.cinemaName || '—',
              RoomName: b.roomName || '—',
              TicketCount: Number(b.ticketCount || 0),
              CustomerName: b.customerName || 'Khách vãng lai',
            }));
        setAccountBookingsState({
          userId: targetUserId,
          items: mapped,
          total: typeof res?.totalItems === 'number' ? res.totalItems : mapped.length,
          error: '',
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setAccountBookingsState({
          userId: targetUserId,
          items: [],
          total: 0,
          error: getApiErrorMessage(err, 'Không thể tải lịch sử đặt vé.'),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [detailAccount]);

  const hasDetailBookings =
    Boolean(detailAccount) &&
    (detailAccount.Role === 'CUSTOMER' || detailAccount.Role === 'STAFF');
  const isDetailBookingsLoaded =
    hasDetailBookings && accountBookingsState.userId === detailAccount.UserID;
  const accountBookingsLoading = hasDetailBookings && !isDetailBookingsLoaded;
  const accountBookings = isDetailBookingsLoaded ? accountBookingsState.items : [];
  const accountBookingsTotal = isDetailBookingsLoaded ? accountBookingsState.total : 0;
  const accountBookingsError = isDetailBookingsLoaded ? accountBookingsState.error : '';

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
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-gray-200 bg-white p-1 shadow-sm">
          {availableTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setActiveTab(t.id);
                setSelectedIds([]);
              }}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm transition-colors cursor-pointer admin-focus-ring ${
                safeTab === t.id
                  ? 'bg-[#005198]/10 text-[#005198] font-medium'
                  : 'text-gray-500 font-medium hover:bg-gray-50 hover:text-gray-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {((isAdmin && safeTab !== 'ADMIN') || isManager) && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-[#005198] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#337ABF] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              person_add
            </span>
            <span>
              {safeTab === 'CUSTOMER'
                ? 'Thêm khách hàng'
                : safeTab === 'STAFF'
                  ? 'Thêm nhân viên'
                  : 'Thêm Quản lý rạp'}
            </span>
          </button>
        )}
      </div>

      {isStaff && (
        <div className="rounded-2xl border border-sky-200/70 bg-sky-50 px-4 py-2.5 text-xs text-[#005198] flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-[#005198]" aria-hidden="true">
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
          <option value="INACTIVE">Đã xóa (Ngừng hoạt động)</option>
        </select>
      </FilterBar>

      {canBulkDelete && selectedValidIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200/70 bg-rose-50 px-4 py-3 text-xs">
          <span className="text-rose-700">
            Đã chọn <strong className="text-rose-900">{selectedValidIds.length}</strong> tài khoản
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Bỏ chọn
            </button>
            <button
              type="button"
              onClick={() => setBulkDeleteConfirm(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 font-semibold text-white hover:bg-red-700 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                delete_sweep
              </span>
              <span>Xóa hàng loạt ({selectedValidIds.length})</span>
            </button>
          </div>
        </div>
      )}

      <DataTable
        rowKey="UserID"
        data={filteredAccounts}
        columns={[
          ...(canBulkDelete
            ? [
                {
                  key: 'select',
                  label: (
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả tài khoản có thể xóa"
                      checked={allDeletableSelected}
                      disabled={deletableVisible.length === 0}
                      onChange={() => {
                        if (allDeletableSelected) {
                          setSelectedIds([]);
                        } else {
                          setSelectedIds(deletableVisible.map((a) => a.UserID));
                        }
                      }}
                      className="size-4 rounded border-gray-300 bg-white accent-[#005198] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    />
                  ),
                  headerClassName: 'w-10 px-3',
                  cellClassName: 'w-10 px-3',
                  render: (row) => {
                    const canSelect = isDeletable(row);
                    const checked = selectedValidIds.includes(row.UserID);
                    return (
                      <input
                        type="checkbox"
                        aria-label={`Chọn ${row.FullName}`}
                        checked={checked}
                        disabled={!canSelect}
                        onChange={() => {
                          setSelectedIds((prev) =>
                            prev.includes(row.UserID)
                              ? prev.filter((id) => id !== row.UserID)
                              : [...prev, row.UserID]
                          );
                        }}
                        className="size-4 rounded border-gray-300 bg-white accent-[#005198] cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                      />
                    );
                  },
                },
              ]
            : []),
          {
            key: 'FullName',
            label: 'Họ tên & Email',
            sortable: true,
            render: (row) => (
              <div>
                <p className="font-headline font-semibold text-gray-900">{row.FullName}</p>
                <p className="text-[11px] text-gray-500">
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
                <span className="text-xs text-gray-700">
                  {row.bookingsCount != null ? `${row.bookingsCount} hóa đơn` : '—'}
                </span>
              ) : (
                <span className="text-xs text-gray-700">{row.cinemaName}</span>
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
              <div className="inline-flex items-center justify-end gap-1">
                <button
                  type="button"
                  onClick={() => setDetailAccount(row)}
                  title="Xem chi tiết"
                  className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors cursor-pointer admin-focus-ring"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    visibility
                  </span>
                </button>
                {row.Role !== 'ADMIN' && (
                  <PermissionGate allowedRoles={['ADMIN', 'MANAGER']}>
                    <button
                      type="button"
                      onClick={() => openEditModal(row)}
                      title="Chỉnh sửa thông tin"
                      className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-[#005198]/10 hover:text-[#005198] transition-colors cursor-pointer admin-focus-ring"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        edit
                      </span>
                    </button>
                    {isAdmin && row.accountStatus !== 'INACTIVE' && (
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'LOCK', account: row })}
                        title={row.accountStatus === 'ACTIVE' ? 'Khóa tài khoản (Locked)' : 'Mở khóa tài khoản (Active)'}
                        aria-label={row.accountStatus === 'ACTIVE' ? `Khóa ${row.FullName}` : `Mở khóa ${row.FullName}`}
                        className={`inline-flex size-8 items-center justify-center rounded-lg text-gray-400 transition-colors cursor-pointer admin-focus-ring ${
                          row.accountStatus === 'ACTIVE'
                            ? 'hover:bg-amber-50 hover:text-amber-600'
                            : 'hover:bg-emerald-50 hover:text-emerald-600'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          {row.accountStatus === 'ACTIVE' ? 'lock' : 'lock_open'}
                        </span>
                      </button>
                    )}
                    {isAdmin && row.accountStatus === 'INACTIVE' && (
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'ACTIVATE', account: row })}
                        title="Kích hoạt lại tài khoản (Active)"
                        aria-label={`Kích hoạt ${row.FullName}`}
                        className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-emerald-50 hover:text-emerald-600 transition-colors cursor-pointer admin-focus-ring"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          check_circle
                        </span>
                      </button>
                    )}
                    {row.accountStatus !== 'INACTIVE' && (
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'DELETE', account: row })}
                        title="Xóa tài khoản (Inactive)"
                        aria-label={`Xóa ${row.FullName}`}
                        className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer admin-focus-ring"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    )}
                  </PermissionGate>
                )}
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
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="account-crud-form"
              className="rounded-xl bg-[#005198] px-5 py-2 text-xs font-semibold text-white hover:bg-[#337ABF] cursor-pointer"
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
                placeholder="VD: Nguyễn Văn A"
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
                placeholder="VD: 0901234567"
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
              hint={editingAccount ? 'Email không thể sửa sau khi tạo tài khoản' : undefined}
              error={touched.Email ? errors.Email : ''}
              className="sm:col-span-2"
            >
              <input
                id="Email"
                type="email"
                placeholder="VD: nhanvien@vibecinema.vn"
                disabled={Boolean(editingAccount)}
                value={formValues.Email}
                onChange={(e) => handleFieldChange('Email', e.target.value)}
                onBlur={() => handleFieldBlur('Email')}
                className={adminInputClasses(Boolean(touched.Email && errors.Email), Boolean(editingAccount))}
              />
            </FormField>

            <FormField id="DOB" label="Ngày sinh" error={touched.DOB ? errors.DOB : ''}>
              <DateInput
                id="DOB"
                theme="light"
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

            {isAdmin && editingAccount && editingAccount.Role !== 'ADMIN' && (
              <FormField
                id="Role"
                label="Vai trò (Phân quyền)"
                hint="Admin không được gán vai trò Admin cho tài khoản khác"
                className="sm:col-span-2"
              >
                <select
                  id="Role"
                  value={formValues.Role}
                  onChange={(e) => handleFieldChange('Role', e.target.value)}
                  className={adminInputClasses()}
                >
                  <option value="CUSTOMER">Khách hàng (CUSTOMER)</option>
                  <option value="STAFF">Nhân viên quầy (STAFF)</option>
                  <option value="MANAGER">Quản lý rạp (MANAGER)</option>
                </select>
              </FormField>
            )}

            {(formValues.Role === 'MANAGER' || formValues.Role === 'STAFF') && (
              <FormField
                id="cinemaId"
                label="Rạp trực thuộc"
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
                  <option value="">-- Chọn rạp --</option>
                  {cinemas.map((c) => (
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

            <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4 space-y-2">
              <p>
                <span className="text-gray-500">Email:</span>{' '}
                <strong className="text-gray-900">
                  {isStaff && detailAccount.Role === 'CUSTOMER'
                    ? maskEmail(detailAccount.Email)
                    : detailAccount.Email}
                </strong>
              </p>
              <p>
                <span className="text-gray-500">SĐT:</span>{' '}
                <strong className="text-gray-900">{detailAccount.Phone}</strong>
              </p>
              {detailAccount.DOB && (
                <p>
                  <span className="text-gray-500">Ngày sinh:</span>{' '}
                  <strong className="text-gray-900">{formatDateVN(detailAccount.DOB)}</strong>
                </p>
              )}
              {detailAccount.Role !== 'CUSTOMER' && (
                <p>
                  <span className="text-gray-500">Phạm vi rạp:</span>{' '}
                  <strong className="text-gray-900">{detailAccount.cinemaName}</strong>
                </p>
              )}
            </div>

            {(detailAccount.Role === 'CUSTOMER' || detailAccount.Role === 'STAFF') && (
              <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4 space-y-2.5">
                <div>
                  <p className="font-bold uppercase tracking-wider text-gray-500 text-[11px]">
                    Lịch sử đặt vé (
                    {accountBookingsLoading
                      ? '...'
                      : detailAccount.Role === 'CUSTOMER'
                        ? `${accountBookingsTotal} hóa đơn`
                        : `${accountBookingsTotal} đơn`}
                    )
                  </p>
                  {detailAccount.Role === 'STAFF' && (
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      Các đơn đặt vé do nhân viên tạo hoặc xử lý thanh toán tại quầy (POS)
                    </p>
                  )}
                </div>

                {accountBookingsLoading ? (
                  <p className="text-gray-500 italic py-2">Đang tải lịch sử đặt vé...</p>
                ) : accountBookingsError ? (
                  <p className="text-rose-700 py-2">{accountBookingsError}</p>
                ) : accountBookings.length === 0 ? (
                  <p className="text-gray-500 italic">
                    {detailAccount.Role === 'CUSTOMER'
                      ? 'Khách hàng chưa có hóa đơn đặt vé nào.'
                      : 'Nhân viên chưa có đơn đặt vé nào được tạo hoặc xử lý.'}
                  </p>
                ) : (
                  <div className="divide-y divide-gray-200/80">
                    {accountBookings.map((b) => (
                      <div
                        key={b.RowKey}
                        className="flex items-start justify-between gap-3 py-2.5 first:pt-1 last:pb-0"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-semibold text-gray-900">
                              {b.Code}
                            </span>
                            {b.LinkedBookingCode && (
                              <span className="font-mono text-[10px] text-gray-500">
                                ({b.LinkedBookingCode})
                              </span>
                            )}
                            <span className="text-[10px] text-gray-500">
                              · {formatDateTimeVN(b.CreatedDate)}
                            </span>
                          </div>
                          <p className="font-semibold text-gray-900 truncate">
                            {b.MovieTitle}
                          </p>
                          <p className="text-[11px] text-gray-500 truncate">
                            {b.CinemaName}
                            {b.RoomName && b.RoomName !== '—' ? ` · ${b.RoomName}` : ''}
                            {b.TicketCount > 0 ? ` · ${b.TicketCount} vé` : ''}
                          </p>
                          {detailAccount.Role === 'STAFF' && (
                            <p className="text-[10px] text-gray-500 truncate">
                              Khách hàng: <span className="text-gray-700">{b.CustomerName}</span>
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <p className="font-semibold text-[#005198] tabular-nums">
                            {formatCurrencyVND(b.TotalAmount)}
                          </p>
                          <StatusBadge status={b.Status} size="xs" />
                        </div>
                      </div>
                    ))}
                  </div>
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
        variant={confirmAction?.type === 'DELETE' ? 'danger' : 'warning'}
        title={
          confirmAction?.type === 'DELETE'
            ? 'Xác nhận xóa tài khoản'
            : confirmAction?.type === 'ACTIVATE'
              ? 'Xác nhận kích hoạt tài khoản'
              : confirmAction?.account?.accountStatus === 'ACTIVE'
                ? 'Xác nhận khóa tài khoản'
                : 'Xác nhận mở khóa tài khoản'
        }
        message={
          confirmAction?.type === 'DELETE'
            ? `Bạn có chắc chắn muốn xóa tài khoản "${confirmAction.account.FullName}"? Tài khoản sẽ chuyển sang trạng thái Inactive và không thể đăng nhập lại.`
            : confirmAction?.type === 'ACTIVATE'
              ? `Kích hoạt lại tài khoản "${confirmAction.account.FullName}" (chuyển về Active)?`
              : confirmAction?.account?.accountStatus === 'ACTIVE'
                ? `Khóa tạm thời tài khoản "${confirmAction.account.FullName}" (chuyển sang Locked)?`
                : `Mở khóa tài khoản "${confirmAction?.account?.FullName}" (chuyển về Active)?`
        }
        confirmLabel={
          confirmAction?.type === 'DELETE'
            ? 'Xóa tài khoản'
            : confirmAction?.type === 'ACTIVATE'
              ? 'Kích hoạt'
              : confirmAction?.account?.accountStatus === 'ACTIVE'
                ? 'Khóa tài khoản'
                : 'Mở khóa'
        }
      />
      <ConfirmDialog
        isOpen={bulkDeleteConfirm}
        onClose={() => !bulkDeleting && setBulkDeleteConfirm(false)}
        onConfirm={handleConfirmBulkDelete}
        variant="danger"
        title="Xác nhận xóa hàng loạt tài khoản"
        message={`Bạn có chắc chắn muốn xóa ${selectedValidIds.length} tài khoản đã chọn? Các tài khoản này sẽ chuyển sang trạng thái Inactive và không thể đăng nhập lại.`}
        confirmLabel={bulkDeleting ? 'Đang xóa...' : `Xóa ${selectedValidIds.length} tài khoản`}
      />
    </AdminLayout>
  );
};

export default ManageAccounts;
