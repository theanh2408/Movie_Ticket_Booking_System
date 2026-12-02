import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import {
  User,
  QrCode,
  Clock,
  Tag,
  Building2,
  Calendar,
  Armchair,
  AlertTriangle,
  CheckCircle2,
  Ticket,
  Home,
} from 'lucide-react';
import { MainLayout } from '../../layouts/MainLayout';
import { VoucherPickerModal } from '../../components/promotions/VoucherPickerModal';
import bookingApi from '../../api/bookingApi';
import authApi from '../../api/authApi';
import showtimeApi from '../../api/showtimeApi';
import {
  clearCheckoutPreviewPromo,
  clearSuggestedPromoCode,
  readCheckoutPreviewPromos,
  readSuggestedPromoCode,
  saveCheckoutPreviewPromos,
} from '../../utils/promotionFormatters';
import {
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  formatShowtimeTime,
} from '../../utils/dateFormatter';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import {
  USER_KEY,
  LEGACY_USER_KEY,
  isTokenValid,
} from '../../utils/auth';
import {
  readActiveCheckout,
  clearActiveCheckout,
  clearSavedSeatSelection,
  isBookingMarkedReleased,
  releaseCheckoutHold,
} from '../../utils/checkoutHold';

const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600';
const PAYMENT_METHOD_LABEL = 'Chuyển khoản qua mã QR';

