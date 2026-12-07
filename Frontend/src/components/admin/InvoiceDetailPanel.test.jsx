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

  it('renders invoice details and triggers print/PDF callbacks', async () => {
    const user = userEvent.setup();
    const onPrint = vi.fn();
    const onExportPdf = vi.fn();

    render(
      <InvoiceDetailPanel
        selectedInvoiceId={12}
        invoice={sampleInvoice}
        onPrint={onPrint}
        onExportPdf={onExportPdf}
      />
    );

    expect(screen.getByText('INV-00012')).toBeInTheDocument();
    expect(screen.queryByText('Thông tin hóa đơn')).not.toBeInTheDocument();
    expect(screen.queryByText('Thông tin khách hàng')).not.toBeInTheDocument();
    expect(screen.getByText('Trại Giam Hạnh Phúc')).toBeInTheDocument();
    expect(screen.getByText('SAVE20')).toBeInTheDocument();
    expect(screen.getByText('A1')).toBeInTheDocument();
    expect(screen.getByText('TXN-999')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /In hóa đơn/i }));
    expect(onPrint).toHaveBeenCalledWith(34);

    await user.click(screen.getByRole('button', { name: /Xuất PDF/i }));
    expect(onExportPdf).toHaveBeenCalledWith(sampleInvoice);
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
