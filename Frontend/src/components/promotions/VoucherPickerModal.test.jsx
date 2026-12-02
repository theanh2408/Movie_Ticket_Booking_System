import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VoucherPickerModal } from './VoucherPickerModal';
import bookingApi from '../../api/bookingApi';

vi.mock('../../api/bookingApi', () => ({
  default: {
    getAvailableVouchers: vi.fn(),
  },
}));

describe('VoucherPickerModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders eligible vouchers first and ineligible vouchers with reason below, and selects voucher via callback', async () => {
    bookingApi.getAvailableVouchers.mockResolvedValue({
      success: true,
      data: [
        {
          voucherId: 1,
          code: 'WEEKEND20',
          promotionId: 10,
          promotionName: 'Ưu đãi cuối tuần',
          expiresAt: '2026-12-31T16:59:59Z',
          isEligible: true,
          estimatedDiscount: 50000,
          estimatedFinalAmount: 220000,
          ineligibleReason: null,
          rules: [{ discountType: 'PERCENT', discountValue: 20, maxDiscount: 50000 }],
        },
        {
          voucherId: 2,
          code: 'BIGORDER',
          promotionId: 11,
          promotionName: 'Đơn lớn giảm sâu',
          expiresAt: '2026-12-31T16:59:59Z',
          isEligible: false,
          estimatedDiscount: 0,
          estimatedFinalAmount: 270000,
          ineligibleReason: 'Đơn hiện tại chưa đạt điều kiện: đơn hàng tối thiểu 300.000đ (cần thêm 30.000đ).',
          rules: [{ discountType: 'FIXED', discountValue: 80000, minOrderAmount: 300000 }],
        },
      ],
    });

    const onSelectVoucher = vi.fn().mockResolvedValue(true);
    const onClose = vi.fn();

    render(
      <VoucherPickerModal
        open={true}
        onClose={onClose}
        customerId={7}
        bookingId={99}
        appliedPromo={null}
        isApplying={false}
        onSelectVoucher={onSelectVoucher}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('WEEKEND20')).toBeInTheDocument();
    });

    expect(screen.getByText('BIGORDER')).toBeInTheDocument();
    expect(
      screen.getByText(/đơn hàng tối thiểu 300\.000đ \(cần thêm 30\.000đ\)/i)
    ).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Chọn voucher' }));

    expect(onSelectVoucher).toHaveBeenCalledWith('WEEKEND20');
    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('shows empty state when no public vouchers exist', async () => {
    bookingApi.getAvailableVouchers.mockResolvedValue({ success: true, data: [] });

    render(
      <VoucherPickerModal
        open={true}
        onClose={vi.fn()}
        customerId={7}
        bookingId={99}
        appliedPromo={null}
        isApplying={false}
        onSelectVoucher={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(
        screen.getByText('Hiện chưa có voucher công khai nào khả dụng')
      ).toBeInTheDocument();
    });
  });
});
