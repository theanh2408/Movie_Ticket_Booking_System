import { formatDateDDMMYYYY } from './dateFormatter';

const SUGGESTED_PROMO_KEY = 'vibe_suggested_promo_code';
const CHECKOUT_PREVIEW_PROMO_PREFIX = 'vibe_checkout_preview_promo_';

const VIETNAMESE_DAYS = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
};

export const formatVndAmount = (amount) => {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '0 VNĐ';
  return `${Math.round(num).toLocaleString('vi-VN')} VNĐ`;
};

export const formatTimeHHmm = (timeValue) => {
  if (!timeValue) return '';
  const str = String(timeValue).trim();
  const match = str.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return str;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
};

export const normalizeDiscountType = (discountType) => {
  const normalized = String(discountType || '').trim().toUpperCase();
  if (normalized === 'PERCENTAGE' || normalized === 'PERCENT') return 'PERCENT';
  if (normalized === 'FIXED_AMOUNT' || normalized === 'AMOUNT' || normalized === 'FIXED') return 'FIXED';
  if (normalized === 'FIXED_PRICE' || normalized === 'FLAT_PRICE') return 'FIXED_PRICE';
  return normalized;
};

/**
 * Mức ưu đãi ngắn gọn để gắn lên badge/header card (ngôn ngữ tự nhiên, không dùng tên field kỹ thuật).
 */
export const formatDiscountHighlight = (rule) => {
  if (!rule) return 'Ưu đãi đặc biệt';
  const type = normalizeDiscountType(rule.discountType);
  const val = Number(rule.discountValue) || 0;

  if (type === 'PERCENT') {
    const pct = Number.isInteger(val) ? val : Number(val.toFixed(1));
    return `Giảm ${pct}%`;
  }
  if (type === 'FIXED') {
    return `Giảm ${formatVndAmount(val)}`;
  }
  if (type === 'FIXED_PRICE') {
    return `Đồng giá ${formatVndAmount(val)}/vé`;
  }
  return 'Ưu đãi đặc biệt';
};

/**
 * Mô tả mức ưu đãi đầy đủ cho một PromotionRule.
 */
export const formatRuleBenefitText = (rule) => {
  if (!rule) return 'Ưu đãi áp dụng cho đơn đặt vé';
  const type = normalizeDiscountType(rule.discountType);
  const val = Number(rule.discountValue) || 0;
  const maxDisc = Number(rule.maxDiscount);

  if (type === 'PERCENT') {
    const pct = Number.isInteger(val) ? val : Number(val.toFixed(1));
    if (Number.isFinite(maxDisc) && maxDisc > 0) {
      return `Giảm ${pct}% giá trị đơn hàng (tối đa ${formatVndAmount(maxDisc)})`;
    }
    return `Giảm ${pct}% giá trị đơn hàng`;
  }
  if (type === 'FIXED') {
    return `Giảm trực tiếp ${formatVndAmount(val)} trên tổng đơn hàng`;
  }
  if (type === 'FIXED_PRICE') {
    if (Number.isFinite(maxDisc) && maxDisc > 0) {
      return `Đồng giá vé ${formatVndAmount(val)}/vé (giảm tối đa ${formatVndAmount(maxDisc)})`;
    }
    return `Đồng giá vé ${formatVndAmount(val)}/vé`;
  }
  return 'Ưu đãi đặc biệt cho đơn đặt vé';
};

/**
 * Diễn giải các điều kiện áp dụng thực sự tồn tại trong một PromotionRule thành ngôn ngữ tự nhiên.
 * Không tự tạo điều kiện không có trong dữ liệu.
 */
export const formatRuleConditions = (rule) => {
  if (!rule) return [];
  const conditions = [];

  if (rule.minOrderAmount != null && Number(rule.minOrderAmount) > 0) {
    conditions.push(`Đơn hàng tối thiểu ${formatVndAmount(rule.minOrderAmount)}.`);
  }

  if (rule.minTickets != null && Number(rule.minTickets) > 0) {
    conditions.push(`Yêu cầu tối thiểu ${Number(rule.minTickets)} vé trong một đơn hàng.`);
  }

  if (rule.maxDiscount != null && Number(rule.maxDiscount) > 0) {
    conditions.push(`Mức giảm tối đa ${formatVndAmount(rule.maxDiscount)}.`);
  }

  if (rule.dayOfWeek != null && VIETNAMESE_DAYS[Number(rule.dayOfWeek)]) {
    conditions.push(`Áp dụng cho các suất chiếu vào ${VIETNAMESE_DAYS[Number(rule.dayOfWeek)]}.`);
  }

  if (rule.startTime && rule.endTime) {
    conditions.push(
      `Áp dụng cho khung giờ chiếu từ ${formatTimeHHmm(rule.startTime)} đến ${formatTimeHHmm(rule.endTime)}.`
    );
  }

  return conditions;
};

/**
 * Chọn rule nổi bật nhất để hiển thị trên Promotion Card.
 */
