import { useState, useEffect, useMemo } from 'react';
import { useParams, useLocation, useNavigate, Link } from 'react-router-dom';
import { MainLayout } from '../../layouts/MainLayout';
import { SeatIcon } from '../../components/SeatIcon';
import { Button } from '../../components/Button';
import { useShowtimeSeats } from '../../hooks/useShowtimeSeats';
import showtimeApi from '../../api/showtimeApi';
import bookingApi from '../../api/bookingApi';
import { formatDateDDMMYYYY, formatShowtimeTime } from '../../utils/dateFormatter';
import {
  SESSION_EXPIRED_MESSAGE,
  isTokenValid,
  clearAuthStorage,
  savePendingBookingData,
} from '../../utils/auth';

const USER_KEY = import.meta.env?.VITE_AUTH_USER_KEY || 'vibe_cinema_user';
const ACTIVE_CHECKOUT_KEY = 'vibe_active_checkout';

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

export const SeatSelection = () => {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const restoreSeatIds = useMemo(() => {
    if (Array.isArray(location.state?.restoreSeatIds) && location.state.restoreSeatIds.length > 0) {
      return location.state.restoreSeatIds;
    }
    return null;
  }, [location.state?.restoreSeatIds]);

  // Custom hook tải dữ liệu ghế từ Backend (chỉ đọc, không giữ ghế) và khôi phục ghế đã chọn khi quay lại
  const {
    seats,
    rows,
    seatsByRow,
    selectedSeats,
    selectedSeatNumbers,
    totalPrice,
    maxSeats,
    warningMessage,
    setWarningMessage,
    toggleSeat,
    removeSeatIds,
    loading,
    error,
    refetch,
  } = useShowtimeSeats(id, restoreSeatIds);

  // Thông tin suất chiếu từ state điều hướng hoặc tải trực tiếp từ API nếu F5
  const [session, setSession] = useState(location.state || null);
  const [loadingSession, setLoadingSession] = useState(!location.state?.movieTitle);
  const [isHoldingSeats, setIsHoldingSeats] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState(location.state?.noticeMessage || '');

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
          returnUrl: location.pathname,
          bookingData: session,
          message: SESSION_EXPIRED_MESSAGE,
        },
        replace: true,
      });
    }
  }, [navigate, location.pathname, session]);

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
              theaterName: st.cinemaName || 'Rạp Vibe Cinema',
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
    if (selectedSeats.length === 0 || isHoldingSeats) return;

    const currentUser = readStoredUser();
    const customerId = currentUser?.customerId;
    if (!currentUser || !customerId) {
      navigate('/login', {
        state: {
          returnUrl: location.pathname,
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
        setWarningMessage('Không nhận được mã đơn giữ ghế từ máy chủ. Vui lòng thử lại.');
        return;
      }

      const checkoutState = {
        ...(session || {}),
        showtimeId: Number(id),
        bookingId,
        expiresAt: attempt.expiresAt,
        remainingSeconds:
          typeof attempt.remainingSeconds === 'number' ? attempt.remainingSeconds : 600,
        subTotal: typeof attempt.subTotal === 'number' ? attempt.subTotal : attempt.amount ?? totalPrice,
        amount: typeof attempt.amount === 'number' ? attempt.amount : totalPrice,
        selectedSeats: selectedSeatNumbers,
        selectedSeatObjects: selectedSeats,
        seatIds,
        totalPrice: typeof attempt.amount === 'number' ? attempt.amount : totalPrice,
      };

      try {
        sessionStorage.setItem(ACTIVE_CHECKOUT_KEY, JSON.stringify(checkoutState));
      } catch {
        // no-op
      }

      navigate('/checkout', { state: checkoutState });
    } catch (err) {
      console.error('Lỗi khi giữ ghế:', err);
      const conflictedSeatIds = err?.data?.conflictedSeatIds;
      if (Array.isArray(conflictedSeatIds) && conflictedSeatIds.length > 0) {
        removeSeatIds(conflictedSeatIds);
      }
      await refetch();
      setWarningMessage(
        err?.message || 'Một hoặc nhiều ghế bạn chọn đã bị người khác giữ hoặc đặt. Vui lòng chọn lại ghế.'
      );
    } finally {
      setIsHoldingSeats(false);
    }
  };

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

          {session && (
            <div className="hidden sm:flex items-center gap-2 text-xs text-outline">
              <span className="text-on-surface font-semibold">{session.theaterName}</span>
              <span>•</span>
              <span className="text-secondary">{session.room}</span>
              <span>•</span>
              <span className="text-tertiary">
                {formatShowtimeTime(session.time)} ({formatDateDDMMYYYY(session.date)})
              </span>
            </div>
          )}
        </div>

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

        {/* Warning notification (409 conflict / max seats / occupied seat) */}
        {warningMessage && (
          <div className="p-3.5 rounded-xl bg-primary-dark/30 border border-primary-dark text-xs text-[#ffdad6] flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">warning</span>
            <span>{warningMessage}</span>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="p-6 rounded-3xl bg-surface-low border border-primary/20 text-center space-y-3">
            <span className="material-symbols-outlined text-[48px] text-primary">error</span>
            <h2 className="text-base font-bold text-on-surface">Không thể tải sơ đồ ghế</h2>
            <p className="text-xs text-outline">{error}</p>
            <button
              onClick={() => refetch()}
              className="px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark transition-all cursor-pointer"
            >
              Tải lại sơ đồ ghế
            </button>
          </div>
        )}

        {/* Loading Spinner */}
        {(loading || loadingSession) && (
          <div className="py-24 flex flex-col items-center justify-center space-y-4">
            <div className="size-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-outline">Đang tải trạng thái ghế thực tế từ hệ thống...</p>
          </div>
        )}

        {/* Auditorium Screen & Seats Map */}
        {!loading && !error && (
          <div className="p-6 rounded-3xl bg-surface-low border border-white/5 space-y-8">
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
              <div className="overflow-x-auto pb-4 flex justify-center">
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
                            if (isSelected) {
                              visualStatus = 'Selected';
                            } else if (statusLower === 'held') {
                              visualStatus = 'Held';
                            } else if (statusLower === 'disabled') {
                              visualStatus = 'Disabled';
                            } else if (statusLower !== 'available') {
                              visualStatus = 'Booked';
                            }

                            return (
                              <SeatIcon
                                key={seat.seatId}
                                seatId={seat.seatNumber}
                                status={visualStatus}
                                price={seat.price || session?.price || 85000}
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

            {/* Seat Legend */}
            <div className="flex flex-wrap items-center justify-center gap-6 pt-4 border-t border-white/5 text-xs text-outline">
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-t-md bg-seat-available border border-white/20" />
                <span>Còn trống</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-t-md bg-seat-selected text-white shadow-glow-seat" />
                <span className="text-on-surface font-semibold">Ghế đang chọn</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-t-md bg-amber-500/25 border border-amber-400/50" />
                <span>Đang giữ ghế</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-t-md bg-white/5 border border-white/10" />
                <span>Bảo trì / Khóa</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-5 rounded-t-md bg-seat-booked" />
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
                disabled={selectedSeats.length === 0 || isHoldingSeats}
                onClick={handleContinue}
                icon={isHoldingSeats ? 'hourglass_top' : 'arrow_forward'}
              >
                {isHoldingSeats ? 'Đang giữ ghế...' : 'Tiếp tục'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </MainLayout>
  );
};

export default SeatSelection;
