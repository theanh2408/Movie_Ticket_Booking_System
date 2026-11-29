import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Play,
  CalendarOff,
  AlertCircle,
  RefreshCw,
  Film,
} from 'lucide-react';
import { MainLayout } from '../../layouts/MainLayout';
import { ShowtimeDateTabs } from '../../components/ShowtimeDateTabs';
import { ShowtimeSlotButton } from '../../components/ShowtimeSlotButton';
import { TrailerModal } from '../../components/TrailerModal';
import { normalizeMovieStatus } from '../../hooks/useMovies';
import { useCinema } from '../../context/cinemaContextValue';
import movieApi from '../../api/movieApi';
import showtimeApi from '../../api/showtimeApi';
import { cn } from '../../lib/cn';
import { formatShowtimeTime } from '../../utils/dateFormatter';
import { resolveMediaUrl, resolveTrailerMedia } from '../../utils/mediaUrl';
import {
  getWeekScheduleWindow,
  extractShowtimeDateKey,
} from '../../utils/showtimeSchedule';
import {
  SESSION_EXPIRED_MESSAGE,
  isTokenValid,
  clearAuthStorage,
  savePendingBookingData,
} from '../../utils/auth';

const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=800';

/**
 * Định dạng ngày theo chuẩn dd/MM/yyyy (VD: 26/04/2026) từ ISO/Date string
 */
const formatReleaseDateSlash = (value) => {
  if (!value) return 'Đang cập nhật';
  const str = String(value).trim();

  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  }

  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[1].padStart(2, '0')}/${dmy[2].padStart(2, '0')}/${dmy[3]}`;
  }

  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${d.getFullYear()}`;
  }

  return str;
};

/**
 * Kiểu màu nhãn độ tuổi theo chuẩn DB: P (xanh lá), C13 (vàng cam), C18 (đỏ)
 */
const getAgeRatingBadgeClass = (rating) => {
  const code = String(rating || '').trim().toUpperCase();
  if (code === 'P') {
    return 'bg-emerald-600 text-white shadow-emerald-950/40';
  }
  if (code === 'C18' || code === 'T18') {
    return 'bg-red-600 text-white shadow-red-950/40';
  }
  if (code === 'C16' || code === 'T16') {
    return 'bg-orange-600 text-white shadow-orange-950/40';
  }
  if (code === 'C13' || code === 'T13' || code === 'K') {
    return 'bg-amber-500 text-slate-950 shadow-amber-950/40';
  }
  return 'bg-slate-600 text-white border border-slate-500';
};

