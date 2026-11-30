import { useCallback, useEffect, useMemo, useState } from 'react';
import { createInitialAdminMockData } from '../data/adminMockSeed';
import { AdminMockContext } from './adminMockContextValue';
import {
  generateRandomCode,
  getTodayISO,
} from '../utils/adminFormatters';
import { extractQrToken } from '../utils/qrPayload';

const MOCK_STORAGE_KEY = 'vibe_cinema_admin_mock_db_v2';
const ROW_LETTERS = 'ABCDEFGHIJKLMNO'.split('');

function loadInitialDb() {
  try {
    const raw = localStorage.getItem(MOCK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.movies) && Array.isArray(parsed.accounts)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to clean seed if storage corrupted
  }
  return createInitialAdminMockData();
}

function nextId(list, key) {
  if (!Array.isArray(list) || list.length === 0) return 1;
  return Math.max(...list.map((item) => Number(item[key]) || 0)) + 1;
}

export const AdminMockProvider = ({ children }) => {
  const [db, setDb] = useState(() => loadInitialDb());

  useEffect(() => {
    try {
      localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Ignore storage quota errors in demo mode
    }
  }, [db]);

  const resetMockData = useCallback(() => {
    const fresh = createInitialAdminMockData();
    setDb(fresh);
    try {
      localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
  }, []);

  // --- MOVIES & GENRES ---
  const createMovie = useCallback((payload) => {
    let created = null;
    setDb((prev) => {
      const newMovieId = nextId(prev.movies, 'MovieID');
      created = {
        MovieID: newMovieId,
        Title: payload.Title.trim(),
        Description: (payload.Description || '').trim(),
        Duration: Number(payload.Duration),
        PosterURL: payload.PosterURL.trim(),
        TrailerURL: payload.TrailerURL.trim(),
        AgeRating: payload.AgeRating,
        ReleaseDate: payload.ReleaseDate,
        Status: payload.Status === 'UPCOMING' ? 'COMING_SOON' : payload.Status,
      };
      const newLinks = (payload.GenreIDs || []).map((gid) => ({
        MovieID: newMovieId,
        Genre_ID: Number(gid),
      }));
      return {
        ...prev,
        movies: [created, ...prev.movies],
        movieGenres: [...prev.movieGenres, ...newLinks],
      };
    });
    return { ok: true, data: created, message: 'Thêm phim mới thành công.' };
  }, []);

  const updateMovie = useCallback((movieId, payload) => {
    setDb((prev) => {
      const id = Number(movieId);
      const updatedMovies = prev.movies.map((m) =>
        m.MovieID === id
          ? {
              ...m,
              Title: payload.Title.trim(),
              Description: (payload.Description || '').trim(),
              Duration: Number(payload.Duration),
              PosterURL: payload.PosterURL.trim(),
              TrailerURL: payload.TrailerURL.trim(),
              AgeRating: payload.AgeRating,
              ReleaseDate: payload.ReleaseDate,
              Status: payload.Status === 'UPCOMING' ? 'COMING_SOON' : payload.Status,
            }
          : m
      );
      const filteredLinks = prev.movieGenres.filter((mg) => mg.MovieID !== id);
      const newLinks = (payload.GenreIDs || []).map((gid) => ({
        MovieID: id,
        Genre_ID: Number(gid),
      }));
      return {
        ...prev,
        movies: updatedMovies,
        movieGenres: [...filteredLinks, ...newLinks],
      };
    });
    return { ok: true, message: 'Cập nhật thông tin phim thành công.' };
  }, []);

  const deleteOrEndMovie = useCallback(
    (movieId, forceEndIfLinked = false) => {
      const id = Number(movieId);
      const linkedCount = db.showtimes.filter((s) => s.MovieID === id).length;
      if (linkedCount > 0 && !forceEndIfLinked) {
        return {
          ok: false,
          code: 'HAS_SHOWTIMES',
          linkedCount,
          message: `Phim đang có ${linkedCount} suất chiếu trong hệ thống, không thể xóa cứng.`,
        };
      }
      if (linkedCount > 0 && forceEndIfLinked) {
        setDb((prev) => ({
          ...prev,
          movies: prev.movies.map((m) => (m.MovieID === id ? { ...m, Status: 'ENDED' } : m)),
        }));
        return { ok: true, message: 'Đã chuyển phim sang trạng thái Ngừng chiếu (ENDED).' };
      }
      setDb((prev) => ({
        ...prev,
        movies: prev.movies.filter((m) => m.MovieID !== id),
        movieGenres: prev.movieGenres.filter((mg) => mg.MovieID !== id),
      }));
      return { ok: true, message: 'Đã xóa phim khỏi hệ thống.' };
    },
    [db.showtimes]
  );

  const createGenre = useCallback(
    (genreName) => {
      const clean = String(genreName || '').trim();
      if (!clean) return { ok: false, message: 'Tên thể loại không được để trống.' };
      if (db.genres.some((g) => g.GenreName.toLowerCase() === clean.toLowerCase())) {
        return { ok: false, message: 'Thể loại này đã tồn tại.' };
      }
      setDb((prev) => ({
        ...prev,
        genres: [...prev.genres, { Genre_ID: nextId(prev.genres, 'Genre_ID'), GenreName: clean }],
      }));
      return { ok: true, message: 'Thêm thể loại thành công.' };
    },
    [db.genres]
  );

  const deleteGenre = useCallback(
    (genreId) => {
      const id = Number(genreId);
      const inUse = db.movieGenres.some((mg) => mg.Genre_ID === id);
      if (inUse) {
        return { ok: false, message: 'Không thể xóa thể loại đang gắn với phim.' };
      }
      setDb((prev) => ({
        ...prev,
        genres: prev.genres.filter((g) => g.Genre_ID !== id),
      }));
      return { ok: true, message: 'Đã xóa thể loại.' };
    },
    [db.movieGenres]
  );

  // --- CINEMAS, ROOMS & SEATS ---
  const createCinema = useCallback((payload) => {
    setDb((prev) => ({
      ...prev,
      cinemas: [
        ...prev.cinemas,
        {
          CinemaID: nextId(prev.cinemas, 'CinemaID'),
          CinemaName: payload.CinemaName.trim(),
          Address: payload.Address.trim(),
          Status: payload.Status || 'ACTIVE',
        },
      ],
    }));
    return { ok: true, message: 'Thêm cụm rạp mới thành công.' };
  }, []);

  const updateCinema = useCallback((cinemaId, payload) => {
    const id = Number(cinemaId);
    setDb((prev) => ({
      ...prev,
      cinemas: prev.cinemas.map((c) =>
        c.CinemaID === id
          ? {
              ...c,
              CinemaName: payload.CinemaName.trim(),
              Address: payload.Address.trim(),
              Status: payload.Status,
            }
          : c
      ),
    }));
    return { ok: true, message: 'Cập nhật cụm rạp thành công.' };
  }, []);

  const createRoomWithSeats = useCallback((payload) => {
    const rowsCount = Number(payload.rowsCount) || 5;
    const colsCount = Number(payload.colsCount) || 8;
    setDb((prev) => {
      const newRoomId = nextId(prev.rooms, 'RoomID');
      let seatIdCursor = nextId(prev.seats, 'SeatID');
      const generatedSeats = [];
      for (let r = 0; r < rowsCount; r += 1) {
        const rowLetter = ROW_LETTERS[r];
        for (let c = 1; c <= colsCount; c += 1) {
          generatedSeats.push({
            SeatID: seatIdCursor,
            Row: rowLetter,
            Column: String(c),
            RoomID: newRoomId,
            isMaintenance: false,
          });
          seatIdCursor += 1;
        }
      }
      return {
        ...prev,
        rooms: [
          ...prev.rooms,
          {
            RoomID: newRoomId,
            RoomName: payload.RoomName.trim(),
            Status: payload.Status || 'ACTIVE',
            CinemaID: Number(payload.CinemaID),
          },
        ],
        seats: [...prev.seats, ...generatedSeats],
      };
    });
    return {
      ok: true,
      message: `Tạo phòng chiếu và ${rowsCount * colsCount} ghế thành công.`,
    };
  }, []);

  const updateRoom = useCallback(
    (roomId, payload) => {
      const id = Number(roomId);
      const today = getTodayISO();
      const hasActiveFutureShowtime = db.showtimes.some(
        (s) => s.RoomID === id && s.Status === 'OPEN' && s.Date >= today
      );

      setDb((prev) => {
        let nextSeats = prev.seats;
        if (!hasActiveFutureShowtime && payload.rebuildMatrix && payload.rowsCount && payload.colsCount) {
          const rowsCount = Number(payload.rowsCount);
          const colsCount = Number(payload.colsCount);
          const withoutRoomSeats = prev.seats.filter((s) => s.RoomID !== id);
          let seatIdCursor = nextId(withoutRoomSeats, 'SeatID');
          const rebuilt = [];
          for (let r = 0; r < rowsCount; r += 1) {
            const rowLetter = ROW_LETTERS[r];
            for (let c = 1; c <= colsCount; c += 1) {
              rebuilt.push({
                SeatID: seatIdCursor,
                Row: rowLetter,
                Column: String(c),
                RoomID: id,
                isMaintenance: false,
              });
              seatIdCursor += 1;
            }
          }
          nextSeats = [...withoutRoomSeats, ...rebuilt];
        }
        return {
          ...prev,
          rooms: prev.rooms.map((r) =>
            r.RoomID === id
              ? {
                  ...r,
                  RoomName: payload.RoomName.trim(),
                  Status: payload.Status,
                  CinemaID: Number(payload.CinemaID),
                }
              : r
          ),
          seats: nextSeats,
        };
      });
      return { ok: true, message: 'Cập nhật phòng chiếu thành công.' };
    },
    [db.showtimes]
  );

  const deleteRoom = useCallback(
    (roomId) => {
      const id = Number(roomId);
      const hasShowtime = db.showtimes.some((s) => s.RoomID === id);
      if (hasShowtime) {
        return {
          ok: false,
          message: 'Phòng đã có lịch chiếu phát sinh. Vui lòng chuyển sang trạng thái Bảo trì thay vì xóa.',
        };
      }
      setDb((prev) => ({
        ...prev,
        rooms: prev.rooms.filter((r) => r.RoomID !== id),
        seats: prev.seats.filter((s) => s.RoomID !== id),
      }));
      return { ok: true, message: 'Đã xóa phòng chiếu.' };
    },
    [db.showtimes]
  );

  const updateSeatConfig = useCallback(
    (seatId, patch) => {
      const sId = Number(seatId);
      const today = getTodayISO();
      const activeBookedFuture = db.showtimeSeats.filter((ss) => {
        if (ss.SeatID !== sId || (ss.Status !== 'BOOKED' && ss.Status !== 'HELD')) return false;
        const st = db.showtimes.find((x) => x.ShowtimeID === ss.ShowtimeID);
        return st && st.Status === 'OPEN' && st.Date >= today;
      });

      if (patch.isMaintenance === true && activeBookedFuture.length > 0) {
        return {
          ok: false,
          code: 'SEAT_HAS_BOOKINGS',
          message: `Ghế này đã có ${activeBookedFuture.length} suất chiếu sắp tới được khách đặt/giữ. Cần xử lý đổi vé trước khi bảo trì.`,
        };
      }

      setDb((prev) => {
        const updatedSeats = prev.seats.map((seat) =>
          seat.SeatID === sId ? { ...seat, ...patch } : seat
        );
        const targetSeat = updatedSeats.find((x) => x.SeatID === sId);
        const updatedShowtimeSeats = prev.showtimeSeats.map((ss) => {
          if (ss.SeatID !== sId) return ss;
          const st = prev.showtimes.find((x) => x.ShowtimeID === ss.ShowtimeID);
          if (!st || st.Status !== 'OPEN' || st.Date < today) return ss;
          if (ss.Status === 'BOOKED' || ss.Status === 'HELD') return ss;

          const nextStatus = targetSeat?.isMaintenance ? 'MAINTENANCE' : 'AVAILABLE';
          return { ...ss, Status: nextStatus, Price: Number(st.BasePrice) };
        });

        return {
          ...prev,
          seats: updatedSeats,
          showtimeSeats: updatedShowtimeSeats,
        };
      });

      return { ok: true, message: 'Đã cập nhật cấu hình ghế.' };
    },
    [db.showtimeSeats, db.showtimes]
  );

  // --- SHOWTIMES ---
  const createShowtime = useCallback((payload) => {
    setDb((prev) => {
      const newShowtimeId = nextId(prev.showtimes, 'ShowtimeID');
      const normalizedHour =
        payload.Start_hour.length === 5 ? `${payload.Start_hour}:00` : payload.Start_hour;
      const newShowtime = {
        ShowtimeID: newShowtimeId,
        MovieID: Number(payload.MovieID),
        RoomID: Number(payload.RoomID),
        Date: payload.Date,
        Start_hour: normalizedHour,
        BasePrice: Number(payload.BasePrice),
        Status: 'OPEN',
        cancelReason: '',
      };

      const roomSeats = prev.seats.filter((s) => s.RoomID === Number(payload.RoomID));
      let ssCursor = nextId(prev.showtimeSeats, 'Showtime_SeatID');
      const newShowtimeSeats = roomSeats.map((seat) => {
        const row = {
          Showtime_SeatID: ssCursor,
          ShowtimeID: newShowtimeId,
          SeatID: seat.SeatID,
          Status: seat.isMaintenance ? 'MAINTENANCE' : 'AVAILABLE',
          Price: Number(payload.BasePrice),
        };
        ssCursor += 1;
        return row;
      });

      return {
        ...prev,
        showtimes: [newShowtime, ...prev.showtimes],
        showtimeSeats: [...prev.showtimeSeats, ...newShowtimeSeats],
      };
    });
    return { ok: true, message: 'Tạo suất chiếu và khởi tạo sơ đồ ghế thành công.' };
  }, []);

  const updateShowtime = useCallback((showtimeId, payload) => {
    const id = Number(showtimeId);
    const normalizedHour =
      payload.Start_hour.length === 5 ? `${payload.Start_hour}:00` : payload.Start_hour;
    setDb((prev) => ({
      ...prev,
      showtimes: prev.showtimes.map((s) =>
        s.ShowtimeID === id
          ? {
              ...s,
              MovieID: Number(payload.MovieID),
              RoomID: Number(payload.RoomID),
              Date: payload.Date,
              Start_hour: normalizedHour,
              BasePrice: Number(payload.BasePrice),
              Status: payload.Status || s.Status,
            }
          : s
      ),
      showtimeSeats: prev.showtimeSeats.map((ss) => {
        if (ss.ShowtimeID !== id || ss.Status !== 'AVAILABLE') return ss;
        return {
          ...ss,
          Price: Number(payload.BasePrice),
        };
      }),
    }));
    return { ok: true, message: 'Cập nhật suất chiếu thành công.' };
  }, []);

  const cancelShowtime = useCallback(
    (showtimeId, reason = '') => {
      const id = Number(showtimeId);
      const ssIds = new Set(
        db.showtimeSeats.filter((ss) => ss.ShowtimeID === id).map((ss) => ss.Showtime_SeatID)
      );
      const impactedTickets = db.tickets.filter(
        (t) =>
          ssIds.has(t.Showtime_SeatID) &&
          (t.Status === 'VALID' || t.Status === 'PRINTED' || t.Status === 'HELD')
      );

      if (impactedTickets.length > 0 && String(reason).trim().length < 10) {
        return {
          ok: false,
          message: 'Suất chiếu đã có vé đặt, vui lòng nhập lý do hủy tối thiểu 10 ký tự.',
        };
      }

      const impactedBookingIds = new Set(impactedTickets.map((t) => t.Booking_ID));

      setDb((prev) => ({
        ...prev,
        showtimes: prev.showtimes.map((s) =>
          s.ShowtimeID === id
            ? { ...s, Status: 'CANCELLED', cancelReason: String(reason).trim() }
            : s
        ),
        tickets: prev.tickets.map((t) =>
          impactedTickets.some((it) => it.TicketID === t.TicketID)
            ? { ...t, Status: 'CANCELLED' }
            : t
        ),
        bookings: prev.bookings.map((b) =>
          impactedBookingIds.has(b.BookingID)
            ? { ...b, Status: b.Status === 'PAID' ? 'REFUNDED' : 'CANCELLED' }
            : b
        ),
        payments: prev.payments.map((p) =>
          impactedBookingIds.has(p.BookingID) && p.PaymentStatus === 'SUCCESS'
            ? { ...p, PaymentStatus: 'REFUNDED' }
            : p
        ),
        invoices: prev.invoices.map((inv) =>
          impactedBookingIds.has(inv.BookingID) ? { ...inv, Status: 'REFUNDED' } : inv
        ),
        bookingQRs: prev.bookingQRs.map((qr) =>
          impactedBookingIds.has(qr.BookingID) ? { ...qr, Status: 'Revoked' } : qr
        ),
      }));

      return {
        ok: true,
        impactedTicketsCount: impactedTickets.length,
        message:
          impactedTickets.length > 0
            ? `Đã hủy suất chiếu và chuyển ${impactedTickets.length} vé sang trạng thái Hoàn tiền / Đã hủy.`
            : 'Đã hủy suất chiếu thành công.',
      };
    },
    [db.showtimeSeats, db.tickets]
  );

  // --- PROMOTIONS ---
  const validatePromoForOrder = useCallback(
    (codeInput, subTotal, customerId = null) => {
      const clean = String(codeInput || '').trim().toUpperCase();
      if (!clean) return { ok: false, message: 'Vui lòng nhập mã khuyến mãi.' };
      const promo = db.promotions.find((p) => String(p.Code).toUpperCase() === clean);
      if (!promo) {
        return { ok: false, message: 'Mã khuyến mãi không tồn tại.' };
      }
      if (promo.Status !== 'ACTIVE') {
        return { ok: false, message: `Mã "${promo.Code}" hiện đang ở trạng thái ${promo.Status}.` };
      }
      const now = new Date();
      if (promo.StartDate && new Date(promo.StartDate) > now) {
        return { ok: false, message: 'Chương trình khuyến mãi chưa bắt đầu.' };
      }
      if (promo.EndDate && new Date(promo.EndDate) < now) {
        return { ok: false, message: 'Mã khuyến mãi đã hết hạn sử dụng.' };
      }
      if (promo.MinOrderAmount && Number(subTotal) < Number(promo.MinOrderAmount)) {
        return {
          ok: false,
          message: `Đơn hàng cần tối thiểu ${Number(promo.MinOrderAmount).toLocaleString('vi-VN')} đ (Hiện tại: ${Number(subTotal).toLocaleString('vi-VN')} đ).`,
        };
      }
      const paidBookingIds = new Set(
        db.bookings.filter((b) => b.Status === 'PAID').map((b) => b.BookingID)
      );
      const usedCount = db.bookingPromotions.filter(
        (bp) => bp.PromotionID === promo.PromotionID && paidBookingIds.has(bp.BookingID)
      ).length;

      if (promo.UsageLimit && usedCount >= Number(promo.UsageLimit)) {
        return { ok: false, message: 'Mã khuyến mãi đã hết tổng lượt sử dụng.' };
      }
      if (customerId && promo.UsagePerCustomer) {
        const custBookingIds = new Set(
          db.bookings
            .filter((b) => b.Status === 'PAID' && Number(b.CustomerID) === Number(customerId))
            .map((b) => b.BookingID)
        );
        const custUsed = db.bookingPromotions.filter(
          (bp) => bp.PromotionID === promo.PromotionID && custBookingIds.has(bp.BookingID)
        ).length;
        if (custUsed >= Number(promo.UsagePerCustomer)) {
          return { ok: false, message: 'Khách hàng này đã dùng hết lượt cho mã khuyến mãi.' };
        }
      }

      let discount;
      if (promo.DiscountType === 'PERCENT') {
        discount = (Number(subTotal) * Number(promo.DiscountValue)) / 100;
        if (promo.MaxDiscountAmount) {
          discount = Math.min(discount, Number(promo.MaxDiscountAmount));
        }
      } else {
        discount = Number(promo.DiscountValue);
      }
      discount = Math.min(Math.max(0, Math.round(discount)), Number(subTotal));

      return { ok: true, promotion: promo, discountAmount: discount };
    },
    [db.bookingPromotions, db.bookings, db.promotions]
  );

  const createPromotion = useCallback((payload) => {
    setDb((prev) => ({
      ...prev,
      promotions: [
        {
          PromotionID: nextId(prev.promotions, 'PromotionID'),
          Code: payload.Code.trim().toUpperCase(),
          PromotionName: payload.PromotionName.trim(),
          Description: (payload.Description || '').trim(),
          DiscountType: payload.DiscountType,
          DiscountValue: Number(payload.DiscountValue),
          MinOrderAmount: payload.MinOrderAmount !== '' ? Number(payload.MinOrderAmount) : 0,
          MaxDiscountAmount:
            payload.DiscountType === 'PERCENT' && payload.MaxDiscountAmount !== ''
              ? Number(payload.MaxDiscountAmount)
              : null,
          StartDate: payload.StartDate,
          EndDate: payload.EndDate,
          UsageLimit: payload.UsageLimit !== '' ? Number(payload.UsageLimit) : null,
          UsagePerCustomer:
            payload.UsagePerCustomer !== '' ? Number(payload.UsagePerCustomer) : null,
          Status: payload.Status || 'ACTIVE',
        },
        ...prev.promotions,
      ],
    }));
    return { ok: true, message: 'Tạo chương trình khuyến mãi thành công.' };
  }, []);

  const updatePromotion = useCallback((promotionId, payload) => {
    const id = Number(promotionId);
    setDb((prev) => ({
      ...prev,
      promotions: prev.promotions.map((p) =>
        p.PromotionID === id
          ? {
              ...p,
              Code: payload.Code.trim().toUpperCase(),
              PromotionName: payload.PromotionName.trim(),
              Description: (payload.Description || '').trim(),
              DiscountType: payload.DiscountType,
              DiscountValue: Number(payload.DiscountValue),
              MinOrderAmount: payload.MinOrderAmount !== '' ? Number(payload.MinOrderAmount) : 0,
              MaxDiscountAmount:
                payload.DiscountType === 'PERCENT' && payload.MaxDiscountAmount !== ''
                  ? Number(payload.MaxDiscountAmount)
                  : null,
              StartDate: payload.StartDate,
              EndDate: payload.EndDate,
              UsageLimit: payload.UsageLimit !== '' ? Number(payload.UsageLimit) : null,
              UsagePerCustomer:
                payload.UsagePerCustomer !== '' ? Number(payload.UsagePerCustomer) : null,
              Status: payload.Status,
            }
          : p
      ),
    }));
    return { ok: true, message: 'Cập nhật khuyến mãi thành công.' };
  }, []);

  const togglePromotionStatus = useCallback((promotionId) => {
    const id = Number(promotionId);
    let nextStatus = 'ACTIVE';
    setDb((prev) => ({
      ...prev,
      promotions: prev.promotions.map((p) => {
        if (p.PromotionID !== id) return p;
        nextStatus = p.Status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
        return { ...p, Status: nextStatus };
      }),
    }));
    return {
      ok: true,
      message: nextStatus === 'ACTIVE' ? 'Đã kích hoạt mã khuyến mãi.' : 'Đã tạm dừng mã khuyến mãi.',
    };
  }, []);

  // --- POS BOOKINGS, PAYMENTS, INVOICES & QR ---
  const createPosBooking = useCallback(
    ({
      showtimeId,
      showtimeSeatIds,
      customerId = null,
      promoCode = '',
      paymentMethod = 'CASH',
      staffUserId = null,
      simulateFailure = false,
    }) => {
      if (!Array.isArray(showtimeSeatIds) || showtimeSeatIds.length < 1 || showtimeSeatIds.length > 8) {
        return { ok: false, message: 'Vui lòng chọn từ 1 đến 8 ghế.' };
      }

      const showtime = db.showtimes.find((s) => s.ShowtimeID === Number(showtimeId));
      if (!showtime || showtime.Status !== 'OPEN') {
        return { ok: false, message: 'Suất chiếu không khả dụng để bán vé.' };
      }

      const room = db.rooms.find((r) => r.RoomID === showtime.RoomID);
      const selectedSs = db.showtimeSeats.filter((ss) =>
        showtimeSeatIds.includes(ss.Showtime_SeatID)
      );
      if (selectedSs.length !== showtimeSeatIds.length) {
        return { ok: false, message: 'Một số ghế chọn không hợp lệ.' };
      }
      const conflictSeat = selectedSs.find((ss) => ss.Status !== 'AVAILABLE');
      if (conflictSeat) {
        const seatMeta = db.seats.find((s) => s.SeatID === conflictSeat.SeatID);
        return {
          ok: false,
          code: 'SEAT_CONFLICT',
          conflictSeatId: conflictSeat.Showtime_SeatID,
          message: `Ghế ${seatMeta ? `${seatMeta.Row}${seatMeta.Column}` : ''} vừa được giao dịch khác đặt hoặc đang bảo trì.`,
        };
      }

      const subTotal = selectedSs.reduce((acc, s) => acc + Number(s.Price || 0), 0);
      let discountAmount = 0;
      let promoApplied = null;
      if (promoCode && promoCode.trim()) {
        const promoRes = validatePromoForOrder(promoCode, subTotal, customerId);
        if (!promoRes.ok) {
          return { ok: false, message: promoRes.message };
        }
        discountAmount = promoRes.discountAmount;
        promoApplied = promoRes.promotion;
      }

      const totalAmount = Math.max(0, subTotal - discountAmount);
      const nowIso = new Date().toISOString();
      const newBookingId = nextId(db.bookings, 'BookingID');

      if (simulateFailure) {
        const failedBooking = {
          BookingID: newBookingId,
          CustomerID: customerId ? Number(customerId) : null,
          CreatedDate: nowIso,
          ExpiredAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
          SubTotal: subTotal,
          DiscountAmount: discountAmount,
          TotalAmount: totalAmount,
          Status: 'FAILED',
          channel: 'COUNTER',
          createdByUserId: staffUserId,
          showtimeId: Number(showtimeId),
          cinemaId: room?.CinemaID || 1,
        };
        const failedPayment = {
          PaymentID: nextId(db.payments, 'PaymentID'),
          TransactionNo: generateRandomCode('POS-ERR'),
          Amount: totalAmount,
          PaymentMethod: paymentMethod,
          PaymentStatus: 'FAILED',
          PaymentDate: nowIso,
          BookingID: newBookingId,
        };
        setDb((prev) => ({
          ...prev,
          bookings: [failedBooking, ...prev.bookings],
          payments: [failedPayment, ...prev.payments],
        }));
        return {
          ok: false,
          code: 'PAYMENT_FAILED',
          data: { booking: failedBooking, payment: failedPayment },
          message:
            'Giao dịch thanh toán qua cổng QR/POS thất bại (Giả lập lỗi mạng/Gateway). Ghế đã được giữ an toàn ở trạng thái trống, bạn có thể thử thu tiền lại.',
        };
      }

      const newInvoiceId = nextId(db.invoices, 'InvoiceID');
      let ticketCursor = nextId(db.tickets, 'TicketID');
      let detailCursor = nextId(db.invoiceDetails, 'DetailID');

      const createdBooking = {
        BookingID: newBookingId,
        CustomerID: customerId ? Number(customerId) : null,
        CreatedDate: nowIso,
        ExpiredAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        SubTotal: subTotal,
        DiscountAmount: discountAmount,
        TotalAmount: totalAmount,
        Status: 'PAID',
        channel: 'COUNTER',
        createdByUserId: staffUserId,
        showtimeId: Number(showtimeId),
        cinemaId: room?.CinemaID || 1,
      };

      const createdTickets = selectedSs.map((ss) => {
        const t = {
          TicketID: ticketCursor,
          Price: ss.Price,
          Status: 'VALID',
          Showtime_SeatID: ss.Showtime_SeatID,
          Booking_ID: newBookingId,
          Barcode: generateRandomCode('TKT'),
        };
        ticketCursor += 1;
        return t;
      });

      const createdPayment = {
        PaymentID: nextId(db.payments, 'PaymentID'),
        TransactionNo: generateRandomCode(`POS-${paymentMethod}`),
        Amount: totalAmount,
        PaymentMethod: paymentMethod,
        PaymentStatus: 'SUCCESS',
        PaymentDate: nowIso,
        BookingID: newBookingId,
      };

      const createdInvoice = {
        InvoiceID: newInvoiceId,
        CreateDate: nowIso,
        Status: 'PAID',
        TotalPrice: totalAmount,
        BookingID: newBookingId,
      };

      const createdDetails = createdTickets.map((t) => {
        const d = { DetailID: detailCursor, InvoiceID: newInvoiceId, TicketID: t.TicketID };
        detailCursor += 1;
        return d;
      });

      const createdQr = {
        QRID: nextId(db.bookingQRs, 'QRID'),
        BookingID: newBookingId,
        Token: generateRandomCode('BOOKING-QR'),
        Status: 'Active',
      };

      const createdPromoLink = promoApplied
        ? [
            {
              BookingPromotionID: nextId(db.bookingPromotions, 'BookingPromotionID'),
              BookingID: newBookingId,
              PromotionID: promoApplied.PromotionID,
              DiscountAmount: discountAmount,
              AppliedAt: nowIso,
            },
          ]
        : [];

      setDb((prev) => ({
        ...prev,
        bookings: [createdBooking, ...prev.bookings],
        tickets: [...createdTickets, ...prev.tickets],
        payments: [createdPayment, ...prev.payments],
        invoices: [createdInvoice, ...prev.invoices],
        invoiceDetails: [...createdDetails, ...prev.invoiceDetails],
        bookingQRs: [createdQr, ...prev.bookingQRs],
        bookingPromotions: [...createdPromoLink, ...prev.bookingPromotions],
        showtimeSeats: prev.showtimeSeats.map((ss) =>
          showtimeSeatIds.includes(ss.Showtime_SeatID) ? { ...ss, Status: 'BOOKED' } : ss
        ),
      }));

      return {
        ok: true,
        data: {
          booking: createdBooking,
          tickets: createdTickets,
          invoice: createdInvoice,
          payment: createdPayment,
          qr: createdQr,
        },
        message: 'Đặt vé tại quầy & xuất hóa đơn thành công.',
      };
    },
    [
      db.bookingPromotions,
      db.bookingQRs,
      db.bookings,
      db.invoiceDetails,
      db.invoices,
      db.payments,
      db.rooms,
      db.seats,
      db.showtimeSeats,
      db.showtimes,
      db.tickets,
      validatePromoForOrder,
    ]
  );

  const reconcileBookingPayment = useCallback(
    (bookingId, action) => {
      const id = Number(bookingId);
      const booking = db.bookings.find((b) => b.BookingID === id);
      if (!booking) return { ok: false, message: 'Không tìm thấy đơn đặt vé.' };

      const bookingTickets = db.tickets.filter((t) => t.Booking_ID === id);
      const seatIds = bookingTickets.map((t) => t.Showtime_SeatID);
      const nowIso = new Date().toISOString();

      if (action === 'CONFIRM_PAID') {
        const conflict = db.showtimeSeats.some(
          (ss) =>
            seatIds.includes(ss.Showtime_SeatID) &&
            ss.Status === 'BOOKED' &&
            !bookingTickets.some((t) => t.Showtime_SeatID === ss.Showtime_SeatID && t.Status === 'VALID')
        );
        if (conflict) {
          return {
            ok: false,
            message: 'Một hoặc nhiều ghế của đơn này đã được bán cho giao dịch khác, không thể kích hoạt lại. Hãy thực hiện Hoàn tiền.',
          };
        }

        setDb((prev) => {
          const hasInvoice = prev.invoices.some((i) => i.BookingID === id);
          const invId = hasInvoice
            ? prev.invoices.find((i) => i.BookingID === id).InvoiceID
            : nextId(prev.invoices, 'InvoiceID');
          const nextInvoices = hasInvoice
            ? prev.invoices.map((i) => (i.BookingID === id ? { ...i, Status: 'PAID' } : i))
            : [
                {
                  InvoiceID: invId,
                  CreateDate: nowIso,
                  Status: 'PAID',
                  TotalPrice: booking.TotalAmount,
                  BookingID: id,
                },
                ...prev.invoices,
              ];

          const updatedTickets = prev.tickets.map((t) =>
            t.Booking_ID === id
              ? { ...t, Status: 'VALID', Barcode: t.Barcode || generateRandomCode('TKT') }
              : t
          );

          const hasQr = prev.bookingQRs.some((q) => q.BookingID === id && q.Status === 'Active');
          const nextQrs = hasQr
            ? prev.bookingQRs
            : [
                {
                  QRID: nextId(prev.bookingQRs, 'QRID'),
                  BookingID: id,
                  Token: generateRandomCode('BOOKING-QR'),
                  Status: 'Active',
                },
                ...prev.bookingQRs,
              ];

          return {
            ...prev,
            bookings: prev.bookings.map((b) => (b.BookingID === id ? { ...b, Status: 'PAID' } : b)),
            tickets: updatedTickets,
            invoices: nextInvoices,
            bookingQRs: nextQrs,
            payments: [
              {
                PaymentID: nextId(prev.payments, 'PaymentID'),
                TransactionNo: generateRandomCode('MANUAL-OK'),
                Amount: booking.TotalAmount,
                PaymentMethod: 'QR_PAY',
                PaymentStatus: 'SUCCESS',
                PaymentDate: nowIso,
                BookingID: id,
              },
              ...prev.payments,
            ],
            showtimeSeats: prev.showtimeSeats.map((ss) =>
              seatIds.includes(ss.Showtime_SeatID) ? { ...ss, Status: 'BOOKED' } : ss
            ),
          };
        });
        return { ok: true, message: 'Đã đối soát xác nhận thanh toán thành công và cấp vé/hóa đơn.' };
      }

      if (action === 'MARK_REFUNDED' || action === 'CANCEL_RELEASE') {
        const nextBookingStatus = action === 'MARK_REFUNDED' ? 'REFUNDED' : 'CANCELLED';
        const nextPayStatus = action === 'MARK_REFUNDED' ? 'REFUNDED' : 'FAILED';
        setDb((prev) => ({
          ...prev,
          bookings: prev.bookings.map((b) =>
            b.BookingID === id ? { ...b, Status: nextBookingStatus } : b
          ),
          tickets: prev.tickets.map((t) =>
            t.Booking_ID === id ? { ...t, Status: 'CANCELLED' } : t
          ),
          payments: prev.payments.map((p) =>
            p.BookingID === id ? { ...p, PaymentStatus: nextPayStatus } : p
          ),
          invoices: prev.invoices.map((i) =>
            i.BookingID === id ? { ...i, Status: 'REFUNDED' } : i
          ),
          bookingQRs: prev.bookingQRs.map((q) =>
            q.BookingID === id ? { ...q, Status: 'Revoked' } : q
          ),
          showtimeSeats: prev.showtimeSeats.map((ss) =>
            seatIds.includes(ss.Showtime_SeatID) ? { ...ss, Status: 'AVAILABLE' } : ss
          ),
        }));
        return {
          ok: true,
          message:
            action === 'MARK_REFUNDED'
              ? 'Đã hoàn tiền giao dịch và giải phóng ghế.'
              : 'Đã hủy đơn treo và nhả ghế về trạng thái trống.',
        };
      }

      return { ok: false, message: 'Hành động đối soát không hợp lệ.' };
    },
    [db.bookings, db.showtimeSeats, db.tickets]
  );

  const scanBookingQr = useCallback(
    (tokenInput) => {
      const clean = extractQrToken(tokenInput);
      if (!clean) return { ok: false, message: 'Vui lòng nhập hoặc quét mã QR Token.' };
      const qr = db.bookingQRs.find((q) => q.Token.toLowerCase() === clean.toLowerCase());
      if (!qr) return { ok: false, message: 'Không tìm thấy mã QR trong hệ thống.' };
      const booking = db.bookings.find((b) => b.BookingID === qr.BookingID);
      if (!booking) return { ok: false, message: 'Không tìm thấy đơn đặt vé tương ứng.' };
      if (qr.Status !== 'Active') {
        return {
          ok: false,
          data: { qr, booking },
          message: 'QR Token đã bị thu hồi hoặc đã được in vé trước đó (Revoked).',
        };
      }
      if (booking.Status !== 'PAID') {
        return {
          ok: false,
          data: { qr, booking },
          message: `Đơn đặt vé đang ở trạng thái ${booking.Status}, không thể in vé.`,
        };
      }
      return { ok: true, data: { qr, booking }, message: 'Xác thực QR hợp lệ.' };
    },
    [db.bookingQRs, db.bookings]
  );

  const confirmPrintQrTickets = useCallback((token) => {
    const clean = extractQrToken(token);
    let foundBookingId = null;
    setDb((prev) => {
      const qr = prev.bookingQRs.find((q) => q.Token.toLowerCase() === clean.toLowerCase());
      if (!qr || qr.Status !== 'Active') return prev;
      foundBookingId = qr.BookingID;
      return {
        ...prev,
        bookingQRs: prev.bookingQRs.map((q) =>
          q.QRID === qr.QRID ? { ...q, Status: 'Revoked' } : q
        ),
        tickets: prev.tickets.map((t) =>
          t.Booking_ID === qr.BookingID ? { ...t, Status: 'PRINTED' } : t
        ),
      };
    });
    if (!foundBookingId) {
      return { ok: false, message: 'QR Token không hợp lệ để xác nhận in vé.' };
    }
    return { ok: true, message: 'Đã xác nhận in vé vật lý và vô hiệu hóa mã QR.' };
  }, []);

  // --- ACCOUNTS & CUSTOMERS ---
  const createAccount = useCallback((payload) => {
    let createdAccount = null;
    let createdCustomer = null;
    setDb((prev) => {
      const newUserId = nextId(prev.accounts, 'UserID');
      createdAccount = {
        UserID: newUserId,
        FullName: payload.FullName.trim(),
        Phone: payload.Phone.trim(),
        Email: payload.Email.trim().toLowerCase(),
        DOB: payload.DOB || null,
        Gender: payload.Gender || 'Other',
        PasswordHash: payload.password || 'Vibe1234!',
        Role: payload.Role,
        accountStatus: 'ACTIVE',
        cinemaId:
          payload.Role === 'MANAGER' || payload.Role === 'STAFF'
            ? Number(payload.cinemaId)
            : null,
      };
      let nextManagers = prev.managers;
      let nextCustomers = prev.customers;
      if (payload.Role === 'MANAGER') {
        nextManagers = [
          ...prev.managers,
          {
            ManagerID: nextId(prev.managers, 'ManagerID'),
            UserID: newUserId,
            CinemaID: Number(payload.cinemaId),
          },
        ];
      }
      if (payload.Role === 'CUSTOMER') {
        createdCustomer = {
          CustomerID: nextId(prev.customers, 'CustomerID'),
          UserID: newUserId,
        };
        nextCustomers = [...prev.customers, createdCustomer];
      }
      return {
        ...prev,
        accounts: [createdAccount, ...prev.accounts],
        managers: nextManagers,
        customers: nextCustomers,
      };
    });
    return {
      ok: true,
      data: { account: createdAccount, customer: createdCustomer },
      message: 'Tạo tài khoản mới thành công.',
    };
  }, []);

  const updateAccount = useCallback((userId, payload) => {
    const id = Number(userId);
    setDb((prev) => {
      const updatedAccounts = prev.accounts.map((a) =>
        a.UserID === id
          ? {
              ...a,
              FullName: payload.FullName.trim(),
              Phone: payload.Phone.trim(),
              Email: payload.Email.trim().toLowerCase(),
              DOB: payload.DOB || null,
              Gender: payload.Gender || a.Gender,
              cinemaId:
                a.Role === 'MANAGER' || a.Role === 'STAFF'
                  ? Number(payload.cinemaId || a.cinemaId)
                  : null,
              ...(payload.password ? { PasswordHash: payload.password } : {}),
            }
          : a
      );
      const updatedManagers = prev.managers.map((m) =>
        m.UserID === id && payload.cinemaId ? { ...m, CinemaID: Number(payload.cinemaId) } : m
      );
      return {
        ...prev,
        accounts: updatedAccounts,
        managers: updatedManagers,
      };
    });
    return { ok: true, message: 'Cập nhật tài khoản thành công.' };
  }, []);

  const toggleAccountLock = useCallback(
    (userId, currentUserId) => {
      const id = Number(userId);
      if (id === Number(currentUserId)) {
        return { ok: false, message: 'Không thể tự khóa tài khoản đang đăng nhập.' };
      }
      const target = db.accounts.find((a) => a.UserID === id);
      if (!target) return { ok: false, message: 'Không tìm thấy tài khoản.' };
      if (target.Role === 'ADMIN' && target.accountStatus === 'ACTIVE') {
        const activeAdmins = db.accounts.filter(
          (a) => a.Role === 'ADMIN' && a.accountStatus === 'ACTIVE'
        );
        if (activeAdmins.length <= 1) {
          return { ok: false, message: 'Không thể khóa Admin hệ thống cuối cùng.' };
        }
      }
      const nextStatus = target.accountStatus === 'ACTIVE' ? 'LOCKED' : 'ACTIVE';
      setDb((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.UserID === id ? { ...a, accountStatus: nextStatus } : a
        ),
      }));
      return {
        ok: true,
        message: nextStatus === 'LOCKED' ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.',
      };
    },
    [db.accounts]
  );

  const resetAccountPassword = useCallback((userId, nextPassword = 'Vibe1234!') => {
    const id = Number(userId);
    setDb((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.UserID === id ? { ...a, PasswordHash: nextPassword } : a
      ),
    }));
    return {
      ok: true,
      message: `Đã cấp lại mật khẩu mặc định (${nextPassword}) thành công.`,
    };
  }, []);

  const value = useMemo(
    () => ({
      db,
      resetMockData,
      createMovie,
      updateMovie,
      deleteOrEndMovie,
      createGenre,
      deleteGenre,
      createCinema,
      updateCinema,
      createRoomWithSeats,
      updateRoom,
      deleteRoom,
      updateSeatConfig,
      createShowtime,
      updateShowtime,
      cancelShowtime,
      validatePromoForOrder,
      createPromotion,
      updatePromotion,
      togglePromotionStatus,
      createPosBooking,
      reconcileBookingPayment,
      scanBookingQr,
      confirmPrintQrTickets,
      createAccount,
      updateAccount,
      toggleAccountLock,
      resetAccountPassword,
    }),
    [
      db,
      resetMockData,
      createMovie,
      updateMovie,
      deleteOrEndMovie,
      createGenre,
      deleteGenre,
      createCinema,
      updateCinema,
      createRoomWithSeats,
      updateRoom,
      deleteRoom,
      updateSeatConfig,
      createShowtime,
      updateShowtime,
      cancelShowtime,
      validatePromoForOrder,
      createPromotion,
      updatePromotion,
      togglePromotionStatus,
      createPosBooking,
      reconcileBookingPayment,
      scanBookingQr,
      confirmPrintQrTickets,
      createAccount,
      updateAccount,
      toggleAccountLock,
      resetAccountPassword,
    ]
  );

  return <AdminMockContext.Provider value={value}>{children}</AdminMockContext.Provider>;
};
