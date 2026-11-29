import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { MainLayout } from '../../layouts/MainLayout';
import { Button } from '../../components/Button';
import bookingApi from '../../api/bookingApi';
import {
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  formatShowtimeTime,
} from '../../utils/dateFormatter';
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

  const bookingData = useMemo(() => {
    const seatsList = Array.isArray(rawState?.selectedSeats) ? rawState.selectedSeats : [];
    const seatIdsList = Array.isArray(rawState?.seatIds) ? rawState.seatIds : [];
    return {
      showtimeId: rawState?.showtimeId ? Number(rawState.showtimeId) : null,
      movieId: rawState?.movieId || null,
      movieTitle: rawState?.movieTitle || 'Phim đã chọn',
      moviePoster:
        rawState?.moviePoster ||
        'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=800&auto=format&fit=crop&q=80',
      theaterName:
        rawState?.theaterShortName || rawState?.theaterName || 'Hệ thống rạp Vibe Cinema',
      theaterAddress: rawState?.theaterAddress || '',
      room: rawState?.room ? rawState.room.replace(/\s*\(.*?\)\s*/g, '') : 'Phòng chiếu',
      format: rawState?.format || '2D Kỹ thuật số',
      date: rawState?.date ? formatDateDDMMYYYY(rawState.date) : '',
      time: rawState?.time ? formatShowtimeTime(rawState.time) : '',
      selectedSeats: seatsList,
      seatIds: seatIdsList,
      pricePerSeat: Number(rawState?.price) || 0,
    };
  }, [rawState]);

  const currentUser = useMemo(() => readStoredUser(), []);
  const customerId = currentUser?.customerId ?? null;
  const initialAlreadyReleased = Boolean(bookingId && isBookingMarkedReleased(bookingId));

  // Bước 3: chọn phương thức thanh toán (chỉ lưu state Frontend, chưa ghi DB)
  const [paymentMethod, setPaymentMethod] = useState('vnpay');

  // Bước 3: xem thử mã giảm giá (gọi /promotion/preview, chưa ghi DB)
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [promoMessage, setPromoMessage] = useState('');
  const [promoStatus, setPromoStatus] = useState(''); // 'success' | 'error' | ''
  const [isPreviewingPromo, setIsPreviewingPromo] = useState(false);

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
      ? 'Đơn giữ ghế này đã kết thúc và ghế đã được nhả. Vui lòng quay lại bước 2 để chọn lại ghế.'
      : ''
  );

  const finalizedRef = useRef(initialAlreadyReleased);
  const isProcessingRef = useRef(false);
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
    (!currentUser || !customerId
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
        'Đơn giữ ghế này đã kết thúc và ghế đã được nhả. Vui lòng quay lại bước 2 để chọn lại ghế.'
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
          'Thời gian giữ ghế (10 phút) đã kết thúc. Ghế đã được nhả, vui lòng quay lại bước 2 chọn lại ghế.'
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
          'Đơn giữ ghế này đã bị hủy và ghế đã được nhả. Vui lòng quay lại bước 2 để chọn lại ghế.'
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
            'Thời gian giữ ghế (10 phút) đã kết thúc. Ghế đã được nhả, vui lòng quay lại bước 2 chọn lại ghế.'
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
          'Không tìm thấy đơn giữ ghế hợp lệ cho tài khoản hiện tại. Vui lòng quay lại bước 2 để chọn lại ghế.'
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
          finalizedRef.current = true;
          clearActiveCheckout(bookingId);
          setBookingStatus('Expired');
          setShouldReturnToSeats(true);
          setBookingError(
            'Thời gian giữ ghế (10 phút) đã kết thúc. Ghế đã được nhả, vui lòng quay lại bước 2 chọn lại ghế.'
          );
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [hasValidBooking, bookingStatus, successTicket, deadlineAt, bookingId]);

  // Tự động nhả ghế khi rời bước 3 bằng:
  // 1) Nút Back/Forward trên trình duyệt (popstate)
  // 2) Bất kỳ liên kết SPA nào rời khỏi /checkout (Header, Footer, Breadcrumb...)
  // 3) Đóng tab / tải lại trang / nhập URL ngoài (pagehide với fetch keepalive)
  // Lưu ý: Không nhả khi React StrictMode remount ở dev (pathname vẫn là /checkout),
  // không nhả khi đang gửi thanh toán (/pay), đã thanh toán xong, hoặc chuyển sang /login do 401.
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

  // Luồng D: Quay lại bước 2 -> Gọi POST /release để NHẢ GHẾ NGAY, giữ highlight ghế đã chọn ở bước 2
  const handleBackToSeats = useCallback(
    async (customNotice = '') => {
      if (isReleasing || isProcessingRef.current) return;

      const seatReturnState = {
        showtimeId: bookingData.showtimeId,
        movieId: bookingData.movieId,
        movieTitle: bookingData.movieTitle,
        moviePoster: bookingData.moviePoster,
        theaterName: bookingData.theaterName,
        theaterAddress: bookingData.theaterAddress,
        room: bookingData.room,
        format: bookingData.format,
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

  // Luồng C: Xem thử mã giảm giá (POST /promotion/preview — KHÔNG ghi DB)
  const handlePreviewPromo = async () => {
    const trimmedCode = promoCode.trim();
    if (!trimmedCode) {
      setPromoStatus('error');
      setPromoMessage('Vui lòng nhập mã khuyến mãi.');
      return;
    }

    if (!customerId || !bookingId || bookingStatus !== 'Pending' || remainingSeconds === 0) {
      setPromoStatus('error');
      setPromoMessage('Đơn giữ ghế không còn hiệu lực. Vui lòng quay lại chọn ghế.');
      return;
    }

    setIsPreviewingPromo(true);
    setPromoMessage('');
    try {
      const res = await bookingApi.previewPromotion(customerId, bookingId, trimmedCode);
      const data = res?.data;
      if (data) {
        const previewedCode = data.code || trimmedCode.toUpperCase();
        const serverSubTotal = typeof data.subTotal === 'number' ? data.subTotal : subTotal;
        const disc = typeof data.discountAmount === 'number' ? data.discountAmount : 0;
        const nextTotal =
          typeof data.totalAmount === 'number'
            ? data.totalAmount
            : Math.max(0, serverSubTotal - disc);

        setAppliedPromo(previewedCode);
        setSubTotal(serverSubTotal);
        setDiscountAmount(disc);
        setFinalTotal(nextTotal);
        setPromoStatus('success');
        setPromoMessage(
          `Mã ${previewedCode} hợp lệ: Giảm ${disc.toLocaleString('vi-VN')}đ (sẽ được áp dụng khi thanh toán).`
        );
      } else {
        setPromoStatus('error');
        setPromoMessage(res?.message || `Mã "${trimmedCode}" không hợp lệ hoặc đã hết hạn.`);
      }
    } catch (err) {
      console.error('Lỗi xem thử mã khuyến mãi:', err);
      const errData = err?.data;
      if (errData?.shouldReturnToSeats) {
        finalizedRef.current = true;
        clearActiveCheckout(bookingId);
        setBookingStatus(errData.status || 'Cancelled');
        setRemainingSeconds(0);
        setShouldReturnToSeats(true);
        setBookingError(err?.message || 'Đơn giữ ghế không còn hiệu lực. Vui lòng quay lại bước 2 chọn lại ghế.');
      }
      setPromoStatus('error');
      setPromoMessage(err?.message || `Mã "${trimmedCode}" không hợp lệ hoặc đã hết hạn.`);
    } finally {
      setIsPreviewingPromo(false);
    }
  };

  const handleRemovePreviewPromo = () => {
    setPromoCode('');
    setAppliedPromo(null);
    setDiscountAmount(0);
    setFinalTotal(subTotal);
    setPromoMessage('');
    setPromoStatus('');
  };

  // Luồng E: Bấm "Xác Nhận & Thanh Toán" (POST /pay — lúc này mới tạo Payment, Booking_Promotion, QR, Invoice)
  const handleConfirmPayment = async () => {
    if (!currentUser || !customerId) {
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
      setBookingError('Đơn giữ ghế không còn hiệu lực. Vui lòng quay lại bước 2 chọn lại ghế.');
      setShouldReturnToSeats(true);
      return;
    }

    if (remainingSeconds === 0) {
      finalizedRef.current = true;
      clearActiveCheckout(bookingId);
      setBookingStatus('Expired');
      setShouldReturnToSeats(true);
      setBookingError('Thời gian giữ ghế đã hết hạn. Vui lòng quay lại bước 2 chọn lại ghế.');
      return;
    }

    isProcessingRef.current = true;
    setIsProcessing(true);
    setBookingError('');

    const paymentMethodName =
      paymentMethod === 'vnpay' ? 'VNPAY-QR' : 'Ví Điện Tử MoMo / ShopeePay';

    try {
      const res = await bookingApi.payBooking(customerId, bookingId, {
        paymentMethod: paymentMethodName,
        promoCode: appliedPromo || null,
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
        format: bookingData.format,
        showDate: bookingData.date,
        showTime: bookingData.time,
        seats: bookingData.selectedSeats,
        totalPrice: paidAmount,
        paymentMethod: payload?.paymentMethod || paymentMethodName,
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

  const minutesRemaining = Math.floor(remainingSeconds / 60);
  const secondsRemaining = String(remainingSeconds % 60).padStart(2, '0');
  const displayUnitPrice =
    selectedCount > 0 ? Math.round(subTotal / selectedCount) : bookingData.pricePerSeat;

  // Chặn truy cập trực tiếp /checkout khi chưa giữ ghế ở bước 2
  if (!hasValidBooking && !successTicket) {
    return (
      <MainLayout>
        <div className="w-full max-w-xl mx-auto px-4 py-20 text-center space-y-5">
          <div className="size-16 rounded-full bg-surface-low border border-white/10 text-amber-400 flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-[36px]">confirmation_number</span>
          </div>
          <h1 className="font-headline text-2xl font-bold text-white">
            Chưa có đơn giữ ghế hợp lệ
          </h1>
          <p className="text-sm text-zinc-400">
            Vui lòng chọn phim, suất chiếu và vị trí ghế ngồi ở bước 2 rồi bấm &ldquo;Tiếp tục&rdquo; để giữ ghế.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link to="/showtimes">
              <Button variant="primary" size="md" icon="schedule">
                Xem Lịch Chiếu
              </Button>
            </Link>
            <Link to="/">
              <Button variant="secondary" size="md" icon="home">
                Về Trang Chủ
              </Button>
            </Link>
          </div>
        </div>
      </MainLayout>
    );
  }

  const canPreviewPromo = isPendingActive && !isPreviewingPromo && !isProcessing && !isReleasing;
  const canConfirmPayment =
    isPendingActive && !shouldReturnToSeats && !isProcessing && !isReleasing && Boolean(customerId);

  return (
    <MainLayout>
      <div className="w-full px-4 sm:px-6 lg:px-8 py-6 max-w-6xl mx-auto">
        {/* Countdown Timer Banner */}
        {!successTicket && (
          <div className="mb-6 p-4 rounded-2xl bg-surface-low border border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-amber-400 text-2xl">timer</span>
              <div>
                <span className="text-sm font-semibold text-white">Thời gian giữ ghế:</span>
                
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`font-mono text-xl sm:text-2xl font-black px-4 py-1.5 rounded-xl border ${
                  remainingSeconds < 120
                    ? 'bg-red-500/20 text-red-400 border-red-500/40 animate-pulse'
                    : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                }`}
              >
                {minutesRemaining}:{secondsRemaining}
              </span>
            </div>
          </div>
        )}

        {/* Error Alert */}
        {effectiveBookingError && (
          <div className="mb-6 p-4 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-300 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-red-400 shrink-0">error</span>
              <span>{effectiveBookingError}</span>
            </div>
            {shouldReturnToSeats && bookingData.showtimeId && (
              <button
                type="button"
                onClick={() => handleBackToSeats(effectiveBookingError)}
                className="px-4 py-2 rounded-xl bg-red-500/25 hover:bg-red-500/35 text-red-100 text-xs font-semibold transition-colors shrink-0 cursor-pointer"
              >
                Quay lại bước 2 chọn ghế
              </button>
            )}
          </div>
        )}

        {successTicket ? (
          /* STEP 4: SUCCESS VIEW */
          <div className="py-8 space-y-6 max-w-2xl mx-auto">
            <div className="text-center space-y-2">
              <div className="size-16 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto text-3xl">
                <span className="material-symbols-outlined text-[36px]">check_circle</span>
              </div>
              <h1 className="font-headline text-2xl sm:text-3xl font-bold text-white">
                Đặt Vé &amp; Thanh Toán Thành Công!
              </h1>
              <p className="text-xs text-zinc-400">
                Phương thức:{' '}
                <span className="text-white font-medium">{successTicket.paymentMethod}</span>. Mã
                đặt vé là{' '}
                <span className="text-amber-400 font-bold">#{successTicket.bookingCode}</span>. Vui
                lòng xuất trình mã QR tại rạp để vào xem phim.
              </p>
            </div>

            {/* Ticket Card */}
            <div className="rounded-3xl bg-[#11141e] border border-white/10 overflow-hidden shadow-2xl">
              <div className="p-6 bg-gradient-to-r from-[#171b26] to-[#1e2330] border-b border-white/5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <img
                    src={successTicket.moviePoster}
                    alt={successTicket.movieTitle}
                    className="w-16 aspect-[2/3] object-cover rounded-xl shadow-md shrink-0"
                  />
                  <div>
                    <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">
                      {successTicket.format}
                    </span>
                    <h3 className="font-headline text-lg font-bold text-white">
                      {successTicket.movieTitle}
                    </h3>
                    <p className="text-xs text-zinc-400">{successTicket.theaterName}</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className="px-3 py-1 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-400 border border-emerald-900/40">
                    ĐÃ THANH TOÁN
                  </span>
                  <div className="font-headline text-xs text-white font-bold mt-1">
                    #{successTicket.bookingCode}
                  </div>
                </div>
              </div>

              <div className="p-6 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs border-b border-white/5">
                <div>
                  <span className="text-[10px] text-zinc-400 uppercase block">Ngày chiếu</span>
                  <span className="font-semibold text-white">
                    {formatDateDDMMYYYY(successTicket.showDate)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 uppercase block">Suất chiếu</span>
                  <span className="font-semibold text-white">{successTicket.showTime}</span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 uppercase block">Phòng rạp</span>
                  <span className="font-semibold text-amber-400">{successTicket.roomName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 uppercase block">Ghế ngồi</span>
                  <span className="font-headline font-bold text-[#e50914] text-base">
                    {successTicket.seats.join(', ')}
                  </span>
                </div>
              </div>

              {/* QR Code Ticket */}
              <div className="p-6 flex flex-col sm:flex-row items-center justify-between gap-6 bg-[#0a0d14]">
                <div className="space-y-1 text-center sm:text-left">
                  <div className="text-xs font-semibold text-white">
                    Vé Điện Tử Mã QR Một Chiều
                  </div>
                  <p className="text-[11px] text-zinc-400 max-w-sm">
                    Mã Token:{' '}
                    <span className="font-mono text-amber-400">{successTicket.qrToken}</span>. Quét
                    trực tiếp tại cổng rạp. Hỗ trợ hoàn hủy vé trong vòng 30 phút sau khi thanh
                    toán.
                  </p>
                </div>

                <div className="p-3 bg-white rounded-2xl shadow-xl shrink-0 flex flex-col items-center">
                  <div className="size-28 bg-black flex items-center justify-center p-2 rounded-lg">
                    <span className="material-symbols-outlined text-white text-[72px]">
                      qr_code_2
                    </span>
                  </div>
                  <span className="text-[9px] font-mono text-black font-bold mt-1">
                    {successTicket.bookingCode}
                  </span>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
              <Link to="/">
                <Button variant="secondary" size="lg" icon="home">
                  Về Trang Chủ
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          /* STEP 3: CHECKOUT VIEW */
          <div className="space-y-8">
            {/* Top Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4">
              {/* Left: Movie Header Info */}
              <div className="flex items-center gap-3 sm:gap-4">
                <div className="w-10 h-10 rounded-xl bg-red-600/10 border border-red-600/20 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[#e50914] text-2xl">
                    confirmation_number
                  </span>
                </div>
                <div>
                  <h1 className="font-headline text-lg sm:text-xl font-bold text-white tracking-wide">
                    {bookingData.movieTitle}
                  </h1>
                </div>
              </div>

              {/* Right: Step Indicator & Close Button */}
              <div className="flex items-center gap-3 sm:gap-5 self-end md:self-center">
                <div className="flex items-center text-xs sm:text-sm font-medium text-zinc-400">
                  <Link
                    to={bookingData.movieId ? `/movies/${bookingData.movieId}` : '/showtimes'}
                    onClick={() => {
                      if (
                        bookingId &&
                        customerId &&
                        !finalizedRef.current &&
                        !isProcessingRef.current &&
                        bookingStatus === 'Pending'
                      ) {
                        finalizedRef.current = true;
                        releaseCheckoutHold({
                          customerId,
                          bookingId,
                          showtimeId: bookingData.showtimeId,
                          seatIds: bookingData.seatIds,
                          keepalive: true,
                          preserveSeats: true,
                        });
                      }
                    }}
                    className="hover:text-white transition-colors"
                  >
                    1. Suất chiếu
                  </Link>
                  <span className="mx-2 text-zinc-600">/</span>
                  <button
                    type="button"
                    disabled={isReleasing || isProcessing}
                    onClick={() => handleBackToSeats()}
                    className="hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isReleasing ? 'Đang nhả ghế...' : '2. Chọn ghế'}
                  </button>
                  <span className="mx-2 text-zinc-600">/</span>
                  <span className="bg-[#e50914] text-white font-bold px-3.5 py-1 rounded-full text-xs sm:text-sm inline-flex items-center shadow-md">
                    3. Thanh toán
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isReleasing || isProcessing}
                  onClick={() => handleBackToSeats()}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#1c202c] hover:bg-[#262c3e] text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  title="Quay lại bước 2 và nhả ghế"
                >
                  <span className="material-symbols-outlined text-xl">close</span>
                </button>
              </div>
            </div>

            {/* Main 2-column Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Payment Methods & Promo Preview */}
              <div className="lg:col-span-7 space-y-6">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-white mb-4">
                    Phương Thức Thanh Toán
                  </h2>

                  <div className="space-y-3.5">
                    {/* Method 1: VNPAY-QR */}
                    <div
                      onClick={() => setPaymentMethod('vnpay')}
                      className={`p-4 sm:p-5 rounded-2xl flex items-center justify-between cursor-pointer transition-all border ${
                        paymentMethod === 'vnpay'
                          ? 'border-red-600 bg-[#161217]'
                          : 'border-zinc-800/90 hover:border-zinc-700 bg-[#121620]'
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-[#0c1824] border border-cyan-500/40 flex items-center justify-center shrink-0 text-cyan-400 shadow-inner">
                          <span className="material-symbols-outlined text-[24px]">
                            account_balance_wallet
                          </span>
                        </div>
                        <div>
                          <div className="font-bold text-white text-base">VNPAY-QR</div>
                          <div className="text-xs text-zinc-400 mt-0.5">
                            Quét mã QR từ ứng dụng ngân hàng
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 pl-3">
                        {paymentMethod === 'vnpay' ? (
                          <div className="w-5 h-5 rounded-full border-2 border-red-600 flex items-center justify-center">
                            <div className="w-2.5 h-2.5 rounded-full bg-red-600" />
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border-2 border-red-950/70" />
                        )}
                      </div>
                    </div>

                    {/* Method 2: Ví Điện Tử MoMo / ShopeePay */}
                    <div
                      onClick={() => setPaymentMethod('momo')}
                      className={`p-4 sm:p-5 rounded-2xl flex items-center justify-between cursor-pointer transition-all border ${
                        paymentMethod === 'momo'
                          ? 'border-red-600 bg-[#161217]'
                          : 'border-zinc-800/90 hover:border-zinc-700 bg-[#121620]'
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-[#1e1912] border border-amber-500/40 flex items-center justify-center shrink-0 text-amber-400 shadow-inner">
                          <span className="material-symbols-outlined text-[24px]">payments</span>
                        </div>
                        <div>
                          <div className="font-bold text-white text-base">
                            Ví Điện Tử MoMo / ShopeePay
                          </div>
                          <div className="text-xs text-zinc-400 mt-0.5">
                            Xác nhận tức thì qua ứng dụng ví
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 pl-3">
                        {paymentMethod === 'momo' ? (
                          <div className="w-5 h-5 rounded-full border-2 border-red-600 flex items-center justify-center">
                            <div className="w-2.5 h-2.5 rounded-full bg-red-600" />
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border-2 border-red-950/70" />
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Promo / Voucher Preview Row */}
                <div className="space-y-2 pt-1">
                  <div className="flex gap-3">
                    <input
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
                      disabled={!isPendingActive}
                      placeholder="Nhập mã khuyến mãi..."
                      className="flex-1 bg-[#121620] border border-zinc-800 focus:border-zinc-600 disabled:opacity-50 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none transition-colors"
                    />
                    <button
                      type="button"
                      disabled={!canPreviewPromo}
                      onClick={handlePreviewPromo}
                      className="bg-[#202534] hover:bg-[#2b3246] disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium px-6 py-3 rounded-xl text-sm transition-colors cursor-pointer shrink-0"
                    >
                      {isPreviewingPromo ? 'Đang kiểm tra...' : 'Áp dụng'}
                    </button>
                    {appliedPromo && (
                      <button
                        type="button"
                        onClick={handleRemovePreviewPromo}
                        className="bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 font-medium px-4 py-3 rounded-xl text-xs transition-colors cursor-pointer shrink-0"
                      >
                        Bỏ mã
                      </button>
                    )}
                  </div>
                  {promoMessage && (
                    <div
                      className={`text-xs ${
                        promoStatus === 'success'
                          ? 'text-emerald-400'
                          : promoStatus === 'error'
                          ? 'text-red-400'
                          : 'text-zinc-400'
                      }`}
                    >
                      {promoMessage}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Order Bill Summary */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl bg-[#11141e] border border-zinc-800/80 p-6 sm:p-7 shadow-2xl flex flex-col justify-between">
                  <div>
                    <h2 className="font-headline text-lg sm:text-xl font-bold text-white mb-6">
                      Tóm Tắt Đơn Vé
                    </h2>

                    <div className="space-y-4 text-sm">
                      <div className="flex justify-between items-start gap-4">
                        <span className="text-zinc-400 shrink-0">Phim:</span>
                        <span className="font-bold text-white text-right">
                          {bookingData.movieTitle}
                        </span>
                      </div>

                      <div className="flex justify-between items-center gap-4">
                        <span className="text-zinc-400">Rạp:</span>
                        <span className="font-medium text-white text-right">
                          {bookingData.theaterName}
                        </span>
                      </div>

                      <div className="flex justify-between items-center gap-4">
                        <span className="text-zinc-400">Suất chiếu:</span>
                        <span className="font-bold text-amber-400 text-right">
                          {bookingData.time}
                          {bookingData.date ? ` • ${bookingData.date}` : ''}
                        </span>
                      </div>

                      <div className="flex justify-between items-center gap-4">
                        <span className="text-zinc-400">Phòng chiếu:</span>
                        <span className="font-medium text-white text-right">
                          {bookingData.room}
                        </span>
                      </div>

                      <div className="flex justify-between items-center gap-4">
                        <span className="text-zinc-400">Ghế đã chọn:</span>
                        <span className="font-bold text-white text-right">
                          {bookingData.selectedSeats.join(', ')} ({selectedCount} ghế)
                        </span>
                      </div>

                      <div className="flex justify-between items-center gap-4">
                        <span className="text-zinc-400">Đơn giá:</span>
                        <span className="font-medium text-white text-right">
                          {displayUnitPrice.toLocaleString('vi-VN')}đ / ghế
                        </span>
                      </div>

                      <div className="flex justify-between items-center gap-4">
                        <span className="text-zinc-400">Tổng tiền vé:</span>
                        <span className="font-bold text-white text-right">
                          {subTotal.toLocaleString('vi-VN')}đ
                        </span>
                      </div>

                      {appliedPromo && (
                        <div className="flex justify-between items-center gap-4">
                          <span className="text-emerald-400">Ưu đãi ({appliedPromo}):</span>
                          <span className="font-bold text-emerald-400 text-right">
                            -{discountAmount.toLocaleString('vi-VN')}đ
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Summary Total & Confirm Action */}
                  <div className="pt-6 mt-6 border-t border-zinc-800/80 space-y-4">
                    <div className="flex justify-between items-baseline">
                      <span className="text-base font-bold text-white">Tổng thanh toán:</span>
                      <span className="font-headline text-2xl sm:text-3xl font-extrabold text-amber-400">
                        {finalTotal.toLocaleString('vi-VN')}đ
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={!canConfirmPayment}
                      onClick={handleConfirmPayment}
                      className="w-full bg-[#e50914] hover:bg-[#f40612] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-4 px-6 rounded-2xl flex items-center justify-center gap-2 text-base transition-all duration-200 shadow-lg shadow-red-900/30 active:scale-[0.99] cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        {isProcessing ? 'hourglass_top' : 'lock'}
                      </span>
                      <span>
                        {isProcessing
                          ? 'Đang Xử Lý Thanh Toán...'
                          : isReleasing
                          ? 'Đang Nhả Ghế...'
                          : bookingStatus === 'Expired' || remainingSeconds === 0
                          ? 'Đã Hết Thời Gian Giữ Ghế'
                          : bookingStatus === 'Cancelled'
                          ? 'Đơn Đã Hủy - Chọn Lại Ghế'
                          : 'Xác Nhận & Thanh Toán'}
                      </span>
                    </button>

                    
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </MainLayout>
  );
};

export default Checkout;
