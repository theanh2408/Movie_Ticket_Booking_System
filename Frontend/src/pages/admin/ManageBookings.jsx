import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CreditCard, FileText, QrCode, ReceiptText, Store } from 'lucide-react';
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
import { QrCheckInTab } from '../../components/admin/bookings/QrCheckInTab';
import { DateInput } from '../../components/DateInput';
import adminApi from '../../api/adminApi';
import { getApiErrorMessage } from '../../services/adminAxiosClient';
import { extractQrToken } from '../../utils/qrPayload';
import { useAdminAuth } from '../../context/adminAuthContextValue';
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

function normalizeBookingStatus(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'CONFIRMED' || s === 'PAID') return 'PAID';
  if (s === 'EXPIRED') return 'EXPIRED';
  if (s === 'CANCELLED') return 'CANCELLED';
  return 'PENDING';
}

export const ManageBookings = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { role, assignedCinemaId } = useAdminAuth();
  const { success, error: toastError, warning } = useToast();

  const isAdmin = role === 'ADMIN';
  const isManager = role === 'MANAGER';
  const canReconcile = isAdmin;
  const canViewManagement = isAdmin || isManager;
  const isStaff = role === 'STAFF';

  const allowedTabs = useMemo(
    () => (isStaff ? ['pos', 'qr'] : ['lookup', 'invoices', 'payments']),
    [isStaff]
  );
  const defaultTab = isStaff ? 'pos' : 'lookup';
  const urlTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    urlTab && allowedTabs.includes(urlTab) ? urlTab : defaultTab
  );
  const effectiveTab = allowedTabs.includes(activeTab) ? activeTab : defaultTab;

  const scopedCinemaId = !isAdmin && assignedCinemaId ? Number(assignedCinemaId) : null;

  const [moviesList, setMoviesList] = useState([]);
  const [openShowtimes, setOpenShowtimes] = useState([]);
  const [posShowtimeSeats, setPosShowtimeSeats] = useState([]);
  const [customersList, setCustomersList] = useState([]);
  const [activePromotions, setActivePromotions] = useState([]);
  const [promoNowMs, setPromoNowMs] = useState(() => Date.now());
  const [bookingsList, setBookingsList] = useState([]);
  const [cinemasList, setCinemasList] = useState([]);
  const [invoicesList, setInvoicesList] = useState([]);
  const [paymentsList, setPaymentsList] = useState([]);
  const [activeDetailBooking, setActiveDetailBooking] = useState(null);
  const [detailPayment, setDetailPayment] = useState(null);

  const loadPosAndBookings = useCallback(async () => {
    try {
      const [moviesRes, showtimesRes, custRes, promoRes] = await Promise.all([
        adminApi.getPublicMovies({ page: 1, pageSize: 100 }),
        adminApi.getPublicShowtimes({
          ...(scopedCinemaId ? { cinemaId: scopedCinemaId } : {}),
          page: 1,
          pageSize: 100,
        }),
        adminApi.getCustomers({ page: 1, pageSize: 100 }).catch(() => ({ items: [] })),
        adminApi.getPromotions({ status: 'Active', page: 1, pageSize: 100 }).catch(() => ({ items: [] })),
      ]);

      const promoItems = Array.isArray(promoRes?.items) ? promoRes.items : [];
      setActivePromotions(promoItems);
      setPromoNowMs(Date.now());

      const custItems = Array.isArray(custRes?.items) ? custRes.items : [];
      setCustomersList(
        custItems.map((c) => ({
          CustomerID: c.userId,
          UserID: c.userId,
          account: {
            UserID: c.userId,
            FullName: c.fullName || '',
            Phone: c.phone || '',
            Email: c.email || '',
          },
        }))
      );

      const rawMovies = Array.isArray(moviesRes?.items)
        ? moviesRes.items
        : Array.isArray(moviesRes?.data?.items)
          ? moviesRes.data.items
          : Array.isArray(moviesRes?.data)
            ? moviesRes.data
            : Array.isArray(moviesRes)
              ? moviesRes
              : [];
      setMoviesList(
        rawMovies.map((m) => ({
          MovieID: m.movieId,
          Title: m.title || '',
          Duration: Number(m.duration ?? m.Duration ?? 0),
          PosterURL: (m.posterUrl ?? m.PosterURL ?? m.posterURL ?? '').trim(),
          AgeRating: m.ageRating ?? m.AgeRating ?? 'P',
          Status: String(m.status || '').toUpperCase().includes('NOW') ? 'NOW_SHOWING' : String(m.status || '').toUpperCase(),
          genreNames: Array.isArray(m.genres)
            ? m.genres
                .map((g) => (typeof g === 'string' ? g : g?.genreName ?? g?.name ?? ''))
                .filter(Boolean)
            : [],
        }))
      );

      const rawSt = Array.isArray(showtimesRes?.items)
        ? showtimesRes.items
        : Array.isArray(showtimesRes?.data?.items)
          ? showtimesRes.data.items
          : Array.isArray(showtimesRes?.data)
            ? showtimesRes.data
            : Array.isArray(showtimesRes)
              ? showtimesRes
              : [];
      setOpenShowtimes(
        rawSt
          .filter((s) => !s.status || String(s.status).toUpperCase() === 'ACTIVE' || String(s.status).toUpperCase() === 'OPEN')
          .map((s) => {
            const rawStart = s.startTime ? String(s.startTime) : '';
            const parsedDate = s.date
              ? String(s.date).slice(0, 10)
              : rawStart.includes('T')
                ? rawStart.slice(0, 10)
                : '';
            const parsedTime = rawStart.includes('T')
              ? rawStart.slice(11, 16)
              : rawStart
                ? rawStart.slice(0, 5)
                : '00:00';
            return {
              ShowtimeID: s.showtimeId,
              MovieID: s.movieId,
              RoomID: s.roomId,
              Date: parsedDate,
              Start_hour: parsedTime,
              BasePrice: Number(s.basePrice || 0),
              Status: 'OPEN',
              movieTitle: s.movieTitle || '—',
              roomName: s.roomName || '—',
              cinemaId: s.cinemaId ?? null,
              cinemaName: s.cinemaName || '—',
              availableSeats: s.availableSeats ?? 0,
              totalSeats: s.totalSeats ?? 0,
            };
          })
          .filter((s) => (scopedCinemaId ? !s.cinemaId || Number(s.cinemaId) === scopedCinemaId : true))
          .sort((a, b) => `${a.Date} ${a.Start_hour}`.localeCompare(`${b.Date} ${b.Start_hour}`))
      );

      if (canViewManagement) {
        const [bkgRes, cinemasRes, invRes, payRes] = await Promise.all([
          adminApi.getBookings({
            ...(scopedCinemaId ? { cinemaId: scopedCinemaId } : {}),
            page: 1,
            pageSize: 100,
          }),
          adminApi.getCinemas().catch(() => []),
          adminApi
            .getInvoices({
              ...(scopedCinemaId ? { cinemaId: scopedCinemaId } : {}),
              page: 1,
              pageSize: 100,
            })
            .catch(() => ({ items: [] })),
          adminApi
            .getPayments({
              ...(scopedCinemaId ? { cinemaId: scopedCinemaId } : {}),
              page: 1,
              pageSize: 100,
            })
            .catch(() => ({ items: [] })),
        ]);
        const bkgItems = Array.isArray(bkgRes?.items) ? bkgRes.items : [];
        setBookingsList(
          bkgItems.map((b) => ({
            BookingID: b.bookingId,
            CustomerID: b.customerId,
            CreatedDate: b.createdDate,
            TotalAmount: Number(b.totalAmount || 0),
            Status: normalizeBookingStatus(b.status),
            bookingCode: formatBookingCode(b.bookingId),
            customerName: b.customerName || 'Khách vãng lai',
            customerPhone: b.customerPhone || '—',
            customerEmail: '—',
            latestPay: null,
            payList: [],
            invoice: null,
            qr: null,
            tickets: [],
            movieTitle: b.movieTitle || '—',
            roomName: b.roomName || '',
            showDate: b.showDate || null,
            startTime: b.startTime || null,
            ticketCount: Number(b.ticketCount ?? 0),
            showtime: null,
            cinemaName: b.cinemaName || '—',
            channel: 'ONLINE',
          }))
        );

        setCinemasList(Array.isArray(cinemasRes) ? cinemasRes : []);
        setInvoicesList(Array.isArray(invRes?.items) ? invRes.items : []);
        setPaymentsList(Array.isArray(payRes?.items) ? payRes.items : []);
      }
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải dữ liệu đặt vé.'));
    }
  }, [canViewManagement, isStaff, scopedCinemaId, toastError]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadPosAndBookings();
    }, 0);
    return () => clearTimeout(id);
  }, [loadPosAndBookings]);

  const nowShowingMovies = useMemo(() => {
    return moviesList
      .filter((m) => m.Status === 'NOW_SHOWING' || openShowtimes.some((s) => s.MovieID === m.MovieID))
      .map((m) => ({
        ...m,
        openShowtimeCount: openShowtimes.filter((s) => s.MovieID === m.MovieID).length,
      }));
  }, [moviesList, openShowtimes]);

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
  const [bookingCinemaFilter, setBookingCinemaFilter] = useState('ALL');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('ALL');
  const [bookingDateFilter, setBookingDateFilter] = useState('');
  const [detailBookingId, setDetailBookingId] = useState(null);
  const [reconcileConfirm, setReconcileConfirm] = useState(null);

  // --- INVOICES STATE ---
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceCinemaFilter, setInvoiceCinemaFilter] = useState('ALL');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('ALL');
  const [invoiceFromDate, setInvoiceFromDate] = useState('');
  const [invoiceToDate, setInvoiceToDate] = useState('');
  const [cancelInvoiceTarget, setCancelInvoiceTarget] = useState(null);

  // --- PAYMENTS STATE ---
  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentCinemaFilter, setPaymentCinemaFilter] = useState('ALL');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('ALL');
  const [paymentFromDate, setPaymentFromDate] = useState('');
  const [paymentToDate, setPaymentToDate] = useState('');

  // --- QR CHECK-IN STATE ---
  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState(null);
  const [qrScanning, setQrScanning] = useState(false);
  const [qrPrinting, setQrPrinting] = useState(false);
  const [qrPrintStatus, setQrPrintStatus] = useState(null);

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

  const loadPosSeats = useCallback(async (showtimeId) => {
    if (!showtimeId) {
      setPosShowtimeSeats([]);
      return;
    }
    try {
      const res = await adminApi.getPublicShowtimeSeats(showtimeId);
      const rows = res?.rows || res?.data?.rows || [];
      const rawSeats =
        rows.length > 0
          ? rows.flatMap((r) => (r.seats || []).map((s) => ({ ...s, row: s.row || r.row })))
          : res?.seats || res?.data?.seats || [];
      const flat = rawSeats.map((s) => {
        const seatNum = s.seatNumber ? String(s.seatNumber).trim() : '';
        const parsedRow = s.row || (seatNum ? seatNum.replace(/\d+$/, '') : 'A');
        const parsedCol =
          Number(s.column) || (seatNum ? Number(seatNum.replace(/^\D+/, '')) : 0) || s.column;
        const normStatus = String(s.status || 'Available').toUpperCase();
        return {
          Showtime_SeatID: s.showtimeSeatId || s.seatId,
          SeatID: s.seatId,
          ShowtimeID: showtimeId,
          Row: parsedRow,
          Column: parsedCol,
          Status: normStatus === 'DISABLED' ? 'MAINTENANCE' : normStatus,
          Price: Number(s.price ?? activePosShowtime?.BasePrice ?? 0),
          isMaintenance: normStatus === 'DISABLED' || normStatus === 'MAINTENANCE',
        };
      });
      setPosShowtimeSeats(flat);
    } catch {
      setPosShowtimeSeats([]);
    }
  }, [activePosShowtime?.BasePrice]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadPosSeats(activePosShowtime?.ShowtimeID);
    }, 0);
    return () => clearTimeout(id);
  }, [activePosShowtime?.ShowtimeID, loadPosSeats]);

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

  const eligiblePromotions = useMemo(() => {
    if (selectedSeatObjects.length === 0 || posSubTotal <= 0) return [];
    return activePromotions
      .filter((p) => {
        if (String(p.status || '').toUpperCase() !== 'ACTIVE') return false;
        if (p.startDate && new Date(p.startDate).getTime() > promoNowMs) return false;
        if (p.endDate && new Date(p.endDate).getTime() < promoNowMs) return false;
        const minOrder = p.minOrderAmount != null ? Number(p.minOrderAmount) : 0;
        return posSubTotal >= minOrder;
      })
      .map((p) => {
        const val = Number(p.discountValue || 0);
        const isPercent = String(p.discountType || '').toUpperCase() === 'PERCENT';
        let estDiscount = isPercent ? (posSubTotal * val) / 100 : val;
        const maxDisc = p.maxDiscountAmount != null ? Number(p.maxDiscountAmount) : 0;
        if (maxDisc > 0 && estDiscount > maxDisc) estDiscount = maxDisc;
        estDiscount = Math.round(Math.min(estDiscount, posSubTotal));
        return {
          ...p,
          estimatedDiscount: estDiscount,
        };
      })
      .sort((a, b) => b.estimatedDiscount - a.estimatedDiscount);
  }, [activePromotions, posSubTotal, promoNowMs, selectedSeatObjects.length]);

  const appliedPromoCheck = useMemo(() => {
    if (!appliedPromo) return null;
    if (selectedSeatObjects.length === 0) {
      return { ok: false, message: 'Chưa có ghế nào được chọn để áp dụng khuyến mãi.' };
    }
    return {
      ok: true,
      discountAmount: appliedPromo.discountAmount,
      promotion: appliedPromo.promotion,
    };
  }, [appliedPromo, selectedSeatObjects.length]);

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
    return customersList.filter((c) => {
      if (!c.account) return false;
      if (!q) return true;
      return (
        String(c.account.Phone || '').includes(q) ||
        String(c.account.FullName || '').toLowerCase().includes(q)
      );
    });
  }, [customerPhoneQuery, customersList]);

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

  const handleApplyPromo = async (overrideCode) => {
    setPromoError('');
    const targetCode = (typeof overrideCode === 'string' ? overrideCode : promoCodeInput).trim().toUpperCase();
    if (!targetCode) {
      setPromoError('Vui lòng nhập mã khuyến mãi.');
      return;
    }
    if (typeof overrideCode === 'string') {
      setPromoCodeInput(targetCode);
    }
    if (selectedSsIds.length === 0) {
      setPromoError('Vui lòng chọn ít nhất 1 ghế trước khi áp mã khuyến mãi.');
      return;
    }
    try {
      const res = await adminApi.validatePromotion({
        code: targetCode,
        orderAmount: posSubTotal,
        customerId: selectedCustomerId || null,
      });
      setAppliedPromo({
        promotion: { Code: res.code || promoCodeInput.trim().toUpperCase(), PromotionName: res.promotionName },
        discountAmount: Number(res.discountAmount || 0),
      });
      success(`Đã áp dụng mã ${res.code} (-${formatCurrencyVND(res.discountAmount)}).`);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Mã khuyến mãi không hợp lệ.');
      setAppliedPromo(null);
      setPromoError(msg);
      toastError(msg, 'Không thể áp dụng mã');
    }
  };

  const handleRemovePromo = () => {
    setAppliedPromo(null);
    setPromoError('');
  };

  const handleCheckoutPos = async () => {
    if (!activePosShowtime || selectedSsIds.length === 0) return;
    if (isCashInsufficient) {
      const msg = 'Số tiền khách đưa chưa đủ để thanh toán hóa đơn.';
      setLastPosError(msg);
      toastError(msg, 'Tiền mặt chưa đủ');
      return;
    }

    setLastPosError('');
    try {
      const res = await adminApi.createCounterBooking({
        showtimeId: activePosShowtime.ShowtimeID,
        seatIds: selectedSeatObjects.map((s) => s.SeatID),
        customerId: selectedCustomerId || null,
        promotionCode: appliedPromoCheck?.ok ? appliedPromo.promotion.Code : null,
        paymentMethod: paymentMethod === 'CASH' ? 'Cash' : paymentMethod,
      });

      success('Thanh toán tại quầy & xuất vé thành công!');
      setSelectedSsIds([]);
      setSeatError('');
      setHoldSecondsLeft(0);
      setAppliedPromo(null);
      setPromoCodeInput('');
      setPromoError('');
      setCashReceived('');

      const b = res.booking || {};
      setPrintBundle({
        booking: {
          BookingID: b.bookingId,
          SubTotal: b.subTotal,
          DiscountAmount: b.discountAmount,
          TotalAmount: b.totalAmount,
          CreatedDate: b.createdDate,
          Status: normalizeBookingStatus(b.status),
        },
        invoice: res.invoiceId ? { InvoiceID: res.invoiceId, CreatedDate: b.createdDate } : null,
        payment: b.payments?.[0]
          ? {
              PaymentMethod: b.payments[0].paymentMethod || paymentMethod,
              TransactionNo: b.payments[0].transactionNo || 'POS',
            }
          : { PaymentMethod: paymentMethod, TransactionNo: 'POS' },
        qr: res.qrToken ? { Token: res.qrToken, Status: 'Active' } : null,
        tickets: (b.tickets || []).map((t) => ({
          TicketID: t.ticketId,
          seatLabel: t.seatCode || '—',
          Price: t.price,
          Status: t.status,
          Barcode: `TK-${t.ticketId}`,
        })),
        showtime: activePosShowtime,
        movie: { Title: b.movieTitle || activePosShowtime.movieTitle },
        room: { RoomName: b.roomName || activePosShowtime.roomName },
        cinema: { CinemaName: b.cinemaName || activePosShowtime.cinemaName },
        customerAccount: activeCustomerObj?.account || null,
      });

      await Promise.all([loadPosSeats(activePosShowtime.ShowtimeID), loadPosAndBookings()]);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Thanh toán tại quầy thất bại.');
      setLastPosError(msg);
      toastError(msg, 'Thanh toán thất bại');
    }
  };

  const handleQuickCreateCustomer = async (e) => {
    e.preventDefault();
    const errs = validateAccountForm(
      { ...quickCustForm, Role: 'CUSTOMER', password: 'Customer123!' },
      [],
      null,
      false
    );
    setQuickCustErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      const created = await adminApi.createCustomer({
        fullName: quickCustForm.FullName.trim(),
        phone: quickCustForm.Phone.trim(),
        email: quickCustForm.Email.trim(),
        role: 'Customer',
      });
      await loadPosAndBookings();
      setSelectedCustomerId(created.userId);
      setCustomerPhoneQuery(quickCustForm.Phone);
      setQuickCustOpen(false);
      setQuickCustForm({ FullName: '', Phone: '', Email: '' });
      success('Đã tạo hồ sơ khách hàng và gắn vào đơn POS.');
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tạo hồ sơ khách hàng.'));
    }
  };

  // --- ENRICHED BOOKINGS FOR LOOKUP ---
  const enrichedBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    const targetCinemaName =
      isAdmin && bookingCinemaFilter !== 'ALL'
        ? cinemasList.find((c) => String(c.cinemaId) === bookingCinemaFilter)?.cinemaName || ''
        : '';
    return bookingsList.filter((b) => {
      if (targetCinemaName && b.cinemaName !== targetCinemaName) return false;
      if (bookingStatusFilter !== 'ALL' && b.Status !== bookingStatusFilter) return false;
      const dateIso = b.CreatedDate ? String(b.CreatedDate).slice(0, 10) : '';
      if (bookingDateFilter && dateIso !== bookingDateFilter) return false;
      if (!q) return true;
      return (
        b.bookingCode.toLowerCase().includes(q) ||
        b.customerPhone.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q)
      );
    });
  }, [
    bookingCinemaFilter,
    bookingDateFilter,
    bookingSearch,
    bookingStatusFilter,
    bookingsList,
    cinemasList,
    isAdmin,
  ]);

  useEffect(() => {
    if (!detailBookingId) {
      const id = setTimeout(() => setActiveDetailBooking(null), 0);
      return () => clearTimeout(id);
    }
    const base = bookingsList.find((b) => b.BookingID === detailBookingId) || null;
    const id = setTimeout(() => setActiveDetailBooking(base), 0);
    adminApi
      .getBooking(detailBookingId)
      .then((d) => {
        setActiveDetailBooking({
          BookingID: d.bookingId,
          bookingCode: formatBookingCode(d.bookingId),
          Status: normalizeBookingStatus(d.status),
          CreatedDate: d.createdDate,
          SubTotal: Number(d.subTotal || 0),
          DiscountAmount: Number(d.discountAmount || 0),
          TotalAmount: Number(d.totalAmount || 0),
          customerName: d.customerName || 'Khách vãng lai',
          customerPhone: d.customerPhone || '—',
          customerEmail: d.customerEmail || '—',
          movieTitle: d.movieTitle || '—',
          cinemaName: d.cinemaName || '—',
          showtime: d.showDate
            ? { Date: String(d.showDate).slice(0, 10), Start_hour: String(d.startTime || '').slice(0, 5) }
            : null,
          tickets: (d.tickets || []).map((t) => ({
            TicketID: t.ticketId,
            seatLabel: t.seatCode || '—',
            Price: t.price,
            Status: t.status,
            Barcode: `TK-${t.ticketId}`,
          })),
          payList: (d.payments || []).map((p) => ({
            PaymentID: p.paymentId,
            PaymentMethod: p.paymentMethod,
            PaymentStatus: p.paymentStatus,
            PaymentDate: p.paymentDate,
            TransactionNo: p.transactionNo,
            Amount: p.amount,
          })),
          latestPay: d.payments?.[0] || null,
          invoice: d.invoiceId ? { InvoiceID: d.invoiceId } : null,
          qr: null,
          channel: 'ONLINE',
        });
      })
      .catch(() => {});
    return () => clearTimeout(id);
  }, [bookingsList, detailBookingId]);

  const buildPrintBundle = async (bookingId) => {
    try {
      const d = await adminApi.getBooking(bookingId);
      setPrintBundle({
        booking: {
          BookingID: d.bookingId,
          SubTotal: Number(d.subTotal || 0),
          DiscountAmount: Number(d.discountAmount || 0),
          TotalAmount: Number(d.totalAmount || 0),
          CreatedDate: d.createdDate,
          Status: normalizeBookingStatus(d.status),
        },
        invoice: d.invoiceId ? { InvoiceID: d.invoiceId, CreatedDate: d.createdDate } : null,
        payment: d.payments?.[0]
          ? {
              PaymentMethod: d.payments[0].paymentMethod || 'Cash',
              TransactionNo: d.payments[0].transactionNo || '—',
            }
          : null,
        qr: null,
        tickets: (d.tickets || []).map((t) => ({
          TicketID: t.ticketId,
          seatLabel: t.seatCode || '—',
          Price: t.price,
          Status: t.status,
          Barcode: `TK-${t.ticketId}`,
        })),
        showtime: d.showDate
          ? {
              Date: String(d.showDate).slice(0, 10),
              Start_hour: String(d.startTime || '').slice(0, 5),
            }
          : null,
        movie: { Title: d.movieTitle || '—' },
        room: { RoomName: d.roomName || '—' },
        cinema: { CinemaName: d.cinemaName || '—' },
        customerAccount: d.customerName
          ? {
              FullName: d.customerName,
              Phone: d.customerPhone || '',
              Email: d.customerEmail || '',
            }
          : null,
      });
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải thông tin hóa đơn để in.'));
    }
  };

  const filteredInvoices = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    return invoicesList.filter((inv) => {
      const code = formatInvoiceCode(inv.invoiceId).toLowerCase();
      const bCode = formatBookingCode(inv.bookingId).toLowerCase();
      if (q && !code.includes(q) && !bCode.includes(q) && !String(inv.invoiceId).includes(q)) {
        return false;
      }
      if (!isStaff) {
        if (isAdmin && invoiceCinemaFilter !== 'ALL' && String(inv.cinemaId) !== invoiceCinemaFilter) {
          return false;
        }
        const statusUpper = String(inv.status || '').toUpperCase();
        if (invoiceStatusFilter !== 'ALL' && statusUpper !== invoiceStatusFilter) {
          return false;
        }
        const dateIso = inv.createdDate ? String(inv.createdDate).slice(0, 10) : '';
        if (invoiceFromDate && dateIso && dateIso < invoiceFromDate) return false;
        if (invoiceToDate && dateIso && dateIso > invoiceToDate) return false;
      }
      return true;
    });
  }, [
    invoiceCinemaFilter,
    invoiceFromDate,
    invoiceSearch,
    invoiceStatusFilter,
    invoiceToDate,
    invoicesList,
    isAdmin,
    isStaff,
  ]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return paymentsList.filter((p) => {
      if (isAdmin && paymentCinemaFilter !== 'ALL' && String(p.cinemaId) !== paymentCinemaFilter) {
        return false;
      }
      const statusUpper = String(p.paymentStatus || p.status || '').toUpperCase();
      if (paymentStatusFilter !== 'ALL' && statusUpper !== paymentStatusFilter) {
        return false;
      }
      const dateIso = p.paymentDate ? String(p.paymentDate).slice(0, 10) : '';
      if (paymentFromDate && dateIso && dateIso < paymentFromDate) return false;
      if (paymentToDate && dateIso && dateIso > paymentToDate) return false;
      if (!q) return true;
      return (
        String(p.transactionNo || '').toLowerCase().includes(q) ||
        formatBookingCode(p.bookingId).toLowerCase().includes(q) ||
        String(p.customerName || '').toLowerCase().includes(q)
      );
    });
  }, [
    isAdmin,
    paymentCinemaFilter,
    paymentFromDate,
    paymentSearch,
    paymentStatusFilter,
    paymentToDate,
    paymentsList,
  ]);

  const handleExportInvoicePdf = async (inv) => {
    try {
      const blob = await adminApi.exportInvoice(inv.invoiceId, 'pdf');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `hoa-don-${formatInvoiceCode(inv.invoiceId)}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      success(`Đã xuất PDF hóa đơn ${formatInvoiceCode(inv.invoiceId)}.`);
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể xuất file PDF hóa đơn.'));
    }
  };

  const handleConfirmCancelInvoice = async () => {
    if (!cancelInvoiceTarget) return;
    try {
      await adminApi.cancelInvoice(cancelInvoiceTarget.invoiceId);
      success(`Đã hủy hóa đơn ${formatInvoiceCode(cancelInvoiceTarget.invoiceId)}.`);
      setCancelInvoiceTarget(null);
      await loadPosAndBookings();
    } catch (err) {
      toastError(
        getApiErrorMessage(err, 'Chỉ có thể hủy hóa đơn khi khách hàng đã hủy vé.')
      );
      setCancelInvoiceTarget(null);
    }
  };

  const handleConfirmReconcile = async () => {
    if (!reconcileConfirm) return;
    if (reconcileConfirm.action === 'MARK_REFUNDED' || reconcileConfirm.action === 'REFUND') {
      try {
        await adminApi.refundBooking(reconcileConfirm.bookingId);
        success('Hoàn tiền đơn vé thành công. Ghế đã được giải phóng.');
        setReconcileConfirm(null);
        setDetailBookingId(null);
        await loadPosAndBookings();
      } catch (err) {
        toastError(getApiErrorMessage(err, 'Không thể hoàn tiền đơn vé.'));
        setReconcileConfirm(null);
      }
      return;
    }
    warning('Trạng thái đơn đặt vé được đồng bộ tự động từ cổng thanh toán.');
    setReconcileConfirm(null);
  };

  // --- QR SCAN HANDLERS ---
  const handleScanQr = async (e, overrideToken) => {
    if (e?.preventDefault) e.preventDefault();
    const rawToken = typeof overrideToken === 'string' ? overrideToken : qrInput;
    const token = extractQrToken(rawToken);
    if (typeof overrideToken === 'string') {
      setQrInput(token);
    }
    if (!token) {
      warning('Vui lòng nhập hoặc quét mã QR.', 'Kiểm tra QR');
      return;
    }
    setQrScanning(true);
    setQrPrintStatus(null);
    try {
      const res = await adminApi.scanQr(token);
      const data = res?.data || res;
      const mapped = {
        ok: true,
        message: res?.message || 'Xác thực QR thành công.',
        data: {
          qr: { Token: token, Status: data.qrStatus || 'Active' },
          booking: { BookingID: data.bookingId, TotalAmount: data.totalAmount ?? 0 },
          movie: { Title: data.movieTitle || '—' },
          showtime: {
            Date: data.showDate ? String(data.showDate).slice(0, 10) : '',
            Start_hour: data.startTime ? String(data.startTime).slice(0, 5) : '',
          },
          customerAccount: { FullName: data.customerName || 'Khách hàng' },
          tickets: (data.tickets || []).map((t) => ({
            TicketID: t.ticketId,
            seatLabel: t.seatCode || '—',
            Status: t.status,
          })),
        },
      };
      setQrResult(mapped);
      success(mapped.message);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Không tìm thấy hoặc QR không hợp lệ.');
      setQrResult({ ok: false, message: msg });
      warning(msg, 'Kiểm tra QR');
    } finally {
      setQrScanning(false);
    }
  };

  const handleConfirmQrPrint = async () => {
    const token = qrResult?.data?.qr?.Token;
    if (!token) return;
    setQrPrinting(true);
    setQrPrintStatus(null);
    try {
      const res = await adminApi.printQrTickets(token);
      const okMsg = res?.message || 'Đã xác nhận in vé thành công và thu hồi mã QR.';
      success(okMsg);
      setQrPrintStatus({ ok: true, message: okMsg });
      setQrResult((prev) =>
        prev
          ? {
              ...prev,
              data: {
                ...prev.data,
                qr: { ...prev.data.qr, Status: 'Revoked' },
                tickets: (res?.data?.tickets || prev.data.tickets).map((t) => ({
                  TicketID: t.ticketId || t.TicketID,
                  seatLabel: t.seatCode || t.seatLabel || '—',
                  Status: t.status || t.Status || 'Used',
                })),
              },
            }
          : null
      );
    } catch (err) {
      const errMsg = getApiErrorMessage(err, 'Không thể xác nhận in vé.');
      setQrPrintStatus({ ok: false, message: errMsg });
      toastError(errMsg);
    } finally {
      setQrPrinting(false);
    }
  };

  const handleResetQr = () => {
    setQrInput('');
    setQrResult(null);
    setQrPrintStatus(null);
  };

  const switchTab = (nextTab) => {
    setActiveTab(nextTab);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', nextTab);
      return next;
    });
  };

  const roleTabs = useMemo(() => {
    if (isStaff) {
      return [
        { id: 'pos', label: 'Bán vé tại quầy (POS)', Icon: Store },
        { id: 'qr', label: 'Kiểm tra QR & In vé', Icon: QrCode },
      ];
    }
    return [
      { id: 'lookup', label: 'Đơn đặt vé', Icon: ReceiptText },
      { id: 'invoices', label: 'Hóa đơn', Icon: FileText },
      { id: 'payments', label: 'Lịch sử giao dịch', Icon: CreditCard },
    ];
  }, [isStaff]);

  return (
    <AdminLayout
      title={isStaff ? 'Quầy Vé (POS) & Kiểm tra QR' : 'Đơn đặt vé, Hóa đơn & Giao dịch'}
      subtitle={
        isStaff
          ? 'Bán vé trực tiếp tại quầy (áp dụng mã khuyến mãi) và kiểm tra mã BookingQR'
          : isAdmin
            ? 'Tìm kiếm đơn đặt vé toàn hệ thống, quản lý/hủy hóa đơn, xem lịch sử giao dịch, đối soát & hoàn tiền'
            : 'Tra cứu đơn đặt vé, lọc/xuất PDF hóa đơn và xem lịch sử giao dịch của rạp'
      }
    >
      {/* Top Bar: Role Navigation Tabs + Compact 5-Step POS Stepper */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-800 bg-[#131826] p-1 w-fit">
          {roleTabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => switchTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer admin-focus-ring ${
                effectiveTab === id
                  ? 'bg-active text-on-active shadow-glow-active hover:bg-active-hover'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {isStaff && effectiveTab === 'pos' && (
          <PosStepper
            hasMovie={Boolean(effectiveMovieId)}
            hasShowtime={Boolean(activePosShowtime)}
            hasSeats={selectedSeatObjects.length > 0}
            hasPromo={Boolean(appliedPromo && !appliedPromoWarning)}
            canCheckout={Boolean(activePosShowtime) && selectedSeatObjects.length > 0 && !isCashInsufficient}
          />
        )}
      </div>

      {/* TAB 1: 5-STEP POS COUNTER BOOKING (STAFF ONLY) */}
      {isStaff && effectiveTab === 'pos' && (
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
          eligiblePromotions={eligiblePromotions}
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

      {/* TAB 2: BOOKING LOOKUP & RECONCILIATION (ADMIN & MANAGER) */}
      {canViewManagement && effectiveTab === 'lookup' && (
        <div className="space-y-4">
          <FilterBar
            searchValue={bookingSearch}
            onSearchChange={setBookingSearch}
            searchPlaceholder="Mã BK, SĐT khách, Mã GD, Barcode vé, QR..."
            activeCount={
              (bookingSearch ? 1 : 0) +
              (isAdmin && bookingCinemaFilter !== 'ALL' ? 1 : 0) +
              (bookingStatusFilter !== 'ALL' ? 1 : 0) +
              (bookingDateFilter ? 1 : 0)
            }
            onReset={() => {
              setBookingSearch('');
              setBookingCinemaFilter('ALL');
              setBookingStatusFilter('ALL');
              setBookingDateFilter('');
            }}
          >
            {isAdmin && (
              <select
                aria-label="Lọc đơn theo rạp"
                value={bookingCinemaFilter}
                onChange={(e) => setBookingCinemaFilter(e.target.value)}
                className={`${adminInputClasses()} w-auto py-2 text-xs`}
              >
                <option value="ALL">Tất cả rạp</option>
                {cinemasList.map((c) => (
                  <option key={c.cinemaId} value={String(c.cinemaId)}>
                    {c.cinemaName}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Lọc theo trạng thái đơn"
              value={bookingStatusFilter}
              onChange={(e) => setBookingStatusFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="PAID">Đã thanh toán (Confirmed)</option>
              <option value="PENDING">Chờ thanh toán (Pending)</option>
              <option value="CANCELLED">Đã hủy (Cancelled)</option>
              <option value="EXPIRED">Hết hạn giữ ghế (Expired)</option>
            </select>

            <DateInput
              aria-label="Ngày tạo đơn"
              value={bookingDateFilter}
              onChange={(e) => setBookingDateFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-1.5 text-xs`}
            />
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
                  <div className="max-w-[240px]">
                    <p className="font-semibold text-white truncate" title={row.movieTitle}>
                      {row.movieTitle}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {row.cinemaName}
                      {row.roomName ? ` · ${row.roomName}` : ''}
                      {row.ticketCount > 0 ? ` · ${row.ticketCount} vé` : ''}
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
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* TAB 3: INVOICES (ALL ROLES; STAFF NO FILTER/CANCEL, MANAGER NO CANCEL, ADMIN FULL) */}
      {effectiveTab === 'invoices' && (
        <div className="space-y-4">
          <FilterBar
            searchValue={invoiceSearch}
            onSearchChange={setInvoiceSearch}
            searchPlaceholder="Tìm theo mã hóa đơn (INV-...) hoặc mã đơn..."
            activeCount={
              (invoiceSearch ? 1 : 0) +
              (!isStaff && isAdmin && invoiceCinemaFilter !== 'ALL' ? 1 : 0) +
              (!isStaff && invoiceStatusFilter !== 'ALL' ? 1 : 0) +
              (!isStaff && invoiceFromDate ? 1 : 0) +
              (!isStaff && invoiceToDate ? 1 : 0)
            }
            onReset={() => {
              setInvoiceSearch('');
              setInvoiceCinemaFilter('ALL');
              setInvoiceStatusFilter('ALL');
              setInvoiceFromDate('');
              setInvoiceToDate('');
            }}
          >
            {!isStaff && (
              <>
                {isAdmin && (
                  <select
                    aria-label="Lọc hóa đơn theo rạp"
                    value={invoiceCinemaFilter}
                    onChange={(e) => setInvoiceCinemaFilter(e.target.value)}
                    className={`${adminInputClasses()} w-auto py-2 text-xs`}
                  >
                    <option value="ALL">Tất cả rạp</option>
                    {cinemasList.map((c) => (
                      <option key={c.cinemaId} value={String(c.cinemaId)}>
                        {c.cinemaName}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  aria-label="Lọc hóa đơn theo trạng thái"
                  value={invoiceStatusFilter}
                  onChange={(e) => setInvoiceStatusFilter(e.target.value)}
                  className={`${adminInputClasses()} w-auto py-2 text-xs`}
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="ISSUED">Đã phát hành</option>
                  <option value="CANCELLED">Đã hủy</option>
                </select>

                <DateInput
                  aria-label="Từ ngày"
                  value={invoiceFromDate}
                  onChange={(e) => setInvoiceFromDate(e.target.value)}
                  className={`${adminInputClasses()} w-auto py-1.5 text-xs`}
                />
                <DateInput
                  aria-label="Đến ngày"
                  value={invoiceToDate}
                  onChange={(e) => setInvoiceToDate(e.target.value)}
                  className={`${adminInputClasses()} w-auto py-1.5 text-xs`}
                />
              </>
            )}
          </FilterBar>

          <DataTable
            rowKey="invoiceId"
            data={filteredInvoices}
            emptyTitle="Chưa có hóa đơn"
            emptyDescription="Không tìm thấy hóa đơn phù hợp trong phạm vi rạp của bạn."
            columns={[
              {
                key: 'invoiceId',
                label: 'Mã hóa đơn',
                render: (row) => (
                  <div>
                    <p className="font-mono font-bold text-white">
                      {formatInvoiceCode(row.invoiceId)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Đơn {formatBookingCode(row.bookingId)} ·{' '}
                      {formatDateTimeVN(row.createDate ?? row.createdDate)}
                    </p>
                  </div>
                ),
              },
              {
                key: 'customerName',
                label: 'Khách hàng',
                render: (row) => (
                  <div>
                    <p className="font-medium text-white">{row.customerName || 'Khách vãng lai'}</p>
                    {row.cinemaName && (
                      <p className="text-[11px] text-slate-400">{row.cinemaName}</p>
                    )}
                  </div>
                ),
              },
              {
                key: 'totalPrice',
                label: 'Tổng tiền',
                align: 'right',
                render: (row) => (
                  <span className="font-semibold text-secondary">
                    {formatCurrencyVND(row.totalPrice ?? row.totalAmount ?? 0)}
                  </span>
                ),
              },
              {
                key: 'status',
                label: 'Trạng thái',
                render: (row) => <StatusBadge status={String(row.status || 'ISSUED').toUpperCase()} size="xs" />,
              },
              {
                key: 'actions',
                label: 'Thao tác',
                align: 'right',
                render: (row) => (
                  <div className="inline-flex items-center gap-1.5">
                    {row.bookingId && String(row.status || '').toUpperCase() !== 'CANCELLED' && (
                      <button
                        type="button"
                        onClick={() => buildPrintBundle(row.bookingId)}
                        title="Xuất / In Hóa đơn"
                        aria-label="Xuất / In Hóa đơn"
                        className="rounded-lg border border-white/15 bg-surface-container p-1.5 text-white hover:bg-surface-high cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          print
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleExportInvoicePdf(row)}
                      title="Xuất PDF hóa đơn"
                      aria-label="Xuất PDF hóa đơn"
                      className="rounded-lg border border-white/10 bg-surface-container p-1.5 text-secondary hover:bg-surface-high cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        picture_as_pdf
                      </span>
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* TAB 4: PAYMENTS / TRANSACTION HISTORY (ADMIN & MANAGER ONLY) */}
      {canViewManagement && effectiveTab === 'payments' && (
        <div className="space-y-4">
          <FilterBar
            searchValue={paymentSearch}
            onSearchChange={setPaymentSearch}
            searchPlaceholder="Tìm mã giao dịch, mã đơn hoặc tên khách..."
            activeCount={
              (paymentSearch ? 1 : 0) +
              (isAdmin && paymentCinemaFilter !== 'ALL' ? 1 : 0) +
              (paymentStatusFilter !== 'ALL' ? 1 : 0) +
              (paymentFromDate ? 1 : 0) +
              (paymentToDate ? 1 : 0)
            }
            onReset={() => {
              setPaymentSearch('');
              setPaymentCinemaFilter('ALL');
              setPaymentStatusFilter('ALL');
              setPaymentFromDate('');
              setPaymentToDate('');
            }}
          >
            {isAdmin && (
              <select
                aria-label="Lọc giao dịch theo rạp"
                value={paymentCinemaFilter}
                onChange={(e) => setPaymentCinemaFilter(e.target.value)}
                className={`${adminInputClasses()} w-auto py-2 text-xs`}
              >
                <option value="ALL">Tất cả rạp</option>
                {cinemasList.map((c) => (
                  <option key={c.cinemaId} value={String(c.cinemaId)}>
                    {c.cinemaName}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Lọc giao dịch theo trạng thái"
              value={paymentStatusFilter}
              onChange={(e) => setPaymentStatusFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="SUCCESS">Thành công</option>
              <option value="PENDING">Đang chờ</option>
              <option value="FAILED">Thất bại</option>
              <option value="REFUNDED">Đã hoàn tiền</option>
            </select>

            <DateInput
              aria-label="Từ ngày"
              value={paymentFromDate}
              onChange={(e) => setPaymentFromDate(e.target.value)}
              className={`${adminInputClasses()} w-auto py-1.5 text-xs`}
            />
            <DateInput
              aria-label="Đến ngày"
              value={paymentToDate}
              onChange={(e) => setPaymentToDate(e.target.value)}
              className={`${adminInputClasses()} w-auto py-1.5 text-xs`}
            />
          </FilterBar>

          <DataTable
            rowKey="paymentId"
            data={filteredPayments}
            emptyTitle="Chưa có giao dịch"
            emptyDescription="Không tìm thấy lịch sử giao dịch thanh toán phù hợp."
            columns={[
              {
                key: 'transactionNo',
                label: 'Mã giao dịch & Đơn',
                render: (row) => (
                  <div>
                    <p className="font-mono font-bold text-white">{row.transactionNo || '—'}</p>
                    <p className="text-[11px] text-slate-400">
                      Đơn {formatBookingCode(row.bookingId)} · {formatDateTimeVN(row.paymentDate)}
                    </p>
                  </div>
                ),
              },
              {
                key: 'paymentMethod',
                label: 'Phương thức',
                render: (row) => <span className="text-xs text-slate-200">{row.paymentMethod || '—'}</span>,
              },
              {
                key: 'amount',
                label: 'Số tiền',
                align: 'right',
                render: (row) => (
                  <span className="font-semibold text-secondary">
                    {formatCurrencyVND(row.amount || 0)}
                  </span>
                ),
              },
              {
                key: 'paymentStatus',
                label: 'Trạng thái',
                render: (row) => (
                  <StatusBadge
                    status={String(row.paymentStatus || row.status || 'PENDING').toUpperCase()}
                    size="xs"
                  />
                ),
              },
              {
                key: 'actions',
                label: 'Thao tác',
                align: 'right',
                render: (row) => (
                  <button
                    type="button"
                    onClick={() => setDetailPayment(row)}
                    className="rounded-lg border border-white/10 bg-surface-container px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-surface-high cursor-pointer"
                  >
                    Chi tiết
                  </button>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* TAB 5: QR CHECK-IN & PRINT (STAFF ONLY) */}
      {isStaff && effectiveTab === 'qr' && (
        <QrCheckInTab
          qrInput={qrInput}
          onQrInputChange={setQrInput}
          onScanQr={handleScanQr}
          qrResult={qrResult}
          qrScanning={qrScanning}
          qrPrinting={qrPrinting}
          qrPrintStatus={qrPrintStatus}
          onConfirmQrPrint={handleConfirmQrPrint}
          onResetQr={handleResetQr}
        />
      )}

      {/* Payment Detail Drawer */}
      <DetailDrawer
        isOpen={Boolean(detailPayment)}
        onClose={() => setDetailPayment(null)}
        title={detailPayment ? `Chi tiết giao dịch #${detailPayment.paymentId}` : ''}
        subtitle={detailPayment ? formatDateTimeVN(detailPayment.paymentDate) : ''}
        footer={
          detailPayment?.bookingId && (
            <button
              type="button"
              onClick={() => {
                const bId = detailPayment.bookingId;
                setDetailPayment(null);
                setDetailBookingId(bId);
              }}
              className="rounded-xl bg-active px-4 py-2 text-xs font-bold text-on-active shadow-glow-active hover:bg-active-hover cursor-pointer"
            >
              Xem chi tiết đơn {formatBookingCode(detailPayment.bookingId)}
            </button>
          )
        }
      >
        {detailPayment && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-surface p-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Mã giao dịch
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-white break-all">
                  {detailPayment.transactionNo || '—'}
                </p>
              </div>
              <StatusBadge
                status={String(
                  detailPayment.paymentStatus || detailPayment.status || 'PENDING'
                ).toUpperCase()}
              />
            </div>

            <div className="rounded-2xl border border-white/10 bg-surface p-4 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Thông tin thanh toán
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Phương thức</span>
                <span className="font-semibold text-white">
                  {detailPayment.paymentMethod || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Số tiền</span>
                <span className="font-bold text-secondary">
                  {formatCurrencyVND(detailPayment.amount || 0)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Thời gian giao dịch</span>
                <span className="text-white">
                  {formatDateTimeVN(detailPayment.paymentDate)}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-surface p-4 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Liên kết đơn &amp; hóa đơn
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Mã đơn đặt vé</span>
                <span className="font-mono font-bold text-white">
                  {detailPayment.bookingId ? formatBookingCode(detailPayment.bookingId) : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Mã hóa đơn</span>
                <span className="font-mono font-bold text-white">
                  {detailPayment.invoiceId ? formatInvoiceCode(detailPayment.invoiceId) : '—'}
                </span>
              </div>
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* Detail & Reconciliation Drawer */}
      <DetailDrawer
        isOpen={Boolean(activeDetailBooking)}
        onClose={() => setDetailBookingId(null)}
        title={activeDetailBooking ? `Chi tiết đơn ${activeDetailBooking.bookingCode}` : ''}
        subtitle={activeDetailBooking ? formatDateTimeVN(activeDetailBooking.CreatedDate) : ''}
        footer={
          activeDetailBooking && (
            <>
              <PermissionGate allowedRoles={['ADMIN']}>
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
                  Giao dịch này đang gặp lỗi/chờ đối soát. Chỉ <strong>Quản trị viên (Admin)</strong> mới có quyền đối soát và hoàn tiền với cổng thanh toán.
                </div>
              )}

            <div className="rounded-2xl border border-white/10 bg-surface p-4 space-y-2">
              <p className="font-bold uppercase tracking-wider text-slate-400 text-[11px]">
                Danh sách Vé ({activeDetailBooking.tickets.length})
              </p>
              {activeDetailBooking.tickets.length === 0 ? (
                <p className="text-slate-500 italic">Đơn chưa phát sinh vé (Giao dịch thất bại trước khi cấp vé).</p>
              ) : (
                activeDetailBooking.tickets.map((t) => (
                    <div
                      key={t.TicketID}
                      className="flex items-center justify-between border-b border-white/5 py-1.5 last:border-none"
                    >
                      <div>
                        <span className="font-bold text-white">
                          Ghế {t.seatLabel || '—'}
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
                  ))
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-surface p-4 space-y-2">
              <p className="font-bold uppercase tracking-wider text-slate-400 text-[11px]">
                Lịch sử Thanh toán & Hóa đơn
              </p>
              {activeDetailBooking.payList.length === 0 && !activeDetailBooking.invoice && (
                <p className="text-xs text-slate-500">
                  Chưa ghi nhận giao dịch thanh toán hoặc hóa đơn cho đơn này.
                </p>
              )}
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
                  Hóa đơn:{' '}
                  <strong className="font-mono text-white">
                    {formatInvoiceCode(activeDetailBooking.invoice.InvoiceID)}
                  </strong>
                  {activeDetailBooking.invoice.Status ? ` · ${activeDetailBooking.invoice.Status}` : ''}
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

      <ConfirmDialog
        isOpen={Boolean(cancelInvoiceTarget)}
        onClose={() => setCancelInvoiceTarget(null)}
        onConfirm={handleConfirmCancelInvoice}
        variant="danger"
        title="Xác nhận hủy hóa đơn"
        message={`Chuyển hóa đơn ${cancelInvoiceTarget ? formatInvoiceCode(cancelInvoiceTarget.invoiceId) : ''} sang trạng thái Cancelled? Chỉ thực hiện khi khách hàng đã hủy vé (việc hủy hóa đơn không đồng nghĩa với đã hoàn tiền).`}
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
