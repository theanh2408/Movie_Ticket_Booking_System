import { addDaysISO, getTodayISO } from '../utils/adminFormatters';

const ROW_LABELS = 'ABCDEFGHIJKLMNO'.split('');

function buildRoomSeats(roomId, rows = 5, cols = 8) {
  const seats = [];
  let seatIdOffset = (roomId - 1) * 40;
  for (let r = 0; r < rows; r += 1) {
    const rowLetter = ROW_LABELS[r];
    for (let c = 1; c <= cols; c += 1) {
      seatIdOffset += 1;
      seats.push({
        SeatID: seatIdOffset,
        Row: rowLetter,
        Column: String(c),
        RoomID: roomId,
        isMaintenance: roomId === 1 && rowLetter === 'E' && c === 8,
      });
    }
  }
  return seats;
}

export function createInitialAdminMockData() {
  const today = getTodayISO();
  const yesterday = addDaysISO(today, -1);
  const twoDaysAgo = addDaysISO(today, -2);
  const threeDaysAgo = addDaysISO(today, -3);
  const tomorrow = addDaysISO(today, 1);
  const inTwoDays = addDaysISO(today, 2);

  const cinemas = [
    {
      CinemaID: 1,
      CinemaName: 'CGV Vincom Center Đồng Khởi',
      Address: '72 Lê Thánh Tôn, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
      Status: 'ACTIVE',
    },
    {
      CinemaID: 2,
      CinemaName: 'BHD Star Cineplex 3 Tháng 2',
      Address: '3C Đường 3 Tháng 2, Phường 11, Quận 10, TP. Hồ Chí Minh',
      Status: 'ACTIVE',
    },
  ];

  const genres = [
    { Genre_ID: 1, GenreName: 'Hành động' },
    { Genre_ID: 2, GenreName: 'Kinh dị' },
    { Genre_ID: 3, GenreName: 'Tình cảm' },
    { Genre_ID: 4, GenreName: 'Khoa học viễn tưởng' },
    { Genre_ID: 5, GenreName: 'Hoạt hình' },
    { Genre_ID: 6, GenreName: 'Tâm lý' },
  ];

  const movies = [
    {
      MovieID: 1,
      Title: 'Avengers: Hồi Kết',
      Description:
        'Sau những sự kiện tàn khốc của Cuộc chiến vô cực, các Avengers tập hợp một lần nữa để đảo ngược hành động của Thanos và khôi phục lại sự cân bằng cho vũ trụ.',
      Duration: 181,
      PosterURL: 'https://image.tmdb.org/t/p/w500/or06FN3Dka5tukK1e9sl16pB3iy.jpg',
      TrailerURL: 'https://www.youtube.com/watch?v=TcMBFSGVi1c',
      AgeRating: 'C13',
      ReleaseDate: '2026-04-26',
      Status: 'NOW_SHOWING',
    },
    {
      MovieID: 2,
      Title: 'Ám Ảnh Kinh Hoàng',
      Description:
        'Hai nhà điều tra hiện tượng siêu nhiên Ed và Lorraine Warren đến giúp đỡ một gia đình đang bị khủng bố bởi thế lực bóng tối trong trang trại hẻo lánh.',
      Duration: 112,
      PosterURL: 'https://image.tmdb.org/t/p/w500/wVYREutTvI2tmxr6ujrHT704wGF.jpg',
      TrailerURL: 'https://www.youtube.com/watch?v=k10ETZ41q5o',
      AgeRating: 'C18',
      ReleaseDate: '2026-06-15',
      Status: 'NOW_SHOWING',
    },
    {
      MovieID: 3,
      Title: 'Những Kẻ Khờ Mộng Mơ',
      Description:
        'Câu chuyện tình lãng mạn giữa một nghệ sĩ dương cầm nhạc jazz đầy tham vọng và một nữ diễn viên trẻ tại Los Angeles hoa lệ.',
      Duration: 128,
      PosterURL: 'https://image.tmdb.org/t/p/w500/uDO8zWDhfWwoFdKS4fzkVJt0Rf0.jpg',
      TrailerURL: 'https://www.youtube.com/watch?v=0pdqf4P9MB8',
      AgeRating: 'P',
      ReleaseDate: addDaysISO(today, 5),
      Status: 'COMING_SOON',
    },
    {
      MovieID: 4,
      Title: 'Hố Đen Tử Thần',
      Description:
        'Khi Trái Đất dần trở nên không còn thích hợp cho sự sống, một nhóm nhà thám hiểm du hành xuyên qua lỗ sâu vũ trụ để tìm ngôi nhà mới cho nhân loại.',
      Duration: 169,
      PosterURL: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
      TrailerURL: 'https://www.youtube.com/watch?v=zSWdZVtXT7E',
      AgeRating: 'C13',
      ReleaseDate: addDaysISO(today, 14),
      Status: 'COMING_SOON',
    },
    {
      MovieID: 5,
      Title: 'Oppenheimer',
      Description:
        'Tiểu sử nhà vật lý lý thuyết J. Robert Oppenheimer và vai trò của ông trong dự án Manhattan phát triển vũ khí hạt nhân.',
      Duration: 180,
      PosterURL: 'https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg',
      TrailerURL: 'https://www.youtube.com/watch?v=uYPbbksJxIg',
      AgeRating: 'C16',
      ReleaseDate: '2025-07-21',
      Status: 'ENDED',
    },
  ];

  const movieGenres = [
    { MovieID: 1, Genre_ID: 1 },
    { MovieID: 1, Genre_ID: 4 },
    { MovieID: 2, Genre_ID: 2 },
    { MovieID: 3, Genre_ID: 3 },
    { MovieID: 3, Genre_ID: 6 },
    { MovieID: 4, Genre_ID: 4 },
    { MovieID: 5, Genre_ID: 6 },
  ];

  const rooms = [
    { RoomID: 1, RoomName: 'Phòng chiếu 1', Status: 'ACTIVE', CinemaID: 1 },
    { RoomID: 2, RoomName: 'Phòng chiếu 2', Status: 'ACTIVE', CinemaID: 1 },
    { RoomID: 3, RoomName: 'Phòng chiếu 1', Status: 'ACTIVE', CinemaID: 2 },
    { RoomID: 4, RoomName: 'Phòng chiếu 2', Status: 'MAINTENANCE', CinemaID: 2 },
  ];

  const seats = [
    ...buildRoomSeats(1, 5, 8),
    ...buildRoomSeats(2, 5, 8),
    ...buildRoomSeats(3, 5, 8),
    ...buildRoomSeats(4, 5, 8),
  ];

  const showtimes = [
    {
      ShowtimeID: 1,
      Start_hour: '09:30:00',
      Date: today,
      BasePrice: 85000,
      Status: 'OPEN',
      MovieID: 1,
      RoomID: 1,
      cancelReason: '',
    },
    {
      ShowtimeID: 2,
      Start_hour: '14:00:00',
      Date: today,
      BasePrice: 90000,
      Status: 'OPEN',
      MovieID: 1,
      RoomID: 1,
      cancelReason: '',
    },
    {
      ShowtimeID: 3,
      Start_hour: '19:30:00',
      Date: today,
      BasePrice: 95000,
      Status: 'OPEN',
      MovieID: 2,
      RoomID: 1,
      cancelReason: '',
    },
    {
      ShowtimeID: 4,
      Start_hour: '15:30:00',
      Date: today,
      BasePrice: 85000,
      Status: 'OPEN',
      MovieID: 2,
      RoomID: 2,
      cancelReason: '',
    },
    {
      ShowtimeID: 5,
      Start_hour: '20:30:00',
      Date: today,
      BasePrice: 95000,
      Status: 'OPEN',
      MovieID: 1,
      RoomID: 2,
      cancelReason: '',
    },
    {
      ShowtimeID: 6,
      Start_hour: '16:00:00',
      Date: today,
      BasePrice: 85000,
      Status: 'OPEN',
      MovieID: 1,
      RoomID: 3,
      cancelReason: '',
    },
    {
      ShowtimeID: 7,
      Start_hour: '20:00:00',
      Date: today,
      BasePrice: 90000,
      Status: 'CANCELLED',
      MovieID: 2,
      RoomID: 3,
      cancelReason: 'Sự cố bảo trì hệ thống âm thanh Dolby phòng 1 tại BHD 3/2.',
    },
    {
      ShowtimeID: 8,
      Start_hour: '10:00:00',
      Date: tomorrow,
      BasePrice: 85000,
      Status: 'OPEN',
      MovieID: 1,
      RoomID: 1,
      cancelReason: '',
    },
    {
      ShowtimeID: 9,
      Start_hour: '14:30:00',
      Date: tomorrow,
      BasePrice: 90000,
      Status: 'OPEN',
      MovieID: 2,
      RoomID: 2,
      cancelReason: '',
    },
    {
      ShowtimeID: 10,
      Start_hour: '18:30:00',
      Date: inTwoDays,
      BasePrice: 95000,
      Status: 'OPEN',
      MovieID: 1,
      RoomID: 3,
      cancelReason: '',
    },
  ];

  // Generate Showtime_Seat rows for every showtime
  const showtimeSeats = [];
  let ssId = 1;
  const bookedSeatLookup = new Map();
  // Showtime 1: C3, C4, C5 booked (Booking 1); D4, D5 booked (Booking 2)
  bookedSeatLookup.set('1-C-3', 'BOOKED');
  bookedSeatLookup.set('1-C-4', 'BOOKED');
  bookedSeatLookup.set('1-C-5', 'BOOKED');
  bookedSeatLookup.set('1-D-4', 'BOOKED');
  bookedSeatLookup.set('1-D-5', 'BOOKED');
  // Showtime 3: B4, B5 held by pending booking 4
  bookedSeatLookup.set('3-B-4', 'HELD');
  bookedSeatLookup.set('3-B-5', 'HELD');
  // Showtime 6 (Cinema 2): C4, C5 booked (Booking 5)
  bookedSeatLookup.set('6-C-4', 'BOOKED');
  bookedSeatLookup.set('6-C-5', 'BOOKED');

  for (const st of showtimes) {
    const roomSeats = seats.filter((s) => s.RoomID === st.RoomID);
    for (const seat of roomSeats) {
      const key = `${st.ShowtimeID}-${seat.Row}-${seat.Column}`;
      let status = seat.isMaintenance ? 'MAINTENANCE' : bookedSeatLookup.get(key) || 'AVAILABLE';
      showtimeSeats.push({
        Showtime_SeatID: ssId,
        ShowtimeID: st.ShowtimeID,
        SeatID: seat.SeatID,
        Status: status,
        Price: Number(st.BasePrice),
      });
      ssId += 1;
    }
  }

  const findSS = (showtimeId, row, col) => {
    const st = showtimes.find((s) => s.ShowtimeID === showtimeId);
    const seat = seats.find((x) => x.RoomID === st.RoomID && x.Row === row && x.Column === col);
    return showtimeSeats.find((ss) => ss.ShowtimeID === showtimeId && ss.SeatID === seat.SeatID);
  };

  const accounts = [
    {
      UserID: 1,
      FullName: 'Trần Bảo Lâm (Admin)',
      Phone: '0901000001',
      Email: 'admin@vibecinema.vn',
      DOB: '1992-01-15',
      Gender: 'Male',
      PasswordHash: 'Admin123!',
      Role: 'ADMIN',
      accountStatus: 'ACTIVE',
      cinemaId: null,
    },
    {
      UserID: 2,
      FullName: 'Nguyễn Minh Quân',
      Phone: '0902000002',
      Email: 'manager.q1@vibecinema.vn',
      DOB: '1994-05-12',
      Gender: 'Male',
      PasswordHash: 'Manager123!',
      Role: 'MANAGER',
      accountStatus: 'ACTIVE',
      cinemaId: 1,
    },
    {
      UserID: 3,
      FullName: 'Trần Thu Hà',
      Phone: '0903000003',
      Email: 'manager.q10@vibecinema.vn',
      DOB: '1995-08-22',
      Gender: 'Female',
      PasswordHash: 'Manager123!',
      Role: 'MANAGER',
      accountStatus: 'ACTIVE',
      cinemaId: 2,
    },
    {
      UserID: 4,
      FullName: 'Lê Hoàng Nam',
      Phone: '0904000004',
      Email: 'staff.q1@vibecinema.vn',
      DOB: '2001-03-10',
      Gender: 'Male',
      PasswordHash: 'Staff123!',
      Role: 'STAFF',
      accountStatus: 'ACTIVE',
      cinemaId: 1,
    },
    {
      UserID: 5,
      FullName: 'Phạm Ngọc Mai',
      Phone: '0905000005',
      Email: 'staff.q10@vibecinema.vn',
      DOB: '2002-11-04',
      Gender: 'Female',
      PasswordHash: 'Staff123!',
      Role: 'STAFF',
      accountStatus: 'ACTIVE',
      cinemaId: 2,
    },
    {
      UserID: 6,
      FullName: 'Đỗ Văn Hùng',
      Phone: '0906000006',
      Email: 'staff.locked@vibecinema.vn',
      DOB: '2000-06-18',
      Gender: 'Male',
      PasswordHash: 'Staff123!',
      Role: 'STAFF',
      accountStatus: 'LOCKED',
      cinemaId: 1,
    },
    {
      UserID: 7,
      FullName: 'Nguyễn Văn An',
      Phone: '0901234567',
      Email: 'a@example.com',
      DOB: '2003-05-20',
      Gender: 'Male',
      PasswordHash: 'Example123!',
      Role: 'CUSTOMER',
      accountStatus: 'ACTIVE',
      cinemaId: null,
    },
    {
      UserID: 8,
      FullName: 'Trần Thị Mỹ Linh',
      Phone: '0912345678',
      Email: 'linh.tran@example.com',
      DOB: '1999-09-14',
      Gender: 'Female',
      PasswordHash: 'Customer123!',
      Role: 'CUSTOMER',
      accountStatus: 'ACTIVE',
      cinemaId: null,
    },
    {
      UserID: 9,
      FullName: 'Lê Quốc Khánh',
      Phone: '0987654321',
      Email: 'khanh.le@example.com',
      DOB: '1997-12-01',
      Gender: 'Male',
      PasswordHash: 'Customer123!',
      Role: 'CUSTOMER',
      accountStatus: 'ACTIVE',
      cinemaId: null,
    },
    {
      UserID: 10,
      FullName: 'Võ Tuấn Minh',
      Phone: '0933445566',
      Email: 'minh.vo@example.com',
      DOB: '2001-02-28',
      Gender: 'Male',
      PasswordHash: 'Customer123!',
      Role: 'CUSTOMER',
      accountStatus: 'LOCKED',
      cinemaId: null,
    },
  ];

  const managers = [
    { ManagerID: 1, UserID: 2, CinemaID: 1 },
    { ManagerID: 2, UserID: 3, CinemaID: 2 },
  ];

  const customers = [
    { CustomerID: 1, UserID: 7 },
    { CustomerID: 2, UserID: 8 },
    { CustomerID: 3, UserID: 9 },
    { CustomerID: 4, UserID: 10 },
  ];

  const promotions = [
    {
      PromotionID: 1,
      Code: 'VIBE50K',
      PromotionName: 'Giảm 50K cho đơn từ 200K',
      Description: 'Áp dụng cho hóa đơn đặt vé từ 200.000đ tại quầy và trực tuyến.',
      DiscountType: 'FIXED',
      DiscountValue: 50000,
      MinOrderAmount: 200000,
      MaxDiscountAmount: null,
      StartDate: `${threeDaysAgo}T00:00`,
      EndDate: `${addDaysISO(today, 30)}T23:59`,
      UsageLimit: 100,
      UsagePerCustomer: 2,
      Status: 'ACTIVE',
    },
    {
      PromotionID: 2,
      Code: 'SUMMER20',
      PromotionName: 'Ưu đãi Thành viên giảm 20%',
      Description: 'Giảm 20% tối đa 40.000đ cho đơn từ 150.000đ.',
      DiscountType: 'PERCENT',
      DiscountValue: 20,
      MinOrderAmount: 150000,
      MaxDiscountAmount: 40000,
      StartDate: `${threeDaysAgo}T00:00`,
      EndDate: `${addDaysISO(today, 15)}T23:59`,
      UsageLimit: 50,
      UsagePerCustomer: 1,
      Status: 'ACTIVE',
    },
    {
      PromotionID: 3,
      Code: 'WEEKEND15',
      PromotionName: 'Cuối tuần rộn ràng 15%',
      Description: 'Tạm dừng chờ kích hoạt dịp cuối tuần tới.',
      DiscountType: 'PERCENT',
      DiscountValue: 15,
      MinOrderAmount: 0,
      MaxDiscountAmount: 30000,
      StartDate: `${today}T00:00`,
      EndDate: `${addDaysISO(today, 20)}T23:59`,
      UsageLimit: 80,
      UsagePerCustomer: 2,
      Status: 'INACTIVE',
    },
    {
      PromotionID: 4,
      Code: 'OPENING2025',
      PromotionName: 'Khai trương cụm rạp mới',
      Description: 'Chương trình đã hết hạn.',
      DiscountType: 'FIXED',
      DiscountValue: 30000,
      MinOrderAmount: 100000,
      MaxDiscountAmount: null,
      StartDate: '2025-10-01T00:00',
      EndDate: '2025-12-31T23:59',
      UsageLimit: 200,
      UsagePerCustomer: 1,
      Status: 'EXPIRED',
    },
  ];

  const ss1c3 = findSS(1, 'C', '3');
  const ss1c4 = findSS(1, 'C', '4');
  const ss1c5 = findSS(1, 'C', '5');
  const ss1d4 = findSS(1, 'D', '4');
  const ss1d5 = findSS(1, 'D', '5');
  const ss3b4 = findSS(3, 'B', '4');
  const ss3b5 = findSS(3, 'B', '5');
  const ss6c4 = findSS(6, 'C', '4');
  const ss6c5 = findSS(6, 'C', '5');
  const ss2a1 = findSS(2, 'A', '1');
  const ss2a2 = findSS(2, 'A', '2');
  const ss7c1 = findSS(7, 'C', '1');
  const ss7c2 = findSS(7, 'C', '2');

  const bookings = [
    {
      BookingID: 1,
      CustomerID: 1,
      CreatedDate: `${today}T08:15:00`,
      ExpiredAt: `${today}T08:25:00`,
      SubTotal: 255000,
      DiscountAmount: 50000,
      TotalAmount: 205000,
      Status: 'PAID',
      channel: 'ONLINE',
      createdByUserId: null,
      showtimeId: 1,
      cinemaId: 1,
    },
    {
      BookingID: 2,
      CustomerID: 2,
      CreatedDate: `${today}T08:40:00`,
      ExpiredAt: `${today}T08:50:00`,
      SubTotal: 170000,
      DiscountAmount: 0,
      TotalAmount: 170000,
      Status: 'PAID',
      channel: 'COUNTER',
      createdByUserId: 4,
      showtimeId: 1,
      cinemaId: 1,
    },
    {
      BookingID: 3,
      CustomerID: 3,
      CreatedDate: `${today}T09:10:00`,
      ExpiredAt: `${today}T09:20:00`,
      SubTotal: 180000,
      DiscountAmount: 0,
      TotalAmount: 180000,
      Status: 'FAILED',
      channel: 'ONLINE',
      createdByUserId: null,
      showtimeId: 2,
      cinemaId: 1,
    },
    {
      BookingID: 4,
      CustomerID: 1,
      CreatedDate: new Date().toISOString(),
      ExpiredAt: new Date(Date.now() + 8 * 60 * 1000).toISOString(),
      SubTotal: 190000,
      DiscountAmount: 0,
      TotalAmount: 190000,
      Status: 'PENDING',
      channel: 'ONLINE',
      createdByUserId: null,
      showtimeId: 3,
      cinemaId: 1,
    },
    {
      BookingID: 5,
      CustomerID: 2,
      CreatedDate: `${yesterday}T14:20:00`,
      ExpiredAt: `${yesterday}T14:30:00`,
      SubTotal: 170000,
      DiscountAmount: 34000,
      TotalAmount: 136000,
      Status: 'PAID',
      channel: 'ONLINE',
      createdByUserId: null,
      showtimeId: 6,
      cinemaId: 2,
    },
    {
      BookingID: 6,
      CustomerID: 3,
      CreatedDate: `${twoDaysAgo}T18:05:00`,
      ExpiredAt: `${twoDaysAgo}T18:15:00`,
      SubTotal: 180000,
      DiscountAmount: 0,
      TotalAmount: 180000,
      Status: 'REFUNDED',
      channel: 'ONLINE',
      createdByUserId: null,
      showtimeId: 7,
      cinemaId: 2,
    },
  ];

  const tickets = [
    {
      TicketID: 1,
      Price: ss1c3.Price,
      Status: 'VALID',
      Showtime_SeatID: ss1c3.Showtime_SeatID,
      Booking_ID: 1,
      Barcode: 'TKT-20261116-0001',
    },
    {
      TicketID: 2,
      Price: ss1c4.Price,
      Status: 'VALID',
      Showtime_SeatID: ss1c4.Showtime_SeatID,
      Booking_ID: 1,
      Barcode: 'TKT-20261116-0002',
    },
    {
      TicketID: 13,
      Price: ss1c5.Price,
      Status: 'VALID',
      Showtime_SeatID: ss1c5.Showtime_SeatID,
      Booking_ID: 1,
      Barcode: 'TKT-20261116-0013',
    },
    {
      TicketID: 3,
      Price: ss1d4.Price,
      Status: 'PRINTED',
      Showtime_SeatID: ss1d4.Showtime_SeatID,
      Booking_ID: 2,
      Barcode: 'TKT-20261116-0003',
    },
    {
      TicketID: 4,
      Price: ss1d5.Price,
      Status: 'PRINTED',
      Showtime_SeatID: ss1d5.Showtime_SeatID,
      Booking_ID: 2,
      Barcode: 'TKT-20261116-0004',
    },
    {
      TicketID: 5,
      Price: ss2a1.Price,
      Status: 'CANCELLED',
      Showtime_SeatID: ss2a1.Showtime_SeatID,
      Booking_ID: 3,
      Barcode: null,
    },
    {
      TicketID: 6,
      Price: ss2a2.Price,
      Status: 'CANCELLED',
      Showtime_SeatID: ss2a2.Showtime_SeatID,
      Booking_ID: 3,
      Barcode: null,
    },
    {
      TicketID: 7,
      Price: ss3b4.Price,
      Status: 'HELD',
      Showtime_SeatID: ss3b4.Showtime_SeatID,
      Booking_ID: 4,
      Barcode: null,
    },
    {
      TicketID: 8,
      Price: ss3b5.Price,
      Status: 'HELD',
      Showtime_SeatID: ss3b5.Showtime_SeatID,
      Booking_ID: 4,
      Barcode: null,
    },
    {
      TicketID: 9,
      Price: ss6c4.Price,
      Status: 'VALID',
      Showtime_SeatID: ss6c4.Showtime_SeatID,
      Booking_ID: 5,
      Barcode: 'TKT-20261115-0009',
    },
    {
      TicketID: 10,
      Price: ss6c5.Price,
      Status: 'VALID',
      Showtime_SeatID: ss6c5.Showtime_SeatID,
      Booking_ID: 5,
      Barcode: 'TKT-20261115-0010',
    },
    {
      TicketID: 11,
      Price: ss7c1.Price,
      Status: 'CANCELLED',
      Showtime_SeatID: ss7c1.Showtime_SeatID,
      Booking_ID: 6,
      Barcode: 'TKT-20261114-0011',
    },
    {
      TicketID: 12,
      Price: ss7c2.Price,
      Status: 'CANCELLED',
      Showtime_SeatID: ss7c2.Showtime_SeatID,
      Booking_ID: 6,
      Barcode: 'TKT-20261114-0012',
    },
  ];

  const payments = [
    {
      PaymentID: 1,
      TransactionNo: 'VNPAY-20261116-88412',
      Amount: 205000,
      PaymentMethod: 'VNPAY',
      PaymentStatus: 'SUCCESS',
      PaymentDate: `${today}T08:17:00`,
      BookingID: 1,
    },
    {
      PaymentID: 2,
      TransactionNo: 'POS-CASH-0002',
      Amount: 170000,
      PaymentMethod: 'CASH',
      PaymentStatus: 'SUCCESS',
      PaymentDate: `${today}T08:41:00`,
      BookingID: 2,
    },
    {
      PaymentID: 3,
      TransactionNo: 'VNPAY-ERR-99012',
      Amount: 180000,
      PaymentMethod: 'VNPAY',
      PaymentStatus: 'FAILED',
      PaymentDate: `${today}T09:13:00`,
      BookingID: 3,
    },
    {
      PaymentID: 4,
      TransactionNo: 'QR-WAIT-77210',
      Amount: 190000,
      PaymentMethod: 'QR_PAY',
      PaymentStatus: 'PENDING',
      PaymentDate: new Date().toISOString(),
      BookingID: 4,
    },
    {
      PaymentID: 5,
      TransactionNo: 'MOMO-20261115-31245',
      Amount: 136000,
      PaymentMethod: 'MOMO',
      PaymentStatus: 'SUCCESS',
      PaymentDate: `${yesterday}T14:23:00`,
      BookingID: 5,
    },
    {
      PaymentID: 6,
      TransactionNo: 'VNPAY-20261114-10291',
      Amount: 180000,
      PaymentMethod: 'VNPAY',
      PaymentStatus: 'REFUNDED',
      PaymentDate: `${twoDaysAgo}T18:08:00`,
      BookingID: 6,
    },
  ];

  const invoices = [
    {
      InvoiceID: 1,
      CreateDate: `${today}T08:17:00`,
      Status: 'PAID',
      TotalPrice: 205000,
      BookingID: 1,
    },
    {
      InvoiceID: 2,
      CreateDate: `${today}T08:41:00`,
      Status: 'PAID',
      TotalPrice: 170000,
      BookingID: 2,
    },
    {
      InvoiceID: 3,
      CreateDate: `${yesterday}T14:23:00`,
      Status: 'PAID',
      TotalPrice: 136000,
      BookingID: 5,
    },
    {
      InvoiceID: 4,
      CreateDate: `${twoDaysAgo}T18:08:00`,
      Status: 'REFUNDED',
      TotalPrice: 180000,
      BookingID: 6,
    },
  ];

  const invoiceDetails = [
    { DetailID: 1, InvoiceID: 1, TicketID: 1 },
    { DetailID: 2, InvoiceID: 1, TicketID: 2 },
    { DetailID: 9, InvoiceID: 1, TicketID: 13 },
    { DetailID: 3, InvoiceID: 2, TicketID: 3 },
    { DetailID: 4, InvoiceID: 2, TicketID: 4 },
    { DetailID: 5, InvoiceID: 3, TicketID: 9 },
    { DetailID: 6, InvoiceID: 3, TicketID: 10 },
    { DetailID: 7, InvoiceID: 4, TicketID: 11 },
    { DetailID: 8, InvoiceID: 4, TicketID: 12 },
  ];

  const bookingQRs = [
    {
      QRID: 1,
      BookingID: 1,
      Token: 'BOOKING-QR-ACTIVE-1001',
      Status: 'Active',
    },
    {
      QRID: 2,
      BookingID: 2,
      Token: 'BOOKING-QR-USED-1002',
      Status: 'Revoked',
    },
    {
      QRID: 3,
      BookingID: 5,
      Token: 'BOOKING-QR-ACTIVE-1005',
      Status: 'Active',
    },
    {
      QRID: 4,
      BookingID: 6,
      Token: 'BOOKING-QR-REVOKED-1006',
      Status: 'Revoked',
    },
  ];

  const bookingPromotions = [
    {
      BookingPromotionID: 1,
      BookingID: 1,
      PromotionID: 1,
      DiscountAmount: 50000,
      AppliedAt: `${today}T08:16:00`,
    },
    {
      BookingPromotionID: 2,
      BookingID: 5,
      PromotionID: 2,
      DiscountAmount: 34000,
      AppliedAt: `${yesterday}T14:21:00`,
    },
  ];

  return {
    cinemas,
    genres,
    movies,
    movieGenres,
    rooms,
    seats,
    showtimes,
    showtimeSeats,
    accounts,
    managers,
    customers,
    promotions,
    bookings,
    tickets,
    payments,
    invoices,
    invoiceDetails,
    bookingQRs,
    bookingPromotions,
  };
}
