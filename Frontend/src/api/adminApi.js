import adminAxiosClient from '../services/adminAxiosClient';

const adminApi = {
  // Auth & Profile
  login: (data) => adminAxiosClient.post('/auth/login', data),
  logout: () => adminAxiosClient.post('/auth/logout'),
  getProfile: () => adminAxiosClient.get('/profile'),
  updateMe: (data) => adminAxiosClient.patch('/auth/me', data),
  changePassword: (data) => adminAxiosClient.patch('/auth/me/password', data),

  // Statistics
  getRevenueStats: (params) => adminAxiosClient.get('/statistics/revenue', { params }),
  getTicketsSoldStats: (params) => adminAxiosClient.get('/statistics/tickets-sold', { params }),
  getOccupancyStats: (params) => adminAxiosClient.get('/statistics/occupancy', { params }),
  getRevenueByMovieStats: (params) => adminAxiosClient.get('/statistics/revenue-by-movie', { params }),
  getShowtimePerformanceStats: (params) =>
    adminAxiosClient.get('/statistics/showtime-performance', { params }),
  exportStatisticsCsv: (params) =>
    adminAxiosClient.get('/statistics/export', { params, responseType: 'blob' }),

  // Cinemas
  getCinemas: () => adminAxiosClient.get('/admin/cinemas'),
  createCinema: (data) => adminAxiosClient.post('/admin/cinemas', data),
  updateCinema: (id, data) => adminAxiosClient.put(`/admin/cinemas/${id}`, data),
  updateCinemaStatus: (id, status) =>
    adminAxiosClient.patch(`/admin/cinemas/${id}/status`, { status }),

  // Genres
  getGenres: () => adminAxiosClient.get('/admin/genres'),
  createGenre: (data) => adminAxiosClient.post('/admin/genres', data),
  updateGenre: (id, data) => adminAxiosClient.put(`/admin/genres/${id}`, data),
  deleteGenre: (id) => adminAxiosClient.delete(`/admin/genres/${id}`),

  // Movies
  getAdminMovies: (params) => adminAxiosClient.get('/admin/movies', { params }),
  getPublicMovies: (params) => adminAxiosClient.get('/movies', { params }),
  createMovie: (formData) =>
    adminAxiosClient.post('/admin/movies', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  updateMovie: (id, formData) =>
    adminAxiosClient.put(`/admin/movies/${id}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  updateMovieStatus: (id, status) =>
    adminAxiosClient.patch(`/admin/movies/${id}/status`, { status }),
  deleteMovie: (id) => adminAxiosClient.delete(`/admin/movies/${id}`),

  // Rooms & Seats
  getRooms: (params) => adminAxiosClient.get('/rooms', { params }),
  getPublicCinemaRooms: (cinemaId) => adminAxiosClient.get(`/cinemas/${cinemaId}/rooms`),
  getRoom: (id) => adminAxiosClient.get(`/rooms/${id}`),
  createRoom: (data) => adminAxiosClient.post('/rooms', data),
  updateRoom: (id, data) => adminAxiosClient.put(`/rooms/${id}`, data),
  deleteRoom: (id) => adminAxiosClient.delete(`/rooms/${id}`),
  getRoomSeatMap: (roomId) => adminAxiosClient.get(`/rooms/${roomId}/seat-map`),
  createSeat: (roomId, data) => adminAxiosClient.post(`/rooms/${roomId}/seats`, data),
  bulkCreateSeats: (roomId, data) => adminAxiosClient.post(`/rooms/${roomId}/seats/bulk`, data),
  updateSeat: (seatId, data) => adminAxiosClient.put(`/seats/${seatId}`, data),
  deleteSeat: (seatId) => adminAxiosClient.delete(`/seats/${seatId}`),

  // Showtimes
  getAdminShowtimes: (params) => adminAxiosClient.get('/admin/showtimes', { params }),
  getPublicShowtimes: (params) => adminAxiosClient.get('/showtimes', { params }),
  getShowtime: (id) => adminAxiosClient.get(`/admin/showtimes/${id}`),
  createShowtime: (data) => adminAxiosClient.post('/admin/showtimes', data),
  updateShowtime: (id, data) => adminAxiosClient.put(`/admin/showtimes/${id}`, data),
  updateShowtimeStartTime: (id, data) =>
    adminAxiosClient.put(`/admin/showtimes/${id}/start-time`, data),
  cancelShowtime: (id, data) =>
    adminAxiosClient.post(`/admin/showtimes/${id}/cancel`, data || null),
  getShowtimeSeatMap: (id) => adminAxiosClient.get(`/admin/showtimes/${id}/seat-map`),
  getPublicShowtimeSeats: (id) => adminAxiosClient.get(`/showtimes/${id}/seats`),
  setShowtimeSeatStatus: (showtimeId, seatId, status) =>
    adminAxiosClient.put(`/admin/showtimes/${showtimeId}/seats/${seatId}/status`, { status }),

  // Bookings, Counter Bookings, QR Checking, Invoices & Payments
  getBookings: (params) => adminAxiosClient.get('/bookings', { params }),
  getBooking: (id) => adminAxiosClient.get(`/bookings/${id}`),
  refundBooking: (id) => adminAxiosClient.post(`/bookings/${id}/refund`),
  createCounterBooking: (data) => adminAxiosClient.post('/counter-bookings', data),
  scanQr: (token) =>
    adminAxiosClient.get(`/ticket-checking/qr/${encodeURIComponent(token)}`),
  printQrTickets: (token) =>
    adminAxiosClient.post(`/ticket-checking/qr/${encodeURIComponent(token)}/print`),
  getInvoices: (params) => adminAxiosClient.get('/invoices', { params }),
  getInvoice: (id) => adminAxiosClient.get(`/invoices/${id}`),
  exportInvoice: (id, format = 'pdf') =>
    adminAxiosClient.get(`/invoices/${id}/export`, {
      params: { format },
      responseType: 'blob',
    }),
  cancelInvoice: (id) => adminAxiosClient.put(`/invoices/${id}/cancel`),
  getPayments: (params) => adminAxiosClient.get('/payments', { params }),

  // Promotions
  getPromotions: (params) => adminAxiosClient.get('/promotions', { params }),
  createPromotion: (data) => adminAxiosClient.post('/promotions', data),
  updatePromotion: (id, data) => adminAxiosClient.put(`/promotions/${id}`, data),
  deletePromotion: (id) => adminAxiosClient.delete(`/promotions/${id}`),
  updatePromotionStatus: (id, status) =>
    adminAxiosClient.patch(`/promotions/${id}/status`, { status }),
  validatePromotion: (data) => adminAxiosClient.post('/promotions/validate', data),

  // Accounts, Staff & Customers
  getAccounts: (params) => adminAxiosClient.get('/accounts', { params }),
  createAccount: (data) => adminAxiosClient.post('/accounts', data),
  updateAccount: (userId, data) => adminAxiosClient.put(`/accounts/${userId}`, data),
  updateAccountStatus: (userId, status) =>
    adminAxiosClient.patch(`/accounts/${userId}/status`, { status }),
  deleteAccount: (userId) => adminAxiosClient.delete(`/accounts/${userId}`),
  changeAccountRole: (userId, data) =>
    adminAxiosClient.put(`/accounts/${userId}/role`, data),
  getStaff: (params) => adminAxiosClient.get('/staff', { params }),
  createStaff: (data) => adminAxiosClient.post('/staff', data),
  updateStaff: (userId, data) => adminAxiosClient.put(`/staff/${userId}`, data),
  deleteStaff: (userId) => adminAxiosClient.delete(`/staff/${userId}`),
  getCustomers: (params) => adminAxiosClient.get('/admin/customers', { params }),
  createCustomer: (data) => adminAxiosClient.post('/admin/customers', data),
  updateCustomer: (userId, data) => adminAxiosClient.put(`/admin/customers/${userId}`, data),
  deleteCustomer: (userId) => adminAxiosClient.delete(`/admin/customers/${userId}`),
};

export default adminApi;
