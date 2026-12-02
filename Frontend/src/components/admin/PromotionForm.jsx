import { useMemo, useRef, useState } from 'react';
import { FormField } from './FormField';
import { ErrorSummary } from './ErrorSummary';
import { DateInput, DateTimeInput } from '../DateInput';
import adminApi from '../../api/adminApi';
import { getApiErrorMessage } from '../../services/adminAxiosClient';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import {
  addDaysISO,
  formatCurrencyVND,
  formatDateVN,
  getTodayISO,
} from '../../utils/adminFormatters';
import {
  validatePromotionForm,
  validatePromotionRuleForm,
  validateVoucherForm,
} from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';

const DAY_OF_WEEK_OPTIONS = [
  { value: '', label: 'Mọi ngày' },
  { value: '1', label: 'Thứ Hai' },
  { value: '2', label: 'Thứ Ba' },
  { value: '3', label: 'Thứ Tư' },
  { value: '4', label: 'Thứ Năm' },
  { value: '5', label: 'Thứ Sáu' },
  { value: '6', label: 'Thứ Bảy' },
  { value: '7', label: 'Chủ nhật' },
];

const RULE_GRID_COLS =
  'grid-cols-[minmax(130px,1.15fr)_minmax(90px,0.75fr)_minmax(132px,1.08fr)_minmax(132px,1.08fr)_minmax(122px,0.92fr)_minmax(120px,0.95fr)_minmax(212px,1.8fr)_44px]';

const FIELD_LABELS = {
  Name: 'Tên chương trình',
  StartDate: 'Ngày bắt đầu',
  EndDate: 'Ngày kết thúc',
  Rules: 'Điều kiện giảm giá',
  VoucherCode: 'Mã voucher',
  VoucherMaxUses: 'Số lượt dùng tối đa',
  VoucherMaxUsesPerCustomer: 'Giới hạn lượt/khách',
  VoucherExpiresAt: 'Hạn sử dụng voucher',
};

function createEmptyRule(key) {
  return {
    _key: key,
    DiscountType: 'PERCENT',
    DiscountValue: '10',
    MaxDiscount: '',
    MinOrderAmount: '',
    MinTickets: '',
    DayOfWeek: '',
    StartTime: '',
    EndTime: '',
  };
}

function toLocalDateTimeInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function mapVoucherToState(v, defaultExpiresAt) {
  if (!v) {
    return {
      VoucherId: null,
      UsedCount: 0,
      Code: '',
      MaxUses: '100',
      MaxUsesPerCustomer: '',
      ExpiresAt: defaultExpiresAt,
      IsActive: true,
    };
  }
  return {
    VoucherId: v.voucherId ?? v.VoucherID ?? null,
    UsedCount: Number(v.usedCount ?? v.UsedCount ?? 0),
    Code: v.code ?? v.Code ?? '',
    MaxUses: String(v.maxUses ?? v.MaxUses ?? '100'),
    MaxUsesPerCustomer:
      v.maxUsesPerCustomer != null
        ? String(v.maxUsesPerCustomer)
        : v.MaxUsesPerCustomer != null
          ? String(v.MaxUsesPerCustomer)
          : '',
    ExpiresAt: toLocalDateTimeInput(v.expiresAt ?? v.ExpiresAt) || defaultExpiresAt,
    IsActive: Boolean(v.isActive ?? v.IsActive ?? true),
  };
}

function formatRulePreviewLine(rule) {
  const conditions = [];
  if (rule.MinOrderAmount !== '' && Number(rule.MinOrderAmount) > 0) {
    conditions.push(`Đơn từ ${formatCurrencyVND(Number(rule.MinOrderAmount))}`);
  }
  if (rule.MinTickets !== '' && Number(rule.MinTickets) > 0) {
    conditions.push(`từ ${rule.MinTickets} vé`);
  }
  if (rule.DayOfWeek) {
    const dow = DAY_OF_WEEK_OPTIONS.find((d) => d.value === String(rule.DayOfWeek));
    if (dow) conditions.push(dow.label);
  }
  if (rule.StartTime && rule.EndTime) {
    conditions.push(`khung giờ ${rule.StartTime}–${rule.EndTime}`);
  }

  let benefit;
  const val = Number(rule.DiscountValue || 0);
  if (rule.DiscountType === 'PERCENT') {
    benefit = `giảm ${val}%`;
    if (rule.MaxDiscount !== '' && Number(rule.MaxDiscount) > 0) {
      benefit += ` (tối đa ${formatCurrencyVND(Number(rule.MaxDiscount))})`;
    }
  } else if (rule.DiscountType === 'FIXED_PRICE') {
    benefit = `đồng giá ${formatCurrencyVND(val)}/vé`;
  } else {
    benefit = `giảm ${formatCurrencyVND(val)}`;
  }

  return conditions.length > 0 ? `${conditions.join(', ')}: ${benefit}` : `Mọi đơn hàng: ${benefit}`;
}

