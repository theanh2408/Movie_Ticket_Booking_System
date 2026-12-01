import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdminAuthContext } from '../../context/adminAuthContextValue';
import { PromotionDetailPanel } from './PromotionDetailPanel';

const adminAuthValue = {
  role: 'ADMIN',
  currentUser: { fullName: 'Admin', role: 'ADMIN' },
};

function renderWithAuth(ui, authVal = adminAuthValue) {
  return render(
    <AdminAuthContext.Provider value={authVal}>{ui}</AdminAuthContext.Provider>
  );
}

const samplePromo = {
  PromotionID: 5,
  Name: 'Ưu đãi cuối tuần',
  StartDate: '2026-12-01',
  EndDate: '2026-12-31',
  IsActive: true,
  IsStackable: false,
  Status: 'ACTIVE',
  VoucherCount: 1,
  TotalUsedCount: 3,
  Vouchers: [{ voucherId: 1, code: 'WEEKEND20', usedCount: 3, maxUses: 100 }],
  Rules: [
    {
      ruleId: 10,
      discountType: 'PERCENT',
      discountValue: 20,
      maxDiscount: 50000,
      minTickets: 2,
      minOrderAmount: null,
      dayOfWeek: 6,
      startTime: '09:00:00',
      endTime: '17:00:00',
    },
  ],
};

describe('PromotionDetailPanel', () => {
  it('renders guidance empty state when no promotion is selected', () => {
    renderWithAuth(<PromotionDetailPanel promotion={null} />);
    expect(screen.getByText('Chưa chọn chương trình khuyến mãi')).toBeInTheDocument();
  });

  it('renders promotion info, vouchers, rule cards, and calls onOpenAddRule for Admin', async () => {
    const user = userEvent.setup();
    const onOpenAddRule = vi.fn();

    renderWithAuth(
      <PromotionDetailPanel
        promotion={samplePromo}
        canManage={true}
        onOpenAddRule={onOpenAddRule}
      />
    );

    expect(screen.getByText('Ưu đãi cuối tuần')).toBeInTheDocument();
    expect(screen.getByText('Không cộng dồn')).toBeInTheDocument();
    expect(screen.getByText('WEEKEND20')).toBeInTheDocument();
    expect(screen.getByText('Giảm 20%')).toBeInTheDocument();
    expect(screen.getByText('Thứ 7')).toBeInTheDocument();
    expect(screen.getByText('≥ 2 vé')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Thêm điều kiện/i }));
    expect(onOpenAddRule).toHaveBeenCalledTimes(1);
  });

  it('renders empty rules state when promotion has no rules', () => {
    renderWithAuth(
      <PromotionDetailPanel
        promotion={{ ...samplePromo, Rules: [] }}
        canManage={false}
      />
    );

    expect(screen.getByText('Chương trình chưa có điều kiện giảm giá nào')).toBeInTheDocument();
  });

  it('renders inline rule form and submits via onSubmitRule', async () => {
    const user = userEvent.setup();
    const onSubmitRule = vi.fn((e) => e.preventDefault());

    renderWithAuth(
      <PromotionDetailPanel
        promotion={samplePromo}
        canManage={true}
        ruleFormOpen={true}
        ruleForm={{
          DiscountType: 'PERCENT',
          DiscountValue: '15',
          MaxDiscount: '50000',
          MinTickets: '',
          MinOrderAmount: '',
          DayOfWeek: '',
          StartTime: '',
          EndTime: '',
        }}
        setRuleForm={vi.fn()}
        setRuleTouched={vi.fn()}
        onSubmitRule={onSubmitRule}
        onCancelRuleForm={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Lưu điều kiện' }));
    expect(onSubmitRule).toHaveBeenCalledTimes(1);
  });
});
