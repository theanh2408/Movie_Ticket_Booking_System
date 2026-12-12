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
import { PromotionForm } from '../../components/admin/PromotionForm';
import { PromotionDetailPanel } from '../../components/admin/PromotionDetailPanel';
import { DateTimeInput } from '../../components/DateInput';
import adminApi from '../../api/adminApi';
import { getApiErrorMessage } from '../../services/adminAxiosClient';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useToast } from '../../context/toastContextValue';
import {
  addDaysISO,
  formatCurrencyVND,
  formatDateTimeVN,
  formatDateVN,
  getTodayISO,
} from '../../utils/adminFormatters';
import {
  validatePromotionRuleForm,
  validateVoucherForm,
} from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';

const VOUCHER_FIELD_LABELS = {
  Code: 'Mã voucher',
  PromotionId: 'Chương trình khuyến mãi',
  MaxUses: 'Số lượt sử dụng tối đa',
  MaxUsesPerCustomer: 'Giới hạn lượt/khách',
  ExpiresAt: 'Thời hạn sử dụng',
};

const DAY_OF_WEEK_OPTIONS = [
  { value: '', label: 'Tất cả các ngày' },
  { value: '1', label: 'Thứ 2' },
  { value: '2', label: 'Thứ 3' },
  { value: '3', label: 'Thứ 4' },
  { value: '4', label: 'Thứ 5' },
  { value: '5', label: 'Thứ 6' },
  { value: '6', label: 'Thứ 7' },
  { value: '7', label: 'Chủ nhật' },
];

function formatDayOfWeek(dow) {
  const found = DAY_OF_WEEK_OPTIONS.find((d) => d.value === String(dow ?? ''));
  return found ? found.label : '';
}

function formatRuleSummary(rule) {
  const parts = [];
  if (rule.discountType === 'PERCENT') {
    parts.push(`Giảm ${rule.discountValue}%`);
    if (rule.maxDiscount) parts.push(`tối đa ${formatCurrencyVND(rule.maxDiscount)}`);
  } else if (rule.discountType === 'FIXED_PRICE') {
    parts.push(`Đồng giá ${formatCurrencyVND(rule.discountValue)}/vé`);
  } else {
    parts.push(`Giảm ${formatCurrencyVND(rule.discountValue)}`);
  }

  if (rule.minTickets) parts.push(`≥ ${rule.minTickets} vé`);
  if (rule.minOrderAmount) parts.push(`đơn ≥ ${formatCurrencyVND(rule.minOrderAmount)}`);
  if (rule.dayOfWeek) parts.push(formatDayOfWeek(rule.dayOfWeek));
  if (rule.startTime && rule.endTime) {
    parts.push(`${String(rule.startTime).slice(0, 5)}–${String(rule.endTime).slice(0, 5)}`);
  }
  return parts.join(' · ');
}

function toLocalDateTimeInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const ManagePromotions = () => {
  const { role } = useAdminAuth();
  const { success, error: toastError } = useToast();

  const canManage = role === 'ADMIN';
  const today = getTodayISO();

  const [activeTab, setActiveTab] = useState('PROMOTIONS'); // 'PROMOTIONS' | 'VOUCHERS'
  const [promotions, setPromotions] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [promoSearch, setPromoSearch] = useState('');
  const [promoStatusFilter, setPromoStatusFilter] = useState('ALL');
  const [promoScheduleFilter, setPromoScheduleFilter] = useState('ALL');
  const [promoDiscountTypeFilter, setPromoDiscountTypeFilter] = useState('ALL');
  const [promoStackableFilter, setPromoStackableFilter] = useState('ALL');
  const [promoVoucherFilter, setPromoVoucherFilter] = useState('ALL');
  const [voucherSearch, setVoucherSearch] = useState('');
  const [voucherStatusFilter, setVoucherStatusFilter] = useState('ALL');
  const [voucherPromoFilter, setVoucherPromoFilter] = useState('ALL');

  // Promotion Form Modal
  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState(null);
  const [promoSaving, setPromoSaving] = useState(false);

  // Master-Detail Selection & Inline Rules State
  const [selectedPromoId, setSelectedPromoId] = useState(null);
  const [ruleFormOpen, setRuleFormOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [ruleForm, setRuleForm] = useState({
    DiscountType: 'PERCENT',
    DiscountValue: '15',
    MaxDiscount: '50000',
    MinTickets: '',
    MinOrderAmount: '',
    DayOfWeek: '',
    StartTime: '',
    EndTime: '',
  });
  const [ruleTouched, setRuleTouched] = useState({});
  const [ruleErrors, setRuleErrors] = useState({});
  const [ruleSubmitCount, setRuleSubmitCount] = useState(0);

  // Voucher Form Modal
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState(null);
  const [voucherForm, setVoucherForm] = useState({
    Code: '',
    PromotionId: '',
    MaxUses: '100',
    MaxUsesPerCustomer: '',
    ExpiresAt: `${addDaysISO(today, 30)}T23:59`,
    IsActive: true,
  });
  const [voucherTouched, setVoucherTouched] = useState({});
  const [voucherErrors, setVoucherErrors] = useState({});
  const [voucherSubmitCount, setVoucherSubmitCount] = useState(0);

  // Usage History Modal
  const [usageModalVoucher, setUsageModalVoucher] = useState(null);
  const [usages, setUsages] = useState([]);
  const [usagesLoading, setUsagesLoading] = useState(false);

  // Confirm Dialogs
  const [togglePromoTarget, setTogglePromoTarget] = useState(null);
  const [deletePromoTarget, setDeletePromoTarget] = useState(null);
  const [deleteRuleTarget, setDeleteRuleTarget] = useState(null);
  const [toggleVoucherTarget, setToggleVoucherTarget] = useState(null);
  const [deleteVoucherTarget, setDeleteVoucherTarget] = useState(null);

  const loadData = async () => {
    try {
      const [promoRes, voucherRes] = await Promise.all([
        adminApi.getPromotions({ page: 1, pageSize: 100 }),
        adminApi.getVouchers({ page: 1, pageSize: 100 }),
      ]);

      const promoItems = Array.isArray(promoRes?.items) ? promoRes.items : Array.isArray(promoRes) ? promoRes : [];
      setPromotions(
        promoItems.map((p) => {
          const endStr = p.endDate ? String(p.endDate).slice(0, 10) : '';
          const isExpired = Boolean(endStr && endStr < today);
          return {
            PromotionID: p.promotionId,
            Name: p.name || '',
            Description: p.description || '',
            BannerUrl: p.bannerUrl || '',
            StartDate: p.startDate ? String(p.startDate).slice(0, 10) : '',
            EndDate: endStr,
            IsActive: Boolean(p.isActive),
            IsStackable: Boolean(p.isStackable),
            Status: isExpired ? 'EXPIRED_PROMO' : p.isActive ? 'ACTIVE' : 'INACTIVE',
            Rules: Array.isArray(p.rules) ? p.rules : [],
            Vouchers: Array.isArray(p.vouchers) ? p.vouchers : [],
            VoucherCount: Number(p.voucherCount ?? p.vouchers?.length ?? 0),
            TotalUsedCount: Number(p.totalUsedCount ?? 0),
          };
        })
      );

      const voucherItems = Array.isArray(voucherRes?.items) ? voucherRes.items : Array.isArray(voucherRes) ? voucherRes : [];
      const nowMs = Date.now();
      setVouchers(
        voucherItems.map((v) => {
          const expMs = v.expiresAt ? new Date(v.expiresAt).getTime() : 0;
          const isExpired = Boolean(expMs && expMs < nowMs);
          const isDepleted = Number(v.usedCount || 0) >= Number(v.maxUses || 0);
          return {
            VoucherID: v.voucherId,
            Code: v.code || '',
            PromotionID: v.promotionId,
            PromotionName: v.promotionName || '',
            PromotionIsActive: Boolean(v.promotionIsActive),
            MaxUses: Number(v.maxUses || 0),
            MaxUsesPerCustomer: v.maxUsesPerCustomer != null ? Number(v.maxUsesPerCustomer) : null,
            UsedCount: Number(v.usedCount || 0),
            ExpiresAt: v.expiresAt || '',
            IsActive: Boolean(v.isActive),
            Status: isExpired || isDepleted ? 'EXPIRED_PROMO' : v.isActive ? 'ACTIVE' : 'INACTIVE',
            Rules: Array.isArray(v.rules) ? v.rules : [],
          };
        })
      );
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải dữ liệu khuyến mãi và voucher.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredPromotions = useMemo(() => {
    const q = promoSearch.trim().toLowerCase();
    return promotions.filter((p) => {
      if (promoStatusFilter !== 'ALL' && p.Status !== promoStatusFilter) return false;

      if (promoScheduleFilter === 'UPCOMING' && !(p.StartDate && p.StartDate > today)) return false;
      if (
        promoScheduleFilter === 'ONGOING' &&
        ((p.StartDate && p.StartDate > today) || (p.EndDate && p.EndDate < today))
      ) {
        return false;
      }
      if (promoScheduleFilter === 'ENDED' && !(p.EndDate && p.EndDate < today)) return false;

      if (
        promoDiscountTypeFilter !== 'ALL' &&
        !p.Rules.some((r) => String(r.discountType || '').toUpperCase() === promoDiscountTypeFilter)
      ) {
        return false;
      }

      if (promoStackableFilter === 'STACKABLE' && !p.IsStackable) return false;
      if (promoStackableFilter === 'NON_STACKABLE' && p.IsStackable) return false;

      if (promoVoucherFilter === 'HAS_VOUCHER' && p.VoucherCount <= 0) return false;
      if (promoVoucherFilter === 'NO_VOUCHER' && p.VoucherCount > 0) return false;

      if (q && !p.Name.toLowerCase().includes(q) && !p.Vouchers.some((v) => String(v.code || '').toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [
    promotions,
    promoSearch,
    promoStatusFilter,
    promoScheduleFilter,
    promoDiscountTypeFilter,
    promoStackableFilter,
    promoVoucherFilter,
    today,
  ]);

  const activeSelectedPromoId = useMemo(
    () =>
      selectedPromoId != null &&
      filteredPromotions.some((p) => p.PromotionID === selectedPromoId)
        ? selectedPromoId
        : null,
    [filteredPromotions, selectedPromoId]
  );

  const selectedPromotion = useMemo(
    () => filteredPromotions.find((p) => p.PromotionID === activeSelectedPromoId) || null,
    [filteredPromotions, activeSelectedPromoId]
  );

  const filteredVouchers = useMemo(() => {
    const q = voucherSearch.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (voucherStatusFilter !== 'ALL' && v.Status !== voucherStatusFilter) return false;
      if (voucherPromoFilter !== 'ALL' && String(v.PromotionID) !== voucherPromoFilter) return false;
      if (q && !v.Code.toLowerCase().includes(q) && !v.PromotionName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [vouchers, voucherSearch, voucherStatusFilter, voucherPromoFilter]);

  // ==================== PROMOTION HANDLERS ====================

  const openCreatePromoModal = () => {
    setEditingPromo(null);
    setPromoModalOpen(true);
  };

  const openEditPromoModal = (promo) => {
    setEditingPromo(promo);
    setPromoModalOpen(true);
  };

  const handlePromoSubmit = async (payload) => {
    setPromoSaving(true);
    try {
      if (editingPromo) {
        await adminApi.updatePromotion(editingPromo.PromotionID, payload);
        success('Cập nhật chương trình khuyến mãi thành công.');
      } else {
        await adminApi.createPromotion(payload);
        success('Tạo chương trình khuyến mãi thành công.');
      }
      setPromoModalOpen(false);
      await loadData();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể lưu chương trình khuyến mãi.'));
    } finally {
      setPromoSaving(false);
    }
  };

  const handleConfirmTogglePromo = async () => {
    if (!togglePromoTarget) return;
    const nextActive = !togglePromoTarget.IsActive;
    try {
      await adminApi.updatePromotionStatus(togglePromoTarget.PromotionID, nextActive);
      success(`Đã ${nextActive ? 'kích hoạt' : 'tạm dừng'} chương trình "${togglePromoTarget.Name}".`);
      await loadData();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể thay đổi trạng thái chương trình.'));
    } finally {
      setTogglePromoTarget(null);
    }
  };

  const handleConfirmDeletePromo = async () => {
    if (!deletePromoTarget) return;
    try {
      await adminApi.deletePromotion(deletePromoTarget.PromotionID);
      success(`Đã xóa chương trình "${deletePromoTarget.Name}".`);
      await loadData();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể xóa chương trình khuyến mãi.'));
    } finally {
      setDeletePromoTarget(null);
    }
  };

  // ==================== RULE HANDLERS ====================

  const resetRuleForm = () => {
    setEditingRule(null);
    setRuleForm({
      DiscountType: 'PERCENT',
      DiscountValue: '15',
      MaxDiscount: '50000',
      MinTickets: '',
      MinOrderAmount: '',
      DayOfWeek: '',
      StartTime: '',
      EndTime: '',
    });
    setRuleTouched({});
    setRuleErrors({});
    setRuleSubmitCount(0);
  };

  const handleSelectPromo = (promo) => {
    setSelectedPromoId(promo.PromotionID);
    resetRuleForm();
    setRuleFormOpen(false);
  };

  const openAddRuleForm = () => {
    resetRuleForm();
    setRuleFormOpen(true);
  };

  const cancelRuleForm = () => {
    resetRuleForm();
    setRuleFormOpen(false);
  };

  const startEditRule = (rule) => {
    setEditingRule(rule);
    setRuleForm({
      DiscountType: rule.discountType || 'PERCENT',
      DiscountValue: String(rule.discountValue ?? ''),
      MaxDiscount: rule.maxDiscount != null ? String(rule.maxDiscount) : '',
      MinTickets: rule.minTickets != null ? String(rule.minTickets) : '',
      MinOrderAmount: rule.minOrderAmount != null ? String(rule.minOrderAmount) : '',
      DayOfWeek: rule.dayOfWeek != null ? String(rule.dayOfWeek) : '',
      StartTime: rule.startTime ? String(rule.startTime).slice(0, 5) : '',
      EndTime: rule.endTime ? String(rule.endTime).slice(0, 5) : '',
    });
    setRuleTouched({});
    setRuleErrors({});
    setRuleSubmitCount(0);
    setRuleFormOpen(true);
  };

  const handleRuleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedPromotion) return;
    setRuleTouched({
      DiscountType: true,
      DiscountValue: true,
      MaxDiscount: true,
      MinTickets: true,
      MinOrderAmount: true,
      DayOfWeek: true,
      StartTime: true,
      EndTime: true,
    });
    const errs = validatePromotionRuleForm(ruleForm);
    setRuleErrors(errs);
    setRuleSubmitCount((c) => c + 1);
    if (Object.keys(errs).length > 0) return;

    const payload = {
      discountType: ruleForm.DiscountType,
      discountValue: Number(ruleForm.DiscountValue),
      maxDiscount: ruleForm.MaxDiscount !== '' ? Number(ruleForm.MaxDiscount) : null,
      minTickets: ruleForm.MinTickets !== '' ? Number(ruleForm.MinTickets) : null,
      minOrderAmount: ruleForm.MinOrderAmount !== '' ? Number(ruleForm.MinOrderAmount) : null,
      dayOfWeek: ruleForm.DayOfWeek !== '' ? Number(ruleForm.DayOfWeek) : null,
      startTime: ruleForm.StartTime ? `${ruleForm.StartTime}:00` : null,
      endTime: ruleForm.EndTime ? `${ruleForm.EndTime}:00` : null,
    };

    try {
      if (editingRule) {
        await adminApi.updatePromotionRule(selectedPromotion.PromotionID, editingRule.ruleId, payload);
        success('Cập nhật điều kiện khuyến mãi thành công.');
      } else {
        await adminApi.addPromotionRule(selectedPromotion.PromotionID, payload);
        success('Thêm điều kiện khuyến mãi thành công.');
      }
      resetRuleForm();
      setRuleFormOpen(false);
      await loadData();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể lưu điều kiện khuyến mãi.'));
    }
  };

  const handleConfirmDeleteRule = async () => {
    if (!deleteRuleTarget || !selectedPromotion) return;
    try {
      await adminApi.deletePromotionRule(selectedPromotion.PromotionID, deleteRuleTarget.ruleId);
      success('Đã xóa điều kiện khuyến mãi.');
      if (editingRule?.ruleId === deleteRuleTarget.ruleId) {
        resetRuleForm();
        setRuleFormOpen(false);
      }
      await loadData();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể xóa điều kiện khuyến mãi.'));
    } finally {
      setDeleteRuleTarget(null);
    }
  };

  // ==================== VOUCHER HANDLERS ====================

  const openCreateVoucherModal = (defaultPromotionId = '') => {
    setEditingVoucher(null);
    setVoucherForm({
      Code: '',
      PromotionId: defaultPromotionId ? String(defaultPromotionId) : String(promotions[0]?.PromotionID || ''),
      MaxUses: '100',
      MaxUsesPerCustomer: '',
      ExpiresAt: `${addDaysISO(today, 30)}T23:59`,
      IsActive: true,
    });
    setVoucherTouched({});
    setVoucherErrors({});
    setVoucherSubmitCount(0);
    setVoucherModalOpen(true);
  };

  const openEditVoucherModal = (voucher) => {
    setEditingVoucher(voucher);
    setVoucherForm({
      Code: voucher.Code,
      PromotionId: String(voucher.PromotionID),
      MaxUses: String(voucher.MaxUses),
      MaxUsesPerCustomer: voucher.MaxUsesPerCustomer != null ? String(voucher.MaxUsesPerCustomer) : '',
      ExpiresAt: toLocalDateTimeInput(voucher.ExpiresAt),
      IsActive: voucher.IsActive,
    });
    setVoucherTouched({});
    setVoucherErrors({});
    setVoucherSubmitCount(0);
    setVoucherModalOpen(true);
  };

  const handleVoucherSubmit = async (e) => {
    e.preventDefault();
    setVoucherTouched({ Code: true, PromotionId: true, MaxUses: true, MaxUsesPerCustomer: true, ExpiresAt: true });
    const errs = validateVoucherForm(voucherForm, vouchers, editingVoucher?.VoucherID || null);
    setVoucherErrors(errs);
    setVoucherSubmitCount((c) => c + 1);
    if (Object.keys(errs).length > 0) return;

    const payload = {
      code: voucherForm.Code.trim().toUpperCase(),
      promotionId: Number(voucherForm.PromotionId),
      maxUses: Number(voucherForm.MaxUses),
      maxUsesPerCustomer: voucherForm.MaxUsesPerCustomer !== '' ? Number(voucherForm.MaxUsesPerCustomer) : null,
      expiresAt: new Date(voucherForm.ExpiresAt).toISOString(),
      isActive: Boolean(voucherForm.IsActive),
    };

    try {
      if (editingVoucher) {
        await adminApi.updateVoucher(editingVoucher.VoucherID, payload);
        success('Cập nhật voucher thành công.');
      } else {
        await adminApi.createVoucher(payload);
        success('Tạo mã voucher thành công.');
      }
      setVoucherModalOpen(false);
      await loadData();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể lưu voucher.'));
    }
  };

  const handleConfirmToggleVoucher = async () => {
    if (!toggleVoucherTarget) return;
    const nextActive = !toggleVoucherTarget.IsActive;
    try {
      await adminApi.updateVoucherStatus(toggleVoucherTarget.VoucherID, nextActive);
      success(`Đã ${nextActive ? 'kích hoạt' : 'tạm dừng'} voucher "${toggleVoucherTarget.Code}".`);
      await loadData();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể thay đổi trạng thái voucher.'));
    } finally {
      setToggleVoucherTarget(null);
    }
  };

  const handleConfirmDeleteVoucher = async () => {
    if (!deleteVoucherTarget) return;
    try {
      await adminApi.deleteVoucher(deleteVoucherTarget.VoucherID);
      success(`Đã xóa voucher "${deleteVoucherTarget.Code}".`);
      await loadData();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể xóa voucher.'));
    } finally {
      setDeleteVoucherTarget(null);
    }
  };

  const openUsageHistoryModal = async (voucher) => {
    setUsageModalVoucher(voucher);
    setUsages([]);
    setUsagesLoading(true);
    try {
      const data = await adminApi.getVoucherUsages(voucher.VoucherID);
      setUsages(Array.isArray(data) ? data : []);
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải lịch sử sử dụng voucher.'));
    } finally {
      setUsagesLoading(false);
    }
  };

  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      success(`Đã sao chép mã voucher "${code}".`);
    } catch {
      success(`Mã voucher: ${code}`);
    }
  };

  return (
    <AdminLayout
      title="Quản lý Khuyến mãi & Voucher"
      subtitle={
        canManage
          ? 'Cấu hình chương trình khuyến mãi, điều kiện giảm giá (Rules) và phát hành mã Voucher'
          : 'Chế độ Chỉ đọc: Tra cứu chương trình khuyến mãi, điều kiện áp dụng và mã Voucher'
      }
    >
      {/* Tabs + Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab('PROMOTIONS')}
            className={`rounded-lg px-4 py-2 text-xs sm:text-sm transition-colors cursor-pointer ${
              activeTab === 'PROMOTIONS'
                ? 'bg-[#005198]/10 text-[#005198] font-medium'
                : 'font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900'
            }`}
          >
            Chương trình & Điều kiện ({loading ? '...' : promotions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('VOUCHERS')}
            className={`rounded-lg px-4 py-2 text-xs sm:text-sm transition-colors cursor-pointer ${
              activeTab === 'VOUCHERS'
                ? 'bg-[#005198]/10 text-[#005198] font-medium'
                : 'font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900'
            }`}
          >
            Mã Voucher ({loading ? '...' : vouchers.length})
          </button>
        </div>

        <PermissionGate allowedRoles={['ADMIN']}>
          {activeTab === 'PROMOTIONS' ? (
            <button
              type="button"
              onClick={openCreatePromoModal}
              className="inline-flex items-center gap-2 rounded-xl bg-[#005198] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#337ABF] transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
              <span>Tạo chương trình</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openCreateVoucherModal()}
              disabled={promotions.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#005198] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#337ABF] transition-colors disabled:opacity-50 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">confirmation_number</span>
              <span>Phát hành Voucher</span>
            </button>
          )}
        </PermissionGate>
      </div>

      {!canManage && (
        <div className="rounded-2xl border border-sky-200/70 bg-sky-50 px-4 py-2.5 text-xs text-[#005198] flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-[#005198]" aria-hidden="true">visibility</span>
          <span>
            Vai trò của bạn đang xem ở chế độ <strong>Chỉ đọc (Read-only)</strong>. Chỉ Quản trị viên mới có quyền thêm, sửa, xóa chương trình, điều kiện và voucher.
          </span>
        </div>
      )}

      {/* ==================== TAB 1: PROMOTIONS ==================== */}
      {activeTab === 'PROMOTIONS' && (
        <>
          <FilterBar
            searchValue={promoSearch}
            onSearchChange={setPromoSearch}
            searchPlaceholder="Tìm theo tên chương trình hoặc mã voucher..."
            activeCount={
              (promoSearch ? 1 : 0) +
              (promoStatusFilter !== 'ALL' ? 1 : 0) +
              (promoScheduleFilter !== 'ALL' ? 1 : 0) +
              (promoDiscountTypeFilter !== 'ALL' ? 1 : 0) +
              (promoStackableFilter !== 'ALL' ? 1 : 0) +
              (promoVoucherFilter !== 'ALL' ? 1 : 0)
            }
            onReset={() => {
              setPromoSearch('');
              setPromoStatusFilter('ALL');
              setPromoScheduleFilter('ALL');
              setPromoDiscountTypeFilter('ALL');
              setPromoStackableFilter('ALL');
              setPromoVoucherFilter('ALL');
            }}
          >
            <select
              aria-label="Lọc trạng thái chương trình"
              value={promoStatusFilter}
              onChange={(e) => setPromoStatusFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Trạng thái: Tất cả</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="INACTIVE">Ngừng hoạt động</option>
              <option value="EXPIRED_PROMO">Đã hết hạn</option>
            </select>

            <select
              aria-label="Lọc thời gian áp dụng"
              value={promoScheduleFilter}
              onChange={(e) => setPromoScheduleFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Thời gian: Tất cả</option>
              <option value="UPCOMING">Sắp diễn ra</option>
              <option value="ONGOING">Đang diễn ra</option>
              <option value="ENDED">Đã kết thúc</option>
            </select>

            <select
              aria-label="Lọc loại giảm giá"
              value={promoDiscountTypeFilter}
              onChange={(e) => setPromoDiscountTypeFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Loại giảm: Tất cả</option>
              <option value="PERCENT">Giảm theo %</option>
              <option value="FIXED">Giảm tiền</option>
              <option value="FIXED_PRICE">Giá vé cố định</option>
            </select>

            <select
              aria-label="Lọc cộng dồn"
              value={promoStackableFilter}
              onChange={(e) => setPromoStackableFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Cộng dồn: Tất cả</option>
              <option value="STACKABLE">Cho phép</option>
              <option value="NON_STACKABLE">Không cho phép</option>
            </select>

            <select
              aria-label="Lọc voucher"
              value={promoVoucherFilter}
              onChange={(e) => setPromoVoucherFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Voucher: Tất cả</option>
              <option value="HAS_VOUCHER">Có Voucher</option>
              <option value="NO_VOUCHER">Không có Voucher</option>
            </select>
          </FilterBar>

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[55fr_45fr]">
            <div className="min-w-0">
              <DataTable
                rowKey="PromotionID"
                data={filteredPromotions}
                selectedRowKey={activeSelectedPromoId}
                onRowClick={handleSelectPromo}
                columns={[
                  {
                    key: 'Name',
                    label: 'Chương trình',
                    sortable: true,
                    render: (row) => (
                      <div className="min-w-0 max-w-[200px]">
                        <p className="font-semibold text-gray-900 truncate" title={row.Name}>{row.Name}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'rulesCount',
                    label: 'Điều kiện',
                    align: 'center',
                    render: (row) => (
                      <span className="font-medium text-gray-900 tabular-nums whitespace-nowrap">
                        {row.Rules?.length ?? 0}
                      </span>
                    ),
                  },
                  {
                    key: 'voucherCount',
                    label: 'Mã',
                    align: 'center',
                    render: (row) => (
                      <span className="font-medium text-gray-900 tabular-nums whitespace-nowrap">
                        {row.VoucherCount ?? 0}
                      </span>
                    ),
                  },
                  {
                    key: 'StartDate',
                    label: 'Thời gian',
                    render: (row) => (
                      <div className="text-xs whitespace-nowrap tabular-nums space-y-0.5">
                        <p className="text-gray-900">{formatDateVN(row.StartDate)}</p>
                        <p className="text-gray-500">→ {formatDateVN(row.EndDate)}</p>
                      </div>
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
                      <div className="inline-flex items-center justify-end gap-1 whitespace-nowrap">
                        <PermissionGate allowedRoles={['ADMIN']}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditPromoModal(row);
                            }}
                            title="Chỉnh sửa chương trình"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-[#005198]/10 hover:text-[#005198] transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">edit</span>
                          </button>
                          {row.Status !== 'EXPIRED_PROMO' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTogglePromoTarget(row);
                              }}
                              title={row.IsActive ? 'Tạm dừng' : 'Kích hoạt'}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors cursor-pointer ${
                                row.IsActive
                                  ? 'hover:bg-amber-50 hover:text-amber-600'
                                  : 'hover:bg-emerald-50 hover:text-emerald-600'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                {row.IsActive ? 'pause_circle' : 'play_circle'}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletePromoTarget(row);
                            }}
                            title="Xóa chương trình"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>
                          </button>
                        </PermissionGate>
                      </div>
                    ),
                  },
                ]}
              />
            </div>

            <div className="min-w-0 xl:sticky xl:top-4">
              <PromotionDetailPanel
                promotion={selectedPromotion}
                canManage={canManage}
                onEditPromo={openEditPromoModal}
                onTogglePromo={(promo) => setTogglePromoTarget(promo)}
                onDeletePromo={(promo) => setDeletePromoTarget(promo)}
                ruleFormOpen={ruleFormOpen}
                editingRule={editingRule}
                ruleForm={ruleForm}
                setRuleForm={setRuleForm}
                ruleErrors={ruleErrors}
                ruleTouched={ruleTouched}
                setRuleTouched={setRuleTouched}
                ruleSubmitCount={ruleSubmitCount}
                onOpenAddRule={openAddRuleForm}
                onStartEditRule={startEditRule}
                onCancelRuleForm={cancelRuleForm}
                onSubmitRule={handleRuleSubmit}
                onDeleteRule={(rule) => setDeleteRuleTarget(rule)}
              />
            </div>
          </div>
        </>
      )}

      {/* ==================== TAB 2: VOUCHERS ==================== */}
      {activeTab === 'VOUCHERS' && (
        <>
          <FilterBar
            searchValue={voucherSearch}
            onSearchChange={setVoucherSearch}
            searchPlaceholder="Tìm theo mã voucher hoặc tên chương trình..."
            activeCount={
              (voucherSearch ? 1 : 0) +
              (voucherStatusFilter !== 'ALL' ? 1 : 0) +
              (voucherPromoFilter !== 'ALL' ? 1 : 0)
            }
            onReset={() => {
              setVoucherSearch('');
              setVoucherStatusFilter('ALL');
              setVoucherPromoFilter('ALL');
            }}
          >
            <select
              aria-label="Lọc theo chương trình"
              value={voucherPromoFilter}
              onChange={(e) => setVoucherPromoFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Tất cả chương trình</option>
              {promotions.map((p) => (
                <option key={p.PromotionID} value={String(p.PromotionID)}>
                  {p.Name}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc trạng thái voucher"
              value={voucherStatusFilter}
              onChange={(e) => setVoucherStatusFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="INACTIVE">Tạm dừng</option>
              <option value="EXPIRED_PROMO">Hết hạn / Hết lượt</option>
            </select>
          </FilterBar>

          <DataTable
            rowKey="VoucherID"
            data={filteredVouchers}
            columns={[
              {
                key: 'Code',
                label: 'Mã Voucher',
                sortable: true,
                render: (row) => (
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-lg border border-amber-200/70 bg-amber-50 px-2 py-1 font-mono text-xs font-bold text-amber-700 whitespace-nowrap">
                      {row.Code}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(row.Code)}
                      title="Sao chép mã"
                      className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">content_copy</span>
                    </button>
                  </div>
                ),
              },
              {
                key: 'PromotionName',
                label: 'Chương trình khuyến mãi',
                render: (row) => (
                  <div className="max-w-[240px]">
                    <p className="font-semibold text-gray-900 truncate" title={row.PromotionName}>
                      {row.PromotionName}
                    </p>
                    {row.Rules[0] && (
                      <p className="text-[11px] text-emerald-700 truncate">{formatRuleSummary(row.Rules[0])}</p>
                    )}
                  </div>
                ),
              },
              {
                key: 'UsedCount',
                label: 'Lượt sử dụng',
                align: 'center',
                render: (row) => (
                  <div className="text-xs whitespace-nowrap tabular-nums text-gray-700">
                    <span className="font-headline font-semibold">
                      <strong className={row.UsedCount >= row.MaxUses ? 'text-rose-700' : 'text-gray-900'}>
                        {row.UsedCount}
                      </strong>{' '}
                      / {row.MaxUses}
                    </span>
                    {row.MaxUsesPerCustomer != null && (
                      <p className="text-[11px] text-gray-500">Tối đa {row.MaxUsesPerCustomer}/khách</p>
                    )}
                  </div>
                ),
              },
              {
                key: 'ExpiresAt',
                label: 'Hạn sử dụng',
                render: (row) => (
                  <span className="text-xs text-gray-700 tabular-nums whitespace-nowrap">
                    {formatDateTimeVN(row.ExpiresAt)}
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
                  <div className="inline-flex items-center justify-end gap-1 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openUsageHistoryModal(row)}
                      title="Xem lịch sử sử dụng"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">history</span>
                    </button>
                    <PermissionGate allowedRoles={['ADMIN']}>
                      <button
                        type="button"
                        onClick={() => openEditVoucherModal(row)}
                        title="Chỉnh sửa voucher"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-[#005198]/10 hover:text-[#005198] transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setToggleVoucherTarget(row)}
                        title={row.IsActive ? 'Tạm dừng voucher' : 'Kích hoạt voucher'}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors cursor-pointer ${
                          row.IsActive
                            ? 'hover:bg-amber-50 hover:text-amber-600'
                            : 'hover:bg-emerald-50 hover:text-emerald-600'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          {row.IsActive ? 'pause_circle' : 'play_circle'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteVoucherTarget(row)}
                        title="Xóa voucher"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>
                      </button>
                    </PermissionGate>
                  </div>
                ),
              },
            ]}
          />
        </>
      )}

      {/* ==================== MODAL: CREATE/EDIT PROMOTION (UNIFIED TEMPLATE FORM) ==================== */}
      <FormModal
        isOpen={promoModalOpen}
        onClose={() => {
          if (!promoSaving) setPromoModalOpen(false);
        }}
        size="xl"
        title={editingPromo ? `Sửa chương trình: ${editingPromo.Name}` : 'Tạo Chương trình Khuyến mãi'}
        subtitle="Thiết lập thông tin chương trình, các điều kiện giảm giá (PromotionRule) và mã Voucher"
        footer={
          <>
            <button
              type="button"
              disabled={promoSaving}
              onClick={() => setPromoModalOpen(false)}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="promotion-unified-form"
              disabled={promoSaving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#005198] px-5 py-2 text-xs font-semibold text-white hover:bg-[#337ABF] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {promoSaving && (
                <span className="size-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" aria-hidden="true" />
              )}
              <span>{promoSaving ? 'Đang lưu...' : editingPromo ? 'Lưu thay đổi' : 'Lưu chương trình'}</span>
            </button>
          </>
        }
      >
        <PromotionForm
          key={editingPromo ? `edit-${editingPromo.PromotionID}` : 'create-new'}
          formId="promotion-unified-form"
          editingPromo={editingPromo}
          existingVouchers={vouchers}
          submitting={promoSaving}
          onSubmit={handlePromoSubmit}
        />
      </FormModal>

      {/* ==================== MODAL: CREATE/EDIT VOUCHER ==================== */}
      <FormModal
        isOpen={voucherModalOpen}
        onClose={() => setVoucherModalOpen(false)}
        title={editingVoucher ? `Sửa Voucher: ${editingVoucher.Code}` : 'Phát hành Mã Voucher Mới'}
        footer={
          <>
            <button
              type="button"
              onClick={() => setVoucherModalOpen(false)}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="voucher-crud-form"
              className="rounded-xl bg-[#005198] px-5 py-2 text-xs font-semibold text-white hover:bg-[#337ABF] transition-colors cursor-pointer"
            >
              {editingVoucher ? 'Lưu thay đổi' : 'Tạo Voucher'}
            </button>
          </>
        }
      >
        <form id="voucher-crud-form" onSubmit={handleVoucherSubmit} noValidate className="space-y-4">
          <ErrorSummary errors={voucherErrors} fieldLabels={VOUCHER_FIELD_LABELS} submitCount={voucherSubmitCount} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField id="VoucherCode" label="Mã Voucher" required error={voucherTouched.Code ? voucherErrors.Code : ''}>
              <input
                id="VoucherCode"
                type="text"
                maxLength={30}
                value={voucherForm.Code}
                onChange={(e) => setVoucherForm((p) => ({ ...p, Code: e.target.value.toUpperCase() }))}
                onBlur={() => setVoucherTouched((p) => ({ ...p, Code: true }))}
                placeholder="VD: VIBE30K"
                className={`${adminInputClasses(Boolean(voucherTouched.Code && voucherErrors.Code))} uppercase font-mono`}
              />
            </FormField>

            <FormField
              id="VoucherPromotionId"
              label="Chương trình khuyến mãi"
              required
              error={voucherTouched.PromotionId ? voucherErrors.PromotionId : ''}
            >
              <select
                id="VoucherPromotionId"
                value={voucherForm.PromotionId}
                onChange={(e) => setVoucherForm((p) => ({ ...p, PromotionId: e.target.value }))}
                onBlur={() => setVoucherTouched((p) => ({ ...p, PromotionId: true }))}
                className={adminInputClasses(Boolean(voucherTouched.PromotionId && voucherErrors.PromotionId))}
              >
                <option value="">-- Chọn chương trình --</option>
                {promotions.map((p) => (
                  <option key={p.PromotionID} value={String(p.PromotionID)}>
                    {p.Name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="VoucherMaxUses" label="Số lượt sử dụng tối đa" required error={voucherTouched.MaxUses ? voucherErrors.MaxUses : ''}>
              <input
                id="VoucherMaxUses"
                type="number"
                min={editingVoucher?.UsedCount || 1}
                value={voucherForm.MaxUses}
                onChange={(e) => setVoucherForm((p) => ({ ...p, MaxUses: e.target.value }))}
                onBlur={() => setVoucherTouched((p) => ({ ...p, MaxUses: true }))}
                className={adminInputClasses(Boolean(voucherTouched.MaxUses && voucherErrors.MaxUses))}
              />
            </FormField>

            <FormField
              id="VoucherMaxUsesPerCustomer"
              label="Giới hạn lượt / khách hàng"
              error={voucherTouched.MaxUsesPerCustomer ? voucherErrors.MaxUsesPerCustomer : ''}
            >
              <input
                id="VoucherMaxUsesPerCustomer"
                type="number"
                min={1}
                placeholder="Không giới hạn"
                value={voucherForm.MaxUsesPerCustomer}
                onChange={(e) => setVoucherForm((p) => ({ ...p, MaxUsesPerCustomer: e.target.value }))}
                onBlur={() => setVoucherTouched((p) => ({ ...p, MaxUsesPerCustomer: true }))}
                className={adminInputClasses(Boolean(voucherTouched.MaxUsesPerCustomer && voucherErrors.MaxUsesPerCustomer))}
              />
            </FormField>

            <FormField id="VoucherExpiresAt" label="Thời hạn sử dụng" required error={voucherTouched.ExpiresAt ? voucherErrors.ExpiresAt : ''}>
              <DateTimeInput
                id="VoucherExpiresAt"
                theme="light"
                value={voucherForm.ExpiresAt}
                onChange={(e) => setVoucherForm((p) => ({ ...p, ExpiresAt: e.target.value }))}
                onBlur={() => setVoucherTouched((p) => ({ ...p, ExpiresAt: true }))}
                className={adminInputClasses(Boolean(voucherTouched.ExpiresAt && voucherErrors.ExpiresAt))}
              />
            </FormField>
          </div>

          <label className="flex items-center gap-2.5 rounded-xl border border-gray-200 bg-gray-50/70 px-3.5 py-2.5 text-xs text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={voucherForm.IsActive}
              onChange={(e) => setVoucherForm((p) => ({ ...p, IsActive: e.target.checked }))}
              className="size-4 accent-[#005198]"
            />
            <span>Kích hoạt voucher (IsActive)</span>
          </label>
        </form>
      </FormModal>

      {/* ==================== MODAL: VOUCHER USAGE HISTORY ==================== */}
      <FormModal
        isOpen={Boolean(usageModalVoucher)}
        onClose={() => setUsageModalVoucher(null)}
        title={`Lịch sử sử dụng Voucher: ${usageModalVoucher?.Code || ''}`}
        footer={
          <button
            type="button"
            onClick={() => setUsageModalVoucher(null)}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
          >
            Đóng
          </button>
        }
      >
        {usagesLoading ? (
          <p className="py-6 text-center text-xs text-gray-500">Đang tải lịch sử sử dụng...</p>
        ) : usages.length === 0 ? (
          <p className="py-6 text-center text-xs text-gray-500">Voucher này chưa có lượt sử dụng nào.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
            {usages.map((u) => (
              <div key={u.usageId} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-gray-900">
                    {u.customerName || (u.customerId ? `Khách hàng #${u.customerId}` : 'Khách vãng lai (POS)')}
                    {u.customerPhone ? ` (${u.customerPhone})` : ''}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    Đơn #{u.bookingId} · {formatDateTimeVN(u.usedAt)}
                  </p>
                </div>
                <span className="font-bold text-emerald-700 whitespace-nowrap">
                  -{formatCurrencyVND(u.discountAmount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </FormModal>

      {/* ==================== CONFIRM DIALOGS ==================== */}
      <ConfirmDialog
        isOpen={Boolean(togglePromoTarget)}
        onClose={() => setTogglePromoTarget(null)}
        onConfirm={handleConfirmTogglePromo}
        variant="warning"
        title={togglePromoTarget?.IsActive ? 'Tạm dừng chương trình' : 'Kích hoạt chương trình'}
        message={`Xác nhận ${togglePromoTarget?.IsActive ? 'tạm dừng' : 'kích hoạt'} chương trình "${togglePromoTarget?.Name}"?`}
      />

      <ConfirmDialog
        isOpen={Boolean(deletePromoTarget)}
        onClose={() => setDeletePromoTarget(null)}
        onConfirm={handleConfirmDeletePromo}
        variant="danger"
        title="Xác nhận xóa chương trình"
        message={`Xóa vĩnh viễn chương trình "${deletePromoTarget?.Name}" cùng các điều kiện và voucher chưa dùng?`}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteRuleTarget)}
        onClose={() => setDeleteRuleTarget(null)}
        onConfirm={handleConfirmDeleteRule}
        variant="danger"
        title="Xác nhận xóa điều kiện"
        message="Xóa điều kiện giảm giá này khỏi chương trình khuyến mãi?"
      />

      <ConfirmDialog
        isOpen={Boolean(toggleVoucherTarget)}
        onClose={() => setToggleVoucherTarget(null)}
        onConfirm={handleConfirmToggleVoucher}
        variant="warning"
        title={toggleVoucherTarget?.IsActive ? 'Tạm dừng voucher' : 'Kích hoạt voucher'}
        message={`Xác nhận ${toggleVoucherTarget?.IsActive ? 'tạm dừng' : 'kích hoạt'} mã voucher "${toggleVoucherTarget?.Code}"?`}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteVoucherTarget)}
        onClose={() => setDeleteVoucherTarget(null)}
        onConfirm={handleConfirmDeleteVoucher}
        variant="danger"
        title="Xác nhận xóa voucher"
        message={`Xóa vĩnh viễn mã voucher "${deleteVoucherTarget?.Code}"? Chỉ xóa được khi chưa có lượt sử dụng.`}
      />
    </AdminLayout>
  );
};

export default ManagePromotions;
