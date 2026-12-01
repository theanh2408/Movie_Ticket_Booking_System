import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useLocation, useNavigate, Link } from 'react-router-dom';
import {
  Tag,
  Clock,
  Building2,
  Calendar,
  Armchair,
  AlertTriangle,
  Info,
  X,
  WifiOff,
  CalendarX2,
} from 'lucide-react';
import { MainLayout } from '../../layouts/MainLayout';
import { SeatIcon } from '../../components/SeatIcon';
import { useShowtimeSeats } from '../../hooks/useShowtimeSeats';
import { useToast } from '../../context/toastContextValue';
import showtimeApi from '../../api/showtimeApi';
import bookingApi from '../../api/bookingApi';
import { formatDateDDMMYYYY, formatShowtimeTime } from '../../utils/dateFormatter';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import {
  SESSION_EXPIRED_MESSAGE,
  isTokenValid,
  clearAuthStorage,
  savePendingBookingData,
} from '../../utils/auth';
import { saveActiveCheckout, releaseCheckoutHold } from '../../utils/checkoutHold';
import { findOrphanSeats } from '../../utils/findOrphanSeats';

const USER_KEY = import.meta.env?.VITE_AUTH_USER_KEY || 'vibe_cinema_user';
const ORPHAN_RULE_WAIVE_AVAILABLE_AT_MOST = Number(
  import.meta.env?.VITE_ORPHAN_RULE_WAIVE_AVAILABLE_AT_MOST ?? 2
);
const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600';
const SKELETON_ROWS = ['A', 'B', 'C', 'D', 'E'];
const SKELETON_COLS = [1, 2, 3, 4, 5, 6, 7, 8];

const toSeatCell = (seat) => {
  const rawLabel = String(seat?.seatNumber || '').trim();
  const match = rawLabel.match(/^([A-Za-z]+)(.*)$/);
  return {
    seatId: Number(seat.seatId),
    row: seat.row != null ? String(seat.row) : match ? match[1] : rawLabel.charAt(0),
    column: seat.column != null ? seat.column : match ? match[2] : rawLabel.slice(1),
    status: seat.status,
    price: Number(seat.price ?? 0),
  };
};

const formatOrphanAlertMessage = (orphanSeats = []) => {
  const labels = orphanSeats
    .map((item) => item?.label)
    .filter((label) => typeof label === 'string' && label.trim().length > 0);
  return labels.length > 0
    ? `Không được để trống ghế ${labels.join(', ')}.`
    : 'Không được để trống ghế lẻ.';
};

