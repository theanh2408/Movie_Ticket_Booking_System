import { describe, expect, it } from 'vitest';
import { buildCustomerInvoicePrintBundle } from './invoicePrintBundle';

describe('buildCustomerInvoicePrintBundle', () => {
  it('maps customer invoice detail DTO to Admin InvoicePrintPreview bundle without altering amounts', () => {
    const detail = {
      invoiceId: 42,
      bookingId: 108,
      createDate: '2026-12-01T10:15:00Z',
      subTotal: 200000,
      discountAmount: 30000,
      totalAmount: 170000,
      totalPrice: 170000,
      paymentMethod: 'VNPAY',
      transactionNo: 'VNP123456',
      customerName: 'Nguyễn Văn A',
      customerPhone: '0901234567',
      movie: { title: 'Đảo Độc Đắc' },
      showtime: {
        cinemaName: 'Vibe Cinema Bình Tân',
        cinemaAddress: '123 Đường Số 7, Bình Tân',
        roomName: 'Phòng 2',
        date: '2026-12-01',
        startHour: '19:30',
      },
      seats: [
        { ticketId: 501, barcode: 'BC-501', seatLabel: 'A1', ticketStatus: 'Unused', price: 100000 },
        { ticketId: 502, barcode: 'BC-502', seatLabel: 'A2', ticketStatus: 'Unused', price: 100000 },
      ],
    };

    const bundle = buildCustomerInvoicePrintBundle(detail);
    expect(bundle.invoice.InvoiceID).toBe(42);
    expect(bundle.booking.BookingID).toBe(108);
    expect(bundle.booking.SubTotal).toBe(200000);
    expect(bundle.booking.DiscountAmount).toBe(30000);
    expect(bundle.booking.TotalAmount).toBe(170000);
    expect(bundle.customerAccount).toEqual({ FullName: 'Nguyễn Văn A', Phone: '0901234567' });
    expect(bundle.cinema.CinemaName).toBe('Vibe Cinema Bình Tân');
    expect(bundle.room.RoomName).toBe('Phòng 2');
    expect(bundle.tickets).toHaveLength(2);
    expect(bundle.tickets[0]).toEqual({
      TicketID: 501,
      Barcode: 'BC-501',
      seatLabel: 'A1',
      Status: 'Unused',
      Price: 100000,
    });
  });

  it('returns null when invoiceDetail is falsy', () => {
    expect(buildCustomerInvoicePrintBundle(null)).toBeNull();
  });
});
