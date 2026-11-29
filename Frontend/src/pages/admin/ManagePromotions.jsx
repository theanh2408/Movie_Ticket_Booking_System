import { useMemo, useState } from 'react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { PermissionGate } from '../../components/admin/PermissionGate';
import { FilterBar } from '../../components/admin/FilterBar';
import { DataTable } from '../../components/admin/DataTable';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { FormModal } from '../../components/admin/FormModal';
import { FormField } from '../../components/admin/FormField';
import { ErrorSummary } from '../../components/admin/ErrorSummary';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import { DateTimeInput } from '../../components/DateInput';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useAdminMock } from '../../context/adminMockContextValue';
import { useToast } from '../../context/toastContextValue';
import {
  addDaysISO,
  formatCurrencyVND,
  formatDateTimeVN,
  getTodayISO,
} from '../../utils/adminFormatters';
import { validatePromotionForm } from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';

const PROMO_FIELD_LABELS = {
  Code: 'Mã khuyến mãi',
  PromotionName: 'Tên chương trình',
  DiscountValue: 'Giá trị giảm',
  MaxDiscountAmount: 'Giảm tối đa',
  MinOrderAmount: 'Đơn tối thiểu',
  StartDate: 'Bắt đầu',
  EndDate: 'Kết thúc',
  UsageLimit: 'Tổng lượt',
  UsagePerCustomer: 'Lượt/Khách',
};

