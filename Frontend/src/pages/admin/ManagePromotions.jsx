import { useEffect, useMemo, useState } from 'react';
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
import adminApi from '../../api/adminApi';
import { getApiErrorMessage } from '../../services/adminAxiosClient';
import { useAdminAuth } from '../../context/adminAuthContextValue';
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
  const { success, error: toastError } = useToast();

  const canManage = role === 'ADMIN';
  const today = getTodayISO();

  const [promotions, setPromotions] = useState([]);
  const [loading, setLoading] = useState(true);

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
  const [deleteTarget, setDeleteTarget] = useState(null);
  const isStaff = role === 'STAFF';

  const loadPromotions = async () => {
    try {
      const res = await adminApi.getPromotions({ page: 1, pageSize: 100 });
      const items = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
      setPromotions(
        items.map((p) => {
          const endIso = p.endDate ? String(p.endDate).slice(0, 16) : '';
          const isExpired = Boolean(p.endDate && new Date(p.endDate) < new Date());
          const rawStatus = String(p.status || '').toUpperCase() === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE';
          return {
            PromotionID: p.promotionId,
            Code: p.code || '',
            PromotionName: p.promotionName || '',
            Description: p.description || '',
            DiscountType: String(p.discountType || '').toUpperCase() === 'FIXED' ? 'FIXED' : 'PERCENT',
            DiscountValue: Number(p.discountValue || 0),
            MinOrderAmount: p.minOrderAmount != null ? Number(p.minOrderAmount) : 0,
            MaxDiscountAmount: p.maxDiscountAmount != null ? Number(p.maxDiscountAmount) : null,
            StartDate: p.startDate ? String(p.startDate).slice(0, 16) : '',
            EndDate: endIso,
            UsageLimit: p.usageLimit ?? null,
            UsagePerCustomer: p.usagePerCustomer ?? null,
            Status: isExpired ? 'EXPIRED_PROMO' : rawStatus,
            usedCount: 0,
          };
        })
      );
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải danh sách khuyến mãi.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = setTimeout(() => {
      loadPromotions();
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enrichedPromotions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return promotions.filter((p) => {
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
  }, [promotions, search, statusFilter, typeFilter]);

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
        promo.DiscountType === 'FIXED'
          ? String(promo.DiscountValue ?? '')
          : promo.MaxDiscountAmount !== null && promo.MaxDiscountAmount !== undefined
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
    if (name === 'DiscountType' && value === 'FIXED') {
      next.MaxDiscountAmount = next.DiscountValue;
    } else if (name === 'DiscountValue' && next.DiscountType === 'FIXED') {
      next.MaxDiscountAmount = value;
    }
    setFormValues(next);
  };

  const handleFieldBlur = (name) => {
    setTouched((p) => ({ ...p, [name]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const allTouched = Object.keys(PROMO_FIELD_LABELS).reduce(
      (acc, k) => ({ ...acc, [k]: true }),
      {}
    );
    setTouched(allTouched);
    const errs = validatePromotionForm(formValues, promotions, editingPromo?.PromotionID || null);
    setErrors(errs);
    setSubmitCount((c) => c + 1);
    if (Object.keys(errs).length > 0) return;

    const payload = {
      code: formValues.Code.trim().toUpperCase(),
      promotionName: formValues.PromotionName.trim(),
      description: formValues.Description?.trim() || null,
      discountType: formValues.DiscountType === 'FIXED' ? 'Fixed' : 'Percent',
      discountValue: Number(formValues.DiscountValue),
      minOrderAmount: formValues.MinOrderAmount !== '' ? Number(formValues.MinOrderAmount) : null,
      maxDiscountAmount:
        formValues.DiscountType === 'FIXED'
          ? Number(formValues.DiscountValue)
          : formValues.MaxDiscountAmount !== ''
            ? Number(formValues.MaxDiscountAmount)
            : null,
      startDate: new Date(formValues.StartDate).toISOString(),
      endDate: new Date(formValues.EndDate).toISOString(),
      usageLimit: formValues.UsageLimit !== '' ? Number(formValues.UsageLimit) : null,
      usagePerCustomer:
        formValues.UsagePerCustomer !== '' ? Number(formValues.UsagePerCustomer) : null,
      status: formValues.Status === 'ACTIVE' ? 'Active' : 'Inactive',
    };

    try {
      if (editingPromo) {
        await adminApi.updatePromotion(editingPromo.PromotionID, payload);
        success('Cập nhật khuyến mãi thành công.');
      } else {
        await adminApi.createPromotion(payload);
        success('Tạo chương trình khuyến mãi thành công.');
      }
      setFormOpen(false);
      await loadPromotions();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể lưu khuyến mãi.'));
    }
  };

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    const nextStatus = toggleTarget.Status === 'ACTIVE' ? 'Inactive' : 'Active';
    try {
      await adminApi.updatePromotionStatus(toggleTarget.PromotionID, nextStatus);
      success(`Đã ${nextStatus === 'Active' ? 'kích hoạt' : 'tạm dừng'} mã "${toggleTarget.Code}".`);
      await loadPromotions();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể thay đổi trạng thái khuyến mãi.'));
    } finally {
      setToggleTarget(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await adminApi.deletePromotion(deleteTarget.PromotionID);
      success(`Đã xóa khuyến mãi "${deleteTarget.Code}".`);
      await loadPromotions();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể xóa khuyến mãi (có thể đã phát sinh đơn sử dụng).'));
    } finally {
      setDeleteTarget(null);
    }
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
          Tổng số chương trình: <strong className="text-white">{loading ? '...' : promotions.length}</strong>
        </div>

        <PermissionGate allowedRoles={['ADMIN']}>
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

      {!canManage && (
        <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200 flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-sky-300" aria-hidden="true">
            visibility
          </span>
          <span>
            Vai trò của bạn đang xem danh sách Khuyến mãi ở chế độ <strong>Chỉ đọc (Read-only)</strong>. Chỉ Quản trị viên mới có quyền thêm, sửa, xóa hoặc bật/tắt khuyến mãi.
          </span>
        </div>
      )}

      {!isStaff && (
        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tìm theo mã code, tên chương trình"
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
      )}

      <DataTable
        rowKey="PromotionID"
        data={enrichedPromotions}
        columns={[
          {
            key: 'Code',
            label: 'Mã Code',
            sortable: true,
            headerClassName: 'px-2.5 2xl:px-4',
            cellClassName: 'px-2.5 2xl:px-4',
            render: (row) => (
              <div className="flex items-center gap-1.5">
                <span className="rounded-lg border border-secondary/40 bg-amber-500/10 px-2 py-1 font-mono text-xs font-bold text-secondary whitespace-nowrap">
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
            label: 'Tên chương trình',
            headerClassName: 'px-2.5 2xl:px-4',
            cellClassName: 'px-2.5 2xl:px-4',
            render: (row) => (
              <div className="max-w-[175px] 2xl:max-w-[260px]">
                <p className="font-semibold text-white truncate" title={row.PromotionName}>
                  {row.PromotionName}
                </p>
              </div>
            ),
          },
          {
            key: 'DiscountValue',
            label: 'Mức giảm',
            align: 'right',
            headerClassName: 'px-2.5 2xl:px-4',
            cellClassName: 'px-2.5 2xl:px-4',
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
            headerClassName: 'px-2.5 2xl:px-4',
            cellClassName: 'px-2.5 2xl:px-4',
            render: (row) => {
              const renderDateTime = (raw) => {
                const formatted = formatDateTimeVN(raw);
                const [datePart, timePart] = String(formatted).split(' ');
                if (!timePart) {
                  return <span className="font-medium text-white tabular-nums">{formatted}</span>;
                }
                return (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <span className="font-medium text-white">{datePart}</span>
                    <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[11px] text-amber-300">
                      {timePart}
                    </span>
                  </span>
                );
              };

              return (
                <div className="space-y-1 text-xs whitespace-nowrap">
                  <p className="flex items-center gap-1.5">
                    <span className="w-7 font-bold text-slate-300">Từ:</span>
                    {renderDateTime(row.StartDate)}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <span className="w-7 font-bold text-slate-300">Đến:</span>
                    {renderDateTime(row.EndDate)}
                  </p>
                </div>
              );
            },
          },
          {
            key: 'usedCount',
            label: 'Lượt dùng',
            align: 'center',
            headerClassName: 'px-2 2xl:px-4',
            cellClassName: 'px-2 2xl:px-4',
            render: (row) => (
              <span className="font-headline font-semibold text-xs whitespace-nowrap">
                {row.usedCount} / {row.UsageLimit || '∞'}
              </span>
            ),
          },
          {
            key: 'Status',
            label: 'Trạng thái',
            headerClassName: 'px-2.5 2xl:px-4',
            cellClassName: 'px-2.5 2xl:px-4',
            render: (row) => <StatusBadge status={row.Status} size="xs" />,
          },
          {
            key: 'actions',
            label: 'Thao tác',
            align: 'right',
            headerClassName: 'px-2.5 2xl:px-4',
            cellClassName: 'px-2.5 2xl:px-4',
            render: (row) => (
              <PermissionGate
                allowedRoles={['ADMIN']}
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
                  {row.Status !== 'EXPIRED_PROMO' && row.Status !== 'EXPIRED' && (
                    <button
                      type="button"
                      onClick={() => setToggleTarget(row)}
                      title={row.Status === 'ACTIVE' ? 'Tạm dừng mã' : 'Kích hoạt mã'}
                      aria-label={row.Status === 'ACTIVE' ? 'Tạm dừng mã' : 'Kích hoạt mã'}
                      className={`rounded-lg border border-white/10 bg-surface-container p-1.5 hover:bg-surface-high cursor-pointer ${
                        row.Status === 'ACTIVE' ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        {row.Status === 'ACTIVE' ? 'pause_circle' : 'play_circle'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(row)}
                    title="Xóa khuyến mãi"
                    className="rounded-lg border border-red-500/25 bg-red-950/30 p-1.5 text-red-300 hover:bg-red-900/40 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      delete
                    </span>
                  </button>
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
                placeholder="VD: Giảm 30K cuối tuần"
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
                value={
                  formValues.DiscountType === 'FIXED'
                    ? formValues.DiscountValue
                    : formValues.MaxDiscountAmount
                }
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

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        variant="danger"
        title="Xác nhận xóa khuyến mãi"
        message={`Xóa vĩnh viễn mã khuyến mãi "${deleteTarget?.Code}"? Chỉ có thể xóa khi chưa có đơn đặt vé nào sử dụng mã này.`}
      />
    </AdminLayout>
  );
};

export default ManagePromotions;
