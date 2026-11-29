import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useLocation, useNavigate, Link } from 'react-router-dom';
import { MainLayout } from '../../layouts/MainLayout';
import { SeatIcon } from '../../components/SeatIcon';
import { Button } from '../../components/Button';
import { useShowtimeSeats } from '../../hooks/useShowtimeSeats';
import { useToast } from '../../context/toastContextValue';
import showtimeApi from '../../api/showtimeApi';
import bookingApi from '../../api/bookingApi';
import { formatDateDDMMYYYY, formatShowtimeTime } from '../../utils/dateFormatter';
import {
  SESSION_EXPIRED_MESSAGE,
  isTokenValid,
  clearAuthStorage,
  savePendingBookingData,
} from '../../utils/auth';
import { saveActiveCheckout, releaseCheckoutHold } from '../../utils/checkoutHold';

const USER_KEY = import.meta.env?.VITE_AUTH_USER_KEY || 'vibe_cinema_user';
const SKELETON_ROWS = ['A', 'B', 'C', 'D', 'E', 'F'];
const SKELETON_COLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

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

const SeatMapSkeleton = () => (
  <div
    className="p-6 rounded-3xl bg-surface-low border border-white/5 space-y-8 animate-pulse"
    aria-busy="true"
    aria-label="Đang tải sơ đồ ghế"
  >
    <div className="flex flex-col items-center pt-2 pb-4 space-y-3">
      <div className="w-3/4 h-3 rounded-full bg-white/10" />
      <div className="w-32 h-3 rounded bg-white/10" />
    </div>

    <div className="overflow-x-auto pb-2 flex justify-center">
      <div className="inline-block space-y-2.5 min-w-[460px]">
        {SKELETON_ROWS.map((row) => (
          <div key={row} className="flex items-center justify-center gap-2">
            <span className="w-5 h-4 rounded bg-white/10" />
            <div className="flex items-center gap-1.5">
              {SKELETON_COLS.map((col) => (
                <span
                  key={`${row}-${col}`}
                  className="size-8 sm:size-9 rounded-t-lg rounded-b-xs bg-white/10 border border-white/5"
                />
              ))}
            </div>
            <span className="w-5 h-4 rounded bg-white/10" />
          </div>
        ))}
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-center gap-6 pt-4 border-t border-white/5">
      {[1, 2, 3, 4].map((item) => (
        <div key={item} className="flex items-center gap-2">
          <span className="size-6 rounded-t-md bg-white/10" />
          <span className="w-20 h-3 rounded bg-white/10" />
        </div>
      ))}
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

  // Thông tin suất chiếu từ state điều hướng hoặc tải trực tiếp từ API nếu F5
  const [session, setSession] = useState(location.state || null);
  const [loadingSession, setLoadingSession] = useState(!location.state?.movieTitle);
  const [isHoldingSeats, setIsHoldingSeats] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState(location.state?.noticeMessage || '');
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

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

  // Nếu người dùng tải lại trang mà không có đủ thông tin suất chiếu -> fetch từ API
  useEffect(() => {
    if ((!session || !session.movieTitle) && id) {
      let cancelled = false;
      const fetchShowtime = async () => {
        setLoadingSession(true);
        try {
          const res = await showtimeApi.getShowtimeDetail(id);
          if (!cancelled && res && res.data) {
            const st = res.data;
            setSession((prev) => ({
              ...(prev || {}),
              showtimeId: st.showtimeId,
              movieId: st.movieId,
              movieTitle: st.movieTitle || 'Phim đã chọn',
              moviePoster:
                st.posterUrl ||
                prev?.moviePoster ||
                'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=800',
              theaterId: st.cinemaId,
              theaterName: st.cinemaName || 'Cụm rạp Vibe Cinema',
              theaterAddress: prev?.theaterAddress || '',
              room: st.roomName || 'Phòng chiếu',
              format: prev?.format || '2D Kỹ thuật số',
              date: formatDateDDMMYYYY(st.date || st.startTime, 'Hôm nay'),
              time: formatShowtimeTime(st.startTime || st.startHour, '00:00'),
              price: st.basePrice || 85000,
            }));
          }
        } catch (err) {
          console.error('Lỗi khi tải chi tiết suất chiếu:', err);
        } finally {
          if (!cancelled) setLoadingSession(false);
        }
      };
      fetchShowtime();
      return () => {
        cancelled = true;
      };
    }
  }, [id, session]);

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

    setWarningMessage('');
    setNoticeMessage('');
    setIsHoldingSeats(true);

    const seatIds = selectedSeats.map((s) => Number(s.seatId));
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
      const errCode = err?.data?.code || err?.code;
      const conflictedSeatIds = err?.data?.conflictedSeatIds;

      // 409 Conflict: chỉ bỏ các ghế bị tranh chấp, giữ nguyên ghế còn hợp lệ
      if (Array.isArray(conflictedSeatIds) && conflictedSeatIds.length > 0) {
        removeSeatIds(conflictedSeatIds);
      }

      // Gọi refetch ngay sau thao tác (không chờ chu kỳ polling 5s)
      await refetch();

      if (errStatus === 422 || errCode === 'ORPHAN_SEAT') {
        setWarningMessage(
          err?.message ||
            'Không thể để trống một ghế lẻ trên hàng. Vui lòng điều chỉnh lại lựa chọn ghế.'
        );
      } else {
        setWarningMessage(
          err?.message ||
            'Một hoặc nhiều ghế bạn chọn đã bị người khác giữ hoặc đặt. Vui lòng chọn lại ghế.'
        );
      }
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

  return (
    <MainLayout>
      <div className="w-full px-4 sm:px-8 lg:px-12 py-8 space-y-6">
        {/* Progress Navigation Breadcrumb */}
        <div className="flex items-center justify-between pb-4 border-b border-white/5">
          <div className="flex items-center gap-3">
            <Link
              to={session?.movieId ? `/movies/${session.movieId}` : '/'}
              className="p-2 rounded-xl bg-surface-low hover:bg-surface-high text-outline hover:text-on-surface transition-colors"
              title="Quay lại chi tiết phim"
            >
              <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            </Link>
            <div>
              <span className="text-xs font-bold text-secondary uppercase tracking-wider">
                Bước 2: Chọn vị trí ghế ngồi (Tối đa {maxSeats} ghế)
              </span>
              <h1 className="font-headline text-xl sm:text-2xl font-bold text-on-surface">
                {session?.movieTitle || 'Chọn ghế xem phim'}
              </h1>
            </div>
          </div>
        </div>

        {/* Banner khi suất chiếu đã đóng đặt vé (Inactive / Cancelled / quá cutoff) */}
        {!loading && isShowtimeClosed && (
          <div className="p-4 rounded-2xl bg-red-500/15 border border-red-500/40 text-red-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[22px] text-red-400 shrink-0 mt-0.5">
                event_busy
              </span>
              <div className="space-y-0.5">
                <p className="font-headline text-sm font-bold text-white">
                  Suất chiếu đã đóng đặt vé
                </p>
                <p className="text-xs text-red-200/90">
                  {String(showtimeStatus).toLowerCase() === 'cancelled'
                    ? 'Suất chiếu này đã bị hủy. Vui lòng chọn suất chiếu khác.'
                    : 'Suất chiếu đã ngừng nhận đặt vé hoặc sắp bắt đầu. Vui lòng quay lại lịch chiếu để chọn suất khác.'}
                </p>
              </div>
            </div>
            <Link to={scheduleBackLink} className="shrink-0">
              <Button variant="primary" size="sm" icon="calendar_month">
                Quay lại lịch chiếu
              </Button>
            </Link>
          </div>
        )}

        {/* Notice from Step 3/4 (e.g., payment failed or expired) */}
        {noticeMessage && (
          <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-amber-400">info</span>
              <span>{noticeMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setNoticeMessage('')}
              className="text-amber-300 hover:text-white cursor-pointer"
              aria-label="Đóng thông báo"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>
        )}

        {/* Warning notification (409 conflict / 422 / max seats / occupied seat) */}
        {warningMessage && (
          <div className="p-3.5 rounded-xl bg-primary-dark/30 border border-primary-dark text-xs text-[#ffdad6] flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] shrink-0">warning</span>
            <span>{warningMessage}</span>
          </div>
        )}

        {/* Error State (chỉ thay thế sơ đồ khi lần tải đầu thất bại và chưa có dữ liệu ghế nào) */}
        {error && seats.length === 0 && !loading && (
          <div className="p-6 rounded-3xl bg-surface-low border border-primary/20 text-center space-y-3">
            <span className="material-symbols-outlined text-[48px] text-primary">error</span>
            <h2 className="text-base font-bold text-on-surface">Không thể tải sơ đồ ghế</h2>
            <p className="text-xs text-outline">{error}</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark transition-all cursor-pointer"
            >
              Tải lại sơ đồ ghế
            </button>
          </div>
        )}

        {/* Initial Loading Skeleton */}
        {(loading || (loadingSession && seats.length === 0)) && <SeatMapSkeleton />}

        {/* Auditorium Screen & Seats Map */}
        {!loading && (!error || seats.length > 0) && (
          <div className="p-6 rounded-3xl bg-surface-low border border-white/5 space-y-8">
            {pollWarning && (
              <div className="flex justify-center">
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200 text-xs"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    wifi_off
                  </span>
                  <span>{pollWarning}</span>
                </span>
              </div>
            )}

            {/* Cinema Screen Curve */}
            <div className="relative flex flex-col items-center pt-2 pb-4">
              <div className="w-4/5 h-3 border-t-4 border-primary rounded-[50%] shadow-[0_6px_25px_rgba(229,9,20,0.8)]" />
              <div className="w-full h-12 mt-1 pointer-events-none bg-[radial-gradient(ellipse_at_top,rgba(229,9,20,0.25)_0%,transparent_70%)]" />
              <span className="text-[11px] font-bold text-outline tracking-widest uppercase -mt-4">
                MÀN HÌNH CHIẾU
              </span>
            </div>

            {/* Empty Seats State */}
            {seats.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <span className="material-symbols-outlined text-[40px] text-outline">event_seat</span>
                <p className="text-xs text-outline">Chưa có thông tin ghế cho phòng chiếu này.</p>
              </div>
            ) : (
              /* Seat Grid */
              <div
                className={`overflow-x-auto pb-4 flex justify-center transition-opacity ${
                  isSeatMapLocked ? 'opacity-70' : ''
                }`}
              >
                <div className="inline-block space-y-2 min-w-[500px]">
                  {rows.map((row) => {
                    const rowSeats = seatsByRow[row] || [];
                    return (
                      <div key={row} className="flex items-center justify-center gap-1.5 sm:gap-2">
                        {/* Row Label Left */}
                        <span className="w-5 text-center font-headline text-xs font-bold text-outline">
                          {row}
                        </span>

                        {/* Seat columns */}
                        <div className="flex items-center gap-1 sm:gap-1.5">
                          {rowSeats.map((seat) => {
                            const isSelected = selectedSeatNumbers.includes(seat.seatNumber);
                            const rawStatus = (seat.status || 'Available').trim();
                            const statusLower = rawStatus.toLowerCase();

                            let visualStatus = 'Available';
                            if (statusLower === 'booked') {
                              visualStatus = 'Booked';
                            } else if (statusLower === 'held') {
                              visualStatus = 'Held';
                            } else if (isSelected) {
                              visualStatus = 'Selected';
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

                        {/* Row Label Right */}
                        <span className="w-5 text-center font-headline text-xs font-bold text-outline">
                          {row}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Seat Legend (highlight màu đồng nhất với sơ đồ ghế, không icon ở giữa) */}
            <div className="flex flex-wrap items-center justify-center gap-6 pt-4 border-t border-white/5 text-xs text-outline">
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-t-md rounded-b-xs bg-seat-available border border-white/20" />
                <span>Còn trống</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-t-md rounded-b-xs bg-seat-selected shadow-glow-seat" />
                <span className="text-on-surface font-semibold">Ghế đang chọn</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-t-md rounded-b-xs bg-amber-500/25 border border-amber-400/60" />
                <span>Đang được giữ</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-t-md rounded-b-xs bg-seat-booked" />
                <span>Ghế đã đặt</span>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Booking Summary Sticky Bar */}
        {!loading && (
          <div className="p-5 rounded-2xl bg-surface-container border border-white/10 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {session?.moviePoster && (
                <img
                  src={session.moviePoster}
                  alt={session.movieTitle}
                  className="w-12 aspect-[2/3] object-cover rounded-lg shadow-md hidden sm:block"
                />
              )}
              <div>
                <div className="text-xs text-outline">
                  Ghế đã chọn ({selectedSeats.length}/{maxSeats}):
                </div>
                <div className="font-headline text-lg font-bold text-secondary">
                  {selectedSeatNumbers.length > 0 ? selectedSeatNumbers.join(', ') : 'Chưa chọn ghế'}
                </div>
                {session && (
                  <div className="text-[11px] text-outline mt-0.5">
                    {session.theaterName} • {session.room} • {formatShowtimeTime(session.time)} (
                    {formatDateDDMMYYYY(session.date)})
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between md:justify-end gap-6 w-full md:w-auto border-t md:border-t-0 pt-3 md:pt-0 border-white/5">
              <div className="text-right">
                <div className="text-xs text-outline">Tổng tiền:</div>
                <div className="font-headline text-2xl font-bold text-primary">
                  {totalPrice.toLocaleString('vi-VN')}đ
                </div>
              </div>

              <Button
                variant="primary"
                size="lg"
                disabled={selectedSeats.length === 0 || isHoldingSeats || isShowtimeClosed}
                onClick={handleContinue}
                icon={isHoldingSeats ? undefined : 'arrow_forward'}
              >
                {isHoldingSeats ? (
                  <>
                    <span
                      className="size-4 border-2 border-white/80 border-t-transparent rounded-full animate-spin"
                      aria-hidden="true"
                    />
                    <span>Đang giữ ghế...</span>
                  </>
                ) : (
                  'Tiếp tục'
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </MainLayout>
  );
};

export default SeatSelection;
