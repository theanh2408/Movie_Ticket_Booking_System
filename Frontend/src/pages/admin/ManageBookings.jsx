import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QrCode, ReceiptText, Store } from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { PermissionGate } from '../../components/admin/PermissionGate';
import { FilterBar } from '../../components/admin/FilterBar';
import { DataTable } from '../../components/admin/DataTable';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { DetailDrawer } from '../../components/admin/DetailDrawer';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import { FormModal } from '../../components/admin/FormModal';
import { FormField } from '../../components/admin/FormField';
import { InvoicePrintPreview } from '../../components/admin/InvoicePrintPreview';
import { PosStepper } from '../../components/admin/PosStepper';
import { PosCounterPanel } from '../../components/admin/PosCounterPanel';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useAdminMock } from '../../context/adminMockContextValue';
import { useToast } from '../../context/toastContextValue';
import {
  formatBookingCode,
  formatCurrencyVND,
  formatDateTimeVN,
  formatInvoiceCode,
  maskEmail,
} from '../../utils/adminFormatters';
import { validateAccountForm } from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';

export const ManageBookings = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentUser, role, assignedCinemaId } = useAdminAuth();
  const {
    db,
    createPosBooking,
    validatePromoForOrder,
    reconcileBookingPayment,
    scanBookingQr,
    confirmPrintQrTickets,
    createAccount,
  } = useAdminMock();
  const { success, error: toastError, warning } = useToast();

  const initialTab = searchParams.get('tab') || 'pos';
  const [activeTab, setActiveTab] = useState(
    ['pos', 'lookup', 'qr'].includes(initialTab) ? initialTab : 'pos'
  );

  const isAdmin = role === 'ADMIN';
  const canReconcile = role === 'ADMIN' || role === 'MANAGER';
  const isStaff = role === 'STAFF';

  const scopedCinemaId = !isAdmin && assignedCinemaId ? Number(assignedCinemaId) : null;

  // --- POS STATE ---
  const openShowtimes = useMemo(() => {
    const seatCountsByShowtime = new Map();
    for (const ss of db.showtimeSeats) {
      const entry = seatCountsByShowtime.get(ss.ShowtimeID) || { available: 0, total: 0 };
      entry.total += 1;
      if (ss.Status === 'AVAILABLE') entry.available += 1;
      seatCountsByShowtime.set(ss.ShowtimeID, entry);
    }

    return db.showtimes
      .filter((s) => s.Status === 'OPEN')
      .map((s) => {
        const movie = db.movies.find((m) => m.MovieID === s.MovieID);
        const room = db.rooms.find((r) => r.RoomID === s.RoomID);
        const cinema = room ? db.cinemas.find((c) => c.CinemaID === room.CinemaID) : null;
        const counts = seatCountsByShowtime.get(s.ShowtimeID) || { available: 0, total: 0 };
        return {
          ...s,
          movieTitle: movie?.Title || '—',
          roomName: room?.RoomName || '—',
          cinemaId: room?.CinemaID || null,
          cinemaName: cinema?.CinemaName || '—',
          availableSeats: counts.available,
          totalSeats: counts.total,
        };
      })
      .filter((s) => (scopedCinemaId ? s.cinemaId === scopedCinemaId : true))
      .sort((a, b) => `${a.Date} ${a.Start_hour}`.localeCompare(`${b.Date} ${b.Start_hour}`));
  }, [db.cinemas, db.movies, db.rooms, db.showtimeSeats, db.showtimes, scopedCinemaId]);

  const nowShowingMovies = useMemo(() => {
    const genreMap = new Map(db.genres.map((g) => [g.Genre_ID, g.GenreName]));
    return db.movies
      .filter((m) => m.Status === 'NOW_SHOWING')
      .map((m) => {
        const genreNames = db.movieGenres
          .filter((mg) => mg.MovieID === m.MovieID)
          .map((mg) => genreMap.get(mg.Genre_ID))
          .filter(Boolean);
        const movieOpenShowtimes = openShowtimes.filter((s) => s.MovieID === m.MovieID);
        return {
          ...m,
          genreNames,
          openShowtimeCount: movieOpenShowtimes.length,
        };
      });
  }, [db.genres, db.movieGenres, db.movies, openShowtimes]);

  const queryShowtimeId = Number(searchParams.get('showtimeId')) || null;
  const initialMatchedShowtime = useMemo(() => {
    if (queryShowtimeId) {
      const found = openShowtimes.find((s) => s.ShowtimeID === queryShowtimeId);
      if (found) return found;
    }
    const firstMovie = nowShowingMovies[0];
    if (firstMovie) {
      const firstForMovie = openShowtimes.find((s) => s.MovieID === firstMovie.MovieID);
      if (firstForMovie) return firstForMovie;
    }
    return openShowtimes[0] || null;
  }, [nowShowingMovies, openShowtimes, queryShowtimeId]);

  const [selectedMovieId, setSelectedMovieId] = useState(
    () => initialMatchedShowtime?.MovieID ?? nowShowingMovies[0]?.MovieID ?? null
  );
  const [selectedDate, setSelectedDate] = useState(() => initialMatchedShowtime?.Date ?? null);
  const [posShowtimeId, setPosShowtimeId] = useState(
    () => initialMatchedShowtime?.ShowtimeID ?? null
  );

  const effectiveMovieId = useMemo(() => {
    if (nowShowingMovies.some((m) => m.MovieID === Number(selectedMovieId))) {
      return Number(selectedMovieId);
    }
    return nowShowingMovies[0]?.MovieID ?? null;
  }, [nowShowingMovies, selectedMovieId]);

  const movieShowtimes = useMemo(
    () => openShowtimes.filter((s) => s.MovieID === effectiveMovieId),
    [effectiveMovieId, openShowtimes]
  );

  const availableDates = useMemo(
    () => Array.from(new Set(movieShowtimes.map((s) => s.Date))).sort(),
    [movieShowtimes]
  );

  const effectiveDate = useMemo(() => {
    if (selectedDate && availableDates.includes(selectedDate)) return selectedDate;
    return availableDates[0] ?? null;
  }, [availableDates, selectedDate]);

  const dateShowtimes = useMemo(
    () => movieShowtimes.filter((s) => s.Date === effectiveDate),
    [effectiveDate, movieShowtimes]
  );

  const activePosShowtime = useMemo(
    () => dateShowtimes.find((s) => s.ShowtimeID === Number(posShowtimeId)) || dateShowtimes[0] || null,
    [dateShowtimes, posShowtimeId]
  );

  const [selectedSsIds, setSelectedSsIds] = useState([]);
  const [seatError, setSeatError] = useState('');
  const [holdSecondsLeft, setHoldSecondsLeft] = useState(0);
  const [customerPhoneQuery, setCustomerPhoneQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState(null);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState(null); // { promotion, discountAmount }
  const [promoError, setPromoError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [cashReceived, setCashReceived] = useState('');
  const [lastPosError, setLastPosError] = useState('');

  // Quick Add Customer Modal
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCustForm, setQuickCustForm] = useState({ FullName: '', Phone: '', Email: '' });
  const [quickCustErrors, setQuickCustErrors] = useState({});

  // Print Preview Bundle
  const [printBundle, setPrintBundle] = useState(null);

  // --- LOOKUP & RECONCILIATION STATE ---
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('ALL');
  const [detailBookingId, setDetailBookingId] = useState(null);
  const [reconcileConfirm, setReconcileConfirm] = useState(null);

  // --- QR CHECK-IN STATE ---
  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState(null);

  // 10-minute Hold Timer on POS seat selection
  useEffect(() => {
    if (selectedSsIds.length === 0) {
      return undefined;
    }
    const timer = setInterval(() => {
      setHoldSecondsLeft((sec) => {
        if (sec <= 1) {
          setSelectedSsIds([]);
          setAppliedPromo(null);
          warning('Đã hết thời gian giữ ghế tạm thời (10 phút). Vui lòng chọn lại ghế.');
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [selectedSsIds.length, warning]);

  const posShowtimeSeats = useMemo(() => {
    if (!activePosShowtime) return [];
    return db.showtimeSeats
      .filter((ss) => ss.ShowtimeID === activePosShowtime.ShowtimeID)
      .map((ss) => {
        const seat = db.seats.find((x) => x.SeatID === ss.SeatID);
        return {
          ...ss,
          Row: seat?.Row || 'A',
          Column: seat?.Column || '1',
          isMaintenance: seat?.isMaintenance || false,
        };
      });
  }, [activePosShowtime, db.seats, db.showtimeSeats]);

  const selectedSeatObjects = useMemo(
    () =>
      posShowtimeSeats
        .filter((ss) => selectedSsIds.includes(ss.Showtime_SeatID))
        .sort((a, b) => a.Row.localeCompare(b.Row) || Number(a.Column) - Number(b.Column)),
    [posShowtimeSeats, selectedSsIds]
  );

  const posSubTotal = useMemo(
    () => selectedSeatObjects.reduce((sum, s) => sum + Number(s.Price || 0), 0),
    [selectedSeatObjects]
  );

  const appliedPromoCheck = useMemo(() => {
    if (!appliedPromo) return null;
    if (selectedSeatObjects.length === 0) {
      return { ok: false, message: 'Chưa có ghế nào được chọn để áp dụng khuyến mãi.' };
    }
    return validatePromoForOrder(
      appliedPromo.promotion.Code,
      posSubTotal,
      selectedCustomerId
    );
  }, [appliedPromo, posSubTotal, selectedCustomerId, selectedSeatObjects.length, validatePromoForOrder]);

  const posDiscount = appliedPromoCheck?.ok ? appliedPromoCheck.discountAmount : 0;
  const appliedPromoWarning =
    appliedPromo && appliedPromoCheck && !appliedPromoCheck.ok ? appliedPromoCheck.message : '';

  const posTotalAmount = Math.max(0, posSubTotal - posDiscount);

  const numericCash = useMemo(() => {
    const digits = String(cashReceived || '').replace(/\D/g, '');
    return digits ? Number(digits) : null;
  }, [cashReceived]);

  const isCashInsufficient =
    paymentMethod === 'CASH' &&
    posTotalAmount > 0 &&
    numericCash !== null &&
    numericCash < posTotalAmount;

  const matchingCustomers = useMemo(() => {
    const q = customerPhoneQuery.trim().toLowerCase();
    return db.customers
      .map((c) => {
        const acc = db.accounts.find((a) => a.UserID === c.UserID);
        return { ...c, account: acc };
      })
      .filter((c) => {
        if (!c.account) return false;
        if (!q) return true;
        return (
          String(c.account.Phone || '').includes(q) ||
          String(c.account.FullName || '').toLowerCase().includes(q)
        );
      });
  }, [customerPhoneQuery, db.accounts, db.customers]);

  const activeCustomerObj = useMemo(
    () => matchingCustomers.find((c) => c.CustomerID === selectedCustomerId) || null,
    [matchingCustomers, selectedCustomerId]
  );

  const resetSeatAndPromoState = (clearPromoText = false) => {
    setSelectedSsIds([]);
    setSeatError('');
    setHoldSecondsLeft(0);
    setAppliedPromo(null);
    setPromoError('');
    if (clearPromoText) setPromoCodeInput('');
    setCashReceived('');
    setLastPosError('');
  };

  const handleSelectMovie = (movieId) => {
    const nextMovieId = Number(movieId);
    setSelectedMovieId(nextMovieId);
    const nextMovieShowtimes = openShowtimes.filter((s) => s.MovieID === nextMovieId);
    const firstShowtime = nextMovieShowtimes[0] || null;
    setSelectedDate(firstShowtime?.Date ?? null);
    setPosShowtimeId(firstShowtime?.ShowtimeID ?? null);
    resetSeatAndPromoState(true);
  };

  const handleSelectDate = (dateStr) => {
    setSelectedDate(dateStr);
    const firstForDate = movieShowtimes.find((s) => s.Date === dateStr) || null;
    setPosShowtimeId(firstForDate?.ShowtimeID ?? null);
    resetSeatAndPromoState(false);
  };

  const handleSelectPosShowtime = (stId) => {
    setPosShowtimeId(Number(stId));
    resetSeatAndPromoState(false);
  };

  const handleTogglePosSeat = (ss) => {
    setLastPosError('');
    setSeatError('');
    if (ss.Status !== 'AVAILABLE') {
      const msg = `Ghế ${ss.Row}${ss.Column} hiện không khả dụng (${ss.Status}).`;
      setSeatError(msg);
      warning(msg);
      return;
    }
    const id = ss.Showtime_SeatID;
    if (selectedSsIds.includes(id)) {
      const next = selectedSsIds.filter((x) => x !== id);
      setSelectedSsIds(next);
      if (next.length === 0) {
        setHoldSecondsLeft(0);
        setCashReceived('');
      }
    } else {
      if (selectedSsIds.length >= 8) {
        const msg = 'Mỗi đơn đặt vé chỉ được chọn tối đa 8 ghế.';
        setSeatError(msg);
        warning(msg);
        return;
      }
      if (selectedSsIds.length === 0) {
        setHoldSecondsLeft(600);
      }
      setSelectedSsIds([...selectedSsIds, id]);
    }
  };

  const handleRemovePosSeat = (ssId) => {
    setSeatError('');
    setLastPosError('');
    const next = selectedSsIds.filter((x) => x !== ssId);
    setSelectedSsIds(next);
    if (next.length === 0) {
      setHoldSecondsLeft(0);
      setCashReceived('');
    }
  };

  const handleClearPosSeats = () => {
    setSelectedSsIds([]);
    setSeatError('');
    setHoldSecondsLeft(0);
    setCashReceived('');
    setLastPosError('');
  };

  const handleApplyPromo = () => {
    setPromoError('');
    if (!promoCodeInput.trim()) {
      setPromoError('Vui lòng nhập mã khuyến mãi.');
      return;
    }
    if (selectedSsIds.length === 0) {
      setPromoError('Vui lòng chọn ít nhất 1 ghế trước khi áp mã khuyến mãi.');
      return;
    }
    const res = validatePromoForOrder(promoCodeInput, posSubTotal, selectedCustomerId);
    if (!res.ok) {
      setAppliedPromo(null);
      setPromoError(res.message);
      toastError(res.message, 'Không thể áp dụng mã');
      return;
    }
    setAppliedPromo({ promotion: res.promotion, discountAmount: res.discountAmount });
    success(`Đã áp dụng mã ${res.promotion.Code} (-${formatCurrencyVND(res.discountAmount)}).`);
  };

  const handleRemovePromo = () => {
    setAppliedPromo(null);
    setPromoError('');
  };

  const buildPrintBundle = (bookingId) => {
    const booking = db.bookings.find((b) => b.BookingID === bookingId);
    if (!booking) return null;
    const invoice = db.invoices.find((i) => i.BookingID === bookingId) || null;
    const payment = db.payments.find((p) => p.BookingID === bookingId) || null;
    const qr =
      db.bookingQRs.find((q) => q.BookingID === bookingId && q.Status === 'Active') ||
      db.bookingQRs.find((q) => q.BookingID === bookingId) ||
      null;
    const bTickets = db.tickets
      .filter((t) => t.Booking_ID === bookingId)
      .map((t) => {
        const ss = db.showtimeSeats.find((x) => x.Showtime_SeatID === t.Showtime_SeatID);
        const seat = ss ? db.seats.find((s) => s.SeatID === ss.SeatID) : null;
        return { ...t, seatLabel: seat ? `${seat.Row}${seat.Column}` : '—' };
      });
    const showtime = db.showtimes.find((s) => s.ShowtimeID === booking.showtimeId);
    const movie = showtime ? db.movies.find((m) => m.MovieID === showtime.MovieID) : null;
    const room = showtime ? db.rooms.find((r) => r.RoomID === showtime.RoomID) : null;
    const cinema = room ? db.cinemas.find((c) => c.CinemaID === room.CinemaID) : null;
    const cust = booking.CustomerID
      ? db.customers.find((c) => c.CustomerID === booking.CustomerID)
      : null;
    const customerAccount = cust ? db.accounts.find((a) => a.UserID === cust.UserID) : null;

    return {
      booking,
      invoice,
      payment,
      qr,
      tickets: bTickets,
      showtime,
      movie,
      room,
      cinema,
      customerAccount,
    };
  };

  const handleCheckoutPos = () => {
    if (!activePosShowtime || selectedSsIds.length === 0) return;
    if (isCashInsufficient) {
      const msg = 'Số tiền khách đưa chưa đủ để thanh toán hóa đơn.';
      setLastPosError(msg);
      toastError(msg, 'Tiền mặt chưa đủ');
      return;
    }

    setLastPosError('');
    const res = createPosBooking({
      showtimeId: activePosShowtime.ShowtimeID,
      showtimeSeatIds: selectedSsIds,
      customerId: selectedCustomerId,
      promoCode: appliedPromoCheck?.ok ? appliedPromo.promotion.Code : '',
      paymentMethod,
      staffUserId: currentUser?.UserID,
      simulateFailure: false,
    });

    if (!res.ok) {
      setLastPosError(res.message);
      toastError(res.message, 'Thanh toán thất bại');
      return;
    }

    success(res.message);
    setSelectedSsIds([]);
    setSeatError('');
    setHoldSecondsLeft(0);
    setAppliedPromo(null);
    setPromoCodeInput('');
    setPromoError('');
    setCashReceived('');

    const movie = db.movies.find((m) => m.MovieID === activePosShowtime.MovieID);
    const room = db.rooms.find((r) => r.RoomID === activePosShowtime.RoomID);
    const cinema = room ? db.cinemas.find((c) => c.CinemaID === room.CinemaID) : null;
    const bundleTickets = res.data.tickets.map((t) => {
      const ss = db.showtimeSeats.find((x) => x.Showtime_SeatID === t.Showtime_SeatID);
      const seat = ss ? db.seats.find((s) => s.SeatID === ss.SeatID) : null;
      return { ...t, seatLabel: seat ? `${seat.Row}${seat.Column}` : '—' };
    });

    setPrintBundle({
      booking: res.data.booking,
      invoice: res.data.invoice,
      payment: res.data.payment,
      qr: res.data.qr,
      tickets: bundleTickets,
      showtime: activePosShowtime,
      movie,
      room,
      cinema,
      customerAccount: activeCustomerObj?.account || null,
    });
  };

  const handleQuickCreateCustomer = (e) => {
    e.preventDefault();
    const errs = validateAccountForm(
      { ...quickCustForm, Role: 'CUSTOMER', password: 'Customer123!' },
      db.accounts,
      null,
      false
    );
    setQuickCustErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const res = createAccount({ ...quickCustForm, Role: 'CUSTOMER', password: 'Customer123!' });
    if (res.ok && res.data?.customer) {
      setSelectedCustomerId(res.data.customer.CustomerID);
      setCustomerPhoneQuery(quickCustForm.Phone);
      setQuickCustOpen(false);
      setQuickCustForm({ FullName: '', Phone: '', Email: '' });
      success('Đã tạo hồ sơ khách hàng và gắn vào đơn POS.');
    }
  };

  // --- ENRICHED BOOKINGS FOR LOOKUP ---
  const enrichedBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return db.bookings
      .filter((b) => (scopedCinemaId ? Number(b.cinemaId) === scopedCinemaId : true))
      .map((b) => {
        const cust = b.CustomerID ? db.customers.find((c) => c.CustomerID === b.CustomerID) : null;
        const acc = cust ? db.accounts.find((a) => a.UserID === cust.UserID) : null;
        const payList = db.payments.filter((p) => p.BookingID === b.BookingID);
        const latestPay = payList[0] || null;
        const inv = db.invoices.find((i) => i.BookingID === b.BookingID) || null;
        const qr = db.bookingQRs.find((x) => x.BookingID === b.BookingID) || null;
        const bTickets = db.tickets.filter((t) => t.Booking_ID === b.BookingID);
        const showtime = db.showtimes.find((s) => s.ShowtimeID === b.showtimeId);
        const movie = showtime ? db.movies.find((m) => m.MovieID === showtime.MovieID) : null;
        const cinema = db.cinemas.find((c) => c.CinemaID === b.cinemaId);
        const code = formatBookingCode(b.BookingID);

        return {
          ...b,
          bookingCode: code,
          customerName: acc?.FullName || 'Khách vãng lai',
          customerPhone: acc?.Phone || '—',
          customerEmail: acc?.Email || '—',
          latestPay,
          payList,
          invoice: inv,
          qr,
          tickets: bTickets,
          movieTitle: movie?.Title || '—',
          showtime,
          cinemaName: cinema?.CinemaName || '—',
        };
      })
      .filter((b) => {
        if (bookingStatusFilter !== 'ALL' && b.Status !== bookingStatusFilter) return false;
        if (!q) return true;
        return (
          b.bookingCode.toLowerCase().includes(q) ||
          b.customerPhone.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q) ||
          String(b.latestPay?.TransactionNo || '').toLowerCase().includes(q) ||
          String(b.qr?.Token || '').toLowerCase().includes(q) ||
          b.tickets.some((t) => String(t.Barcode || '').toLowerCase().includes(q))
        );
      });
  }, [
    bookingSearch,
    bookingStatusFilter,
    db.accounts,
    db.bookingQRs,
    db.bookings,
    db.cinemas,
    db.customers,
    db.invoices,
    db.movies,
    db.payments,
    db.showtimes,
    db.tickets,
    scopedCinemaId,
  ]);

  const activeDetailBooking = useMemo(
    () => enrichedBookings.find((b) => b.BookingID === detailBookingId) || null,
    [detailBookingId, enrichedBookings]
  );

  const handleConfirmReconcile = () => {
    if (!reconcileConfirm) return;
    const res = reconcileBookingPayment(reconcileConfirm.bookingId, reconcileConfirm.action);
    if (res.ok) {
      success(res.message);
    } else {
      toastError(res.message);
    }
    setReconcileConfirm(null);
  };

  // --- QR SCAN HANDLERS ---
  const handleScanQr = (e) => {
    e.preventDefault();
    const res = scanBookingQr(qrInput);
    setQrResult(res);
    if (!res.ok) {
      warning(res.message, 'Kiểm tra QR');
    } else {
      success(res.message);
    }
  };

  const handleConfirmQrPrint = () => {
    if (!qrResult?.data?.qr?.Token) return;
    const res = confirmPrintQrTickets(qrResult.data.qr.Token);
    if (res.ok) {
      success(res.message);
      const bundle = buildPrintBundle(qrResult.data.booking.BookingID);
      if (bundle) setPrintBundle(bundle);
      setQrResult(scanBookingQr(qrResult.data.qr.Token));
    } else {
      toastError(res.message);
    }
  };

  const switchTab = (nextTab) => {
    setActiveTab(nextTab);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', nextTab);
      return next;
    });
  };

  return (
    <AdminLayout
      title="Quầy Vé (POS), Giao dịch & Hóa đơn"
      subtitle="Đặt vé trực tiếp tại quầy theo quy trình 5 bước, tra cứu Booking/Ticket/Payment, đối soát lỗi giao dịch và kiểm tra BookingQR"
    >
      {/* Top Bar: Staff Navigation Tabs + Compact 5-Step POS Stepper */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-800 bg-[#131826] p-1 w-fit">
          {[
            { id: 'pos', label: 'Bán vé tại quầy (POS)', Icon: Store },
            { id: 'lookup', label: 'Tra cứu Đơn & Lỗi giao dịch', Icon: ReceiptText },
            { id: 'qr', label: 'Kiểm tra QR & In vé', Icon: QrCode },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => switchTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === id
                  ? 'bg-red-600 text-white shadow-[0_0_16px_rgba(220,38,38,0.35)]'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {activeTab === 'pos' && (
          <PosStepper
            hasMovie={Boolean(effectiveMovieId)}
            hasShowtime={Boolean(activePosShowtime)}
            hasSeats={selectedSeatObjects.length > 0}
            hasPromo={Boolean(appliedPromo && !appliedPromoWarning)}
            canCheckout={Boolean(activePosShowtime) && selectedSeatObjects.length > 0 && !isCashInsufficient}
          />
        )}
      </div>

      {/* TAB 1: 5-STEP POS COUNTER BOOKING */}
      {activeTab === 'pos' && (
        <PosCounterPanel
          isAdmin={isAdmin}
          nowShowingMovies={nowShowingMovies}
          effectiveMovieId={effectiveMovieId}
          onSelectMovie={handleSelectMovie}
          availableDates={availableDates}
          effectiveDate={effectiveDate}
          onSelectDate={handleSelectDate}
          dateShowtimes={dateShowtimes}
          activePosShowtime={activePosShowtime}
          onSelectShowtime={handleSelectPosShowtime}
          posShowtimeSeats={posShowtimeSeats}
          selectedSsIds={selectedSsIds}
          selectedSeatObjects={selectedSeatObjects}
          onToggleSeat={handleTogglePosSeat}
          onRemoveSeat={handleRemovePosSeat}
          onClearSeats={handleClearPosSeats}
          seatError={seatError}
          holdSecondsLeft={holdSecondsLeft}
          customerPhoneQuery={customerPhoneQuery}
          onCustomerPhoneQueryChange={setCustomerPhoneQuery}
          matchingCustomers={matchingCustomers}
          selectedCustomerId={selectedCustomerId}
          onSelectCustomer={setSelectedCustomerId}
          onOpenQuickCustomer={() => setQuickCustOpen(true)}
          promoCodeInput={promoCodeInput}
          onPromoCodeInputChange={(val) => {
            setPromoCodeInput(val);
            setPromoError('');
          }}
          onApplyPromo={handleApplyPromo}
          appliedPromo={appliedPromo}
          appliedPromoWarning={appliedPromoWarning}
          onRemovePromo={handleRemovePromo}
          promoError={promoError}
          paymentMethod={paymentMethod}
          onPaymentMethodChange={(nextMethod) => {
            setPaymentMethod(nextMethod);
            if (nextMethod !== 'CASH') setCashReceived('');
            setLastPosError('');
          }}
          cashReceived={cashReceived}
          onCashReceivedChange={(val) => {
            setCashReceived(val);
            setLastPosError('');
          }}
          posSubTotal={posSubTotal}
          posDiscount={posDiscount}
          posTotalAmount={posTotalAmount}
          lastPosError={lastPosError}
          onCheckout={handleCheckoutPos}
        />
      )}

      {/* TAB 2: BOOKING LOOKUP & ERROR RECONCILIATION */}
      {activeTab === 'lookup' && (
        <div className="space-y-4">
          <FilterBar
            searchValue={bookingSearch}
            onSearchChange={setBookingSearch}
            searchPlaceholder="Mã BK, SĐT khách, Mã GD, Barcode vé, QR..."
            activeCount={(bookingSearch ? 1 : 0) + (bookingStatusFilter !== 'ALL' ? 1 : 0)}
            onReset={() => {
              setBookingSearch('');
              setBookingStatusFilter('ALL');
            }}
          >
            <select
              aria-label="Lọc theo trạng thái đơn"
              value={bookingStatusFilter}
              onChange={(e) => setBookingStatusFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="PAID">Đã thanh toán (PAID)</option>
              <option value="FAILED">Giao dịch lỗi (FAILED)</option>
              <option value="PENDING">Chờ thanh toán (PENDING)</option>
              <option value="REFUNDED">Đã hoàn tiền (REFUNDED)</option>
              <option value="CANCELLED">Đã hủy (CANCELLED)</option>
            </select>
          </FilterBar>

          <DataTable
            rowKey="BookingID"
            data={enrichedBookings}
            columns={[
              {
                key: 'bookingCode',
                label: 'Mã đơn & Kênh',
                render: (row) => (
                  <div>
                    <p className="font-mono font-bold text-white">{row.bookingCode}</p>
                    <p className="text-[11px] text-slate-400">
                      {row.channel === 'COUNTER' ? 'Tại quầy POS' : 'Trực tuyến'} · {formatDateTimeVN(row.CreatedDate)}
                    </p>
                  </div>
                ),
              },
              {
                key: 'customerName',
                label: 'Khách hàng',
                render: (row) => (
                  <div>
                    <p className="font-semibold text-white">{row.customerName}</p>
                    <p className="text-[11px] text-slate-400">
                      {row.customerPhone}
                      {row.customerEmail !== '—' &&
                        ` · ${isStaff ? maskEmail(row.customerEmail) : row.customerEmail}`}
                    </p>
                  </div>
                ),
              },
              {
                key: 'movieTitle',
                label: 'Phim & Rạp',
                render: (row) => (
                  <div>
                    <p className="font-medium text-white">{row.movieTitle}</p>
                    <p className="text-[11px] text-slate-400">
                      {row.cinemaName} · {row.tickets.length} vé
                    </p>
                  </div>
                ),
              },
              {
                key: 'TotalAmount',
                label: 'Tổng tiền',
                align: 'right',
                sortable: true,
                render: (row) => (
                  <span className="font-semibold text-secondary whitespace-nowrap">
                    {formatCurrencyVND(row.TotalAmount)}
                  </span>
                ),
              },
              {
                key: 'Status',
                label: 'Trạng thái',
                render: (row) => <StatusBadge status={row.Status} size="xs" />,
              },
              {
                key: 'actions',
                label: 'Thao tác',
                align: 'right',
                render: (row) => (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDetailBookingId(row.BookingID)}
                      className="rounded-lg border border-white/10 bg-surface-container px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-surface-high cursor-pointer"
                    >
                      Chi tiết
                    </button>
                    {row.Status === 'PAID' && (
                      <button
                        type="button"
                        onClick={() => {
                          const b = buildPrintBundle(row.BookingID);
                          if (b) setPrintBundle(b);
                        }}
                        title="Xem & In Hóa đơn"
                        className="rounded-lg border border-white/10 bg-surface-container p-1.5 text-secondary hover:bg-surface-high cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          print
                        </span>
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* TAB 3: QR CHECK-IN & PRINT */}
      {activeTab === 'qr' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 rounded-2xl border border-white/10 bg-surface-low p-5 space-y-4">
            <div>
              <h2 className="font-headline text-base font-bold text-white">
                Quét / Kiểm tra mã BookingQR tại quầy
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Xác thực QR Token từ email/app khách hàng và xác nhận in vé vật lý (thu hồi QR tránh in trùng).
              </p>
            </div>

            <form onSubmit={handleScanQr} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="Nhập mã QR Token (VD: BOOKING-QR-ACTIVE-1001)"
                className={adminInputClasses()}
              />
              <button
                type="submit"
                className="rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-white shadow-glow-primary cursor-pointer shrink-0"
              >
                Kiểm tra QR
              </button>
            </form>

            <div className="space-y-2 border-t border-white/10 pt-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Mã QR mẫu để kiểm thử nhanh:
              </p>
              <div className="flex flex-wrap gap-2">
                {db.bookingQRs.slice(0, 4).map((q) => (
                  <button
                    key={q.QRID}
                    type="button"
                    onClick={() => setQrInput(q.Token)}
                    className="rounded-xl border border-dashed border-white/15 bg-surface px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-secondary cursor-pointer"
                  >
                    <span className="font-mono">{q.Token}</span> · <strong>{q.Status}</strong>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-white/10 bg-surface-low p-5">
            {!qrResult ? (
              <div className="py-10 text-center text-xs text-slate-400 space-y-2">
                <span className="material-symbols-outlined text-[36px] text-slate-500" aria-hidden="true">
                  qr_code_2
                </span>
                <p>Nhập mã QR Token bên trái để kiểm tra thông tin vé.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div
                  role="alert"
                  className={`rounded-2xl border p-3.5 text-xs flex items-start gap-2.5 ${
                    qrResult.ok
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                      : 'border-red-500/45 bg-red-950/35 text-red-100'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                    {qrResult.ok ? 'verified' : 'gpp_bad'}
                  </span>
                  <div>
                    <p className="font-bold">{qrResult.ok ? 'QR Hợp lệ' : 'Từ chối in vé'}</p>
                    <p className="mt-0.5">{qrResult.message}</p>
                  </div>
                </div>

                {qrResult.data?.booking && (
                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span>
                        Mã đơn: <strong className="font-mono text-white">{formatBookingCode(qrResult.data.booking.BookingID)}</strong>
                      </span>
                      <StatusBadge status={qrResult.data.qr.Status} size="xs" />
                    </div>
                    <p>
                      Tổng tiền: <strong className="text-secondary">{formatCurrencyVND(qrResult.data.booking.TotalAmount)}</strong>
                    </p>
                    {qrResult.ok && (
                      <button
                        type="button"
                        onClick={handleConfirmQrPrint}
                        className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
                      >
                        Xác nhận In vé vật lý & Thu hồi QR
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Detail & Reconciliation Drawer */}
      <DetailDrawer
        isOpen={Boolean(activeDetailBooking)}
        onClose={() => setDetailBookingId(null)}
        title={activeDetailBooking ? `Chi tiết đơn ${activeDetailBooking.bookingCode}` : ''}
        subtitle={activeDetailBooking ? formatDateTimeVN(activeDetailBooking.CreatedDate) : ''}
        footer={
          activeDetailBooking && (
            <>
              {activeDetailBooking.Status === 'PAID' && (
                <button
                  type="button"
                  onClick={() => {
                    const b = buildPrintBundle(activeDetailBooking.BookingID);
                    if (b) setPrintBundle(b);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-surface-container border border-white/15 px-3.5 py-2 text-xs font-semibold text-white hover:bg-surface-high cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    print
                  </span>
                  <span>Xuất / In Hóa đơn</span>
                </button>
              )}

              <PermissionGate allowedRoles={['ADMIN', 'MANAGER']}>
                {(activeDetailBooking.Status === 'FAILED' ||
                  activeDetailBooking.Status === 'PENDING') && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setReconcileConfirm({
                          bookingId: activeDetailBooking.BookingID,
                          action: 'CONFIRM_PAID',
                          title: 'Xác nhận thanh toán thủ công',
                          message: `Xác nhận đơn ${activeDetailBooking.bookingCode} đã nhận đủ ${formatCurrencyVND(activeDetailBooking.TotalAmount)} và tiến hành xuất vé/hóa đơn?`,
                          variant: 'warning',
                        })
                      }
                      className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
                    >
                      Xác nhận Thanh toán thủ công
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReconcileConfirm({
                          bookingId: activeDetailBooking.BookingID,
                          action: 'CANCEL_RELEASE',
                          title: 'Hủy đơn treo & Giải phóng ghế',
                          message: `Đơn ${activeDetailBooking.bookingCode} sẽ chuyển sang CANCELLED và nhả ghế về trống.`,
                          variant: 'danger',
                        })
                      }
                      className="rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      Hủy & Nhả ghế
                    </button>
                  </>
                )}
                {activeDetailBooking.Status === 'PAID' && (
                  <button
                    type="button"
                    onClick={() =>
                      setReconcileConfirm({
                        bookingId: activeDetailBooking.BookingID,
                        action: 'MARK_REFUNDED',
                        title: 'Xác nhận Hoàn tiền & Hủy vé',
                        message: `Hoàn tiền ${formatCurrencyVND(activeDetailBooking.TotalAmount)} cho đơn ${activeDetailBooking.bookingCode}, thu hồi QR và nhả ghế về trống?`,
                        variant: 'danger',
                      })
                    }
                    className="rounded-xl border border-red-500/40 bg-red-950/40 px-3.5 py-2 text-xs font-bold text-red-200 hover:bg-red-900/50 cursor-pointer"
                  >
                    Hoàn tiền đơn vé
                  </button>
                )}
              </PermissionGate>
            </>
          )
        }
      >
        {activeDetailBooking && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-surface p-4">
              <div>
                <p className="text-slate-400">Khách hàng: <strong className="text-white">{activeDetailBooking.customerName}</strong></p>
                <p className="text-slate-400 mt-0.5">SĐT: <strong className="text-white">{activeDetailBooking.customerPhone}</strong></p>
              </div>
              <StatusBadge status={activeDetailBooking.Status} />
            </div>

            {!canReconcile &&
              (activeDetailBooking.Status === 'FAILED' ||
                activeDetailBooking.Status === 'PENDING') && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-amber-200">
                  Giao dịch này đang gặp lỗi/chờ đối soát. Nhân viên quầy vui lòng báo <strong>Quản lý rạp</strong> để xác nhận thanh toán thủ công hoặc hoàn tiền.
                </div>
              )}

            <div className="rounded-2xl border border-white/10 bg-surface p-4 space-y-2">
              <p className="font-bold uppercase tracking-wider text-slate-400 text-[11px]">
                Danh sách Vé ({activeDetailBooking.tickets.length})
              </p>
              {activeDetailBooking.tickets.length === 0 ? (
                <p className="text-slate-500 italic">Đơn chưa phát sinh vé (Giao dịch thất bại trước khi cấp vé).</p>
              ) : (
                activeDetailBooking.tickets.map((t) => {
                  const ss = db.showtimeSeats.find((x) => x.Showtime_SeatID === t.Showtime_SeatID);
                  const seat = ss ? db.seats.find((s) => s.SeatID === ss.SeatID) : null;
                  return (
                    <div
                      key={t.TicketID}
                      className="flex items-center justify-between border-b border-white/5 py-1.5 last:border-none"
                    >
                      <div>
                        <span className="font-bold text-white">
                          Ghế {seat ? `${seat.Row}${seat.Column}` : '—'}
                        </span>
                        <span className="block font-mono text-[10px] text-slate-400">
                          {t.Barcode || 'Chưa cấp barcode'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={t.Status} size="xs" />
                        <span className="font-semibold text-secondary">
                          {formatCurrencyVND(t.Price)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-surface p-4 space-y-2">
              <p className="font-bold uppercase tracking-wider text-slate-400 text-[11px]">
                Lịch sử Thanh toán & Hóa đơn
              </p>
              {activeDetailBooking.payList.map((p) => (
                <div key={p.PaymentID} className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-white">{p.TransactionNo}</p>
                    <p className="text-[10px] text-slate-400">
                      {p.PaymentMethod} · {formatDateTimeVN(p.PaymentDate)}
                    </p>
                  </div>
                  <StatusBadge status={p.PaymentStatus} size="xs" />
                </div>
              ))}
              {activeDetailBooking.invoice && (
                <p className="pt-2 border-t border-white/10 text-slate-300">
                  Hóa đơn: <strong className="font-mono text-white">{formatInvoiceCode(activeDetailBooking.invoice.InvoiceID)}</strong> ·{' '}
                  {activeDetailBooking.invoice.Status}
                </p>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* Quick Add Customer Modal */}
      <FormModal
        isOpen={quickCustOpen}
        onClose={() => setQuickCustOpen(false)}
        title="Thêm nhanh Khách hàng tại quầy"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setQuickCustOpen(false)}
              className="rounded-xl border border-white/15 bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="quick-cust-form"
              className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Tạo & Gắn vào đơn
            </button>
          </>
        }
      >
        <form id="quick-cust-form" onSubmit={handleQuickCreateCustomer} noValidate className="space-y-3">
          <FormField id="qc-name" label="Họ và tên" required error={quickCustErrors.FullName}>
            <input
              id="qc-name"
              type="text"
              value={quickCustForm.FullName}
              onChange={(e) => setQuickCustForm((p) => ({ ...p, FullName: e.target.value }))}
              className={adminInputClasses(Boolean(quickCustErrors.FullName))}
            />
          </FormField>
          <FormField id="qc-phone" label="Số điện thoại" required error={quickCustErrors.Phone}>
            <input
              id="qc-phone"
              type="tel"
              value={quickCustForm.Phone}
              onChange={(e) => setQuickCustForm((p) => ({ ...p, Phone: e.target.value }))}
              className={adminInputClasses(Boolean(quickCustErrors.Phone))}
            />
          </FormField>
          <FormField id="qc-email" label="Email" required error={quickCustErrors.Email}>
            <input
              id="qc-email"
              type="email"
              value={quickCustForm.Email}
              onChange={(e) => setQuickCustForm((p) => ({ ...p, Email: e.target.value }))}
              className={adminInputClasses(Boolean(quickCustErrors.Email))}
            />
          </FormField>
        </form>
      </FormModal>

      <ConfirmDialog
        isOpen={Boolean(reconcileConfirm)}
        onClose={() => setReconcileConfirm(null)}
        onConfirm={handleConfirmReconcile}
        title={reconcileConfirm?.title || ''}
        message={reconcileConfirm?.message || ''}
        variant={reconcileConfirm?.variant || 'warning'}
      />

      <InvoicePrintPreview
        isOpen={Boolean(printBundle)}
        onClose={() => setPrintBundle(null)}
        bundle={printBundle}
      />
    </AdminLayout>
  );
};

export default ManageBookings;