export const MovieDetail = ({ onSelectShowtime } = {}) => {
  const { id } = useParams();
  const navigate = useNavigate();

  const { cinemas, selectedCinema, selectedCinemaId, loading: loadingCinemas } = useCinema();

  const [movie, setMovie] = useState(null);
  const [loadingMovie, setLoadingMovie] = useState(true);
  const [movieError, setMovieError] = useState(null);

  const [rawShowtimes, setRawShowtimes] = useState([]);
  const [loadingShowtimes, setLoadingShowtimes] = useState(false);
  const [showtimesError, setShowtimesError] = useState(null);
  const [showtimeRefreshTick, setShowtimeRefreshTick] = useState(0);

  const [selectedDateKey, setSelectedDateKey] = useState(null);
  const [showTrailerModal, setShowTrailerModal] = useState(false);

  const scheduleWindow = useMemo(() => getWeekScheduleWindow(), []);

  const retryShowtimes = useCallback(() => {
    setShowtimeRefreshTick((t) => t + 1);
  }, []);

  // 1. Tải thông tin chi tiết phim theo MovieID
  useEffect(() => {
    let cancelled = false;

    const loadMovie = async () => {
      if (!id) return;
      await Promise.resolve();
      if (cancelled) return;

      setLoadingMovie(true);
      setMovieError(null);
      try {
        const res = await movieApi.getMovieById(id);
        if (cancelled) return;

        if (res && res.data) {
          const m = res.data;
          const normalizedStatus = normalizeMovieStatus(m.status) || 'NowShowing';
          const genresText =
            Array.isArray(m.genres) && m.genres.length > 0
              ? m.genres
                  .map((g) =>
                    typeof g === 'object' && g !== null ? g.genreName || g.name || '' : g
                  )
                  .filter(Boolean)
                  .join(', ')
              : typeof m.genre === 'string' && m.genre.trim()
                ? m.genre.trim()
                : 'Đang cập nhật';

          setMovie({
            movieId: m.movieId ?? m.id,
            title: m.title || '',
            description: m.description || '',
            duration: m.duration ?? m.durationMinutes ?? 0,
            posterUrl: resolveMediaUrl(m.posterUrl || m.poster) || FALLBACK_POSTER,
            trailerUrl: m.trailerUrl || '',
            ageRating: m.ageRating || '',
            releaseDate: m.releaseDate || '',
            status: normalizedStatus,
            isNowShowing: normalizedStatus === 'NowShowing',
            isComingSoon: normalizedStatus === 'ComingSoon',
            isEnded: normalizedStatus === 'Ended',
            genresText,
          });
        } else {
          setMovieError('Không tìm thấy thông tin phim.');
        }
      } catch (err) {
        if (cancelled) return;
        console.error('Lỗi khi tải chi tiết phim:', err);
        setMovieError(err?.message || 'Không thể tải thông tin phim từ máy chủ.');
      } finally {
        if (!cancelled) {
          setLoadingMovie(false);
        }
      }
    };

    loadMovie();
    return () => {
      cancelled = true;
    };
  }, [id]);

  // 2. Tải tất cả suất chiếu Active của phim (theo rạp đang chọn trên Header)
  useEffect(() => {
    let cancelled = false;

    const loadAllActiveShowtimes = async () => {
      await Promise.resolve();
      if (cancelled) return;

      if (!id || !movie || !movie.isNowShowing) {
        setRawShowtimes([]);
        setShowtimesError(null);
        setLoadingShowtimes(false);
        return;
      }

      if (loadingCinemas && !selectedCinemaId) {
        setLoadingShowtimes(true);
        return;
      }

      setLoadingShowtimes(true);
      setShowtimesError(null);

      try {
        const baseParams = {
          movieId: id,
          pageSize: 100,
          page: 1,
        };
        if (selectedCinemaId) {
          baseParams.cinemaId = selectedCinemaId;
        }

        const firstRes = await showtimeApi.getShowtimes(baseParams);
        if (cancelled) return;

        const firstData = firstRes?.data;
        let combined = Array.isArray(firstData)
          ? firstData
          : Array.isArray(firstData?.items)
            ? [...firstData.items]
            : [];

        const totalPages = Number(firstData?.totalPages || 1);
        if (totalPages > 1) {
          const restRequests = [];
          for (let page = 2; page <= totalPages; page++) {
            restRequests.push(showtimeApi.getShowtimes({ ...baseParams, page }));
          }
          const restResponses = await Promise.all(restRequests);
          if (cancelled) return;

          restResponses.forEach((r) => {
            const items = Array.isArray(r?.data) ? r.data : r?.data?.items || [];
            combined = combined.concat(items);
          });
        }

        // Chỉ giữ suất chiếu Active nằm trong khoảng từ hôm nay đến Chủ nhật mục tiêu
        const activeInWindow = combined.filter((st) => {
          const isActive = !st.status || st.status === 'Active';
          if (!isActive) return false;
          const dateKey = extractShowtimeDateKey(st);
          if (!dateKey) return false;
          return dateKey >= scheduleWindow.startKey && dateKey <= scheduleWindow.endKey;
        });

        setRawShowtimes(activeInWindow);
      } catch (err) {
        if (cancelled) return;
        console.error('Lỗi khi tải suất chiếu:', err);
        setShowtimesError('Không thể tải danh sách suất chiếu.');
        setRawShowtimes([]);
      } finally {
        if (!cancelled) {
          setLoadingShowtimes(false);
        }
      }
    };

    loadAllActiveShowtimes();
    return () => {
      cancelled = true;
    };
  }, [
    id,
    movie,
    selectedCinemaId,
    loadingCinemas,
    scheduleWindow.startKey,
    scheduleWindow.endKey,
    showtimeRefreshTick,
  ]);

  // Map thông tin địa chỉ rạp từ CinemaContext
  const cinemaLookup = useMemo(() => {
    const map = new Map();
    (cinemas || []).forEach((c) => {
      map.set(c.cinemaId, c);
    });
    if (selectedCinema) {
      map.set(selectedCinema.cinemaId, selectedCinema);
    }
    return map;
  }, [cinemas, selectedCinema]);

  // Danh sách các ngày (trong cửa sổ tuần) thực sự có suất chiếu Active
  const availableDates = useMemo(() => {
    const dateSet = new Set();
    rawShowtimes.forEach((st) => {
      const key = extractShowtimeDateKey(st);
      if (key && scheduleWindow.byKey.has(key)) {
        dateSet.add(key);
      }
    });
    return scheduleWindow.list.filter((d) => dateSet.has(d.id));
  }, [rawShowtimes, scheduleWindow]);

  // Ngày đang chọn hiệu lực (tự động chọn ngày đầu tiên có lịch chiếu khi đổi phim/rạp)
  const activeDate = useMemo(() => {
    if (availableDates.length === 0) return null;
    if (selectedDateKey) {
      const matched = availableDates.find((d) => d.id === selectedDateKey);
      if (matched) return matched;
    }
    return availableDates[0];
  }, [availableDates, selectedDateKey]);

  // Nhóm các suất chiếu trong ngày đang chọn theo Rạp (Cinema) và sắp xếp theo giờ bắt đầu
  const cinemaGroups = useMemo(() => {
    if (!activeDate) return [];

    const dayShowtimes = rawShowtimes.filter(
      (st) => extractShowtimeDateKey(st) === activeDate.id
    );

    const groupsMap = new Map();

    dayShowtimes.forEach((st) => {
      const cId = st.cinemaId ?? selectedCinema?.cinemaId ?? 0;
      const meta = cinemaLookup.get(cId);
      const cinemaName = st.cinemaName || meta?.cinemaName || 'Rạp chiếu';
      const address = st.cinemaAddress || st.address || meta?.address || '';

      if (!groupsMap.has(cId)) {
        groupsMap.set(cId, {
          cinemaId: cId,
          cinemaName,
          address,
          showtimes: [],
        });
      }

      groupsMap.get(cId).showtimes.push({
        ...st,
        displayTime: formatShowtimeTime(st.startTime || st.startHour),
      });
    });

    return Array.from(groupsMap.values()).map((group) => ({
      ...group,
      showtimes: group.showtimes.sort((a, b) =>
        a.displayTime.localeCompare(b.displayTime)
      ),
    }));
  }, [activeDate, rawShowtimes, cinemaLookup, selectedCinema]);

  // Xử lý chọn suất chiếu
  const handleSelectShowtime = (st, group) => {
    if (typeof onSelectShowtime === 'function') {
      onSelectShowtime(st);
      return;
    }

    if (!movie) return;

    const bookingPayload = {
      movieId: movie.movieId,
      movieTitle: movie.title,
      moviePoster: movie.posterUrl,
      theaterId: group?.cinemaId ?? selectedCinema?.cinemaId,
      theaterName: group?.cinemaName ?? selectedCinema?.cinemaName,
      theaterAddress: group?.address ?? selectedCinema?.address ?? '',
      showtimeId: st.showtimeId,
      time: st.displayTime || formatShowtimeTime(st.startTime || st.startHour),
      room: st.roomName || 'Phòng chiếu',
      date: activeDate?.fullDateDash || '',
      price: st.basePrice || 85000,
    };

    savePendingBookingData(bookingPayload);

    if (!isTokenValid()) {
      clearAuthStorage();
      navigate('/login', {
        state: {
          returnUrl: `/showtime/${st.showtimeId}/seats`,
          bookingData: bookingPayload,
          message: SESSION_EXPIRED_MESSAGE,
        },
      });
      return;
    }

    navigate(`/showtime/${st.showtimeId}/seats`, {
      state: bookingPayload,
    });
  };

  const trailerMedia = useMemo(
    () => resolveTrailerMedia(movie?.trailerUrl),
    [movie?.trailerUrl]
  );

  // Trạng thái đang tải thông tin phim
  if (loadingMovie) {
    return (
      <MainLayout className="bg-[#F8F8F8] text-gray-900" footerClassName="mt-0">
        <div className="bg-[#F8F8F8] min-h-screen">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
            <div className="p-6 sm:p-8 rounded-2xl bg-white border border-gray-200 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-8 items-start animate-pulse">
              <div className="md:col-span-4 max-w-[260px] md:max-w-none mx-auto w-full aspect-[2/3] rounded-2xl bg-gray-200" />
              <div className="md:col-span-8 space-y-4">
                <div className="h-9 w-3/4 rounded-lg bg-gray-200" />
                <div className="space-y-2.5 pt-2">
                  <div className="h-4 w-full rounded bg-gray-200" />
                  <div className="h-4 w-11/12 rounded bg-gray-200" />
                  <div className="h-4 w-4/5 rounded bg-gray-200" />
                </div>
                <div className="pt-4 space-y-3 border-t border-gray-200">
                  <div className="h-4 w-2/3 rounded bg-gray-200" />
                  <div className="h-4 w-1/2 rounded bg-gray-200" />
                  <div className="h-4 w-1/2 rounded bg-gray-200" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  // Trạng thái lỗi / không tìm thấy phim
  if (movieError || !movie) {
    return (
      <MainLayout className="bg-[#F8F8F8] text-gray-900" footerClassName="mt-0">
        <div className="bg-[#F8F8F8] min-h-screen">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-24 text-center space-y-4">
            <AlertCircle className="size-14 text-[#005198] mx-auto" />
            <h2 className="text-2xl font-bold text-gray-900">
              Không tìm thấy phim
            </h2>
            <p className="text-gray-600 text-sm">
              {movieError || 'Phim không tồn tại hoặc đã bị gỡ.'}
            </p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-6 py-2.5 rounded-lg bg-[#005198] text-white text-sm font-semibold hover:bg-[#003D73] transition-colors cursor-pointer"
            >
              Quay lại trang chủ
            </button>
          </div>
        </div>
      </MainLayout>
    );
  }

  const hasTrailer = Boolean(trailerMedia);
  const showEmptySchedule =
    !movie.isNowShowing ||
    (!loadingShowtimes && !showtimesError && availableDates.length === 0);

  return (
    <MainLayout className="bg-[#F8F8F8] text-gray-900" footerClassName="mt-0">
      <div className="bg-[#F8F8F8] text-gray-900 min-h-screen">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-10">
          {/* 1. KHỐI THÔNG TIN PHIM (Hero Section) */}
          <section className="p-6 sm:p-8 rounded-2xl bg-white border border-gray-200 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            {/* Cột trái (4 cột): Poster phim tỉ lệ 2:3 */}
            <div className="md:col-span-4 w-full max-w-[260px] sm:max-w-[280px] md:max-w-none mx-auto">
              {hasTrailer ? (
                <button
                  type="button"
                  onClick={() => setShowTrailerModal(true)}
                  aria-label={`Xem trailer phim ${movie.title}`}
                  className="group relative block w-full aspect-[2/3] rounded-2xl overflow-hidden bg-gray-100 shadow-md ring-1 ring-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005198] cursor-pointer text-left"
                >
                  <img
                    src={movie.posterUrl}
                    alt={movie.title}
                    className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />

                  {/* Nhãn độ tuổi góc trên bên trái */}
                  {movie.ageRating && (
                    <span
                      className={cn(
                        'absolute top-3 left-3 z-10 px-2.5 py-1 rounded-md text-xs font-bold tracking-wide shadow-md',
                        getAgeRatingBadgeClass(movie.ageRating)
                      )}
                    >
                      {movie.ageRating}
                    </span>
                  )}

                  {/* Lớp phủ nút Play xem Trailer */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex flex-col items-center justify-center gap-2.5 transition-colors duration-300 group-hover:bg-black/50">
                    <span className="size-14 rounded-full bg-black/60 backdrop-blur-sm border border-white/25 text-white flex items-center justify-center shadow-lg transition-all duration-300 group-hover:scale-110 group-hover:bg-[#005198] group-hover:border-[#005198]">
                      <Play className="size-6 fill-current ml-0.5" />
                    </span>
                    <span className="px-3 py-1 rounded-full bg-black/65 backdrop-blur-sm text-xs font-semibold text-white tracking-wide opacity-90 group-hover:opacity-100 transition-opacity">
                      Xem Trailer
                    </span>
                  </div>
                </button>
              ) : (
                <div className="relative w-full aspect-[2/3] rounded-2xl overflow-hidden bg-gray-100 shadow-md ring-1 ring-gray-200">
                  <img
                    src={movie.posterUrl}
                    alt={movie.title}
                    className="size-full object-cover"
                  />
                  {movie.ageRating && (
                    <span
                      className={cn(
                        'absolute top-3 left-3 z-10 px-2.5 py-1 rounded-md text-xs font-bold tracking-wide shadow-md',
                        getAgeRatingBadgeClass(movie.ageRating)
                      )}
                    >
                      {movie.ageRating}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Cột phải (8 cột): Chi tiết phim */}
            <div className="md:col-span-8 space-y-6">
              <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 leading-tight tracking-tight">
                {movie.title}
              </h1>

              <p className="text-sm sm:text-base text-[#593340] font-medium leading-relaxed whitespace-pre-line">
                {movie.description || 'Nội dung phim đang được cập nhật.'}
              </p>

              {/* Bảng thông tin kỹ thuật — chỉ đúng 3 trường từ DB */}
              <dl className="grid grid-cols-[132px_1fr] sm:grid-cols-[156px_1fr] gap-y-3.5 gap-x-4 pt-5 border-t border-gray-200 text-sm sm:text-[15px]">
                <dt className="font-bold text-gray-900">Thể loại:</dt>
                <dd className="text-[#593340] font-medium">{movie.genresText}</dd>

                <dt className="font-bold text-gray-900">Thời lượng:</dt>
                <dd className="text-[#593340] font-medium">
                  {movie.duration ? `${movie.duration} phút` : 'Đang cập nhật'}
                </dd>

                <dt className="font-bold text-gray-900">Ngày khởi chiếu:</dt>
                <dd className="text-[#593340] font-medium">
                  {formatReleaseDateSlash(movie.releaseDate)}
                </dd>
              </dl>
            </div>
          </section>

          {/* 2. KHỐI LỊCH CHIẾU (Showtime Section) */}
          <section
            id="showtimes-section"
            className="pt-8 border-t border-gray-200 space-y-6"
          >
            <div className="flex items-center gap-2.5">
              <Film className="size-5 text-[#005198] shrink-0" />
              <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900">
                Lịch chiếu
              </h2>
            </div>

            {/* Trạng thái đang tải lịch chiếu */}
            {movie.isNowShowing && loadingShowtimes && (
              <div className="py-12 flex items-center justify-center gap-3 rounded-2xl bg-white border border-gray-200 shadow-sm">
                <div className="size-5 border-2 border-[#005198] border-t-transparent rounded-full animate-spin" />
                <span className="text-sm text-gray-600">Đang tải lịch chiếu...</span>
              </div>
            )}

            {/* Trạng thái lỗi tải lịch chiếu */}
            {movie.isNowShowing && !loadingShowtimes && showtimesError && (
              <div className="py-10 px-6 rounded-2xl bg-white border border-red-200 shadow-sm text-center space-y-3">
                <AlertCircle className="size-8 text-red-500 mx-auto" />
                <p className="text-sm text-red-600 font-medium">{showtimesError}</p>
                <button
                  type="button"
                  onClick={retryShowtimes}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#005198] hover:bg-[#003D73] text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <RefreshCw className="size-3.5" />
                  Tải lại
                </button>
              </div>
            )}

            {/* Trạng thái trống: ComingSoon / Ended / không có suất chiếu Active */}
            {showEmptySchedule && (
              <div className="py-12 px-6 rounded-2xl bg-white border border-gray-200 shadow-sm text-center space-y-2.5">
                <CalendarOff className="size-9 text-gray-400 mx-auto" />
                <p className="text-sm sm:text-base font-medium text-gray-700">
                  Hiện chưa có lịch chiếu cho phim này
                </p>
              </div>
            )}

            {/* Thanh chọn ngày + Danh sách suất chiếu nhóm theo Rạp */}
            {!showEmptySchedule && !loadingShowtimes && !showtimesError && (
              <div className="space-y-6">
                {/* Thanh chọn ngày chiếu ngang (Horizontal Date Tabs) */}
                <ShowtimeDateTabs
                  dates={availableDates}
                  activeDateId={activeDate?.id}
                  onSelectDate={setSelectedDateKey}
                />

                {/* Nhóm suất chiếu theo Rạp chiếu (Cinema) */}
                <div className="space-y-5">
                  {cinemaGroups.map((group) => (
                    <div
                      key={group.cinemaId}
                      className="p-5 sm:p-6 rounded-2xl bg-white border border-gray-200 shadow-sm space-y-4"
                    >
                      {/* Lưới khung giờ chiếu — chỉ hiển thị HH:mm */}
                      <div className="flex flex-wrap gap-2.5 sm:gap-3 pt-1">
                        {group.showtimes.map((st) => (
                          <ShowtimeSlotButton
                            key={st.showtimeId}
                            time={st.displayTime}
                            onClick={() => handleSelectShowtime(st, group)}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Modal phát Trailer (YouTube & video trực tiếp) */}
      <TrailerModal
        isOpen={showTrailerModal}
        trailerUrl={movie.trailerUrl}
        title={movie.title}
        onClose={() => setShowTrailerModal(false)}
      />
    </MainLayout>
  );
};

export default MovieDetail;
