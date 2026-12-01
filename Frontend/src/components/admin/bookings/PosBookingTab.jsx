import { useCallback, useEffect, useMemo, useState } from 'react';
import { FormModal } from '../FormModal';
import { FormField } from '../FormField';
import { PosStepper } from '../PosStepper';
import { PosCounterPanel } from '../PosCounterPanel';
import adminApi from '../../../api/adminApi';
import { getApiErrorMessage } from '../../../services/adminAxiosClient';
import { useToast } from '../../../context/toastContextValue';
import { formatCurrencyVND } from '../../../utils/adminFormatters';
import { validateAccountForm } from '../../../utils/adminValidators';
import { adminInputClasses } from '../../../utils/adminUiHelpers';
import { normalizeBookingStatus } from './bookingMappers';

export const PosBookingTab = ({
  isAdmin,
  scopedCinemaId,
  queryShowtimeId,
  moviesList,
  onPrintBundle,
  onBookingCreated,
}) => {
  const { success, warning, error: toastError } = useToast();

  const [openShowtimes, setOpenShowtimes] = useState([]);
  const [posShowtimeSeats, setPosShowtimeSeats] = useState([]);
  const [customersList, setCustomersList] = useState([]);
  const [activePromotions, setActivePromotions] = useState([]);
  const [promoNowMs, setPromoNowMs] = useState(() => Date.now());

  const loadPosCatalogs = useCallback(async () => {
    try {
      const [showtimesRes, custRes, promoRes] = await Promise.all([
        adminApi.getPublicShowtimes({
          ...(scopedCinemaId ? { cinemaId: scopedCinemaId } : {}),
          page: 1,
          pageSize: 100,
        }),
        adminApi.getCustomers({ page: 1, pageSize: 100 }).catch(() => ({ items: [] })),
        adminApi.getVouchers({ isActive: true, page: 1, pageSize: 100 }).catch(() => ({ items: [] })),
      ]);

      setActivePromotions(Array.isArray(promoRes?.items) ? promoRes.items : []);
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
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải dữ liệu quầy vé POS.'));
    }
  }, [scopedCinemaId, toastError]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadPosCatalogs();
    }, 0);
    return () => clearTimeout(id);
  }, [loadPosCatalogs]);

  const nowShowingMovies = useMemo(() => {
    return moviesList
      .filter((m) => m.Status === 'NOW_SHOWING' || openShowtimes.some((s) => s.MovieID === m.MovieID))
      .map((m) => ({
        ...m,
        openShowtimeCount: openShowtimes.filter((s) => s.MovieID === m.MovieID).length,
      }));
  }, [moviesList, openShowtimes]);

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
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [promoError, setPromoError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [cashReceived, setCashReceived] = useState('');
  const [lastPosError, setLastPosError] = useState('');

  // Quick Add Customer Modal
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCustForm, setQuickCustForm] = useState({ FullName: '', Phone: '', Email: '' });
  const [quickCustErrors, setQuickCustErrors] = useState({});

  // 10-minute Hold Timer
  useEffect(() => {
    if (selectedSsIds.length === 0) return undefined;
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
    const ticketCount = selectedSeatObjects.length;
    const todayStr = new Date(promoNowMs).toISOString().slice(0, 10);
    const showDateStr = activePosShowtime?.Date || todayStr;
    const showDateObj = new Date(`${showDateStr}T00:00:00`);
    const jsDow = Number.isNaN(showDateObj.getTime()) ? new Date(promoNowMs).getDay() : showDateObj.getDay();
    const isoDow = jsDow === 0 ? 7 : jsDow;
    const showStartHHMM = activePosShowtime?.Start_hour ? String(activePosShowtime.Start_hour).slice(0, 5) : '';

    return activePromotions
      .map((v) => {
        if (!v.isActive || !v.promotionIsActive) return null;
        if (Number(v.usedCount || 0) >= Number(v.maxUses || 0)) return null;
        if (v.expiresAt && new Date(v.expiresAt).getTime() < promoNowMs) return null;
        const startStr = v.promotionStartDate ? String(v.promotionStartDate).slice(0, 10) : '';
        const endStr = v.promotionEndDate ? String(v.promotionEndDate).slice(0, 10) : '';
        if (startStr && startStr > todayStr) return null;
        if (endStr && endStr < todayStr) return null;

        const rules = Array.isArray(v.rules) ? v.rules : [];
        let bestDiscount = -1;
        let matchedMinOrder = 0;

        for (const r of rules) {
          if (r.minTickets != null && ticketCount < Number(r.minTickets)) continue;
          if (r.minOrderAmount != null && posSubTotal < Number(r.minOrderAmount)) continue;
          if (r.dayOfWeek != null && isoDow !== Number(r.dayOfWeek)) continue;
          if (r.startTime && r.endTime && showStartHHMM) {
            const st = String(r.startTime).slice(0, 5);
            const et = String(r.endTime).slice(0, 5);
            if (showStartHHMM < st || showStartHHMM > et) continue;
          }

          const val = Number(r.discountValue || 0);
          const dtype = String(r.discountType || '').toUpperCase();
          let est;
          if (dtype === 'PERCENT') est = (posSubTotal * val) / 100;
          else if (dtype === 'FIXED_PRICE') est = Math.max(0, posSubTotal - ticketCount * val);
          else est = val;

          const maxDisc = r.maxDiscount != null ? Number(r.maxDiscount) : 0;
          if (maxDisc > 0 && est > maxDisc) est = maxDisc;
          est = Math.round(Math.min(Math.max(0, est), posSubTotal));

          if (est > bestDiscount) {
            bestDiscount = est;
            matchedMinOrder = r.minOrderAmount != null ? Number(r.minOrderAmount) : 0;
          }
        }

        if (bestDiscount < 0) return null;
        return {
          ...v,
          minOrderAmount: matchedMinOrder,
          estimatedDiscount: bestDiscount,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.estimatedDiscount - a.estimatedDiscount);
  }, [activePromotions, activePosShowtime, posSubTotal, promoNowMs, selectedSeatObjects.length]);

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
        ticketCount: selectedSeatObjects.length,
        showtimeId: activePosShowtime?.ShowtimeID || null,
        customerId: selectedCustomerId || null,
      });
      setAppliedPromo({
        promotion: { Code: res.code || promoCodeInput.trim().toUpperCase(), PromotionName: res.promotionName },
        discountAmount: Number(res.discountAmount || 0),
      });
      success(`Đã áp dụng voucher ${res.code} (-${formatCurrencyVND(res.discountAmount)}).`);
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Mã voucher không hợp lệ.');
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
      onPrintBundle({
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

      await Promise.all([loadPosSeats(activePosShowtime.ShowtimeID), loadPosCatalogs()]);
      onBookingCreated?.();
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
      await loadPosCatalogs();
      setSelectedCustomerId(created.userId);
      setCustomerPhoneQuery(quickCustForm.Phone);
      setQuickCustOpen(false);
      setQuickCustForm({ FullName: '', Phone: '', Email: '' });
      success('Đã tạo hồ sơ khách hàng và gắn vào đơn POS.');
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tạo hồ sơ khách hàng.'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <PosStepper
          hasMovie={Boolean(effectiveMovieId)}
          hasShowtime={Boolean(activePosShowtime)}
          hasSeats={selectedSeatObjects.length > 0}
          hasPromo={Boolean(appliedPromo && !appliedPromoWarning)}
          canCheckout={Boolean(activePosShowtime) && selectedSeatObjects.length > 0 && !isCashInsufficient}
        />
      </div>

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
              Tạo &amp; Gắn vào đơn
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
    </div>
  );
};
