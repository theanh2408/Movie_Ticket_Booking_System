/**
 * Chuyển đổi dữ liệu chi tiết hóa đơn từ API khách hàng (GET /api/customers/{customerId}/invoices/{invoiceId})
 * sang cấu trúc bundle dùng chung cho component InvoicePrintPreview (nhất quán với Admin).
 * Không tính toán lại tiền — giữ nguyên các giá trị từ Backend.
 */
export function buildCustomerInvoicePrintBundle(invoiceDetail) {
  if (!invoiceDetail) return null;

  const seats = Array.isArray(invoiceDetail.seats) ? invoiceDetail.seats : [];

  return {
    booking: {
      BookingID: invoiceDetail.bookingId,
      CreatedDate: invoiceDetail.createDate,
      SubTotal: invoiceDetail.subTotal ?? invoiceDetail.totalPrice ?? 0,
      DiscountAmount: invoiceDetail.discountAmount ?? 0,
      TotalAmount: invoiceDetail.totalAmount ?? invoiceDetail.totalPrice ?? 0,
    },
    invoice: {
      InvoiceID: invoiceDetail.invoiceId,
      CreateDate: invoiceDetail.createDate,
    },
    payment: {
      PaymentMethod: invoiceDetail.paymentMethod || '—',
      TransactionNo: invoiceDetail.transactionNo || '—',
    },
    movie: {
      Title: invoiceDetail.movie?.title || '—',
    },
    cinema: {
      CinemaName: invoiceDetail.showtime?.cinemaName || 'Hệ thống rạp Vibe Cinema',
      Address: invoiceDetail.showtime?.cinemaAddress || '',
    },
    room: {
      RoomName: invoiceDetail.showtime?.roomName || '—',
    },
    showtime: {
      Date: invoiceDetail.showtime?.date || '',
      Start_hour: invoiceDetail.showtime?.startHour || '',
    },
    customerAccount: {
      FullName: invoiceDetail.customerName || 'Khách hàng',
      Phone: invoiceDetail.customerPhone || '—',
    },
    tickets: seats.map((s) => ({
      TicketID: s.ticketId,
      Barcode: s.barcode || '',
      seatLabel: s.seatLabel || '—',
      Status: s.ticketStatus || 'Unused',
      Price: s.price ?? 0,
    })),
  };
}