const readStoredUser = () => {
  try {
    const stored =
      localStorage.getItem(USER_KEY) ||
      localStorage.getItem('vibe_cinema_user') ||
      localStorage.getItem(LEGACY_USER_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
};

const computeRemainingSeconds = (expiresAt, fallbackSeconds = 600) => {
  if (expiresAt) {
    const targetMs =
      typeof expiresAt === 'number' ? expiresAt : new Date(expiresAt).getTime();
    const diff = Math.ceil((targetMs - Date.now()) / 1000);
    if (!Number.isNaN(diff)) {
      return Math.max(0, diff);
    }
  }
  return Math.max(0, Number(fallbackSeconds) || 0);
};

const normalizePath = (pathname) => (pathname || '/').replace(/\/+$/, '') || '/';

// Badge độ tuổi cho light-mode (không dùng màu đỏ)
const getAgeRatingBadgeClass = (rating) => {
  const code = String(rating || '').trim().toUpperCase();
  if (code === 'P') {
    return 'bg-emerald-600 text-white';
  }
  if (code === 'T13' || code === 'C13' || code === 'K') {
    return 'bg-[#005198] text-white';
  }
  if (code === 'T16' || code === 'C16') {
    return 'bg-amber-500 text-white';
  }
  if (code === 'T18' || code === 'C18') {
    return 'bg-slate-800 text-white';
  }
  return 'bg-slate-600 text-white';
};

const normalizeGenres = (rawGenres) => {
  if (Array.isArray(rawGenres)) {
    return rawGenres
      .map((g) => (typeof g === 'string' ? g.trim() : String(g?.genreName || g?.name || '').trim()))
      .filter(Boolean);
  }
  if (typeof rawGenres === 'string' && rawGenres.trim()) {
    return rawGenres
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
};

export const Checkout = () => {
  const location = useLocation();
  const navigate = useNavigate();

  // Nhận thông tin đơn đang giữ (Pending) từ Bước 2 hoặc khôi phục từ sessionStorage
  const rawState = useMemo(() => {
    if (location.state?.bookingId) {
      return location.state;
    }
    return readActiveCheckout();
  }, [location.state]);

  const bookingId = rawState?.bookingId || rawState?.paymentAttemptId || null;
  const rawExpiresAt = rawState?.expiresAt || null;

  const hasValidBooking = Boolean(
    bookingId &&
      rawState?.showtimeId &&
      Array.isArray(rawState?.seatIds) &&
      rawState.seatIds.length > 0
  );

  // Fallback chi tiết suất chiếu nếu state khôi phục thiếu genres / duration / ageRating
  const [showtimeFallback, setShowtimeFallback] = useState(null);
  const [failedPosterUrl, setFailedPosterUrl] = useState('');

  const bookingData = useMemo(() => {
    const seatsList = Array.isArray(rawState?.selectedSeats) ? rawState.selectedSeats : [];
    const seatIdsList = Array.isArray(rawState?.seatIds) ? rawState.seatIds : [];
    const fallback = showtimeFallback || null;

    const genresList = normalizeGenres(
      rawState?.genres?.length ? rawState.genres : fallback?.genres
    );
    const rawPoster =
      rawState?.moviePoster || rawState?.posterUrl || fallback?.posterUrl || '';
    const resolvedPoster = resolveMediaUrl(rawPoster) || FALLBACK_POSTER;
    const rawDuration =
      rawState?.duration ?? fallback?.duration ?? fallback?.movieDuration ?? null;
    const rawDate = rawState?.date || fallback?.date || fallback?.startTime || '';
    const rawTime = rawState?.time || fallback?.startHour || fallback?.startTime || '';

    return {
      showtimeId: rawState?.showtimeId ? Number(rawState.showtimeId) : null,
      movieId: rawState?.movieId ?? fallback?.movieId ?? null,
      movieTitle: rawState?.movieTitle || fallback?.movieTitle || 'Phim đã chọn',
      moviePoster: resolvedPoster,
      genres: genresList,
      duration: rawDuration,
      ageRating: rawState?.ageRating || fallback?.ageRating || '',
      theaterName:
        rawState?.theaterShortName ||
        rawState?.theaterName ||
        fallback?.cinemaName ||
        'Hệ thống rạp Vibe Cinema',
      theaterAddress: rawState?.theaterAddress || '',
      room: rawState?.room
        ? rawState.room.replace(/\s*\(.*?\)\s*/g, '')
        : fallback?.roomName || 'Phòng chiếu',
      date: rawDate ? formatDateDDMMYYYY(rawDate) : '',
      time: rawTime ? formatShowtimeTime(rawTime) : '',
      selectedSeats: seatsList,
      seatIds: seatIdsList,
      pricePerSeat: Number(rawState?.price ?? fallback?.basePrice) || 0,
    };
  }, [rawState, showtimeFallback]);

  const storedUser = useMemo(() => readStoredUser(), []);
  const [accountProfile, setAccountProfile] = useState(() => ({
    fullName: storedUser?.fullName || storedUser?.name || '',
    phone: storedUser?.phone || storedUser?.phoneNumber || '',
    email: storedUser?.email || '',
    customerId: storedUser?.customerId ?? null,
  }));

  const customerId = accountProfile.customerId ?? storedUser?.customerId ?? null;
  const initialAlreadyReleased = Boolean(bookingId && isBookingMarkedReleased(bookingId));

  // Đồng bộ thông tin tài khoản (FullName, Phone, Email) từ API /auth/me để tránh để trống
  useEffect(() => {
    if (!isTokenValid()) return;
    let cancelled = false;

    const loadAccountProfile = async () => {
      try {
        const res = await authApi.getMe();
        const profile = res?.data;
        if (!cancelled && profile) {
          setAccountProfile((prev) => ({
            fullName: profile.fullName || prev.fullName || '',
            phone: profile.phone || prev.phone || '',
            email: profile.email || prev.email || '',
            customerId: profile.customerId ?? prev.customerId ?? null,
          }));
        }
      } catch (err) {
        console.error('Lỗi khi tải thông tin tài khoản thanh toán:', err);
      }
    };

    loadAccountProfile();
    return () => {
      cancelled = true;
    };
  }, []);

  // Nếu thiếu genres / duration / ageRating thì gọi bổ sung từ API chi tiết suất chiếu
  useEffect(() => {
    const showtimeId = rawState?.showtimeId ? Number(rawState.showtimeId) : null;
    if (!showtimeId || showtimeFallback) return;

    const hasGenres = normalizeGenres(rawState?.genres).length > 0;
    const hasDuration = Boolean(rawState?.duration);
    const hasAgeRating = Boolean(rawState?.ageRating);
    if (hasGenres && hasDuration && hasAgeRating) return;

    let cancelled = false;
    const loadShowtimeDetail = async () => {
      try {
        const res = await showtimeApi.getShowtimeDetail(showtimeId);
        if (!cancelled && res?.data) {
          setShowtimeFallback(res.data);
        }
      } catch (err) {
        console.error('Lỗi khi bổ sung thông tin phim cho trang thanh toán:', err);
      }
    };

    loadShowtimeDetail();
    return () => {
      cancelled = true;
    };
  }, [rawState?.showtimeId, rawState?.genres, rawState?.duration, rawState?.ageRating, showtimeFallback]);

  // Bước 3: xem thử 1 hoặc nhiều mã giảm giá cộng dồn (gọi /promotion/preview, chưa ghi DB)
  const [promoCode, setPromoCode] = useState('');
  const [appliedVouchers, setAppliedVouchers] = useState([]);
  const [promoMessage, setPromoMessage] = useState('');
  const [promoStatus, setPromoStatus] = useState(''); // 'success' | 'error' | ''
  const [isPreviewingPromo, setIsPreviewingPromo] = useState(false);
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const autoPreviewAttemptedRef = useRef(false);

  const appliedPromoCodes = useMemo(
    () => appliedVouchers.map((v) => v.code).filter(Boolean),
    [appliedVouchers]
  );
  const canStackMore =
    appliedVouchers.length > 0 && appliedVouchers.every((v) => Boolean(v.isStackable));

  const [isProcessing, setIsProcessing] = useState(false);
  const [isReleasing, setIsReleasing] = useState(false);
  const [successTicket, setSuccessTicket] = useState(null);
  const [bookingStatus, setBookingStatus] = useState(() =>
    initialAlreadyReleased ? 'Cancelled' : 'Pending'
  ); // 'Pending' | 'Confirmed' | 'Cancelled' | 'Expired'
  const [shouldReturnToSeats, setShouldReturnToSeats] = useState(() => initialAlreadyReleased);

  const [deadlineAt, setDeadlineAt] = useState(() => rawExpiresAt);
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    initialAlreadyReleased
      ? 0
      : computeRemainingSeconds(rawExpiresAt, rawState?.remainingSeconds ?? 600)
  );
  const [bookingError, setBookingError] = useState(() =>
    initialAlreadyReleased
      ? 'Đơn giữ ghế này đã kết thúc và ghế đã được nhả. Vui lòng quay lại chọn ghế.'
      : ''
  );

  const finalizedRef = useRef(initialAlreadyReleased);
  const isProcessingRef = useRef(false);
  const hasRedirectedOnExpireRef = useRef(false);
  const bookingStatusRef = useRef(initialAlreadyReleased ? 'Cancelled' : 'Pending');
  const holdInfoRef = useRef({
    customerId,
    bookingId,
    showtimeId: bookingData.showtimeId,
    seatIds: bookingData.seatIds,
  });

  useEffect(() => {
    bookingStatusRef.current = bookingStatus;
  }, [bookingStatus]);

  useEffect(() => {
    holdInfoRef.current = {
      customerId,
      bookingId,
      showtimeId: bookingData.showtimeId,
      seatIds: bookingData.seatIds,
    };
  }, [customerId, bookingId, bookingData.showtimeId, bookingData.seatIds]);

  const selectedCount = bookingData.selectedSeats.length || bookingData.seatIds.length;
  const initialSubTotal =
    typeof rawState?.subTotal === 'number' && rawState.subTotal > 0
      ? rawState.subTotal
      : typeof rawState?.amount === 'number' && rawState.amount > 0
      ? rawState.amount
      : typeof rawState?.totalPrice === 'number' && rawState.totalPrice > 0
      ? rawState.totalPrice
      : selectedCount * bookingData.pricePerSeat;

  const [subTotal, setSubTotal] = useState(initialSubTotal);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [finalTotal, setFinalTotal] = useState(initialSubTotal);

  const effectiveBookingError =
    bookingError ||
    (!customerId
      ? 'Vui lòng đăng nhập bằng tài khoản khách hàng để tiếp tục thanh toán.'
      : '');

  // Đếm ngược 10 phút dựa trên deadlineAt xuyên suốt bước 3 -> 4
  const isPendingActive =
    hasValidBooking && bookingStatus === 'Pending' && !successTicket && remainingSeconds > 0;

  // Đồng bộ trạng thái thực tế của đơn từ Backend (xử lý Back->Forward, F5, tab ngủ/thức, tab nhân bản, sau khi đăng nhập lại)
  const syncBookingFromServer = useCallback(async () => {
    if (!hasValidBooking || !customerId || !bookingId || !isTokenValid()) return;
    if (isProcessingRef.current) return;

    await Promise.resolve();
    if (isProcessingRef.current) return;

    if (isBookingMarkedReleased(bookingId)) {
      finalizedRef.current = true;
      clearActiveCheckout(bookingId);
      setBookingStatus('Cancelled');
      setRemainingSeconds(0);
      setShouldReturnToSeats(true);
      setBookingError(
        'Đơn giữ ghế này đã kết thúc và ghế đã được nhả. Vui lòng quay lại chọn ghế.'
      );
      return;
    }

    try {
      const res = await bookingApi.getBookingDetail(customerId, bookingId);
      const detail = res?.data;
      if (!detail) return;

      const serverStatus = String(detail.status || '').trim();
      const normalized = serverStatus.toLowerCase();

      if (normalized === 'confirmed' || normalized === 'paid') {
        finalizedRef.current = true;
        clearActiveCheckout(bookingId);
        clearSavedSeatSelection(bookingData.showtimeId);
        setBookingStatus('Confirmed');
        setRemainingSeconds(0);
        if (detail.invoiceId) {
          navigate(`/invoices/${detail.invoiceId}`, { replace: true });
        }
        return;
      }

      if (normalized === 'expired') {
        finalizedRef.current = true;
        clearActiveCheckout(bookingId);
        setBookingStatus('Expired');
        setRemainingSeconds(0);
        setShouldReturnToSeats(true);
        setBookingError(
          'Thời gian giữ ghế (10 phút) đã kết thúc. Ghế đã được nhả, vui lòng quay lại chọn lại ghế.'
        );
        return;
      }

      if (normalized === 'cancelled') {
        finalizedRef.current = true;
        clearActiveCheckout(bookingId);
        setBookingStatus('Cancelled');
        setRemainingSeconds(0);
        setShouldReturnToSeats(true);
        setBookingError(
          'Đơn giữ ghế này đã bị hủy và ghế đã được nhả. Vui lòng quay lại chọn lại ghế.'
        );
        return;
      }

      if (normalized === 'pending') {
        const serverRemaining =
          typeof detail.remainingSeconds === 'number'
            ? Math.max(0, detail.remainingSeconds)
            : computeRemainingSeconds(detail.expiresAt, 0);

        if (serverRemaining <= 0) {
          finalizedRef.current = true;
          clearActiveCheckout(bookingId);
          setBookingStatus('Expired');
          setRemainingSeconds(0);
          setShouldReturnToSeats(true);
          setBookingError(
            'Thời gian giữ ghế (10 phút) đã kết thúc. Ghế đã được nhả, vui lòng quay lại chọn lại ghế.'
          );
          return;
        }

        // Hiệu chỉnh deadline theo đồng hồ server để tránh lệch giờ máy khách
        setDeadlineAt(Date.now() + serverRemaining * 1000);
        setRemainingSeconds(serverRemaining);
      }
    } catch (err) {
      if (err?.status === 404) {
        finalizedRef.current = true;
        clearActiveCheckout(bookingId);
        setBookingStatus('Cancelled');
        setRemainingSeconds(0);
        setShouldReturnToSeats(true);
        setBookingError(
          'Không tìm thấy đơn giữ ghế hợp lệ cho tài khoản hiện tại. Vui lòng quay lại chọn lại ghế.'
        );
      }
    }
  }, [hasValidBooking, customerId, bookingId, bookingData.showtimeId, navigate]);

  useEffect(() => {
    if (!hasValidBooking || !customerId || !bookingId) return;

    // Nếu đơn đã được đánh dấu nhả trước đó (vd: F5 sau pagehide), gửi thêm 1 lần release idempotent để chắc chắn DB đã nhả
    if (isBookingMarkedReleased(bookingId)) {
      bookingApi.releaseBooking(customerId, bookingId).catch(() => {});
      return;
    }

    let cancelled = false;
    const initSync = async () => {
      await Promise.resolve();
      if (cancelled) return;
      await syncBookingFromServer();
    };
    initSync();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncBookingFromServer();
      }
    };

    const handlePageShow = (event) => {
      if (event.persisted) {
        syncBookingFromServer();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [hasValidBooking, customerId, bookingId, syncBookingFromServer]);

  useEffect(() => {
    if (!hasValidBooking || bookingStatus !== 'Pending' || successTicket) return;

    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        const next = deadlineAt
          ? computeRemainingSeconds(deadlineAt, prev - 1)
          : Math.max(0, prev - 1);
        if (next <= 0) {
          clearInterval(timer);
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [hasValidBooking, bookingStatus, successTicket, deadlineAt]);

  // Chuyển về trang chọn ghế ngay lập tức khi đồng hồ giữ ghế chạm 00 : 00
  useEffect(() => {
    if (
      !hasValidBooking ||
      (bookingStatus !== 'Pending' && bookingStatus !== 'Expired') ||
      successTicket ||
      remainingSeconds > 0 ||
      isProcessingRef.current ||
      hasRedirectedOnExpireRef.current
    ) {
      return;
    }

    hasRedirectedOnExpireRef.current = true;
    finalizedRef.current = true;

    const info = holdInfoRef.current;
    if (info.bookingId && info.customerId) {
      releaseCheckoutHold({
        customerId: info.customerId,
        bookingId: info.bookingId,
        showtimeId: info.showtimeId,
        seatIds: info.seatIds,
        keepalive: true,
        preserveSeats: false,
      });
    }

    clearActiveCheckout(info.bookingId);
    clearSavedSeatSelection(info.showtimeId);

    if (info.showtimeId) {
      navigate(`/showtime/${info.showtimeId}/seats`, { replace: true });
    } else {
      navigate('/showtimes', { replace: true });
    }
  }, [hasValidBooking, bookingStatus, successTicket, remainingSeconds, navigate]);

  // Tự động nhả ghế khi rời trang thanh toán (popstate, rời SPA, đóng tab/pagehide với keepalive)
  useEffect(() => {
    if (!hasValidBooking || !customerId || !bookingId) return;

    const releaseOnLeave = (markImmediately = false) => {
      if (finalizedRef.current || isProcessingRef.current) return;
      if (bookingStatusRef.current !== 'Pending') return;

      finalizedRef.current = true;
      const info = holdInfoRef.current;
      releaseCheckoutHold({
        customerId: info.customerId,
        bookingId: info.bookingId,
        showtimeId: info.showtimeId,
        seatIds: info.seatIds,
        keepalive: true,
        preserveSeats: true,
        markImmediately,
      });
    };

    const handlePopState = () => {
      const currentPath = normalizePath(window.location.pathname);
      if (currentPath !== '/checkout' && currentPath !== '/login') {
        releaseOnLeave(false);
      }
    };

    const handlePageHide = () => {
      releaseOnLeave(true);
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('pagehide', handlePageHide);

      const currentPath = normalizePath(window.location.pathname);
      if (currentPath !== '/checkout' && currentPath !== '/login') {
        releaseOnLeave(false);
      }
    };
  }, [hasValidBooking, customerId, bookingId]);

  // Luồng D: Quay lại trang chọn ghế -> Gọi POST /release để NHẢ GHẾ NGAY, giữ highlight ghế đã chọn
  const handleBackToSeats = useCallback(
    async (customNotice = '') => {
      if (isReleasing || isProcessingRef.current) return;

      const seatReturnState = {
        showtimeId: bookingData.showtimeId,
        movieId: bookingData.movieId,
        movieTitle: bookingData.movieTitle,
        moviePoster: bookingData.moviePoster,
        genres: bookingData.genres,
        duration: bookingData.duration,
        ageRating: bookingData.ageRating,
        theaterName: bookingData.theaterName,
        theaterAddress: bookingData.theaterAddress,
        room: bookingData.room,
        date: bookingData.date,
        time: bookingData.time,
        price: bookingData.pricePerSeat,
        restoreSeatIds: bookingData.seatIds,
        noticeMessage: customNotice || '',
      };

      if (bookingId && customerId && !finalizedRef.current && bookingStatus === 'Pending') {
        finalizedRef.current = true;
        setIsReleasing(true);
        try {
          await releaseCheckoutHold({
            customerId,
            bookingId,
            showtimeId: bookingData.showtimeId,
            seatIds: bookingData.seatIds,
            keepalive: true,
            preserveSeats: true,
          });
        } finally {
          clearActiveCheckout(bookingId);
          setIsReleasing(false);
        }
      } else {
        finalizedRef.current = true;
        clearActiveCheckout(bookingId);
      }

      if (bookingData.showtimeId) {
        navigate(`/showtime/${bookingData.showtimeId}/seats`, {
          state: seatReturnState,
          replace: true,
        });
      } else {
        navigate('/showtimes');
      }
    },
    [bookingData, bookingId, customerId, bookingStatus, isReleasing, navigate]
  );

  // Luồng C: Xem thử 1 hoặc nhiều mã giảm giá cộng dồn (POST /promotion/preview — KHÔNG ghi DB)
  // Dùng chung cho nhập mã thủ công, chọn từ modal Voucher, bỏ từng mã, và tự động kiểm tra lại khi reload/đề xuất.
  const previewVoucherSet = useCallback(
    async (codesList) => {
      const normalized = (Array.isArray(codesList) ? codesList : [codesList])
        .map((c) => String(c || '').trim().toUpperCase())
        .filter(Boolean);

      if (normalized.length === 0) {
        setAppliedVouchers([]);
        setDiscountAmount(0);
        setFinalTotal(subTotal);
        setPromoMessage('');
        setPromoStatus('');
        clearCheckoutPreviewPromo(bookingId);
        return true;
      }

      if (!customerId || !bookingId || bookingStatus !== 'Pending' || remainingSeconds === 0) {
        setPromoStatus('error');
        setPromoMessage('Đơn giữ ghế không còn hiệu lực. Vui lòng quay lại chọn ghế.');
        return false;
      }

      setIsPreviewingPromo(true);
      setPromoMessage('');
      try {
        const res = await bookingApi.previewPromotion(customerId, bookingId, normalized);
        const data = res?.data;
        if (data) {
          const serverSubTotal = typeof data.subTotal === 'number' ? data.subTotal : subTotal;
          const disc = typeof data.discountAmount === 'number' ? data.discountAmount : 0;
          const nextTotal =
            typeof data.totalAmount === 'number'
              ? data.totalAmount
              : Math.max(0, serverSubTotal - disc);

          const nextApplied =
            Array.isArray(data.appliedVouchers) && data.appliedVouchers.length > 0
              ? data.appliedVouchers.map((v) => ({
                  voucherId: v.voucherId,
                  promotionId: v.promotionId,
                  promotionName: v.promotionName || '',
                  code: v.code,
                  isStackable: Boolean(v.isStackable),
                  discountAmount: typeof v.discountAmount === 'number' ? v.discountAmount : 0,
                }))
              : [
                  {
                    voucherId: data.voucherId,
                    promotionId: data.promotionId,
                    promotionName: data.promotionName || '',
                    code: data.code || normalized[0],
                    isStackable: false,
                    discountAmount: disc,
                  },
                ];

          setPromoCode('');
          setAppliedVouchers(nextApplied);
          setSubTotal(serverSubTotal);
          setDiscountAmount(disc);
          setFinalTotal(nextTotal);
          setPromoStatus('success');
          setPromoMessage(
            nextApplied.length > 1
              ? `Đang áp dụng cộng dồn ${nextApplied.length} mã voucher (sẽ được áp dụng khi thanh toán).`
              : nextApplied[0].promotionName
              ? `Mã ${nextApplied[0].code} — ${nextApplied[0].promotionName} (sẽ được áp dụng khi thanh toán).`
              : `Mã ${nextApplied[0].code} (sẽ được áp dụng khi thanh toán).`
          );
          saveCheckoutPreviewPromos(
            bookingId,
            nextApplied.map((v) => v.code)
          );
          return true;
        }

        setPromoStatus('error');
        setPromoMessage(res?.message || 'Mã khuyến mãi không hợp lệ hoặc đã hết hạn.');
        return false;
      } catch (err) {
        console.error('Lỗi xem thử mã khuyến mãi:', err);
        const errData = err?.data;
        if (errData?.shouldReturnToSeats) {
          finalizedRef.current = true;
          clearActiveCheckout(bookingId);
          clearCheckoutPreviewPromo(bookingId);
          setBookingStatus(errData.status || 'Cancelled');
          setRemainingSeconds(0);
          setShouldReturnToSeats(true);
          setBookingError(
            err?.message || 'Đơn giữ ghế không còn hiệu lực. Vui lòng quay lại chọn lại ghế.'
          );
        }
        setPromoStatus('error');
        setPromoMessage(err?.message || 'Mã khuyến mãi không hợp lệ hoặc đã hết hạn.');
        return false;
      } finally {
        setIsPreviewingPromo(false);
      }
    },
    [customerId, bookingId, bookingStatus, remainingSeconds, subTotal]
  );

  const handlePreviewPromo = useCallback(
    async (codeOverride = null) => {
      const sourceCode = typeof codeOverride === 'string' ? codeOverride : promoCode;
      const trimmedCode = String(sourceCode || '').trim().toUpperCase();
      if (!trimmedCode) {
        setPromoStatus('error');
        setPromoMessage('Vui lòng nhập mã khuyến mãi.');
        return false;
      }

      if (appliedPromoCodes.includes(trimmedCode)) {
        setPromoStatus('error');
        setPromoMessage(`Mã "${trimmedCode}" đã được áp dụng cho đơn này.`);
        return false;
      }

      const nextCodes = [...appliedPromoCodes, trimmedCode];
      return previewVoucherSet(nextCodes);
    },
    [promoCode, appliedPromoCodes, previewVoucherSet]
  );

  const handleRemoveSingleVoucher = useCallback(
    async (codeToRemove) => {
      const upper = String(codeToRemove || '').trim().toUpperCase();
      const remaining = appliedPromoCodes.filter((c) => c !== upper);
      await previewVoucherSet(remaining);
    },
    [appliedPromoCodes, previewVoucherSet]
  );

  const handleRemoveAllVouchers = () => {
    setPromoCode('');
    setAppliedVouchers([]);
    setDiscountAmount(0);
    setFinalTotal(subTotal);
    setPromoMessage('');
    setPromoStatus('');
    clearCheckoutPreviewPromo(bookingId);
  };

  // Tự động kiểm tra lại danh sách mã voucher đã preview (khi F5 reload) hoặc mã đề xuất từ trang chi tiết khuyến mãi
  useEffect(() => {
    if (autoPreviewAttemptedRef.current) return;
    if (!customerId || !bookingId || !isPendingActive || !isTokenValid()) return;

    const savedPreviewCodes = readCheckoutPreviewPromos(bookingId);
    const suggestedCode = savedPreviewCodes.length === 0 ? readSuggestedPromoCode() : '';
    const initialCodes =
      savedPreviewCodes.length > 0
        ? savedPreviewCodes
        : suggestedCode
        ? [suggestedCode]
        : [];

    autoPreviewAttemptedRef.current = true;

    if (suggestedCode) {
      clearSuggestedPromoCode();
    }

    if (initialCodes.length > 0) {
      let cancelled = false;
      const runAutoPreview = async () => {
        await Promise.resolve();
        if (cancelled) return;
        const ok = await previewVoucherSet(initialCodes);
        if (!ok && savedPreviewCodes.length > 0) {
          clearCheckoutPreviewPromo(bookingId);
        }
      };
      runAutoPreview();
      return () => {
        cancelled = true;
      };
    }
  }, [customerId, bookingId, isPendingActive, previewVoucherSet]);

  // Luồng E: Bấm "TIẾP TỤC" -> Gọi POST /pay để tạo Payment, VoucherUsage, QR, Invoice
  const handleConfirmPayment = async () => {
    if (!customerId) {
      navigate('/login', {
        state: {
          returnUrl: '/checkout',
          bookingData: rawState,
          message: 'Vui lòng đăng nhập để tiến hành thanh toán.',
        },
      });
      return;
    }

    if (!bookingId || bookingStatus !== 'Pending') {
      setBookingError('Đơn giữ ghế không còn hiệu lực. Vui lòng quay lại chọn lại ghế.');
      setShouldReturnToSeats(true);
      return;
    }

    if (remainingSeconds === 0) {
      finalizedRef.current = true;
      clearActiveCheckout(bookingId);
      setBookingStatus('Expired');
      setShouldReturnToSeats(true);
      setBookingError('Thời gian giữ ghế đã hết hạn. Vui lòng quay lại chọn lại ghế.');
      return;
    }

    isProcessingRef.current = true;
    setIsProcessing(true);
    setBookingError('');

    try {
      const res = await bookingApi.payBooking(customerId, bookingId, {
        paymentMethod: PAYMENT_METHOD_LABEL,
        promoCode: appliedPromoCodes[0] || null,
        promoCodes: appliedPromoCodes,
        result: 'Success',
      });

      const payload = res?.data ?? res;
      const qrToken = payload?.qrToken || null;
      const barcodes = Array.isArray(payload?.barcodes) ? payload.barcodes : [];
      const paidAmount = typeof payload?.amount === 'number' ? payload.amount : finalTotal;
      const invoiceId = payload?.invoiceId || null;

      finalizedRef.current = true;
      setBookingStatus('Confirmed');
      clearActiveCheckout(bookingId);
      clearCheckoutPreviewPromo(bookingId);
      clearSavedSeatSelection(bookingData.showtimeId);

      const bookingCode = `CT-${bookingId}`;
      const newTicket = {
        id: `ticket-${bookingId}`,
        bookingId,
        bookingCode,
        invoiceId,
        invoiceCode: invoiceId ? `HD${String(invoiceId).padStart(6, '0')}` : `HD-${bookingId}`,
        movieTitle: bookingData.movieTitle,
        moviePoster: bookingData.moviePoster,
        theaterName: bookingData.theaterName,
        theaterAddress: bookingData.theaterAddress,
        roomName: bookingData.room,
        showDate: bookingData.date,
        showTime: bookingData.time,
        seats: bookingData.selectedSeats,
        totalPrice: paidAmount,
        paymentMethod: payload?.paymentMethod || PAYMENT_METHOD_LABEL,
        bookingDate: 'Vừa xong',
        status: 'Unused',
        bookingStatus: 'Confirmed',
        paymentStatus: 'Success',
        invoiceStatus: 'Issued',
        canCancel: true,
        qrToken: qrToken || `VibeCinema_${bookingCode}_${bookingData.selectedSeats.join('_')}`,
        barcodes,
      };

      try {
        const stored = localStorage.getItem('Vibe Cinema_tickets');
        const list = stored ? JSON.parse(stored) : [];
        localStorage.setItem('Vibe Cinema_tickets', JSON.stringify([newTicket, ...list]));

        const txStored = localStorage.getItem('Vibe Cinema_transactions');
        const txList = txStored ? JSON.parse(txStored) : [];
        const timeStr = formatDateTimeDDMMYYYY(new Date());
        const newTx = {
          id: `tx-${bookingId}-${Date.now()}`,
          transactionTime: timeStr,
          paymentMethod: newTicket.paymentMethod,
          invoiceCode: newTicket.invoiceCode,
          theaterInfo: `${bookingData.theaterName} - ${bookingData.room}`,
          theaterName: bookingData.theaterName,
          roomName: bookingData.room,
          movieTitle: bookingData.movieTitle,
          seats: bookingData.selectedSeats,
          ticketCount: selectedCount,
          totalAmount: paidAmount,
          status: 'Thanh toán thành công',
        };
        localStorage.setItem('Vibe Cinema_transactions', JSON.stringify([newTx, ...txList]));
        window.dispatchEvent(new Event('storage'));
      } catch {
        // no-op
      }

      setFinalTotal(paidAmount);

      // Điều hướng thẳng sang trang Chi tiết hóa đơn sau khi thanh toán thành công
      if (invoiceId) {
        navigate(`/invoices/${invoiceId}`, {
          replace: true,
          state: { fromCheckout: true },
        });
        return;
      }

      setSuccessTicket(newTicket);
    } catch (err) {
      console.error('Lỗi khi thanh toán:', err);
      const errData = err?.data;
      if (errData?.shouldReturnToSeats) {
        finalizedRef.current = true;
        clearActiveCheckout(bookingId);
        setBookingStatus(errData.status || 'Cancelled');
        setRemainingSeconds(0);
        setShouldReturnToSeats(true);
      }
      setBookingError(err?.message || 'Không thể hoàn tất thanh toán. Vui lòng thử lại.');
    } finally {
      isProcessingRef.current = false;
      setIsProcessing(false);
    }
  };

  const minutesRemaining = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
  const secondsRemaining = String(remainingSeconds % 60).padStart(2, '0');
  const isTimeWarning = remainingSeconds > 0 && remainingSeconds <= 120;
  const isTimeExpired = remainingSeconds === 0 || bookingStatus === 'Expired';

  const currentPosterUrl = bookingData.moviePoster || FALLBACK_POSTER;
  const posterSrc =
    failedPosterUrl && failedPosterUrl === currentPosterUrl
      ? FALLBACK_POSTER
      : currentPosterUrl;
  const genresText = bookingData.genres?.length
    ? bookingData.genres.join(', ')
    : 'Đang cập nhật';
  const durationText = bookingData.duration
    ? `${bookingData.duration} phút`
    : 'Đang cập nhật';

  // Chặn truy cập trực tiếp /checkout khi chưa giữ ghế ở bước 2
  if (!hasValidBooking && !successTicket) {
    return (
      <MainLayout className="bg-[#F8F8F8] text-gray-900" footerClassName="mt-0">
        <div className="bg-[#F8F8F8] min-h-[calc(100vh-5rem)] flex items-center justify-center px-4 py-16">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center space-y-5">
            <div className="w-16 h-16 rounded-full bg-blue-50 border border-[#005198]/20 text-[#005198] flex items-center justify-center mx-auto">
              <Ticket className="w-8 h-8" />
            </div>
            <h1 className="font-headline text-2xl font-bold text-gray-900">
              Chưa có đơn giữ ghế hợp lệ
            </h1>
            <p className="text-sm text-gray-500">
              Vui lòng chọn phim, suất chiếu và vị trí ghế ngồi rồi bấm &ldquo;Tiếp tục&rdquo; để giữ ghế trước khi thanh toán.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to="/showtimes"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#005198] hover:bg-[#337ABF] text-white text-sm font-semibold shadow-sm transition-colors"
              >
                <Calendar className="w-4 h-4" />
                <span>Xem Lịch Chiếu</span>
              </Link>
              <Link
                to="/"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white border border-[#005198] text-[#005198] hover:bg-blue-50 text-sm font-semibold transition-colors"
              >
                <Home className="w-4 h-4" />
                <span>Về Trang Chủ</span>
              </Link>
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  const canPreviewPromo =
    Boolean(bookingId) && isPendingActive && !isPreviewingPromo && !isProcessing && !isReleasing;
  const canConfirmPayment =
    Boolean(bookingId) &&
    isPendingActive &&
    !shouldReturnToSeats &&
    !isProcessing &&
    !isReleasing &&
    Boolean(customerId);

  return (
    <MainLayout className="bg-[#F8F8F8] text-gray-900" footerClassName="mt-0">
      <div className="bg-[#F8F8F8] min-h-[calc(100vh-5rem)]">
        {successTicket ? (
          /* FALLBACK MÀN HÌNH THANH TOÁN THÀNH CÔNG (Light-mode, không dùng màu đỏ) */
          <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">
            <div className="text-center space-y-2">
              <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <h1 className="font-headline text-2xl sm:text-3xl font-bold text-gray-900">
                Đặt Vé &amp; Thanh Toán Thành Công!
              </h1>
              <p className="text-sm text-gray-600">
                Phương thức:{' '}
                <span className="font-semibold text-gray-900">{successTicket.paymentMethod}</span>.
                Mã đặt vé{' '}
                <span className="font-bold text-[#005198]">#{successTicket.bookingCode}</span>. Vui
                lòng xuất trình mã QR tại rạp để vào xem phim.
              </p>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="p-6 border-b border-gray-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <img
                    src={successTicket.moviePoster || FALLBACK_POSTER}
                    alt={successTicket.movieTitle}
                    className="w-16 aspect-[2/3] object-cover rounded-lg shadow-sm shrink-0"
                  />
                  <div>
                    <h3 className="font-headline text-lg font-bold text-[#005198]">
                      {successTicket.movieTitle}
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">{successTicket.theaterName}</p>
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    ĐÃ THANH TOÁN
                  </span>
                  <div className="font-headline text-xs text-gray-700 font-bold mt-1.5">
                    #{successTicket.bookingCode}
                  </div>
                </div>
              </div>

              <div className="p-6 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs border-b border-gray-100">
                <div>
                  <span className="text-[11px] text-gray-400 uppercase block mb-1">Ngày chiếu</span>
                  <span className="font-semibold text-gray-900">
                    {formatDateDDMMYYYY(successTicket.showDate)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-gray-400 uppercase block mb-1">Suất chiếu</span>
                  <span className="font-semibold text-gray-900">{successTicket.showTime}</span>
                </div>
                <div>
                  <span className="text-[11px] text-gray-400 uppercase block mb-1">Phòng rạp</span>
                  <span className="font-semibold text-gray-900">{successTicket.roomName}</span>
                </div>
                <div>
                  <span className="text-[11px] text-gray-400 uppercase block mb-1">Ghế ngồi</span>
                  <span className="font-headline font-bold text-[#005198] text-sm">
                    {successTicket.seats.join(', ')}
                  </span>
                </div>
              </div>

              <div className="p-6 bg-gray-50/70 flex flex-col sm:flex-row items-center justify-between gap-6">
                <div className="space-y-1 text-center sm:text-left">
                  <div className="text-sm font-semibold text-gray-900">
                    Vé Điện Tử Mã QR Một Chiều
                  </div>
                  <p className="text-xs text-gray-500 max-w-sm">
                    Mã Token:{' '}
                    <span className="font-mono font-semibold text-[#005198]">
                      {successTicket.qrToken}
                    </span>
                    . Quét trực tiếp tại cổng rạp. Hỗ trợ hoàn hủy vé trong vòng 30 phút sau khi
                    thanh toán.
                  </p>
                </div>

                <div className="p-3 bg-white border border-gray-200 rounded-xl shadow-sm shrink-0 flex flex-col items-center">
                  <div className="w-24 h-24 bg-[#005198]/5 rounded-lg flex items-center justify-center text-[#005198]">
                    <QrCode className="w-16 h-16" />
                  </div>
                  <span className="text-[10px] font-mono text-gray-700 font-bold mt-1.5">
                    {successTicket.bookingCode}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-center pt-2">
              <Link
                to="/"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#005198] hover:bg-[#337ABF] text-white text-sm font-semibold shadow-sm transition-colors"
              >
                <Home className="w-4 h-4" />
                <span>Về Trang Chủ</span>
              </Link>
            </div>
          </div>
        ) : (
          /* TRANG THANH TOÁN — BỐ CỤC 2 CỘT LIGHT-MODE */
          <div className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* CỘT TRÁI — 3 KHỐI XẾP DỌC */}
            <div className="lg:col-span-8 space-y-6">
              {/* Cảnh báo lỗi / hết hạn (không dùng màu đỏ) */}
              {effectiveBookingError && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <span>{effectiveBookingError}</span>
                  </div>
                  {shouldReturnToSeats && bookingData.showtimeId && (
                    <button
                      type="button"
                      onClick={() => handleBackToSeats(effectiveBookingError)}
                      className="px-4 py-2 rounded-lg bg-[#005198] hover:bg-[#337ABF] text-white text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                    >
                      Quay lại chọn ghế
                    </button>
                  )}
                </div>
              )}

              {/* KHỐI 1 — THÔNG TIN THANH TOÁN */}
              <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 md:p-7">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-full border border-slate-500 flex items-center justify-center text-slate-600 shrink-0">
                    <User className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl font-bold text-slate-700 tracking-wide uppercase">
                    THÔNG TIN THANH TOÁN
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                  <div>
                    <div className="font-semibold text-slate-700 text-sm mb-1">Họ Tên:</div>
                    <div className="text-slate-600 text-sm break-words">
                      {accountProfile.fullName || 'Đang cập nhật'}
                    </div>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-700 text-sm mb-1">Số điện thoại:</div>
                    <div className="text-slate-600 text-sm break-words">
                      {accountProfile.phone || 'Đang cập nhật'}
                    </div>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-700 text-sm mb-1">Email:</div>
                    <div className="text-slate-600 text-sm break-all">
                      {accountProfile.email || 'Đang cập nhật'}
                    </div>
                  </div>
                </div>
              </section>

              {/* KHỐI 2 — PHƯƠNG THỨC THANH TOÁN & MÃ KHUYẾN MÃI */}
              <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 md:p-7">
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-9 h-9 rounded-lg bg-[#005198]/10 text-[#005198] flex items-center justify-center shrink-0">
                    <QrCode className="w-5 h-5" />
                  </div>
                  <h2 className="text-lg font-bold text-slate-700 uppercase">
                    PHƯƠNG THỨC THANH TOÁN
                  </h2>
                </div>

                {/* Duy nhất 1 phương thức mặc định được chọn sẵn */}
                <div
                  role="radio"
                  aria-checked="true"
                  className="rounded-xl p-4 border-2 border-[#005198] bg-blue-50/40 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="bg-[#005198]/10 text-[#005198] p-2.5 rounded-lg shrink-0">
                      <QrCode className="w-5 h-5" />
                    </div>
                    <span className="font-semibold text-slate-800 text-sm sm:text-base">
                      {PAYMENT_METHOD_LABEL}
                    </span>
                  </div>

                  <div className="w-5 h-5 rounded-full border-2 border-[#005198] flex items-center justify-center shrink-0">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#005198]" />
                  </div>
                </div>

                {/* Khu vực Mã khuyến mãi / Voucher */}
                <div className="border-t border-gray-100 pt-5 mt-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="checkout-promo-input"
                      className="text-sm font-semibold text-slate-700 flex items-center gap-1.5"
                    >
                      <Tag className="w-4 h-4 text-[#005198]" />
                      <span>Mã khuyến mãi / Voucher</span>
                    </label>

                    <button
                      type="button"
                      disabled={!canPreviewPromo}
                      onClick={() => setVoucherModalOpen(true)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        canPreviewPromo
                          ? 'bg-blue-50/70 border-[#005198]/30 text-[#005198] hover:bg-[#005198] hover:text-white cursor-pointer'
                          : 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
                      }`}
                    >
                      <Ticket className="w-3.5 h-3.5" />
                      <span>
                        {appliedVouchers.length === 0
                          ? 'Chọn voucher'
                          : canStackMore
                          ? 'Thêm voucher cộng dồn'
                          : 'Xem / Đổi voucher'}
                      </span>
                    </button>
                  </div>

                  {/* Nhập mã thủ công */}
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="checkout-promo-input"
                      type="text"
                      value={promoCode}
                      onChange={(e) => {
                        setPromoCode(e.target.value);
                        if (promoStatus === 'error') {
                          setPromoMessage('');
                          setPromoStatus('');
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && canPreviewPromo) {
                          e.preventDefault();
                          handlePreviewPromo();
                        }
                      }}
                      disabled={!isPendingActive || !bookingId}
                      placeholder={
                        canStackMore
                          ? 'Nhập thêm mã khuyến mãi cộng dồn...'
                          : 'Nhập mã khuyến mãi hoặc chọn từ danh sách...'
                      }
                      className="flex-1 bg-white border border-gray-300 rounded-lg px-3.5 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#005198] focus:ring-1 focus:ring-[#005198] disabled:bg-gray-100 disabled:text-gray-400 transition-colors"
                    />
                    <button
                      type="button"
                      disabled={!canPreviewPromo}
                      onClick={() => handlePreviewPromo()}
                      className={`font-semibold px-5 py-2.5 rounded-lg text-sm transition-colors shrink-0 ${
                        canPreviewPromo
                          ? 'bg-[#005198] hover:bg-[#337ABF] text-white cursor-pointer'
                          : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                      }`}
                    >
                      {isPreviewingPromo ? 'Đang kiểm tra...' : 'Áp dụng'}
                    </button>
                    {appliedVouchers.length > 0 && (
                      <button
                        type="button"
                        disabled={!isPendingActive || isProcessing || isPreviewingPromo}
                        onClick={handleRemoveAllVouchers}
                        className="px-4 py-2.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {appliedVouchers.length > 1 ? 'Bỏ tất cả' : 'Bỏ mã'}
                      </button>
                    )}
                  </div>

                  {/* Danh sách voucher đang áp dụng (hỗ trợ 1 hoặc nhiều mã cộng dồn) */}
                  {appliedVouchers.length > 0 && (
                    <div className="space-y-2">
                      {appliedVouchers.map((v) => (
                        <div
                          key={v.code}
                          className="rounded-xl bg-emerald-50/75 border border-emerald-200 p-3 flex items-start justify-between gap-2.5"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-xs font-extrabold text-emerald-800 bg-white border border-emerald-200 px-2 py-0.5 rounded">
                                  {v.code}
                                </span>
                                {v.isStackable && (
                                  <span className="text-[10px] font-semibold text-[#005198] bg-blue-50 border border-[#005198]/25 px-1.5 py-0.5 rounded">
                                    Cộng dồn
                                  </span>
                                )}
                                {v.promotionName && (
                                  <span className="text-xs font-semibold text-emerald-900 truncate">
                                    {v.promotionName}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-emerald-700">
                                Giảm <strong>{Number(v.discountAmount || 0).toLocaleString('vi-VN')} VNĐ</strong> — sẽ được áp dụng chính thức khi thanh toán.
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!isPendingActive || isProcessing || isPreviewingPromo}
                            onClick={() => handleRemoveSingleVoucher(v.code)}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-gray-100 border border-emerald-200 text-slate-600 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            Bỏ
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Thông báo lỗi chi tiết từ Backend */}
                  {promoMessage && promoStatus === 'error' && (
                    <p
                      role="alert"
                      className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2"
                    >
                      {promoMessage}
                    </p>
                  )}
                </div>
              </section>

              {/* KHỐI 3 — THỜI GIAN CÒN LẠI GIỮ GHẾ */}
              <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div
                    className={`p-2 rounded-lg shrink-0 ${
                      isTimeExpired || isTimeWarning
                        ? 'bg-amber-50 text-amber-600'
                        : 'bg-blue-50 text-[#005198]'
                    }`}
                  >
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-slate-700 text-sm sm:text-base">
                      Thời gian còn lại giữ ghế
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isTimeExpired
                        ? 'Đã hết thời gian giữ ghế. Vui lòng quay lại chọn ghế mới.'
                        : 'Vui lòng hoàn tất thanh toán trước khi hết giờ'}
                    </p>
                  </div>
                </div>

                <div
                  className={`font-bold text-xl px-4 py-2 rounded-xl tabular-nums shrink-0 self-start sm:self-center border ${
                    isTimeExpired || isTimeWarning
                      ? 'bg-amber-50 border-amber-300 text-amber-700'
                      : 'bg-blue-50 border-[#337ABF]/30 text-[#005198]'
                  }`}
                >
                  {minutesRemaining} : {secondsRemaining}
                </div>
              </section>
            </div>

            {/* CỘT PHẢI — CARD THÔNG TIN VÉ & CỤM NÚT HÀNH ĐỘNG */}
            <aside className="lg:col-span-4 lg:sticky lg:top-24">
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                {/* 1. Poster + Tên phim */}
                <div className="flex gap-4 items-start mb-6">
                  <div className="relative w-28 sm:w-32 aspect-[2/3] rounded-lg overflow-hidden shrink-0 shadow-sm bg-gray-100">
                    <img
                      src={posterSrc}
                      alt={bookingData.movieTitle || 'Poster phim'}
                      onError={() => setFailedPosterUrl(currentPosterUrl)}
                      className="w-full h-full object-cover"
                    />
                    {bookingData.ageRating && (
                      <span
                        className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[11px] font-bold tracking-wide shadow-sm ${getAgeRatingBadgeClass(
                          bookingData.ageRating
                        )}`}
                      >
                        {bookingData.ageRating}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 pt-0.5">
                    <h2 className="text-lg font-bold leading-snug text-[#005198] break-words">
                      {bookingData.movieTitle}
                    </h2>
                  </div>
                </div>

                {/* 2. Thông tin phim */}
                <div className="space-y-3 text-sm">
                  <div className="flex items-start justify-between gap-4">
                    <span className="flex items-center gap-2 text-gray-500 shrink-0">
                      <Tag className="w-4 h-4 text-gray-400 shrink-0" />
                      <span>Thể loại</span>
                    </span>
                    <span className="font-medium text-gray-800 text-right">
                      {genresText}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <span className="flex items-center gap-2 text-gray-500 shrink-0">
                      <Clock className="w-4 h-4 text-gray-400 shrink-0" />
                      <span>Thời lượng</span>
                    </span>
                    <span className="font-medium text-gray-800 text-right">
                      {durationText}
                    </span>
                  </div>
                </div>

                {/* 3. Đường ngăn cách nét đứt */}
                <hr className="border-t border-dashed border-gray-300 my-5" />

                {/* 4. Thông tin suất chiếu & ghế */}
                <div className="space-y-3 text-sm">
                  <div className="flex items-start justify-between gap-4">
                    <span className="flex items-center gap-2 text-gray-500 shrink-0">
                      <Building2 className="w-4 h-4 text-gray-400 shrink-0" />
                      <span>Rạp chiếu</span>
                    </span>
                    <span className="font-medium text-gray-800 text-right">
                      {bookingData.theaterName}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <span className="flex items-center gap-2 text-gray-500 shrink-0">
                      <Calendar className="w-4 h-4 text-gray-400 shrink-0" />
                      <span>Ngày chiếu</span>
                    </span>
                    <span className="font-medium text-gray-800 text-right">
                      {bookingData.date || 'Đang cập nhật'}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <span className="flex items-center gap-2 text-gray-500 shrink-0">
                      <Clock className="w-4 h-4 text-gray-400 shrink-0" />
                      <span>Giờ chiếu</span>
                    </span>
                    <span className="font-medium text-gray-800 text-right">
                      {bookingData.time || '--:--'}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <span className="flex items-center gap-2 text-gray-500 shrink-0">
                      <Armchair className="w-4 h-4 text-gray-400 shrink-0" />
                      <span>Ghế ngồi</span>
                    </span>
                    <span className="font-bold text-gray-900 text-right">
                      {bookingData.selectedSeats.length > 0
                        ? bookingData.selectedSeats.join(', ')
                        : 'Chưa chọn'}
                    </span>
                  </div>
                </div>

                {/* 5. Phần tính tiền */}
                <div className="border-t border-gray-100 pt-4 mt-4 space-y-2">
                  {discountAmount > 0 && (
                    <>
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-gray-500">Tạm tính</span>
                        <span className="font-medium text-gray-700 whitespace-nowrap">
                          {subTotal.toLocaleString('vi-VN')} đ
                        </span>
                      </div>
                      {appliedVouchers.length > 1 ? (
                        appliedVouchers.map((v) => (
                          <div key={v.code} className="flex items-center justify-between gap-3 text-sm">
                            <span className="text-emerald-700">Giảm giá ({v.code})</span>
                            <span className="font-semibold text-emerald-700 whitespace-nowrap">
                              -{Number(v.discountAmount || 0).toLocaleString('vi-VN')} đ
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="text-emerald-700">
                            Giảm giá{appliedPromoCodes[0] ? ` (${appliedPromoCodes[0]})` : ''}
                          </span>
                          <span className="font-semibold text-emerald-700 whitespace-nowrap">
                            -{discountAmount.toLocaleString('vi-VN')} đ
                          </span>
                        </div>
                      )}
                    </>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-sm font-semibold text-gray-700">Tổng tiền</span>
                    <span className="text-xl font-bold text-[#005198] whitespace-nowrap">
                      {finalTotal.toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                </div>

                {/* 6. Cụm 2 nút hành động nằm ngang */}
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={isProcessing || isReleasing}
                    onClick={() => handleBackToSeats()}
                    className="bg-white border border-[#005198] text-[#005198] hover:bg-blue-50 disabled:opacity-50 disabled:cursor-not-allowed font-bold uppercase text-sm py-2.5 px-4 rounded-lg transition cursor-pointer"
                  >
                    {isReleasing ? 'ĐANG NHẢ...' : 'QUAY LẠI'}
                  </button>

                  <button
                    type="button"
                    disabled={!canConfirmPayment}
                    onClick={handleConfirmPayment}
                    className={`font-bold uppercase text-sm py-2.5 px-4 rounded-lg transition inline-flex items-center justify-center gap-2 ${
                      canConfirmPayment
                        ? 'bg-[#005198] hover:bg-[#337ABF] text-white shadow-sm cursor-pointer'
                        : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                    }`}
                  >
                    {isProcessing ? (
                      <>
                        <span
                          className="w-4 h-4 border-2 border-white/80 border-t-transparent rounded-full animate-spin"
                          aria-hidden="true"
                        />
                        <span>ĐANG XỬ LÝ...</span>
                      </>
                    ) : (
                      'TIẾP TỤC'
                    )}
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>

      <VoucherPickerModal
        open={voucherModalOpen && isPendingActive}
        onClose={() => setVoucherModalOpen(false)}
        customerId={customerId}
        bookingId={bookingId}
        appliedPromos={appliedPromoCodes}
        isApplying={isPreviewingPromo}
        onSelectVoucher={(code) => handlePreviewPromo(code)}
        onRemoveVoucher={(code) => handleRemoveSingleVoucher(code)}
      />
    </MainLayout>
  );
};

export default Checkout;
