import {
  CalendarRange,
  Layers,
  MousePointerClick,
  Percent,
  Plus,
  Tag,
  Ticket,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { PermissionGate } from './PermissionGate';
import { FormField } from './FormField';
import { ErrorSummary } from './ErrorSummary';
import { formatCurrencyVND, formatDateVN } from '../../utils/adminFormatters';
import { adminInputClasses } from '../../utils/adminUiHelpers';
import { resolveMediaUrl } from '../../utils/mediaUrl';

const DISCOUNT_TYPE_LABELS = {
  PERCENT: 'Giảm theo phần trăm (%)',
  FIXED: 'Giảm số tiền cố định (VNĐ)',
  FIXED_PRICE: 'Giá vé cố định (VNĐ/vé)',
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

const RULE_FIELD_LABELS = {
  DiscountType: 'Loại giảm giá',
  DiscountValue: 'Giá trị giảm',
  MaxDiscount: 'Giảm tối đa',
  MinTickets: 'Số vé tối thiểu',
  MinOrderAmount: 'Đơn tối thiểu',
  DayOfWeek: 'Thứ trong tuần',
  StartTime: 'Giờ bắt đầu',
  EndTime: 'Giờ kết thúc',
};

function formatDayOfWeek(dow) {
  if (dow == null || dow === '') return 'Tất cả các ngày';
  const found = DAY_OF_WEEK_OPTIONS.find((d) => d.value === String(dow));
  return found ? found.label : 'Tất cả các ngày';
}

function formatDiscountHeadline(rule) {
  if (rule.discountType === 'PERCENT') {
    return `Giảm ${rule.discountValue}%`;
  }
  if (rule.discountType === 'FIXED_PRICE') {
    return `Đồng giá ${formatCurrencyVND(rule.discountValue)} / vé`;
  }
  return `Giảm ${formatCurrencyVND(rule.discountValue)}`;
}

export const PromotionDetailPanel = ({
  promotion,
  canManage = false,
  onEditPromo,
  onTogglePromo,
  onDeletePromo,
  // Inline Rule management
  ruleFormOpen = false,
  editingRule = null,
  ruleForm,
  setRuleForm,
  ruleErrors = {},
  ruleTouched = {},
  setRuleTouched,
  ruleSubmitCount = 0,
  onOpenAddRule,
  onStartEditRule,
  onCancelRuleForm,
  onSubmitRule,
  onDeleteRule,
}) => {
  if (!promotion) {
    return (
      <div className="flex h-full min-h-[440px] flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center shadow-sm">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#005198]/10 text-[#005198]">
          <MousePointerClick className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="font-headline text-base font-bold text-gray-900">
          Chưa chọn chương trình khuyến mãi
        </h3>
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-gray-500">
          Chọn một chương trình khuyến mãi ở danh sách bên trái để xem thông tin chi tiết, chính sách cộng dồn, voucher và danh sách điều kiện giảm giá (Rules).
        </p>
      </div>
    );
  }

  const rules = Array.isArray(promotion.Rules) ? promotion.Rules : [];
  const vouchers = Array.isArray(promotion.Vouchers) ? promotion.Vouchers : [];

  return (
    <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      {promotion.BannerUrl && (
        <div className="relative h-36 w-full overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
          <img
            src={resolveMediaUrl(promotion.BannerUrl)}
            alt={promotion.Name}
            className="h-full w-full object-cover"
          />
        </div>
      )}

      {/* Header: Name + Status + Quick Actions */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#005198]/10 text-[#005198]">
              <Tag className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="font-headline text-base font-bold text-gray-900 break-words">
              {promotion.Name}
            </h3>
            <StatusBadge status={promotion.Status} />
          </div>
          <p className="text-xs text-gray-500 pl-10">
            {promotion.Description || 'Không có mô tả chi tiết cho chương trình này.'}
          </p>
        </div>

        <PermissionGate allowedRoles={['ADMIN']}>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onEditPromo?.(promotion)}
              title="Chỉnh sửa chương trình"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-semibold text-[#005198] hover:bg-[#005198]/10 hover:border-[#005198]/30 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
              <span>Sửa</span>
            </button>
            {promotion.Status !== 'EXPIRED_PROMO' && (
              <button
                type="button"
                onClick={() => onTogglePromo?.(promotion)}
                title={promotion.IsActive ? 'Tạm ngưng' : 'Kích hoạt'}
                className={`inline-flex h-8 items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  promotion.IsActive
                    ? 'text-amber-700 hover:bg-amber-50 hover:border-amber-200'
                    : 'text-emerald-700 hover:bg-emerald-50 hover:border-emerald-200'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {promotion.IsActive ? 'pause_circle' : 'play_circle'}
                </span>
                <span>{promotion.IsActive ? 'Tạm ngưng' : 'Kích hoạt'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onDeletePromo?.(promotion)}
              title="Xóa chương trình"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200/70 bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>
            </button>
          </div>
        </PermissionGate>
      </div>

      {/* Section 1: Program Summary Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500">
            <CalendarRange className="h-3.5 w-3.5 text-[#005198]" aria-hidden="true" />
            Thời gian áp dụng
          </div>
          <p className="text-xs font-semibold text-gray-900 tabular-nums">
            {formatDateVN(promotion.StartDate)} → {formatDateVN(promotion.EndDate)}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500">
            <Layers className="h-3.5 w-3.5 text-[#005198]" aria-hidden="true" />
            Chính sách cộng dồn
          </div>
          <p className={`text-xs font-semibold ${promotion.IsStackable ? 'text-emerald-700' : 'text-gray-700'}`}>
            {promotion.IsStackable ? 'Cho phép cộng dồn' : 'Không cộng dồn'}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500">
            <Ticket className="h-3.5 w-3.5 text-[#005198]" aria-hidden="true" />
            Voucher phát hành
          </div>
          <p className="text-xs font-semibold text-gray-900">
            <span className="text-[#005198]">{promotion.VoucherCount} mã</span>
            <span className="text-gray-500"> · {promotion.TotalUsedCount} lượt đã dùng</span>
          </p>
        </div>
      </div>

      {vouchers.length > 0 && (
        <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
            Mã Voucher thuộc chương trình ({vouchers.length})
          </p>
          <div className="flex flex-wrap gap-1.5">
            {vouchers.map((v) => (
              <span
                key={v.voucherId}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200/70 bg-amber-50 px-2 py-1 text-[11px] font-mono font-semibold text-amber-700"
              >
                <span>{v.code}</span>
                <span className="text-[10px] font-sans text-gray-500">
                  ({v.usedCount}/{v.maxUses})
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Section 2: Promotion Rules */}
      <div className="space-y-3 border-t border-gray-100 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-700">
            <Percent className="h-3.5 w-3.5 text-[#005198]" aria-hidden="true" />
            <span>Danh sách điều kiện giảm giá ({rules.length})</span>
          </div>
          {canManage && !ruleFormOpen && (
            <button
              type="button"
              onClick={onOpenAddRule}
              className="inline-flex items-center gap-1 rounded-lg border border-[#005198]/30 bg-[#005198]/10 px-3 py-1.5 text-xs font-semibold text-[#005198] hover:bg-[#005198]/15 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Thêm điều kiện</span>
            </button>
          )}
        </div>

        {/* Inline Add / Edit Rule Form */}
        {canManage && ruleFormOpen && ruleForm && (
          <form
            onSubmit={onSubmitRule}
            noValidate
            className="space-y-3 rounded-xl border border-[#005198]/30 bg-gray-50/70 p-4"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-900">
                {editingRule ? `Chỉnh sửa điều kiện #${editingRule.ruleId}` : 'Thêm điều kiện mới'}
              </p>
              <button
                type="button"
                onClick={onCancelRuleForm}
                className="text-xs text-gray-500 hover:text-gray-900 cursor-pointer"
              >
                Đóng biểu mẫu
              </button>
            </div>

            <ErrorSummary errors={ruleErrors} fieldLabels={RULE_FIELD_LABELS} submitCount={ruleSubmitCount} />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField id="InlineRuleDiscountType" label="Loại giảm giá" required>
                <select
                  id="InlineRuleDiscountType"
                  value={ruleForm.DiscountType}
                  onChange={(e) => setRuleForm((p) => ({ ...p, DiscountType: e.target.value }))}
                  className={adminInputClasses()}
                >
                  <option value="PERCENT">Phần trăm (%)</option>
                  <option value="FIXED">Số tiền cố định (VNĐ)</option>
                  <option value="FIXED_PRICE">Giá vé cố định (VNĐ/vé)</option>
                </select>
              </FormField>

              <FormField
                id="InlineRuleDiscountValue"
                label={ruleForm.DiscountType === 'PERCENT' ? 'Phần trăm giảm (%)' : 'Giá trị (VNĐ)'}
                required
                error={ruleTouched.DiscountValue ? ruleErrors.DiscountValue : ''}
              >
                <input
                  id="InlineRuleDiscountValue"
                  type="number"
                  min={1}
                  value={ruleForm.DiscountValue}
                  onBlur={() => setRuleTouched((p) => ({ ...p, DiscountValue: true }))}
                  onChange={(e) => setRuleForm((p) => ({ ...p, DiscountValue: e.target.value }))}
                  className={adminInputClasses(Boolean(ruleTouched.DiscountValue && ruleErrors.DiscountValue))}
                />
              </FormField>

              {ruleForm.DiscountType === 'PERCENT' && (
                <FormField
                  id="InlineRuleMaxDiscount"
                  label="Mức giảm tối đa (VNĐ)"
                  error={ruleTouched.MaxDiscount ? ruleErrors.MaxDiscount : ''}
                >
                  <input
                    id="InlineRuleMaxDiscount"
                    type="number"
                    min={0}
                    placeholder="Không giới hạn"
                    value={ruleForm.MaxDiscount}
                    onBlur={() => setRuleTouched((p) => ({ ...p, MaxDiscount: true }))}
                    onChange={(e) => setRuleForm((p) => ({ ...p, MaxDiscount: e.target.value }))}
                    className={adminInputClasses(Boolean(ruleTouched.MaxDiscount && ruleErrors.MaxDiscount))}
                  />
                </FormField>
              )}

              <FormField
                id="InlineRuleMinTickets"
                label="Số vé tối thiểu"
                error={ruleTouched.MinTickets ? ruleErrors.MinTickets : ''}
              >
                <input
                  id="InlineRuleMinTickets"
                  type="number"
                  min={1}
                  placeholder="Không giới hạn"
                  value={ruleForm.MinTickets}
                  onBlur={() => setRuleTouched((p) => ({ ...p, MinTickets: true }))}
                  onChange={(e) => setRuleForm((p) => ({ ...p, MinTickets: e.target.value }))}
                  className={adminInputClasses(Boolean(ruleTouched.MinTickets && ruleErrors.MinTickets))}
                />
              </FormField>

              <FormField
                id="InlineRuleMinOrderAmount"
                label="Đơn tối thiểu (VNĐ)"
                error={ruleTouched.MinOrderAmount ? ruleErrors.MinOrderAmount : ''}
              >
                <input
                  id="InlineRuleMinOrderAmount"
                  type="number"
                  min={0}
                  placeholder="Không yêu cầu"
                  value={ruleForm.MinOrderAmount}
                  onBlur={() => setRuleTouched((p) => ({ ...p, MinOrderAmount: true }))}
                  onChange={(e) => setRuleForm((p) => ({ ...p, MinOrderAmount: e.target.value }))}
                  className={adminInputClasses(Boolean(ruleTouched.MinOrderAmount && ruleErrors.MinOrderAmount))}
                />
              </FormField>

              <FormField id="InlineRuleDayOfWeek" label="Thứ áp dụng">
                <select
                  id="InlineRuleDayOfWeek"
                  value={ruleForm.DayOfWeek}
                  onChange={(e) => setRuleForm((p) => ({ ...p, DayOfWeek: e.target.value }))}
                  className={adminInputClasses()}
                >
                  {DAY_OF_WEEK_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField
                id="InlineRuleStartTime"
                label="Khung giờ từ"
                error={ruleTouched.StartTime ? ruleErrors.StartTime : ''}
              >
                <input
                  id="InlineRuleStartTime"
                  type="time"
                  value={ruleForm.StartTime}
                  onBlur={() => setRuleTouched((p) => ({ ...p, StartTime: true }))}
                  onChange={(e) => setRuleForm((p) => ({ ...p, StartTime: e.target.value }))}
                  className={adminInputClasses(Boolean(ruleTouched.StartTime && ruleErrors.StartTime))}
                />
              </FormField>

              <FormField
                id="InlineRuleEndTime"
                label="Khung giờ đến"
                error={ruleTouched.EndTime ? ruleErrors.EndTime : ''}
              >
                <input
                  id="InlineRuleEndTime"
                  type="time"
                  value={ruleForm.EndTime}
                  onBlur={() => setRuleTouched((p) => ({ ...p, EndTime: true }))}
                  onChange={(e) => setRuleForm((p) => ({ ...p, EndTime: e.target.value }))}
                  className={adminInputClasses(Boolean(ruleTouched.EndTime && ruleErrors.EndTime))}
                />
              </FormField>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onCancelRuleForm}
                className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#005198] px-4 py-2 text-xs font-semibold text-white hover:bg-[#337ABF] transition-colors cursor-pointer"
              >
                {editingRule ? 'Cập nhật điều kiện' : 'Lưu điều kiện'}
              </button>
            </div>
          </form>
        )}

        {/* Rules Cards */}
        {rules.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/70 p-6 text-center">
            <Percent className="mx-auto mb-2 h-7 w-7 text-gray-400" aria-hidden="true" />
            <p className="text-xs font-semibold text-gray-900">
              Chương trình chưa có điều kiện giảm giá nào
            </p>
            <p className="mt-1 text-[11px] text-gray-500">
              Thêm ít nhất một Promotion Rule để chương trình hoặc voucher đi kèm có thể áp dụng khi đặt vé.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {rules.map((rule, idx) => (
              <div
                key={rule.ruleId}
                className="rounded-xl border border-gray-200 bg-white p-4 space-y-3 transition-colors hover:border-gray-300"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-emerald-200/70 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                        Rule #{idx + 1}
                      </span>
                      <span className="font-headline text-sm font-bold text-gray-900">
                        {formatDiscountHeadline(rule)}
                      </span>
                      <StatusBadge status={promotion.Status} size="xs" />
                    </div>
                    <p className="text-[11px] text-gray-500">
                      Loại giảm giá: {DISCOUNT_TYPE_LABELS[rule.discountType] || rule.discountType}
                    </p>
                  </div>

                  <PermissionGate allowedRoles={['ADMIN']}>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onStartEditRule?.(rule)}
                        title="Sửa điều kiện"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 hover:bg-[#005198]/10 hover:text-[#005198] transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRule?.(rule)}
                        title="Xóa điều kiện"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">delete</span>
                      </button>
                    </div>
                  </PermissionGate>
                </div>

                <div className="grid grid-cols-2 gap-2.5 border-t border-gray-100 pt-2.5 text-xs sm:grid-cols-3">
                  <div>
                    <span className="block text-[11px] text-gray-500">Giảm tối đa</span>
                    <span className="font-medium text-gray-900">
                      {rule.maxDiscount != null ? formatCurrencyVND(rule.maxDiscount) : 'Không giới hạn'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-gray-500">Số vé tối thiểu</span>
                    <span className="font-medium text-gray-900">
                      {rule.minTickets != null ? `≥ ${rule.minTickets} vé` : 'Không yêu cầu'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-gray-500">Đơn tối thiểu</span>
                    <span className="font-medium text-gray-900">
                      {rule.minOrderAmount != null ? formatCurrencyVND(rule.minOrderAmount) : 'Không yêu cầu'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-gray-500">Thứ áp dụng</span>
                    <span className="font-medium text-gray-900">
                      {formatDayOfWeek(rule.dayOfWeek)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-gray-500">Khung giờ</span>
                    <span className="font-medium text-gray-900 tabular-nums">
                      {rule.startTime && rule.endTime
                        ? `${String(rule.startTime).slice(0, 5)} – ${String(rule.endTime).slice(0, 5)}`
                        : 'Cả ngày'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-gray-500">Hiệu lực</span>
                    <span className="font-medium text-gray-900 tabular-nums">
                      {formatDateVN(promotion.StartDate)} – {formatDateVN(promotion.EndDate)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