const generateGuid = () => {
  try {
    return crypto.randomUUID();
  } catch {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
};

const readStoredUser = () => {
  try {
    const stored =
      localStorage.getItem(USER_KEY) ||
      localStorage.getItem('vibe_cinema_user') ||
      localStorage.getItem('Vibe Cinema_user');
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
};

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

const SeatMapSkeleton = () => (
  <div
    className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 md:p-8 space-y-8 animate-pulse"
    aria-busy="true"
    aria-label="Đang tải sơ đồ ghế"
  >
    <div className="flex flex-col items-center pt-1 pb-3 space-y-3">
      <div className="w-4/5 max-w-lg h-2.5 rounded-full bg-gray-200" />
      <div className="w-36 h-3 rounded bg-gray-200" />
    </div>

    <div className="overflow-x-auto pb-2 flex justify-center">
      <div className="inline-block space-y-2.5">
        {SKELETON_ROWS.map((row) => (
          <div key={row} className="flex items-center justify-center gap-3">
            <span className="w-5 h-4 rounded bg-gray-200" />
            <div className="flex items-center gap-2 sm:gap-2.5">
              {SKELETON_COLS.map((col) => (
                <span
                  key={`${row}-${col}`}
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-gray-100 border border-gray-200"
                />
              ))}
            </div>
            <span className="w-5 h-4 rounded bg-gray-200" />
          </div>
        ))}
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-5 mt-8 border-t border-gray-100">
      {[1, 2, 3, 4].map((item) => (
        <div key={item} className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-gray-200" />
          <span className="w-20 h-3 rounded bg-gray-200" />
        </div>
      ))}
    </div>
  </div>
);

const TicketInfoSkeleton = () => (
  <div
    className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 animate-pulse space-y-5"
    aria-busy="true"
    aria-label="Đang tải thông tin vé"
  >
    <div className="flex gap-4 items-start">
      <div className="w-28 sm:w-32 aspect-[2/3] rounded-lg bg-gray-200 shrink-0" />
      <div className="flex-1 space-y-2.5 pt-1">
        <div className="h-5 w-4/5 rounded bg-gray-200" />
        <div className="h-5 w-3/5 rounded bg-gray-200" />
      </div>
    </div>
    <div className="space-y-3">
      <div className="h-4 w-full rounded bg-gray-100" />
      <div className="h-4 w-4/5 rounded bg-gray-100" />
    </div>
    <div className="border-t border-dashed border-gray-200 my-4" />
    <div className="space-y-3">
      <div className="h-4 w-full rounded bg-gray-100" />
      <div className="h-4 w-5/6 rounded bg-gray-100" />
      <div className="h-4 w-3/4 rounded bg-gray-100" />
      <div className="h-4 w-2/3 rounded bg-gray-100" />
    </div>
    <div className="pt-2 flex justify-center">
      <div className="h-10 w-36 rounded-lg bg-gray-200" />
    </div>
  </div>
);

export const SeatSelection = () => {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const restoreSeatIds = useMemo(() => {
    if (Array.isArray(location.state?.restoreSeatIds) && location.state.restoreSeatIds.length > 0) {
      return location.state.restoreSeatIds;
    }
    return null;
  }, [location.state?.restoreSeatIds]);

  const handleSeatsTaken = useCallback(
    (takenSeatNumbers) => {
      if (!Array.isArray(takenSeatNumbers) || takenSeatNumbers.length === 0) return;
      const label = takenSeatNumbers.join(', ');
      toast.warning(
        `Ghế ${label} vừa được người khác chọn`,
        'Sơ đồ ghế vừa cập nhật'
      );
    },
    [toast]
  );

  const hasValidToken = isTokenValid();

  // Custom hook kết hợp Short Polling (useSeatPolling) + quản lý chọn ghế & khôi phục khi quay lại từ bước 3
  const {
    seats,
    rows,
    seatsByRow,
    selectedSeats,
    selectedSeatNumbers,
    totalPrice,
    maxSeats,
    showtimeStatus,
    showtimeInfo,
    isShowtimeClosed,
    serverTime,
    warningMessage,
    setWarningMessage,
    toggleSeat,
    removeSeatIds,
    loading,
    error,
    pollWarning,
    changedSeatIds,
    refetch,
  } = useShowtimeSeats(id, restoreSeatIds, {
    enabled: Boolean(id && hasValidToken),
    onSeatsTaken: handleSeatsTaken,
  });

  // Fallback chi tiết suất chiếu trong trường hợp API sơ đồ ghế không trả metadata hoặc gặp lỗi
  const [fallbackDetail, setFallbackDetail] = useState(null);
  const [loadingFallback, setLoadingFallback] = useState(false);
  const [isHoldingSeats, setIsHoldingSeats] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState(location.state?.noticeMessage || '');
  const [failedPosterUrl, setFailedPosterUrl] = useState('');
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Gộp thông tin suất chiếu từ location.state + API sơ đồ ghế (showtimeInfo) + fallback API chi tiết suất chiếu
  const session = useMemo(() => {
    const navState = location.state || null;
    const apiMeta = showtimeInfo || fallbackDetail || null;

    if (!navState && !apiMeta) return null;

    const genresList = normalizeGenres(
      apiMeta?.genres?.length ? apiMeta.genres : navState?.genres
    );

    const rawPoster = apiMeta?.posterUrl || navState?.moviePoster || navState?.posterUrl || '';
    const resolvedPoster = resolveMediaUrl(rawPoster) || FALLBACK_POSTER;
    const rawDuration = apiMeta?.duration ?? apiMeta?.movieDuration ?? navState?.duration ?? null;
    const rawDate = apiMeta?.date || apiMeta?.startTime || navState?.date || '';
    const rawTime = apiMeta?.startHour || apiMeta?.startTime || navState?.time || '';

    return {
      ...(navState || {}),
      showtimeId: Number(apiMeta?.showtimeId || navState?.showtimeId || id),
      movieId: apiMeta?.movieId ?? navState?.movieId ?? null,
      movieTitle: apiMeta?.movieTitle || navState?.movieTitle || 'Phim đã chọn',
      moviePoster: resolvedPoster,
      genres: genresList,
      duration: rawDuration,
      ageRating: apiMeta?.ageRating || navState?.ageRating || '',
      theaterId: apiMeta?.cinemaId ?? navState?.theaterId ?? null,
      theaterName: apiMeta?.cinemaName || navState?.theaterName || 'Cụm rạp Vibe Cinema',
      theaterAddress: navState?.theaterAddress || '',
      room: apiMeta?.roomName || navState?.room || 'Phòng chiếu',
      date: formatDateDDMMYYYY(rawDate, 'Đang cập nhật'),
      time: formatShowtimeTime(rawTime, '--:--'),
      price: apiMeta?.basePrice ?? navState?.price ?? 85000,
    };
  }, [location.state, showtimeInfo, fallbackDetail, id]);

  // Lưu dự phòng thông tin suất chiếu để khôi phục bookingData nếu gặp 401 khi đang chọn ghế
  useEffect(() => {
    if (session && (session.showtimeId || session.movieTitle)) {
      savePendingBookingData(session);
    }
  }, [session]);

  // Kiểm tra đăng nhập bằng JWT hợp lệ (chưa hết hạn)
  useEffect(() => {
    if (!isTokenValid()) {
      clearAuthStorage();
      navigate('/login', {
        state: {
          returnUrl: `${location.pathname}${location.search || ''}`,
          bookingData: session,
          message: SESSION_EXPIRED_MESSAGE,
        },
        replace: true,
      });
    }
  }, [navigate, location.pathname, location.search, session]);

  // Chỉ gọi API fallback getShowtimeDetail nếu lần tải sơ đồ ghế xong mà vẫn chưa có metadata phim
  useEffect(() => {
    if (!id || !hasValidToken || loading || showtimeInfo || fallbackDetail) return;

    let cancelled = false;
    const fetchFallback = async () => {
      setLoadingFallback(true);
      try {
        const res = await showtimeApi.getShowtimeDetail(id);
        if (!cancelled && res?.data) {
          setFallbackDetail(res.data);
        }
      } catch (err) {
        console.error('Lỗi khi tải chi tiết suất chiếu:', err);
      } finally {
        if (!cancelled) {
          setLoadingFallback(false);
        }
      }
    };

    fetchFallback();
    return () => {
      cancelled = true;
    };
  }, [id, hasValidToken, loading, showtimeInfo, fallbackDetail]);

  // Luồng B: Bấm "Tiếp tục" (bước 2 -> 3) mới bắt đầu gọi API giữ ghế 10 phút với Idempotency-Key MỚI
  const handleContinue = async () => {
    if (selectedSeats.length === 0 || isHoldingSeats || isShowtimeClosed) return;

    const currentUser = readStoredUser();
    const customerId = currentUser?.customerId;
    if (!currentUser || !customerId) {
      navigate('/login', {
        state: {
          returnUrl: `${location.pathname}${location.search || ''}`,
          bookingData: session,
          message: 'Vui lòng đăng nhập bằng tài khoản khách hàng để giữ ghế và đặt vé.',
        },
      });
      return;
    }

    const seatIds = selectedSeats.map((s) => Number(s.seatId));

    // Chỉ kiểm tra ghế lẻ tại thời điểm bấm "Tiếp tục" (không chặn click, không tô viền, không khóa nút)
    const seatCells = seats.map(toSeatCell);
    const totalAvailableSeats = seatCells.filter(
      (s) => String(s.status || '').trim().toLowerCase() === 'available' && s.price > 0
    ).length;

    if (totalAvailableSeats > ORPHAN_RULE_WAIVE_AVAILABLE_AT_MOST) {
      const { orphans } = findOrphanSeats(seatCells, seatIds);
      if (orphans.length > 0) {
        const orphanMessage = formatOrphanAlertMessage(orphans);
        setWarningMessage(orphanMessage);
        toast.warning(orphanMessage, 'Quy tắc chọn ghế');
        return;
      }
    }

    setWarningMessage('');
    setNoticeMessage('');
    setIsHoldingSeats(true);

    const idempotencyKey = generateGuid();

    try {
      const res = await bookingApi.createBooking(
        customerId,
        {
          showtimeId: Number(id),
          seatIds,
        },
        idempotencyKey
      );

      const attempt = res?.data ?? res;
      const bookingId = attempt?.bookingId || attempt?.paymentAttemptId;
      if (!bookingId) {
        if (isMountedRef.current) {
          setWarningMessage('Không nhận được mã đơn giữ ghế từ máy chủ. Vui lòng thử lại.');
        }
        return;
      }

      // Trường hợp biên: người dùng đã bấm Back / rời khỏi bước 2 trong lúc API giữ ghế đang chạy -> nhả ghế ngay
      if (!isMountedRef.current) {
        releaseCheckoutHold({
          customerId,
          bookingId,
          showtimeId: Number(id),
          seatIds,
          keepalive: true,
          preserveSeats: true,
        });
        return;
      }

      const checkoutState = {
        ...(session || {}),
        customerId,
        showtimeId: Number(id),
        bookingId,
        expiresAt: attempt.expiresAt,
        serverTime: attempt.serverTime || serverTime || null,
        remainingSeconds:
          typeof attempt.remainingSeconds === 'number' ? attempt.remainingSeconds : 600,
        subTotal: typeof attempt.subTotal === 'number' ? attempt.subTotal : attempt.amount ?? totalPrice,
        amount: typeof attempt.amount === 'number' ? attempt.amount : totalPrice,
        selectedSeats: selectedSeatNumbers,
        selectedSeatObjects: selectedSeats,
        seatIds,
        totalPrice: typeof attempt.amount === 'number' ? attempt.amount : totalPrice,
      };

      saveActiveCheckout(checkoutState);

      navigate('/checkout', { state: checkoutState });
    } catch (err) {
      if (!isMountedRef.current) return;
      console.error('Lỗi khi giữ ghế:', err);

      const errStatus = err?.status ?? err?.response?.status;
      const errCode = err?.errorCode || err?.data?.errorCode || err?.data?.code || err?.code;
      const serverOrphans = Array.isArray(err?.orphanSeats)
        ? err.orphanSeats
        : Array.isArray(err?.data?.orphanSeats)
        ? err.data.orphanSeats
        : [];
      const conflictedSeatIds = err?.data?.conflictedSeatIds;

      // 422 ORPHAN_SEAT (sơ đồ phía client đã cũ): hiện thông báo theo orphanSeats, làm mới sơ đồ, giữ nguyên lựa chọn
      if (errStatus === 422 || errCode === 'ORPHAN_SEAT') {
        const orphanMessage =
          serverOrphans.length > 0
            ? formatOrphanAlertMessage(serverOrphans)
            : err?.message || 'Không được để trống ghế lẻ.';
        const refreshPromise = refetch();
        setWarningMessage(orphanMessage);
        toast.warning(orphanMessage, 'Quy tắc chọn ghế');
        await refreshPromise;
        return;
      }

      // 409 Conflict: bỏ chọn các ghế bị người khác lấy, làm mới sơ đồ, hiện thông báo
      if (Array.isArray(conflictedSeatIds) && conflictedSeatIds.length > 0) {
        removeSeatIds(conflictedSeatIds);
      }

      // Gọi refetch ngay sau thao tác (không chờ chu kỳ polling 5s)
      await refetch();

      setWarningMessage(
        err?.message ||
          'Một hoặc nhiều ghế bạn chọn đã bị người khác giữ hoặc đặt. Vui lòng chọn lại ghế.'
      );
    } finally {
      if (isMountedRef.current) {
        setIsHoldingSeats(false);
      }
    }
  };

  const scheduleBackLink = session?.movieId
    ? `/movie/${session.movieId}/showtime`
    : '/showtimes';

  const isSeatMapLocked = isHoldingSeats || isShowtimeClosed;
  const isContinueDisabled = selectedSeats.length === 0 || isHoldingSeats || isShowtimeClosed;
  const genresText = session?.genres?.length ? session.genres.join(', ') : 'Đang cập nhật';
  const durationText = session?.duration ? `${session.duration} phút` : 'Đang cập nhật';
  const currentPosterUrl = session?.moviePoster || FALLBACK_POSTER;
  const posterSrc =
    failedPosterUrl && failedPosterUrl === currentPosterUrl
      ? FALLBACK_POSTER
      : currentPosterUrl;

  return (
    <MainLayout className="bg-[#F8F8F8] text-gray-900" footerClassName="mt-0">
      <div className="bg-[#F8F8F8] min-h-[calc(100vh-5rem)]">
        <div className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* CỘT TRÁI — KHU VỰC CHỌN GHẾ */}
          <div className="lg:col-span-8 space-y-4">
            {/* Banner khi suất chiếu đã đóng đặt vé (không dùng màu đỏ) */}
            {!loading && isShowtimeClosed && (
              <div className="p-4 rounded-2xl bg-slate-100 border border-slate-300 text-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CalendarX2 className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-headline text-sm font-bold text-slate-900">
                      Suất chiếu đã đóng đặt vé
                    </p>
                    <p className="text-xs text-slate-600">
                      {String(showtimeStatus).toLowerCase() === 'cancelled'
                        ? 'Suất chiếu này đã bị hủy. Vui lòng chọn suất chiếu khác.'
                        : 'Suất chiếu đã ngừng nhận đặt vé hoặc sắp bắt đầu. Vui lòng quay lại lịch chiếu để chọn suất khác.'}
                    </p>
                  </div>
                </div>
                <Link
                  to={scheduleBackLink}
                  className="shrink-0 inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#005198] hover:bg-[#337ABF] text-white text-xs font-semibold transition-colors"
                >
                  Quay lại lịch chiếu
                </Link>
              </div>
            )}

            {/* Thông báo từ bước 3/4 (VD: hết hạn thanh toán hoặc hủy giữ ghế) */}
            {noticeMessage && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{noticeMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNoticeMessage('')}
                  className="text-amber-700 hover:text-amber-900 cursor-pointer p-0.5"
                  aria-label="Đóng thông báo"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Cảnh báo chọn ghế (409 conflict / quá số ghế tối đa / ghế lẻ / ghế đã bị chọn) */}
            {warningMessage && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{warningMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setWarningMessage('')}
                  className="text-amber-700 hover:text-amber-900 cursor-pointer shrink-0"
                  aria-label="Đóng cảnh báo"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Trạng thái lỗi lần tải đầu */}
            {error && seats.length === 0 && !loading && (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center space-y-3">
                <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
                <h2 className="text-base font-bold text-gray-900">Không thể tải sơ đồ ghế</h2>
                <p className="text-xs text-gray-500">{error}</p>
                <button
                  type="button"
                  onClick={() => refetch()}
                  className="px-5 py-2.5 rounded-lg bg-[#005198] hover:bg-[#337ABF] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Tải lại sơ đồ ghế
                </button>
              </div>
            )}

            {/* Loading Skeleton */}
            {loading && <SeatMapSkeleton />}

            {/* Card Màn hình chiếu + Sơ đồ ghế + Chú thích */}
            {!loading && (!error || seats.length > 0) && (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 md:p-8">
                {pollWarning && (
                  <div className="flex justify-center mb-4">
                    <span
                      role="status"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-300 text-amber-800 text-xs"
                    >
                      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{pollWarning}</span>
                    </span>
                  </div>
                )}

                {/* 1. Thanh màn hình chiếu (vòng cung mảnh hướng lên + bóng xanh xám dịu) */}
                <div className="flex flex-col items-center pt-1 pb-7">
                  <div className="w-full max-w-2xl flex flex-col items-center">
                    <svg
                      viewBox="0 0 600 44"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-full h-9 sm:h-11 overflow-visible"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="screenArcStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.25" />
                          <stop offset="25%" stopColor="#64748B" stopOpacity="0.85" />
                          <stop offset="50%" stopColor="#005198" stopOpacity="1" />
                          <stop offset="75%" stopColor="#64748B" stopOpacity="0.85" />
                          <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.25" />
                        </linearGradient>
                        <linearGradient id="screenArcGlow" x1="50%" y1="0%" x2="50%" y2="100%">
                          <stop offset="0%" stopColor="#005198" stopOpacity="0.16" />
                          <stop offset="100%" stopColor="#64748B" stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M 24 30 Q 300 -2 576 30 L 552 44 Q 300 16 48 44 Z"
                        fill="url(#screenArcGlow)"
                      />
                      <path
                        d="M 24 30 Q 300 -2 576 30"
                        stroke="url(#screenArcStroke)"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="mt-1 text-xs sm:text-sm font-semibold tracking-widest text-gray-400 uppercase">
                      MÀN HÌNH CHIẾU
                    </span>
                  </div>
                </div>

                {/* 2. Sơ đồ ghế ngồi */}
                {seats.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <Armchair className="w-10 h-10 text-gray-300 mx-auto" />
                    <p className="text-sm text-gray-500">
                      Chưa có thông tin ghế cho phòng chiếu này.
                    </p>
                  </div>
                ) : (
                  <div
                    className={`overflow-x-auto pb-2 flex justify-center transition-opacity ${
                      isSeatMapLocked ? 'opacity-70' : ''
                    }`}
                  >
                    <div className="inline-block space-y-2.5">
                      {rows.map((row) => {
                        const rowSeats = seatsByRow[row] || [];
                        return (
                          <div
                            key={row}
                            className="flex items-center justify-center gap-3 sm:gap-4"
                          >
                            {/* Tên hàng bên trái */}
                            <span className="w-5 text-center font-headline text-xs sm:text-sm font-semibold text-gray-500 select-none">
                              {row}
                            </span>

                            {/* Các ô ghế trong hàng */}
                            <div className="flex items-center gap-2 sm:gap-2.5">
                              {rowSeats.map((seat) => {
                                const isSelected = selectedSeatNumbers.includes(seat.seatNumber);
                                const rawStatus = (seat.status || 'Available').trim();
                                const statusLower = rawStatus.toLowerCase();

                                let visualStatus = 'Available';
                                if (statusLower === 'booked') {
                                  visualStatus = 'Booked';
                                } else if (statusLower === 'held') {
                                  visualStatus = 'Held';
                                } else if (statusLower === 'disabled') {
                                  visualStatus = 'Disabled';
                                } else if (isSelected) {
                                  visualStatus = 'Selected';
                                } else if (statusLower !== 'available') {
                                  visualStatus = 'Booked';
                                }

                                return (
                                  <SeatIcon
                                    key={seat.seatId}
                                    seatId={seat.seatNumber}
                                    status={visualStatus}
                                    heldByMe={Boolean(seat.heldByMe)}
                                    price={seat.price || session?.price || 85000}
                                    disabled={isSeatMapLocked}
                                    isRecentlyChanged={changedSeatIds.has(Number(seat.seatId))}
                                    onClick={() => toggleSeat(seat)}
                                  />
                                );
                              })}
                            </div>

                            {/* Tên hàng bên phải */}
                            <span className="w-5 text-center font-headline text-xs sm:text-sm font-semibold text-gray-500 select-none">
                              {row}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 3. Chú thích 4 trạng thái ghế (đặt bên dưới sơ đồ ghế) */}
                <div className="border-t border-gray-100 pt-5 mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-gray-600">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-white border border-gray-300 inline-block shrink-0" />
                    <span>Còn trống</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-[#005198] border border-[#005198] inline-block shrink-0" />
                    <span className="font-medium text-gray-800">Ghế đang chọn</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-amber-50 border border-amber-400 inline-block shrink-0" />
                    <span>Đang được giữ</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-gray-100 border border-gray-200 inline-block shrink-0" />
                    <span>Bảo trì / Khóa</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-[#FC2802] border border-[#FC2802] inline-block shrink-0" />
                    <span>Ghế đã đặt</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* CỘT PHẢI — CARD THÔNG TIN VÉ */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24">
            {loading && !session ? (
              <TicketInfoSkeleton />
            ) : (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                {/* 1. Poster + Tên phim */}
                <div className="flex gap-4 items-start mb-6">
                  <div className="relative w-28 sm:w-32 aspect-[2/3] rounded-lg overflow-hidden shrink-0 shadow-sm bg-gray-100">
                    <img
                      src={posterSrc}
                      alt={session?.movieTitle || 'Poster phim'}
                      onError={() => setFailedPosterUrl(currentPosterUrl)}
                      className="w-full h-full object-cover"
                    />
                    {session?.ageRating && (
                      <span
                        className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[11px] font-bold tracking-wide shadow-sm ${getAgeRatingBadgeClass(
                          session.ageRating
                        )}`}
                      >
                        {session.ageRating}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 pt-0.5">
                    <h2 className="text-lg font-bold leading-snug text-[#005198] break-words">
                      {session?.movieTitle ||
                        (loadingFallback ? 'Đang tải phim...' : 'Phim đã chọn')}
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
                      {session?.theaterName || 'Đang cập nhật'}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <span className="flex items-center gap-2 text-gray-500 shrink-0">
                      <Calendar className="w-4 h-4 text-gray-400 shrink-0" />
                      <span>Ngày chiếu</span>
                    </span>
                    <span className="font-medium text-gray-800 text-right">
                      {session?.date || 'Đang cập nhật'}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <span className="flex items-center gap-2 text-gray-500 shrink-0">
                      <Clock className="w-4 h-4 text-gray-400 shrink-0" />
                      <span>Giờ chiếu</span>
                    </span>
                    <span className="font-medium text-gray-800 text-right">
                      {session?.time || '--:--'}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <span className="flex items-center gap-2 text-gray-500 shrink-0">
                      <Armchair className="w-4 h-4 text-gray-400 shrink-0" />
                      <span>Ghế ngồi</span>
                    </span>
                    <span
                      className={`text-right ${
                        selectedSeatNumbers.length > 0
                          ? 'font-bold text-gray-900'
                          : 'font-normal text-gray-400'
                      }`}
                    >
                      {selectedSeatNumbers.length > 0
                        ? selectedSeatNumbers.join(', ')
                        : 'Chưa chọn'}
                    </span>
                  </div>
                </div>

                {/* 5. Tổng tiền (chỉ hiển thị khi đã chọn >= 1 ghế) */}
                {selectedSeats.length > 0 && (
                  <div className="border-t border-gray-100 pt-4 mt-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-gray-700">Tổng tiền</div>
                      <div className="text-xs text-gray-500">
                        {selectedSeats.length}/{maxSeats} ghế
                      </div>
                    </div>
                    <div className="text-xl font-bold text-[#005198] whitespace-nowrap">
                      {totalPrice.toLocaleString('vi-VN')} đ
                    </div>
                  </div>
                )}

                {/* 6. Nút hành động "TIẾP TỤC" */}
                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    disabled={isContinueDisabled}
                    onClick={handleContinue}
                    className={`rounded-lg px-10 py-2.5 text-sm font-bold uppercase tracking-wide transition-colors inline-flex items-center justify-center gap-2 ${
                      isContinueDisabled
                        ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                        : 'bg-[#005198] hover:bg-[#337ABF] text-white shadow-sm cursor-pointer'
                    }`}
                  >
                    {isHoldingSeats ? (
                      <>
                        <span
                          className="w-4 h-4 border-2 border-white/80 border-t-transparent rounded-full animate-spin"
                          aria-hidden="true"
                        />
                        <span>ĐANG GIỮ GHẾ...</span>
                      </>
                    ) : (
                      'TIẾP TỤC'
                    )}
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </MainLayout>
  );
};

export default SeatSelection;