export const PromotionForm = ({
  formId = 'promotion-unified-form',
  editingPromo = null,
  existingVouchers = [],
  submitting = false,
  onSubmit,
}) => {
  const today = getTodayISO();
  const defaultEnd = addDaysISO(today, 30);
  const defaultExpiresAt = `${defaultEnd}T23:59`;

  const rulesLocked = Boolean(editingPromo && Number(editingPromo.TotalUsedCount || 0) > 0);
  const promoVouchers = useMemo(
    () => (Array.isArray(editingPromo?.Vouchers) ? editingPromo.Vouchers : []),
    [editingPromo]
  );

  // Section A: Promotion Info
  const [promo, setPromo] = useState(() => ({
    Name: editingPromo?.Name || '',
    Description: editingPromo?.Description || '',
    BannerUrl: editingPromo?.BannerUrl || '',
    StartDate: editingPromo?.StartDate || today,
    EndDate: editingPromo?.EndDate || defaultEnd,
    IsActive: editingPromo ? Boolean(editingPromo.IsActive) : true,
    IsStackable: editingPromo ? Boolean(editingPromo.IsStackable) : false,
  }));
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [bannerUploadError, setBannerUploadError] = useState('');
  const bannerFileInputRef = useRef(null);

  const handleBannerFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBannerUploadError('');
    setUploadingBanner(true);
    try {
      const res = await adminApi.uploadPromotionBanner(file);
      const uploadedUrl = res?.bannerUrl || res?.data?.bannerUrl || '';
      if (uploadedUrl) {
        setPromo((p) => ({ ...p, BannerUrl: uploadedUrl }));
      } else {
        setBannerUploadError('Không nhận được đường dẫn ảnh từ máy chủ.');
      }
    } catch (err) {
      setBannerUploadError(getApiErrorMessage(err, 'Không thể tải ảnh banner lên máy chủ.'));
    } finally {
      setUploadingBanner(false);
      if (bannerFileInputRef.current) {
        bannerFileInputRef.current.value = '';
      }
    }
  };

  // Section B: Promotion Rules
  const [rules, setRules] = useState(() => {
    if (editingPromo?.Rules && editingPromo.Rules.length > 0) {
      return editingPromo.Rules.map((r, idx) => ({
        _key: `existing-${r.ruleId ?? idx}`,
        DiscountType: r.discountType || 'PERCENT',
        DiscountValue: String(r.discountValue ?? ''),
        MaxDiscount: r.maxDiscount != null ? String(r.maxDiscount) : '',
        MinOrderAmount: r.minOrderAmount != null ? String(r.minOrderAmount) : '',
        MinTickets: r.minTickets != null ? String(r.minTickets) : '',
        DayOfWeek: r.dayOfWeek != null ? String(r.dayOfWeek) : '',
        StartTime: r.startTime ? String(r.startTime).slice(0, 5) : '',
        EndTime: r.endTime ? String(r.endTime).slice(0, 5) : '',
      }));
    }
    return [createEmptyRule('rule-0')];
  });

  // Section C: Voucher
  const [voucher, setVoucher] = useState(() =>
    mapVoucherToState(promoVouchers[0] || null, defaultExpiresAt)
  );

  const [ruleKeySeq, setRuleKeySeq] = useState(1);
  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState({});
  const [ruleErrors, setRuleErrors] = useState({});
  const [submitCount, setSubmitCount] = useState(0);

  const handleAddRule = () => {
    if (rulesLocked) return;
    setRules((prev) => [...prev, createEmptyRule(`rule-${ruleKeySeq}`)]);
    setRuleKeySeq((n) => n + 1);
  };

  const handleRemoveRule = (key) => {
    if (rulesLocked) return;
    setRules((prev) => prev.filter((r) => r._key !== key));
    setRuleErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleRuleChange = (key, field, value) => {
    if (rulesLocked) return;
    setRules((prev) =>
      prev.map((r) => (r._key === key ? { ...r, [field]: value } : r))
    );
  };

  const handleSelectExistingVoucher = (voucherIdStr) => {
    if (!voucherIdStr) {
      setVoucher(mapVoucherToState(null, defaultExpiresAt));
      return;
    }
    const found = promoVouchers.find((v) => String(v.voucherId) === voucherIdStr);
    setVoucher(mapVoucherToState(found || null, defaultExpiresAt));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({
      Name: true,
      StartDate: true,
      EndDate: true,
      VoucherCode: true,
      VoucherMaxUses: true,
      VoucherMaxUsesPerCustomer: true,
      VoucherExpiresAt: true,
    });

    const nextErrors = validatePromotionForm(promo);
    const nextRuleErrors = {};

    if (!rulesLocked) {
      if (rules.length === 0) {
        nextErrors.Rules = 'Vui lòng thêm ít nhất 1 điều kiện giảm giá.';
      } else {
        rules.forEach((r, idx) => {
          const rErr = validatePromotionRuleForm(r);
          if (Object.keys(rErr).length > 0) {
            nextRuleErrors[r._key] = rErr;
            if (!nextErrors.Rules) {
              nextErrors.Rules = `Điều kiện #${idx + 1} chưa hợp lệ. Vui lòng kiểm tra các ô báo đỏ.`;
            }
          }
        });
      }
    }

    const trimmedCode = String(voucher.Code || '').trim().toUpperCase();
    const hasVoucherInput = Boolean(trimmedCode);
    if (hasVoucherInput) {
      const vErrs = validateVoucherForm(
        {
          Code: trimmedCode,
          PromotionId: editingPromo?.PromotionID || 1,
          MaxUses: voucher.MaxUses,
          MaxUsesPerCustomer: voucher.MaxUsesPerCustomer,
          ExpiresAt: voucher.ExpiresAt,
        },
        existingVouchers,
        voucher.VoucherId || null
      );
      if (vErrs.Code) nextErrors.VoucherCode = vErrs.Code;
      if (vErrs.MaxUses) nextErrors.VoucherMaxUses = vErrs.MaxUses;
      if (vErrs.MaxUsesPerCustomer) nextErrors.VoucherMaxUsesPerCustomer = vErrs.MaxUsesPerCustomer;
      if (vErrs.ExpiresAt) nextErrors.VoucherExpiresAt = vErrs.ExpiresAt;

      if (voucher.UsedCount > 0 && Number(voucher.MaxUses) < voucher.UsedCount) {
        nextErrors.VoucherMaxUses = `Số lượt tối đa không được nhỏ hơn số lượt đã dùng (${voucher.UsedCount}).`;
      }
    }

    setErrors(nextErrors);
    setRuleErrors(nextRuleErrors);
    setSubmitCount((c) => c + 1);

    if (Object.keys(nextErrors).length > 0 || Object.keys(nextRuleErrors).length > 0) {
      return;
    }

    const payload = {
      name: promo.Name.trim(),
      description: promo.Description.trim() || null,
      bannerUrl: promo.BannerUrl.trim() || null,
      startDate: promo.StartDate,
      endDate: promo.EndDate,
      isActive: Boolean(promo.IsActive),
      isStackable: Boolean(promo.IsStackable),
      ...(!rulesLocked
        ? {
            rules: rules.map((r) => ({
              discountType: r.DiscountType,
              discountValue: Number(r.DiscountValue),
              maxDiscount: r.MaxDiscount !== '' ? Number(r.MaxDiscount) : null,
              minOrderAmount: r.MinOrderAmount !== '' ? Number(r.MinOrderAmount) : null,
              minTickets: r.MinTickets !== '' ? Number(r.MinTickets) : null,
              dayOfWeek: r.DayOfWeek !== '' ? Number(r.DayOfWeek) : null,
              startTime: r.StartTime ? `${r.StartTime}:00` : null,
              endTime: r.EndTime ? `${r.EndTime}:00` : null,
            })),
          }
        : {}),
      voucher: hasVoucherInput
        ? {
            voucherId: voucher.VoucherId || null,
            code: trimmedCode,
            maxUses: Number(voucher.MaxUses),
            maxUsesPerCustomer:
              voucher.MaxUsesPerCustomer !== '' ? Number(voucher.MaxUsesPerCustomer) : null,
            expiresAt: new Date(voucher.ExpiresAt).toISOString(),
            isActive: Boolean(voucher.IsActive),
          }
        : null,
    };

    await onSubmit(payload);
  };

  const voucherCodeLocked = Boolean(voucher.VoucherId && voucher.UsedCount > 0);

  return (
    <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-5">
      <ErrorSummary errors={errors} fieldLabels={FIELD_LABELS} submitCount={submitCount} />

      {/* ==================== SECTION A: THÔNG TIN CHƯƠNG TRÌNH ==================== */}
      <section className="rounded-2xl border border-white/10 bg-surface-container/60 p-4 sm:p-5 space-y-4">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-white">1. Thông tin chương trình</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Tên và thời gian diễn ra. Các điều kiện giảm giá được cấu hình ở bên dưới.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            id="PromoName"
            label="Tên chương trình"
            required
            error={touched.Name ? errors.Name : ''}
            className="sm:col-span-2"
          >
            <input
              id="PromoName"
              type="text"
              disabled={submitting}
              value={promo.Name}
              onChange={(e) => setPromo((p) => ({ ...p, Name: e.target.value }))}
              onBlur={() => setTouched((t) => ({ ...t, Name: true }))}
              placeholder="VD: Giảm theo giá trị đơn cuối tuần"
              className={adminInputClasses(Boolean(touched.Name && errors.Name), submitting)}
            />
          </FormField>

          <FormField
            id="PromoDescription"
            label="Mô tả chi tiết"
            hint={`${promo.Description.length}/2000 ký tự — hiển thị cho khách hàng tại trang Khuyến mãi`}
            className="sm:col-span-2"
          >
            <textarea
              id="PromoDescription"
              rows={3}
              maxLength={2000}
              disabled={submitting}
              value={promo.Description}
              onChange={(e) => setPromo((p) => ({ ...p, Description: e.target.value }))}
              placeholder="Mô tả chi tiết nội dung, lợi ích và lưu ý của chương trình khuyến mãi..."
              className={`${adminInputClasses(false, submitting)} resize-y min-h-[80px]`}
            />
          </FormField>

          <FormField
            id="PromoBannerUrl"
            label="Ảnh banner chương trình"
            hint="Tải ảnh trực tiếp (.jpg, .png, .webp, tối đa 5MB) hoặc dán đường dẫn URL"
            error={bannerUploadError}
            className="sm:col-span-2"
          >
            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="PromoBannerUrl"
                  type="text"
                  maxLength={500}
                  disabled={submitting || uploadingBanner}
                  value={promo.BannerUrl}
                  onChange={(e) => {
                    setBannerUploadError('');
                    setPromo((p) => ({ ...p, BannerUrl: e.target.value }));
                  }}
                  placeholder="https://... hoặc tải ảnh từ máy tính"
                  className={`flex-1 ${adminInputClasses(Boolean(bannerUploadError), submitting || uploadingBanner)}`}
                />
                <input
                  ref={bannerFileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  onChange={handleBannerFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={submitting || uploadingBanner}
                  onClick={() => bannerFileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-surface-high hover:bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    upload
                  </span>
                  <span>{uploadingBanner ? 'Đang tải lên...' : 'Tải ảnh lên'}</span>
                </button>
                {promo.BannerUrl && (
                  <button
                    type="button"
                    disabled={submitting || uploadingBanner}
                    onClick={() => {
                      setBannerUploadError('');
                      setPromo((p) => ({ ...p, BannerUrl: '' }));
                    }}
                    className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-surface px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    Xóa ảnh
                  </button>
                )}
              </div>

              {promo.BannerUrl && (
                <div className="relative h-32 w-full overflow-hidden rounded-xl border border-white/10 bg-surface">
                  <img
                    src={resolveMediaUrl(promo.BannerUrl)}
                    alt="Xem trước banner khuyến mãi"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
            </div>
          </FormField>

          <FormField
            id="PromoStartDate"
            label="Ngày bắt đầu"
            required
            error={touched.StartDate ? errors.StartDate : ''}
          >
            <DateInput
              id="PromoStartDate"
              disabled={submitting}
              value={promo.StartDate}
              onChange={(e) => setPromo((p) => ({ ...p, StartDate: e.target.value }))}
              onBlur={() => setTouched((t) => ({ ...t, StartDate: true }))}
              className={adminInputClasses(Boolean(touched.StartDate && errors.StartDate), submitting)}
            />
          </FormField>

          <FormField
            id="PromoEndDate"
            label="Ngày kết thúc"
            required
            error={touched.EndDate ? errors.EndDate : ''}
          >
            <DateInput
              id="PromoEndDate"
              disabled={submitting}
              value={promo.EndDate}
              onChange={(e) => setPromo((p) => ({ ...p, EndDate: e.target.value }))}
              onBlur={() => setTouched((t) => ({ ...t, EndDate: true }))}
              className={adminInputClasses(Boolean(touched.EndDate && errors.EndDate), submitting)}
            />
          </FormField>

          <label className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-surface px-3.5 py-2.5 text-xs sm:text-sm text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              disabled={submitting}
              checked={promo.IsActive}
              onChange={(e) => setPromo((p) => ({ ...p, IsActive: e.target.checked }))}
              className="size-4 accent-primary"
            />
            <span>Đang hoạt động</span>
          </label>

          <label className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-surface px-3.5 py-2.5 text-xs sm:text-sm text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              disabled={submitting}
              checked={promo.IsStackable}
              onChange={(e) => setPromo((p) => ({ ...p, IsStackable: e.target.checked }))}
              className="size-4 accent-primary"
            />
            <span>Cho phép cộng dồn với chương trình khác</span>
          </label>
        </div>
      </section>

      {/* ==================== SECTION B: ĐIỀU KIỆN GIẢM GIÁ (PROMOTION RULES) ==================== */}
      <section className="rounded-2xl border border-white/10 bg-surface-container/60 p-4 sm:p-5 space-y-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-white">2. Điều kiện giảm giá</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Mỗi dòng là một điều kiện (PromotionRule). Nếu nhiều điều kiện cùng thỏa mãn, hệ thống chỉ áp dụng điều kiện mang lại mức giảm giá thực tế cao nhất (không cộng dồn trong cùng một chương trình).
          </p>
        </div>

        {rulesLocked && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
            <span className="material-symbols-outlined text-[18px] text-amber-300 shrink-0" aria-hidden="true">
              lock
            </span>
            <span>
              Chương trình đã phát sinh <strong>{editingPromo.TotalUsedCount}</strong> lượt sử dụng nên không cho phép thêm, sửa hoặc xóa điều kiện giảm giá nhằm bảo toàn lịch sử giao dịch. Nếu cần thay đổi điều kiện, vui lòng tạo chương trình mới.
            </span>
          </div>
        )}

        {errors.Rules && (
          <p role="alert" className="text-xs font-medium text-red-400">
            {errors.Rules}
          </p>
        )}

        <div className="overflow-x-auto pb-1">
          <div className="w-full min-w-[1008px] rounded-xl border border-white/10 bg-surface/40 overflow-hidden">
            {/* Header Row */}
            <div
              className={`grid ${RULE_GRID_COLS} items-stretch bg-white/[0.03] px-3 text-[11px] font-bold uppercase tracking-wide text-slate-400`}
            >
              <span className="whitespace-nowrap border-r border-white/10 py-2.5 pr-2">Loại giảm</span>
              <span className="whitespace-nowrap border-r border-white/10 py-2.5 px-2">Giá trị</span>
              <span className="whitespace-nowrap border-r border-white/10 py-2.5 px-2">Giảm tối đa (đ)</span>
              <span className="whitespace-nowrap border-r border-white/10 py-2.5 px-2">Đơn tối thiểu (đ)</span>
              <span className="whitespace-nowrap border-r border-white/10 py-2.5 px-2">Số vé tối thiểu</span>
              <span className="whitespace-nowrap border-r border-white/10 py-2.5 px-2">Ngày áp dụng</span>
              <span className="whitespace-nowrap border-r border-white/10 py-2.5 px-2">Khung giờ chiếu</span>
              <span className="sr-only">Xóa</span>
            </div>

            {/* Rule Rows */}
            {rules.map((rule) => {
              const rErr = ruleErrors[rule._key] || {};
              const cellControlClass = (hasError) =>
                `${adminInputClasses(hasError, rulesLocked || submitting)} h-9 py-0 px-2.5 text-xs`;

              return (
                <div
                  key={rule._key}
                  className={`grid ${RULE_GRID_COLS} items-stretch border-t border-white/10 px-3`}
                >
                  <div className="border-r border-white/10 py-2.5 pr-2">
                    <select
                      aria-label="Loại giảm giá"
                      disabled={rulesLocked || submitting}
                      value={rule.DiscountType}
                      onChange={(e) => handleRuleChange(rule._key, 'DiscountType', e.target.value)}
                      className={cellControlClass(Boolean(rErr.DiscountType))}
                    >
                      <option value="PERCENT">Giảm theo %</option>
                      <option value="FIXED">Giảm số tiền</option>
                      <option value="FIXED_PRICE">Đồng giá mỗi vé</option>
                    </select>
                    {rErr.DiscountType && (
                      <p className="mt-1 text-[11px] text-red-400">{rErr.DiscountType}</p>
                    )}
                  </div>

                  <div className="border-r border-white/10 py-2.5 px-2">
                    <input
                      type="number"
                      aria-label="Giá trị giảm"
                      disabled={rulesLocked || submitting}
                      value={rule.DiscountValue}
                      onChange={(e) => handleRuleChange(rule._key, 'DiscountValue', e.target.value)}
                      placeholder={rule.DiscountType === 'PERCENT' ? '10' : '30000'}
                      className={cellControlClass(Boolean(rErr.DiscountValue))}
                    />
                    {rErr.DiscountValue && (
                      <p className="mt-1 text-[11px] text-red-400">{rErr.DiscountValue}</p>
                    )}
                  </div>

                  <div className="border-r border-white/10 py-2.5 px-2">
                    <input
                      type="number"
                      aria-label="Giảm tối đa"
                      disabled={rulesLocked || submitting}
                      value={rule.MaxDiscount}
                      onChange={(e) => handleRuleChange(rule._key, 'MaxDiscount', e.target.value)}
                      placeholder="Không giới hạn"
                      className={cellControlClass(Boolean(rErr.MaxDiscount))}
                    />
                    {rErr.MaxDiscount && (
                      <p className="mt-1 text-[11px] text-red-400">{rErr.MaxDiscount}</p>
                    )}
                  </div>

                  <div className="border-r border-white/10 py-2.5 px-2">
                    <input
                      type="number"
                      aria-label="Đơn tối thiểu"
                      disabled={rulesLocked || submitting}
                      value={rule.MinOrderAmount}
                      onChange={(e) => handleRuleChange(rule._key, 'MinOrderAmount', e.target.value)}
                      placeholder="Không"
                      className={cellControlClass(Boolean(rErr.MinOrderAmount))}
                    />
                    {rErr.MinOrderAmount && (
                      <p className="mt-1 text-[11px] text-red-400">{rErr.MinOrderAmount}</p>
                    )}
                  </div>

                  <div className="border-r border-white/10 py-2.5 px-2">
                    <input
                      type="number"
                      aria-label="Số vé tối thiểu"
                      disabled={rulesLocked || submitting}
                      value={rule.MinTickets}
                      onChange={(e) => handleRuleChange(rule._key, 'MinTickets', e.target.value)}
                      placeholder="Không"
                      className={cellControlClass(Boolean(rErr.MinTickets))}
                    />
                    {rErr.MinTickets && (
                      <p className="mt-1 text-[11px] text-red-400">{rErr.MinTickets}</p>
                    )}
                  </div>

                  <div className="border-r border-white/10 py-2.5 px-2">
                    <select
                      aria-label="Ngày áp dụng"
                      disabled={rulesLocked || submitting}
                      value={rule.DayOfWeek}
                      onChange={(e) => handleRuleChange(rule._key, 'DayOfWeek', e.target.value)}
                      className={cellControlClass(Boolean(rErr.DayOfWeek))}
                    >
                      {DAY_OF_WEEK_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="border-r border-white/10 py-2.5 px-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="time"
                        aria-label="Giờ bắt đầu khung giờ chiếu"
                        disabled={rulesLocked || submitting}
                        value={rule.StartTime}
                        onChange={(e) => handleRuleChange(rule._key, 'StartTime', e.target.value)}
                        className={`${cellControlClass(Boolean(rErr.EndTime))} min-w-[88px] px-2 [color-scheme:dark]`}
                      />
                      <span className="text-slate-500 text-xs shrink-0">–</span>
                      <input
                        type="time"
                        aria-label="Giờ kết thúc khung giờ chiếu"
                        disabled={rulesLocked || submitting}
                        value={rule.EndTime}
                        onChange={(e) => handleRuleChange(rule._key, 'EndTime', e.target.value)}
                        className={`${cellControlClass(Boolean(rErr.EndTime))} min-w-[88px] px-2 [color-scheme:dark]`}
                      />
                    </div>
                    {rErr.EndTime && (
                      <p className="mt-1 text-[11px] text-red-400">{rErr.EndTime}</p>
                    )}
                  </div>

                  <div className="flex items-start justify-center py-2.5 pl-2">
                    {!rulesLocked && (
                      <button
                        type="button"
                        disabled={submitting || rules.length <= 1}
                        onClick={() => handleRemoveRule(rule._key)}
                        title={rules.length <= 1 ? 'Cần giữ ít nhất 1 điều kiện' : 'Xóa điều kiện'}
                        aria-label="Xóa điều kiện"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-red-500/20 bg-red-950/20 text-red-400 hover:border-red-500/40 hover:bg-red-950/45 hover:text-red-300 disabled:opacity-35 cursor-pointer transition-colors admin-focus-ring"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {!rulesLocked && (
          <div className="pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={handleAddRule}
              className="inline-flex items-center gap-1.5 rounded-xl border border-active bg-active px-3.5 py-2 text-xs font-bold text-on-active shadow-glow-nav transition-colors hover:bg-active-hover hover:border-active-hover active:scale-[0.98] disabled:opacity-50 cursor-pointer admin-focus-ring"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
              <span>Thêm điều kiện</span>
            </button>
          </div>
        )}
      </section>

      {/* ==================== SECTION C: MÃ VOUCHER ==================== */}
      <section className="rounded-2xl border border-white/10 bg-surface-container/60 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white">3. Mã voucher</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Khách nhập mã này khi đặt vé để áp dụng chương trình. Để trống mã nếu muốn phát hành sau ở tab Mã Voucher.
            </p>
          </div>

          {promoVouchers.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="PromoVoucherPicker" className="text-[11px] text-slate-400">
                Chọn mã đang có:
              </label>
              <select
                id="PromoVoucherPicker"
                disabled={submitting}
                value={voucher.VoucherId ? String(voucher.VoucherId) : ''}
                onChange={(e) => handleSelectExistingVoucher(e.target.value)}
                className={`${adminInputClasses(false, submitting)} w-auto py-1.5 text-xs`}
              >
                {promoVouchers.map((v) => (
                  <option key={v.voucherId} value={String(v.voucherId)}>
                    {v.code} ({v.usedCount}/{v.maxUses})
                  </option>
                ))}
                <option value="">+ Tạo mã mới cho chương trình này</option>
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <FormField
            id="InlineVoucherCode"
            label="Mã voucher"
            error={touched.VoucherCode ? errors.VoucherCode : ''}
          >
            <input
              id="InlineVoucherCode"
              type="text"
              maxLength={30}
              disabled={submitting || voucherCodeLocked}
              value={voucher.Code}
              onChange={(e) => setVoucher((v) => ({ ...v, Code: e.target.value.toUpperCase() }))}
              onBlur={() => setTouched((t) => ({ ...t, VoucherCode: true }))}
              placeholder="VD: GIAMTHEODON"
              className={`${adminInputClasses(Boolean(touched.VoucherCode && errors.VoucherCode), submitting || voucherCodeLocked)} uppercase font-mono`}
            />
          </FormField>

          <FormField
            id="InlineVoucherMaxUses"
            label="Số lượt dùng tối đa"
            error={touched.VoucherMaxUses ? errors.VoucherMaxUses : ''}
          >
            <input
              id="InlineVoucherMaxUses"
              type="number"
              min={voucher.UsedCount || 1}
              disabled={submitting}
              value={voucher.MaxUses}
              onChange={(e) => setVoucher((v) => ({ ...v, MaxUses: e.target.value }))}
              onBlur={() => setTouched((t) => ({ ...t, VoucherMaxUses: true }))}
              placeholder="100"
              className={adminInputClasses(Boolean(touched.VoucherMaxUses && errors.VoucherMaxUses), submitting)}
            />
          </FormField>

          <FormField
            id="InlineVoucherMaxPerCustomer"
            label="Giới hạn lượt / khách"
            error={touched.VoucherMaxUsesPerCustomer ? errors.VoucherMaxUsesPerCustomer : ''}
          >
            <input
              id="InlineVoucherMaxPerCustomer"
              type="number"
              min={1}
              disabled={submitting}
              value={voucher.MaxUsesPerCustomer}
              onChange={(e) => setVoucher((v) => ({ ...v, MaxUsesPerCustomer: e.target.value }))}
              onBlur={() => setTouched((t) => ({ ...t, VoucherMaxUsesPerCustomer: true }))}
              placeholder="Không giới hạn"
              className={adminInputClasses(
                Boolean(touched.VoucherMaxUsesPerCustomer && errors.VoucherMaxUsesPerCustomer),
                submitting
              )}
            />
          </FormField>

          <FormField
            id="InlineVoucherExpiresAt"
            label="Hạn sử dụng"
            error={touched.VoucherExpiresAt ? errors.VoucherExpiresAt : ''}
          >
            <DateTimeInput
              id="InlineVoucherExpiresAt"
              disabled={submitting}
              value={voucher.ExpiresAt}
              onChange={(e) => setVoucher((v) => ({ ...v, ExpiresAt: e.target.value }))}
              onBlur={() => setTouched((t) => ({ ...t, VoucherExpiresAt: true }))}
              className={adminInputClasses(Boolean(touched.VoucherExpiresAt && errors.VoucherExpiresAt), submitting)}
            />
          </FormField>
        </div>

        <label className="inline-flex items-center gap-2.5 rounded-xl border border-white/10 bg-surface px-3.5 py-2 text-xs sm:text-sm text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            disabled={submitting}
            checked={voucher.IsActive}
            onChange={(e) => setVoucher((v) => ({ ...v, IsActive: e.target.checked }))}
            className="size-4 accent-primary"
          />
          <span>Kích hoạt mã voucher</span>
        </label>
      </section>

      {/* ==================== XEM TRƯỚC CHƯƠNG TRÌNH ==================== */}
      <section className="rounded-2xl border border-white/10 bg-surface/70 p-4 space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
          Xem trước chương trình
        </h3>
        <p className="text-xs text-slate-300">
          <strong className="text-white">{promo.Name.trim() || 'Chưa nhập tên chương trình'}</strong>
          {promo.StartDate && promo.EndDate
            ? `, ${formatDateVN(promo.StartDate)} – ${formatDateVN(promo.EndDate)}`
            : ''}
          {voucher.Code.trim() ? `, mã ${voucher.Code.trim().toUpperCase()}` : ''}
          {promo.IsStackable ? ' (có cộng dồn với chương trình khác)' : ' (không cộng dồn)'}.
        </p>
        {rules.length > 0 && (
          <ul className="list-disc pl-5 text-xs text-emerald-300 space-y-1">
            {rules.map((r) => (
              <li key={r._key}>{formatRulePreviewLine(r)}</li>
            ))}
          </ul>
        )}
      </section>
    </form>
  );
};

export default PromotionForm;