export const ManagePromotions = () => {
  const { role } = useAdminAuth();
  const { db, createPromotion, updatePromotion, togglePromotionStatus } = useAdminMock();
  const { success, error: toastError } = useToast();

  const canManage = role === 'ADMIN' || role === 'MANAGER';
  const today = getTodayISO();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState(null);
  const [formValues, setFormValues] = useState({
    Code: '',
    PromotionName: '',
    Description: '',
    DiscountType: 'PERCENT',
    DiscountValue: '15',
    MinOrderAmount: '150000',
    MaxDiscountAmount: '40000',
    StartDate: `${today}T00:00`,
    EndDate: `${addDaysISO(today, 14)}T23:59`,
    UsageLimit: '100',
    UsagePerCustomer: '1',
    Status: 'ACTIVE',
  });
  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState({});
  const [submitCount, setSubmitCount] = useState(0);
  const [toggleTarget, setToggleTarget] = useState(null);

  const enrichedPromotions = useMemo(() => {
    const paidBookingIds = new Set(
      db.bookings.filter((b) => b.Status === 'PAID').map((b) => b.BookingID)
    );
    const q = search.trim().toLowerCase();

    return db.promotions
      .map((p) => {
        const usedCount = db.bookingPromotions.filter(
          (bp) => bp.PromotionID === p.PromotionID && paidBookingIds.has(bp.BookingID)
        ).length;
        return { ...p, usedCount };
      })
      .filter((p) => {
        if (statusFilter !== 'ALL' && p.Status !== statusFilter) return false;
        if (typeFilter !== 'ALL' && p.DiscountType !== typeFilter) return false;
        if (
          q &&
          !String(p.Code).toLowerCase().includes(q) &&
          !String(p.PromotionName).toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
  }, [db.bookingPromotions, db.bookings, db.promotions, search, statusFilter, typeFilter]);

  const openCreateModal = () => {
    setEditingPromo(null);
    setFormValues({
      Code: '',
      PromotionName: '',
      Description: '',
      DiscountType: 'PERCENT',
      DiscountValue: '15',
      MinOrderAmount: '150000',
      MaxDiscountAmount: '40000',
      StartDate: `${today}T00:00`,
      EndDate: `${addDaysISO(today, 14)}T23:59`,
      UsageLimit: '100',
      UsagePerCustomer: '1',
      Status: 'ACTIVE',
    });
    setTouched({});
    setErrors({});
    setSubmitCount(0);
    setFormOpen(true);
  };

  const openEditModal = (promo) => {
    setEditingPromo(promo);
    setFormValues({
      Code: promo.Code,
      PromotionName: promo.PromotionName,
      Description: promo.Description || '',
      DiscountType: promo.DiscountType,
      DiscountValue: String(promo.DiscountValue ?? ''),
      MinOrderAmount: String(promo.MinOrderAmount ?? '0'),
      MaxDiscountAmount:
        promo.MaxDiscountAmount !== null && promo.MaxDiscountAmount !== undefined
          ? String(promo.MaxDiscountAmount)
          : '',
      StartDate: String(promo.StartDate || '').slice(0, 16),
      EndDate: String(promo.EndDate || '').slice(0, 16),
      UsageLimit: promo.UsageLimit !== null && promo.UsageLimit !== undefined ? String(promo.UsageLimit) : '',
      UsagePerCustomer:
        promo.UsagePerCustomer !== null && promo.UsagePerCustomer !== undefined
          ? String(promo.UsagePerCustomer)
          : '',
      Status: promo.Status || 'ACTIVE',
    });
    setTouched({});
    setErrors({});
    setSubmitCount(0);
    setFormOpen(true);
  };

  const handleFieldChange = (name, value) => {
    const next = { ...formValues, [name]: value };
    setFormValues(next);
    if (touched[name] || submitCount > 0) {
      setErrors(validatePromotionForm(next, db.promotions, editingPromo?.PromotionID || null));
    }
  };

  const handleFieldBlur = (name) => {
    setTouched((p) => ({ ...p, [name]: true }));
    setErrors(validatePromotionForm(formValues, db.promotions, editingPromo?.PromotionID || null));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const allTouched = Object.keys(PROMO_FIELD_LABELS).reduce(
      (acc, k) => ({ ...acc, [k]: true }),
      {}
    );
    setTouched(allTouched);
    const errs = validatePromotionForm(formValues, db.promotions, editingPromo?.PromotionID || null);
    setErrors(errs);
    setSubmitCount((c) => c + 1);
    if (Object.keys(errs).length > 0) return;

    const res = editingPromo
      ? updatePromotion(editingPromo.PromotionID, formValues)
      : createPromotion(formValues);
    if (res.ok) {
      success(res.message);
      setFormOpen(false);
    } else {
      toastError(res.message);
    }
  };

  const handleConfirmToggle = () => {
    if (!toggleTarget) return;
    const res = togglePromotionStatus(toggleTarget.PromotionID);
    if (res.ok) success(res.message);
    setToggleTarget(null);
  };

  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      success(`Đã sao chép mã "${code}" để áp dụng tại quầy POS.`);
    } catch {
      success(`Mã khuyến mãi: ${code}`);
    }
  };

  return (
    <AdminLayout
      title="Quản lý & Tra cứu Khuyến mãi"
      subtitle={
        canManage
          ? 'Cấu hình mã giảm giá, hạn mức áp dụng và bật/tắt chương trình khuyến mãi'
          : 'Chế độ Chỉ đọc: Tra cứu nhanh điều kiện mã khuyến mãi để tư vấn khách hàng tại quầy'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-400">
          Tổng số chương trình: <strong className="text-white">{db.promotions.length}</strong>
        </div>

        <PermissionGate allowedRoles={['ADMIN', 'MANAGER']}>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-glow-primary hover:bg-primary-hover cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span>Tạo khuyến mãi</span>
          </button>
        </PermissionGate>
      </div>

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Tìm theo mã Code hoặc tên chương trình..."
        activeCount={(search ? 1 : 0) + (statusFilter !== 'ALL' ? 1 : 0) + (typeFilter !== 'ALL' ? 1 : 0)}
        onReset={() => {
          setSearch('');
          setStatusFilter('ALL');
          setTypeFilter('ALL');
        }}
      >
        <select
          aria-label="Lọc loại giảm giá"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className={`${adminInputClasses()} w-auto py-2 text-xs`}
        >
          <option value="ALL">Tất cả loại giảm</option>
          <option value="PERCENT">Phần trăm (%)</option>
          <option value="FIXED">Số tiền cố định (VNĐ)</option>
        </select>

        <select
          aria-label="Lọc trạng thái khuyến mãi"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`${adminInputClasses()} w-auto py-2 text-xs`}
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="INACTIVE">Tạm dừng</option>
          <option value="EXPIRED">Đã hết hạn</option>
        </select>
      </FilterBar>

      <DataTable
        rowKey="PromotionID"
        data={enrichedPromotions}
        columns={[
          {
            key: 'Code',
            label: 'Mã Code',
            sortable: true,
            render: (row) => (
              <div className="flex items-center gap-2">
                <span className="rounded-lg border border-secondary/40 bg-amber-500/10 px-2.5 py-1 font-mono text-xs font-bold text-secondary whitespace-nowrap">
                  {row.Code}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyCode(row.Code)}
                  title="Sao chép mã"
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    content_copy
                  </span>
                </button>
              </div>
            ),
          },
          {
            key: 'PromotionName',
            label: 'Chương trình & Điều kiện',
            render: (row) => (
              <div className="max-w-[260px]">
                <p className="font-semibold text-white">{row.PromotionName}</p>
                <p className="text-[11px] text-slate-400 truncate" title={row.Description}>
                  Đơn tối thiểu: {formatCurrencyVND(row.MinOrderAmount || 0)}
                  {row.MaxDiscountAmount
                    ? ` · Giảm tối đa: ${formatCurrencyVND(row.MaxDiscountAmount)}`
                    : ''}
                </p>
              </div>
            ),
          },
          {
            key: 'DiscountValue',
            label: 'Mức giảm',
            align: 'right',
            render: (row) => (
              <span className="font-headline font-bold text-emerald-300 whitespace-nowrap">
                {row.DiscountType === 'PERCENT'
                  ? `${row.DiscountValue}%`
                  : formatCurrencyVND(row.DiscountValue)}
              </span>
            ),
          },
          {
            key: 'EndDate',
            label: 'Hiệu lực',
            render: (row) => (
              <div className="text-[11px] text-slate-300 whitespace-nowrap">
                <p>Từ: {formatDateTimeVN(row.StartDate)}</p>
                <p>Đến: {formatDateTimeVN(row.EndDate)}</p>
              </div>
            ),
          },
          {
            key: 'usedCount',
            label: 'Lượt dùng',
            align: 'center',
            render: (row) => (
              <span className="font-headline font-semibold text-xs">
                {row.usedCount} / {row.UsageLimit || '∞'}
              </span>
            ),
          },
          {
            key: 'Status',
            label: 'Trạng thái',
            render: (row) => <StatusBadge status={row.Status} size="xs" />,
          },
          {
            key: 'actions',
            label: 'Thao tác',
            align: 'right',
            render: (row) => (
              <PermissionGate
                allowedRoles={['ADMIN', 'MANAGER']}
                fallback={<span className="text-[11px] text-slate-500">Chỉ đọc</span>}
              >
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(row)}
                    title="Chỉnh sửa"
                    className="rounded-lg border border-white/10 bg-surface-container p-1.5 text-sky-300 hover:bg-surface-high cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      edit
                    </span>
                  </button>
                  {row.Status !== 'EXPIRED' && (
                    <button
                      type="button"
                      onClick={() => setToggleTarget(row)}
                      title={row.Status === 'ACTIVE' ? 'Tạm dừng mã' : 'Kích hoạt mã'}
                      className="rounded-lg border border-white/10 bg-surface-container px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-surface-high cursor-pointer"
                    >
                      {row.Status === 'ACTIVE' ? 'Tạm dừng' : 'Kích hoạt'}
                    </button>
                  )}
                </div>
              </PermissionGate>
            ),
          },
        ]}
      />

      {/* Form Modal */}
      <FormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingPromo ? `Sửa Khuyến mãi: ${editingPromo.Code}` : 'Tạo Khuyến mãi Mới'}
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
              form="promo-crud-form"
              className="rounded-xl bg-primary px-5 py-2 text-xs font-bold text-white shadow-glow-primary cursor-pointer"
            >
              {editingPromo ? 'Lưu thay đổi' : 'Tạo khuyến mãi'}
            </button>
          </>
        }
      >
        <form id="promo-crud-form" onSubmit={handleSubmit} noValidate className="space-y-4">
          <ErrorSummary
            errors={errors}
            fieldLabels={PROMO_FIELD_LABELS}
            submitCount={submitCount}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField id="Code" label="Mã Code" required error={touched.Code ? errors.Code : ''}>
              <input
                id="Code"
                type="text"
                value={formValues.Code}
                onChange={(e) => handleFieldChange('Code', e.target.value.toUpperCase())}
                onBlur={() => handleFieldBlur('Code')}
                placeholder="VD: VIBE30K"
                className={`${adminInputClasses(Boolean(touched.Code && errors.Code))} uppercase font-mono`}
              />
            </FormField>

            <FormField
              id="PromotionName"
              label="Tên chương trình"
              required
              error={touched.PromotionName ? errors.PromotionName : ''}
            >
              <input
                id="PromotionName"
                type="text"
                value={formValues.PromotionName}
                onChange={(e) => handleFieldChange('PromotionName', e.target.value)}
                onBlur={() => handleFieldBlur('PromotionName')}
                className={adminInputClasses(Boolean(touched.PromotionName && errors.PromotionName))}
              />
            </FormField>

            <FormField id="DiscountType" label="Loại giảm giá" required>
              <select
                id="DiscountType"
                value={formValues.DiscountType}
                onChange={(e) => handleFieldChange('DiscountType', e.target.value)}
                className={adminInputClasses()}
              >
                <option value="PERCENT">Theo Phần trăm (%)</option>
                <option value="FIXED">Số tiền cố định (VNĐ)</option>
              </select>
            </FormField>

            <FormField
              id="DiscountValue"
              label={formValues.DiscountType === 'PERCENT' ? 'Phần trăm giảm (%)' : 'Số tiền giảm (VNĐ)'}
              required
              error={touched.DiscountValue ? errors.DiscountValue : ''}
            >
              <input
                id="DiscountValue"
                type="number"
                value={formValues.DiscountValue}
                onChange={(e) => handleFieldChange('DiscountValue', e.target.value)}
                onBlur={() => handleFieldBlur('DiscountValue')}
                className={adminInputClasses(Boolean(touched.DiscountValue && errors.DiscountValue))}
              />
            </FormField>

            <FormField
              id="MinOrderAmount"
              label="Đơn tối thiểu (VNĐ)"
              error={touched.MinOrderAmount ? errors.MinOrderAmount : ''}
            >
              <input
                id="MinOrderAmount"
                type="number"
                value={formValues.MinOrderAmount}
                onChange={(e) => handleFieldChange('MinOrderAmount', e.target.value)}
                onBlur={() => handleFieldBlur('MinOrderAmount')}
                className={adminInputClasses(Boolean(touched.MinOrderAmount && errors.MinOrderAmount))}
              />
            </FormField>

            <FormField
              id="MaxDiscountAmount"
              label="Giảm tối đa (VNĐ)"
              required={formValues.DiscountType === 'PERCENT'}
              error={touched.MaxDiscountAmount ? errors.MaxDiscountAmount : ''}
            >
              <input
                id="MaxDiscountAmount"
                type="number"
                disabled={formValues.DiscountType !== 'PERCENT'}
                value={formValues.MaxDiscountAmount}
                onChange={(e) => handleFieldChange('MaxDiscountAmount', e.target.value)}
                onBlur={() => handleFieldBlur('MaxDiscountAmount')}
                className={adminInputClasses(
                  Boolean(touched.MaxDiscountAmount && errors.MaxDiscountAmount),
                  formValues.DiscountType !== 'PERCENT'
                )}
              />
            </FormField>

            <FormField
              id="StartDate"
              label="Thời gian bắt đầu"
              required
              error={touched.StartDate ? errors.StartDate : ''}
            >
              <DateTimeInput
                id="StartDate"
                value={formValues.StartDate}
                onChange={(e) => handleFieldChange('StartDate', e.target.value)}
                onBlur={() => handleFieldBlur('StartDate')}
                className={adminInputClasses(Boolean(touched.StartDate && errors.StartDate))}
              />
            </FormField>

            <FormField
              id="EndDate"
              label="Thời gian kết thúc"
              required
              error={touched.EndDate ? errors.EndDate : ''}
            >
              <DateTimeInput
                id="EndDate"
                value={formValues.EndDate}
                onChange={(e) => handleFieldChange('EndDate', e.target.value)}
                onBlur={() => handleFieldBlur('EndDate')}
                className={adminInputClasses(Boolean(touched.EndDate && errors.EndDate))}
              />
            </FormField>

            <FormField
              id="UsageLimit"
              label="Tổng lượt dùng tối đa"
              error={touched.UsageLimit ? errors.UsageLimit : ''}
            >
              <input
                id="UsageLimit"
                type="number"
                value={formValues.UsageLimit}
                onChange={(e) => handleFieldChange('UsageLimit', e.target.value)}
                onBlur={() => handleFieldBlur('UsageLimit')}
                className={adminInputClasses(Boolean(touched.UsageLimit && errors.UsageLimit))}
              />
            </FormField>

            <FormField
              id="UsagePerCustomer"
              label="Số lượt mỗi khách"
              error={touched.UsagePerCustomer ? errors.UsagePerCustomer : ''}
            >
              <input
                id="UsagePerCustomer"
                type="number"
                value={formValues.UsagePerCustomer}
                onChange={(e) => handleFieldChange('UsagePerCustomer', e.target.value)}
                onBlur={() => handleFieldBlur('UsagePerCustomer')}
                className={adminInputClasses(
                  Boolean(touched.UsagePerCustomer && errors.UsagePerCustomer)
                )}
              />
            </FormField>

            <FormField id="Description" label="Thể lệ mô tả" className="sm:col-span-2">
              <textarea
                id="Description"
                rows={2}
                value={formValues.Description}
                onChange={(e) => handleFieldChange('Description', e.target.value)}
                className={adminInputClasses()}
              />
            </FormField>
          </div>
        </form>
      </FormModal>

      <ConfirmDialog
        isOpen={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={handleConfirmToggle}
        variant="warning"
        title={
          toggleTarget?.Status === 'ACTIVE'
            ? 'Xác nhận tạm dừng mã khuyến mãi'
            : 'Xác nhận kích hoạt mã khuyến mãi'
        }
        message={
          toggleTarget?.Status === 'ACTIVE'
            ? `Tạm dừng mã "${toggleTarget?.Code}" sẽ chặn áp dụng cho các đơn đặt vé mới (không ảnh hưởng đến các đơn đã thanh toán trước đó).`
            : `Kích hoạt lại mã "${toggleTarget?.Code}" để sử dụng tại quầy POS và Online?`
        }
      />
    </AdminLayout>
  );
};

export default ManagePromotions;
