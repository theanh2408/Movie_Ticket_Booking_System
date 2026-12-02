import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildPromotionSummary,
  clearCheckoutPreviewPromo,
  clearSuggestedPromoCode,
  formatDiscountHighlight,
  formatRuleBenefitText,
  formatRuleConditions,
  getPromotionStatusMeta,
  readCheckoutPreviewPromo,
  readCheckoutPreviewPromos,
  readSuggestedPromoCode,
  saveCheckoutPreviewPromo,
  saveCheckoutPreviewPromos,
  saveSuggestedPromoCode,
} from './promotionFormatters';

describe('promotionFormatters', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('formats discount highlights in natural Vietnamese without technical field names', () => {
    expect(formatDiscountHighlight({ discountType: 'PERCENT', discountValue: 20 })).toBe('Giảm 20%');
    expect(formatDiscountHighlight({ discountType: 'FIXED', discountValue: 50000 })).toBe(
      'Giảm 50.000 VNĐ'
    );
    expect(formatDiscountHighlight({ discountType: 'FIXED_PRICE', discountValue: 65000 })).toBe(
      'Đồng giá 65.000 VNĐ/vé'
    );
  });

  it('formats only configured PromotionRule conditions into natural language', () => {
    const conditions = formatRuleConditions({
      discountType: 'PERCENT',
      discountValue: 20,
      maxDiscount: 50000,
      minOrderAmount: 200000,
      minTickets: 2,
      dayOfWeek: 6,
      startTime: '09:00:00',
      endTime: '12:00:00',
    });

    expect(conditions).toEqual([
      'Đơn hàng tối thiểu 200.000 VNĐ.',
      'Yêu cầu tối thiểu 2 vé trong một đơn hàng.',
      'Mức giảm tối đa 50.000 VNĐ.',
      'Áp dụng cho các suất chiếu vào Thứ 7.',
      'Áp dụng cho khung giờ chiếu từ 09:00 đến 12:00.',
    ]);

    const emptyConditions = formatRuleConditions({
      discountType: 'FIXED',
      discountValue: 30000,
      maxDiscount: null,
      minOrderAmount: null,
      minTickets: null,
      dayOfWeek: null,
      startTime: null,
      endTime: null,
    });
    expect(emptyConditions).toEqual([]);
  });

  it('builds benefit text and promotion summary accurately', () => {
    expect(
      formatRuleBenefitText({ discountType: 'PERCENT', discountValue: 15, maxDiscount: 40000 })
    ).toBe('Giảm 15% giá trị đơn hàng (tối đa 40.000 VNĐ)');

    const summary = buildPromotionSummary({
      name: 'Ưu đãi cuối tuần',
      rules: [
        {
          discountType: 'PERCENT',
          discountValue: 20,
          maxDiscount: 50000,
          minOrderAmount: 200000,
        },
      ],
    });

    expect(summary.highlight).toBe('Giảm 20%');
    expect(summary.summaryCondition).toContain('200.000 VNĐ');
  });

  it('maps lifecycle statuses correctly', () => {
    expect(getPromotionStatusMeta('Ongoing').label).toBe('Đang diễn ra');
    expect(getPromotionStatusMeta('Upcoming').label).toBe('Sắp diễn ra');
    expect(getPromotionStatusMeta('Ended').label).toBe('Đã kết thúc');
  });

  it('persists and clears suggested and checkout preview promo codes', () => {
    saveSuggestedPromoCode(' weekend20 ');
    expect(readSuggestedPromoCode()).toBe('WEEKEND20');
    clearSuggestedPromoCode();
    expect(readSuggestedPromoCode()).toBe('');

    saveCheckoutPreviewPromo(42, 'sale50k');
    expect(readCheckoutPreviewPromo(42)).toBe('SALE50K');
    saveCheckoutPreviewPromos(42, ['stack10', 'bonus20k']);
    expect(readCheckoutPreviewPromos(42)).toEqual(['STACK10', 'BONUS20K']);
    clearCheckoutPreviewPromo(42);
    expect(readCheckoutPreviewPromo(42)).toBe('');
    expect(readCheckoutPreviewPromos(42)).toEqual([]);
  });
});
