import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { InvoiceDetailPanel } from './InvoiceDetailPanel';

const sampleInvoice = {
  invoiceId: 12,
  createDate: '2026-11-30T10:00:00Z',
  status: 'Issued',
  totalPrice: 180000,
  booking: {
    bookingId: 34,
    status: 'Confirmed',
    createdDate: '2026-11-30T09:55:00Z',
    subTotal: 200000,
    discountAmount: 20000,
    totalAmount: 180000,
    customerName: 'Nguyễn Văn A',
    customerPhone: '0901234567',
    customerEmail: 'nguyenvana@gmail.com',
    movieTitle: 'Trại Giam Hạnh Phúc',
    cinemaName: 'Vibe Cinema Bình Tân',
    roomName: 'Phòng 1',
    showDate: '2026-12-01',
    startTime: '19:30:00',
    voucherCode: 'SAVE20',
    tickets: [
      { ticketId: 101, seatCode: 'A1', price: 100000, status: 'Unused' },
      { ticketId: 102, seatCode: 'A2', price: 100000, status: 'Unused' },
    ],
    payments: [
      {
        paymentId: 501,
        paymentMethod: 'VNPay',
        paymentStatus: 'Success',
        transactionNo: 'TXN-999',
        amount: 180000,
        paymentDate: '2026-11-30T09:59:00Z',
      },
    ],
  },
};

describe('InvoiceDetailPanel', () => {
  it('renders guidance empty state when no invoice is selected', () => {
    render(<InvoiceDetailPanel selectedInvoiceId={null} invoice={null} />);
    expect(screen.getByText('Chưa chọn hóa đơn')).toBeInTheDocument();
  });

  it('renders error state and triggers onRetry when clicking retry', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <InvoiceDetailPanel
        selectedInvoiceId={12}
        invoice={null}
        error="Lỗi kết nối máy chủ"
        onRetry={onRetry}
      />
    );

    expect(screen.getByText('Không thể tải chi tiết hóa đơn')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders 4-section detail panel, formats VN DD/MM/YYYY HH:mm, displays final total only once, and triggers callbacks', async () => {
    const user = userEvent.setup();
    const onPrint = vi.fn();
    const onExportPdf = vi.fn();
    const onClose = vi.fn();

    render(
      <InvoiceDetailPanel
        selectedInvoiceId={12}
        invoice={sampleInvoice}
        isStaff={true}
        onClose={onClose}
        onPrint={onPrint}
        onExportPdf={onExportPdf}
      />
    );

    // Header
    expect(screen.getByText('INV-00012')).toBeInTheDocument();
    expect(screen.getByText(/Phát hành:\s*30\/11\/2026 17:00/)).toBeInTheDocument();
    expect(screen.getAllByText('BK-00034').length).toBeGreaterThanOrEqual(1);

    // Block 1: Showtime, tickets & financial summary
    expect(screen.getByText('Vé đã đặt (2)')).toBeInTheDocument();
    expect(screen.getByText('Trại Giam Hạnh Phúc')).toBeInTheDocument();
    expect(screen.getByText('A1')).toBeInTheDocument();
    expect(screen.getByText('SAVE20')).toBeInTheDocument();
    expect(screen.getByText('Tổng cộng')).toBeInTheDocument();

    // Final total amount must appear ONLY ONCE (not duplicated in Payment section)
    expect(screen.getAllByText('180.000 đ')).toHaveLength(1);

    // Block 2: Payment
    expect(screen.getByText('Thanh toán')).toBeInTheDocument();
    expect(screen.getByText('VNPay')).toBeInTheDocument();
    expect(screen.getByText('TXN-999')).toBeInTheDocument();
    expect(screen.getByText('30/11/2026 16:59')).toBeInTheDocument();

    // Block 3: Customer & Booking (email masked for Staff)
    expect(screen.getByText('Khách hàng & Đơn đặt')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Văn A')).toBeInTheDocument();
    expect(screen.queryByText('nguyenvana@gmail.com')).not.toBeInTheDocument();
    expect(screen.getByText('0901234567')).toBeInTheDocument();

    // Actions
    await user.click(screen.getByRole('button', { name: /In hóa đơn/i }));
    expect(onPrint).toHaveBeenCalledWith(34);

    await user.click(screen.getByRole('button', { name: /Xuất PDF/i }));
    expect(onExportPdf).toHaveBeenCalledWith(sampleInvoice);

    await user.click(screen.getByRole('button', { name: /Đóng chi tiết hóa đơn/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('hides Print button for cancelled invoices', () => {
    render(
      <InvoiceDetailPanel
        selectedInvoiceId={12}
        invoice={{ ...sampleInvoice, status: 'Cancelled' }}
        onPrint={vi.fn()}
        onExportPdf={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: /In hóa đơn/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xuất PDF/i })).toBeInTheDocument();
  });
});
