import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PosCounterPanel } from './PosCounterPanel';

const baseProps = {
  nowShowingMovies: [],
  availableDates: [],
  dateShowtimes: [],
  posShowtimeSeats: [],
  selectedSsIds: [1, 2],
  selectedSeatObjects: [
    { Showtime_SeatID: 1, SeatID: 1, Row: 'A', Column: 1, Price: 100000 },
    { Showtime_SeatID: 2, SeatID: 2, Row: 'A', Column: 2, Price: 100000 },
  ],
  onSelectMovie: vi.fn(),
  onSelectDate: vi.fn(),
  onSelectShowtime: vi.fn(),
  onToggleSeat: vi.fn(),
  onRemoveSeat: vi.fn(),
  onClearSeats: vi.fn(),
  onCustomerPhoneQueryChange: vi.fn(),
  onSelectCustomer: vi.fn(),
  onOpenQuickCustomer: vi.fn(),
  onPromoCodeInputChange: vi.fn(),
  onApplyPromo: vi.fn(),
  onRemovePromo: vi.fn(),
  onRemoveAllPromos: vi.fn(),
  onPaymentMethodChange: vi.fn(),
  onCashReceivedChange: vi.fn(),
  onCheckout: vi.fn(),
  posSubTotal: 200000,
  posDiscount: 35000,
  posTotalAmount: 165000,
};

describe('PosCounterPanel multi-voucher UI', () => {
  it('renders multiple applied vouchers with individual discounts and removes only the clicked voucher', async () => {
    const user = userEvent.setup();
    const onRemovePromo = vi.fn();
    const onRemoveAllPromos = vi.fn();

    render(
      <PosCounterPanel
        {...baseProps}
        onRemovePromo={onRemovePromo}
        onRemoveAllPromos={onRemoveAllPromos}
        appliedVouchers={[
          {
            voucherId: 1,
            promotionId: 10,
            code: 'STACK10P',
            promotionName: 'Giảm 10%',
            isStackable: true,
            discountAmount: 20000,
          },
          {
            voucherId: 2,
            promotionId: 11,
            code: 'STACK15K',
            promotionName: 'Giảm 15k',
            isStackable: true,
            discountAmount: 15000,
          },
        ]}
      />
    );

    expect(screen.getByText('2/5 mã')).toBeInTheDocument();
    expect(screen.getByText('STACK10P')).toBeInTheDocument();
    expect(screen.getByText('STACK15K')).toBeInTheDocument();
    expect(screen.getByText('Giảm giá khuyến mãi (2 mã):')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Gỡ mã STACK10P' }));
    expect(onRemovePromo).toHaveBeenCalledTimes(1);
    expect(onRemovePromo).toHaveBeenCalledWith('STACK10P');

    await user.click(screen.getByRole('button', { name: 'Gỡ tất cả' }));
    expect(onRemoveAllPromos).toHaveBeenCalledTimes(1);
  });

  it('disables voucher input and apply button when 5 vouchers are applied', () => {
    const fiveVouchers = Array.from({ length: 5 }, (_, idx) => ({
      voucherId: idx + 1,
      promotionId: idx + 10,
      code: `STK${idx + 1}`,
      promotionName: `Promo ${idx + 1}`,
      isStackable: true,
      discountAmount: 10000,
    }));

    render(<PosCounterPanel {...baseProps} appliedVouchers={fiveVouchers} posDiscount={50000} posTotalAmount={150000} />);

    expect(screen.getByText('5/5 mã')).toBeInTheDocument();
    expect(screen.getByLabelText('Nhập mã khuyến mãi')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();
  });
});
