import axiosClient from '../services/axiosClient';

const bookingApi = {
  // Luồng B: Tạo đơn đặt vé (Pending) và giữ ghế trong 10 phút (chưa tạo Payment/QR/Invoice)
  createBooking: (customerId, data, idempotencyKey = null) => {
    const config = idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {};
    return axiosClient.post(`/customers/${customerId}/bookings`, data, config);
  },

  // Luồng C: Xem thử 1 hoặc nhiều mã khuyến mãi cộng dồn cho đơn Pending (không ghi DB)
  previewPromotion: (customerId, bookingId, codeOrCodes) => {
    const payload = Array.isArray(codeOrCodes)
      ? { codes: codeOrCodes }
      : { code: codeOrCodes };
    return axiosClient.post(
      `/customers/${customerId}/bookings/${bookingId}/promotion/preview`,
      payload
    );
  },

  // Lấy danh sách voucher công khai khả dụng / không đủ điều kiện cho đơn Pending (chỉ đọc, không ghi DB)
  getAvailableVouchers: (customerId, bookingId, selectedCodes = []) => {
    const params =
      Array.isArray(selectedCodes) && selectedCodes.length > 0
        ? { selectedCodes: selectedCodes.join(',') }
        : undefined;
    return axiosClient.get(`/customers/${customerId}/bookings/${bookingId}/vouchers`, { params });
  },

  // Luồng D: Nhả ghế ngay khi quay lại bước 2 từ bước 3 (idempotent)
  releaseBooking: (customerId, bookingId) => {
    return axiosClient.post(`/customers/${customerId}/bookings/${bookingId}/release`);
  },

  // Luồng E: Xác nhận & Thanh toán (lúc này mới tạo Payment, VoucherUsage, QR, Invoice)
  payBooking: (customerId, bookingId, payload) => {
    return axiosClient.post(`/customers/${customerId}/bookings/${bookingId}/pay`, payload);
  },

  // Lấy chi tiết đơn đặt vé
  getBookingDetail: (customerId, bookingId) => {
    return axiosClient.get(`/customers/${customerId}/bookings/${bookingId}`);
  },

  // Lấy lịch sử vé đã thanh toán
  getBookingHistory: (customerId) => {
    return axiosClient.get(`/customers/${customerId}/bookings/history`);
  },

  // Lấy lịch sử giao dịch (hóa đơn Confirmed + Success/Pending) theo JWT khách hàng đang đăng nhập
  getTransactionHistory: () => {
    return axiosClient.get('/customers/me/transactions');
  },

  // Lấy chi tiết 1 hóa đơn giao dịch theo InvoiceID (legacy)
  getTransactionDetail: (invoiceId) => {
    return axiosClient.get(`/customers/me/transactions/${invoiceId}`);
  },

  // Lấy chi tiết hóa đơn & mã QR vé theo customerId + invoiceId (chỉ đọc)
  getInvoiceDetail: (customerId, invoiceId, config = {}) => {
    return axiosClient.get(`/customers/${customerId}/invoices/${invoiceId}`, config);
  },

  // Hủy vé trong vòng 30 phút sau khi thanh toán thành công
  cancelBooking: (customerId, bookingId) => {
    return axiosClient.post(`/customers/${customerId}/bookings/${bookingId}/cancel`);
  },

  // Áp dụng mã khuyến mãi cho đơn Pending (legacy)
  applyPromotion: (customerId, bookingId, code) => {
    return axiosClient.post(`/customers/${customerId}/bookings/${bookingId}/promotion`, { code });
  },

  // Tạo hoặc xuất hóa đơn (Issued) cho đơn Confirmed
  createInvoice: (customerId, bookingId) => {
    return axiosClient.post(`/customers/${customerId}/bookings/${bookingId}/invoice`);
  },

  // Hoàn tất thanh toán mô phỏng (legacy)
  completePaymentMock: (paymentAttemptId, result = 'Success') => {
    return axiosClient.post(`/payments/mock/${paymentAttemptId}/complete`, { result });
  },
};

export default bookingApi;