export const pickHeadlineRule = (rules) => {
  if (!Array.isArray(rules) || rules.length === 0) return null;
  return [...rules].sort((a, b) => {
    const typeA = normalizeDiscountType(a.discountType);
    const typeB = normalizeDiscountType(b.discountType);
    const scoreA = typeA === 'PERCENT' ? Number(a.discountValue) * 1000 : Number(a.discountValue);
    const scoreB = typeB === 'PERCENT' ? Number(b.discountValue) * 1000 : Number(b.discountValue);
    return scoreB - scoreA;
  })[0];
};

/**
 * Tạo mô tả ngắn & điều kiện tóm tắt từ dữ liệu thực tế của Promotion.
 */
export const buildPromotionSummary = (promotion) => {
  const rules = Array.isArray(promotion?.rules) ? promotion.rules : [];
  const headlineRule = pickHeadlineRule(rules);
  const highlight = formatDiscountHighlight(headlineRule);

  const benefitDesc = headlineRule
    ? formatRuleBenefitText(headlineRule)
    : 'Chương trình ưu đãi dành cho khách hàng đặt vé tại Vibe Cinema.';

  const extraRulesNote =
    rules.length > 1 ? ` Chương trình có ${rules.length} mức ưu đãi tùy theo điều kiện đơn hàng.` : '';

  const customDescription =
    typeof promotion?.description === 'string' ? promotion.description.trim() : '';
  const shortDescription = customDescription || `${benefitDesc}.${extraRulesNote}`;

  const rawConditions = rules.flatMap((r) => formatRuleConditions(r));
  const uniqueConditions = [...new Set(rawConditions)];
  const summaryCondition =
    uniqueConditions.length > 0
      ? uniqueConditions.slice(0, 2).join(' ')
      : 'Áp dụng cho mọi suất chiếu trong thời gian chương trình.';

  return {
    highlight,
    shortDescription,
    summaryCondition,
    allConditions: uniqueConditions,
  };
};

export const formatDateRangeVi = (startDate, endDate) => {
  const start = startDate ? formatDateDDMMYYYY(startDate) : '—';
  const end = endDate ? formatDateDDMMYYYY(endDate) : '—';
  return `${start} – ${end}`;
};

export const getPromotionStatusMeta = (lifecycleStatus) => {
  const normalized = String(lifecycleStatus || '').trim().toLowerCase();
  if (normalized === 'ongoing') {
    return {
      key: 'ongoing',
      label: 'Đang diễn ra',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dotClass: 'bg-emerald-500',
    };
  }
  if (normalized === 'upcoming') {
    return {
      key: 'upcoming',
      label: 'Sắp diễn ra',
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      dotClass: 'bg-amber-500',
    };
  }
  return {
    key: 'ended',
    label: 'Đã kết thúc',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  };
};

// ===== Suggested promo code (PromotionDetail -> Checkout) =====

export const saveSuggestedPromoCode = (code) => {
  const cleaned = String(code || '').trim().toUpperCase();
  if (!cleaned) return;
  try {
    sessionStorage.setItem(SUGGESTED_PROMO_KEY, cleaned);
  } catch {
    // no-op
  }
};

export const readSuggestedPromoCode = () => {
  try {
    return sessionStorage.getItem(SUGGESTED_PROMO_KEY) || '';
  } catch {
    return '';
  }
};

export const clearSuggestedPromoCode = () => {
  try {
    sessionStorage.removeItem(SUGGESTED_PROMO_KEY);
  } catch {
    // no-op
  }
};

// ===== Previewed promo codes persistence per bookingId (reload resilience on Checkout) =====

export const saveCheckoutPreviewPromos = (bookingId, codes) => {
  const id = Number(bookingId);
  const normalized = (Array.isArray(codes) ? codes : [codes])
    .map((c) => String(c || '').trim().toUpperCase())
    .filter(Boolean);
  if (!id) return;
  try {
    if (normalized.length === 0) {
      sessionStorage.removeItem(`${CHECKOUT_PREVIEW_PROMO_PREFIX}${id}`);
    } else {
      sessionStorage.setItem(`${CHECKOUT_PREVIEW_PROMO_PREFIX}${id}`, JSON.stringify(normalized));
    }
  } catch {
    // no-op
  }
};

export const readCheckoutPreviewPromos = (bookingId) => {
  const id = Number(bookingId);
  if (!id) return [];
  try {
    const raw = sessionStorage.getItem(`${CHECKOUT_PREVIEW_PROMO_PREFIX}${id}`);
    if (!raw) return [];
    if (raw.startsWith('[')) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.map((c) => String(c || '').trim().toUpperCase()).filter(Boolean)
        : [];
    }
    const single = raw.trim().toUpperCase();
    return single ? [single] : [];
  } catch {
    return [];
  }
};

export const saveCheckoutPreviewPromo = (bookingId, code) => {
  saveCheckoutPreviewPromos(bookingId, [code]);
};

export const readCheckoutPreviewPromo = (bookingId) => {
  return readCheckoutPreviewPromos(bookingId)[0] || '';
};

export const clearCheckoutPreviewPromo = (bookingId) => {
  const id = Number(bookingId);
  if (!id) return;
  try {
    sessionStorage.removeItem(`${CHECKOUT_PREVIEW_PROMO_PREFIX}${id}`);
  } catch {
    // no-op
  }
};
