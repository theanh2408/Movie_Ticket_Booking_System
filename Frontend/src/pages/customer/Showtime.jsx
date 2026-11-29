import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Play,
  Tag,
  Clock,
  CalendarOff,
  AlertCircle,
  RefreshCw,
  MapPin,
  Film,
} from 'lucide-react';
import { MainLayout } from '../../layouts/MainLayout';
import { ShowtimeDateTabs } from '../../components/ShowtimeDateTabs';
import { ShowtimeSlotButton } from '../../components/ShowtimeSlotButton';
import { TrailerModal } from '../../components/TrailerModal';
import { useMovies } from '../../hooks/useMovies';
import { useCinema } from '../../context/cinemaContextValue';
import showtimeApi from '../../api/showtimeApi';
import { cn } from '../../lib/cn';
import { formatShowtimeTime } from '../../utils/dateFormatter';
import { resolveMediaUrl, resolveTrailerMedia } from '../../utils/mediaUrl';
import {
  BOOKING_CUTOFF_MINUTES,
  generateScheduleDates,
  extractShowtimeDateKey,
  isShowtimeOpenForBookingClient,
} from '../../utils/showtimeSchedule';
import {
  SESSION_EXPIRED_MESSAGE,
  isTokenValid,
  clearAuthStorage,
  savePendingBookingData,
} from '../../utils/auth';

const AUTO_REFRESH_INTERVAL_MS = 60 * 1000;

const formatGenresText = (movie) => {
  if (Array.isArray(movie?.genres) && movie.genres.length > 0) {
    const names = movie.genres
      .map((g) =>
        typeof g === 'object' && g !== null ? g.genreName || g.name || '' : g
      )
      .filter(Boolean);
    if (names.length > 0) return names.join(', ');
  }
  if (typeof movie?.genre === 'string' && movie.genre.trim()) {
    return movie.genre.replace(/\s*•\s*/g, ', ').trim();
  }
  return 'Đang cập nhật';
};

/**
 * Poster phim có nhãn độ tuổi góc trên trái (#FF6900) và nút Play hover xem Trailer
 */
const ShowtimeMoviePoster = ({ movie, sizeClass, onOpenTrailer }) => {
  const [imgError, setImgError] = useState(false);

  const posterSrc = resolveMediaUrl(movie.posterUrl || movie.poster);
  const showImage = Boolean(posterSrc) && !imgError;
  const hasTrailer = Boolean(resolveTrailerMedia(movie.trailerUrl));
  const ageRating = String(movie.ageRating || '').trim();

  const posterBody = (
    <>
      {showImage ? (
        <img
          src={posterSrc}
          alt={movie.title}
          loading="lazy"
          onError={() => setImgError(true)}
          className={cn(
            'size-full object-cover transition-transform duration-300',
            hasTrailer && 'group-hover:scale-105'
          )}
        />
      ) : (
        <div className="size-full flex flex-col items-center justify-center gap-2 bg-gray-100 text-gray-400">
          <Film className="size-9" />
          <span className="text-xs font-medium text-gray-500">Chưa có poster</span>
        </div>
      )}

      {ageRating && (
        <span className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md bg-[#FF6900] text-white text-[11px] font-bold tracking-wide shadow-sm pointer-events-none">
          {ageRating}
        </span>
      )}

      {hasTrailer && (
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/45 transition-colors duration-300 flex items-center justify-center">
          <span className="size-12 rounded-full bg-black/65 backdrop-blur-sm border border-white/30 text-white flex items-center justify-center shadow-lg opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 group-hover:bg-[#005198] group-hover:border-[#005198] transition-all duration-300">
            <Play className="size-5 fill-current ml-0.5" />
          </span>
        </div>
      )}
    </>
  );

  const baseFrameClass = cn(
    'relative aspect-[2/3] rounded-xl overflow-hidden bg-gray-100 shadow-sm ring-1 ring-gray-200/80 shrink-0',
    sizeClass
  );

  if (hasTrailer) {
    return (
      <button
        type="button"
        onClick={() => onOpenTrailer(movie)}
        aria-label={`Xem trailer phim ${movie.title}`}
        title="Xem trailer"
        className={cn(
          baseFrameClass,
          'group block cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005198]'
        )}
      >
        {posterBody}
      </button>
    );
  }

  return <div className={baseFrameClass}>{posterBody}</div>;
};

/**
 * Thẻ phim + danh sách nút suất chiếu (hỗ trợ cả chế độ Featured và 2-Column Grid).
 * Không thêm thanh cuộn riêng cho danh sách suất chiếu; các nút tự wrap đầy đủ.
 */
const ShowtimeMovieCard = ({
  movieGroup,
  featured = false,
  onOpenTrailer,
  onSelectShowtime,
}) => {
  const { movie, showtimes } = movieGroup;
  const detailPath = `/movies/${movie.movieId}`;
  const durationText =
    movie.duration > 0 ? `${movie.duration} phút` : 'Đang cập nhật';

  return (
    <article
      className={cn(
        featured
          ? 'flex flex-col md:flex-row gap-6 items-start'
          : 'flex gap-4 sm:gap-5 items-start'
      )}
    >
      {/* Poster phim */}
      <ShowtimeMoviePoster
        movie={movie}
        sizeClass={featured ? 'w-48 sm:w-52 md:w-56' : 'w-36 sm:w-44'}
        onOpenTrailer={onOpenTrailer}
      />

      {/* Thông tin phim & Cụm nút suất chiếu */}
      <div className="flex-1 min-w-0">
        <h2 className="leading-snug">
          <Link
            to={detailPath}
            className={cn(
              'font-extrabold text-[#005198] hover:text-[#337ABF] transition-colors inline-block',
              featured ? 'text-xl md:text-2xl' : 'text-lg'
            )}
          >
            {movie.title}
          </Link>
        </h2>

        {/* Dòng metadata gọn: Thể loại + Thời lượng */}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500">
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <Tag className="size-3.5 text-[#337ABF] shrink-0" />
            <span className="truncate">{movie.genresText}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 shrink-0">
            <Clock className="size-3.5 text-[#337ABF] shrink-0" />
            <span>{durationText}</span>
          </span>
        </div>

        {/* Lưới các nút chọn suất chiếu — tự xuống dòng đầy đủ, không có thanh cuộn riêng */}
        <div
          className={cn(
            'flex flex-wrap',
            featured ? 'gap-2.5 mt-5' : 'gap-2 mt-4'
          )}
        >
          {showtimes.map((st) => (
            <ShowtimeSlotButton
              key={st.showtimeId}
              time={st.displayTime}
              onClick={() => onSelectShowtime(st, movie)}
              ariaLabel={`Đặt vé phim ${movie.title} lúc ${st.displayTime}`}
            />
          ))}
        </div>
      </div>
    </article>
  );
};

/**
 * Skeleton khớp đúng bố cục: 1 khung Featured phía trên + 2 khung lưới bên dưới
 */
const ShowtimeSkeleton = () => (
  <div className="animate-pulse">
    {/* Featured Skeleton */}
    <div className="border-b border-gray-200 pb-8 mb-8 flex flex-col md:flex-row gap-6 items-start">
      <div className="w-48 sm:w-52 md:w-56 aspect-[2/3] rounded-xl bg-gray-200 shrink-0" />
      <div className="flex-1 w-full space-y-3">
        <div className="h-7 w-2/3 max-w-md rounded-lg bg-gray-200" />
        <div className="flex gap-4">
          <div className="h-4 w-44 rounded bg-gray-200" />
          <div className="h-4 w-24 rounded bg-gray-200" />
        </div>
        <div className="flex flex-wrap gap-2.5 pt-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-10 w-[76px] rounded-lg bg-gray-200" />
          ))}
        </div>
      </div>
    </div>

    {/* 2-Column Grid Skeleton */}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-8">
      {Array.from({ length: 2 }).map((_, idx) => (
        <div key={idx} className="flex gap-4 sm:gap-5 items-start">
          <div className="w-36 sm:w-44 aspect-[2/3] rounded-xl bg-gray-200 shrink-0" />
          <div className="flex-1 space-y-2.5">
            <div className="h-6 w-4/5 rounded-lg bg-gray-200" />
            <div className="h-4 w-3/4 rounded bg-gray-200" />
            <div className="flex flex-wrap gap-2 pt-2">
              {Array.from({ length: 4 }).map((__, slotIdx) => (
                <div
                  key={slotIdx}
                  className="h-10 w-[76px] rounded-lg bg-gray-200"
                />
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const Showtime = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  // 1. Đồng bộ rạp đang chọn từ Header (CinemaContext)
  const {
    selectedCinema,
    selectedCinemaId,
    loading: loadingCinemas,
  } = useCinema();

  // 2. Lấy danh sách phim NowShowing thuộc đúng rạp đang chọn (onlyWithShowtimes=true)
  const {
    items: allMovies,
    loading: loadingMovies,
    refetch: refetchMovies,
  } = useMovies({
    status: 'NowShowing',
    cinemaId: selectedCinemaId,
    onlyWithShowtimes: true,
    skip: loadingCinemas && !selectedCinemaId,
  });

  // 3. Mốc thời gian hiện tại (cập nhật mỗi 1 phút hoặc khi quay lại tab)
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [silentRefreshTick, setSilentRefreshTick] = useState(0);

  // Thanh chọn 7 ngày liên tiếp kể từ hôm nay theo giờ VN
  const dateList = useMemo(() => generateScheduleDates(7, nowTick), [nowTick]);
  const [selectedDateId, setSelectedDateId] = useState(() => dateList[0]?.id || '');

  const selectedDate = useMemo(
    () => dateList.find((d) => d.id === selectedDateId) || dateList[0],
    [dateList, selectedDateId]
  );

  // 4. Danh sách suất chiếu theo rạp & ngày đang chọn
  const [rawShowtimes, setRawShowtimes] = useState([]);
  const [loadingShowtimes, setLoadingShowtimes] = useState(true);
  const [showtimeError, setShowtimeError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  // 5. State modal xem Trailer
  const [activeTrailerMovie, setActiveTrailerMovie] = useState(null);

  const lastQueryKeyRef = useRef('');

  const retryShowtimes = useCallback(() => {
    setNowTick(Date.now());
    refetchMovies();
    setRetryCount((c) => c + 1);
  }, [refetchMovies]);

  // Tự động làm mới mỗi 1 phút và khi người dùng quay lại tab
  useEffect(() => {
    const triggerRefresh = () => {
      setNowTick(Date.now());
      setSilentRefreshTick((t) => t + 1);
      refetchMovies();
    };

    const intervalId = window.setInterval(triggerRefresh, AUTO_REFRESH_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerRefresh();
      }
    };

    window.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', triggerRefresh);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', triggerRefresh);
    };
  }, [refetchMovies]);

  // Tải toàn bộ suất chiếu Active của rạp đang chọn trong ngày đang chọn (có xử lý phân trang)
  useEffect(() => {
    let cancelled = false;
    const queryKey = `${selectedCinemaId ?? ''}|${selectedDate?.id ?? ''}|${retryCount}`;
    const isSilentRefresh =
      silentRefreshTick > 0 && lastQueryKeyRef.current === queryKey;

    const loadShowtimes = async () => {
      await Promise.resolve();
      if (cancelled) return;

      if (loadingCinemas && !selectedCinemaId) {
        setLoadingShowtimes(true);
        return;
      }

      if (!selectedCinemaId || !selectedDate?.id) {
        setRawShowtimes([]);
        setShowtimeError(null);
        setLoadingShowtimes(false);
        lastQueryKeyRef.current = queryKey;
        return;
      }

      if (!isSilentRefresh) {
        setLoadingShowtimes(true);
        setShowtimeError(null);
      }

      try {
        const baseParams = {
          cinemaId: selectedCinemaId,
          date: selectedDate.id,
          pageSize: 100,
          page: 1,
        };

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

        // Chỉ giữ suất chiếu có status === 'Active' đúng nghĩa, đúng rạp và đúng ngày
        const activeList = combined.filter((st) => {
          const normalizedStatus = String(st?.status || '').trim();
          if (normalizedStatus !== 'Active') return false;
          if (
            st.cinemaId != null &&
            Number(st.cinemaId) !== Number(selectedCinemaId)
          ) {
            return false;
          }
          const key = extractShowtimeDateKey(st);
          return key === selectedDate.id;
        });

        setRawShowtimes(activeList);
        setShowtimeError(null);
        lastQueryKeyRef.current = queryKey;
      } catch (err) {
        if (cancelled) return;
        console.error('Lỗi khi tải suất chiếu:', err);
        if (!isSilentRefresh) {
          setShowtimeError('Không thể tải danh sách suất chiếu. Vui lòng thử lại.');
          setRawShowtimes([]);
        }
      } finally {
        if (!cancelled && !isSilentRefresh) {
          setLoadingShowtimes(false);
        }
      }
    };

    loadShowtimes();
    return () => {
      cancelled = true;
    };
  }, [
    selectedCinemaId,
    selectedDate?.id,
    loadingCinemas,
    retryCount,
    silentRefreshTick,
  ]);

  // Bản đồ tra cứu nhanh thông tin phim NowShowing thuộc rạp đang chọn theo MovieID
  const movieLookup = useMemo(() => {
    const map = new Map();
    (allMovies || []).forEach((m) => {
      if (m?.status !== 'NowShowing') return;
      const mId = Number(m.movieId ?? m.id);
      if (Number.isFinite(mId)) {
        map.set(mId, m);
      }
    });
    return map;
  }, [allMovies]);

  // Gom nhóm suất chiếu Active còn mở bán (> bây giờ VN + 10 phút) theo MovieID của phim NowShowing
  const movieGroups = useMemo(() => {
    const groupsMap = new Map();

    rawShowtimes.forEach((st) => {
      if (String(st?.status || '').trim() !== 'Active') return;
      if (!isShowtimeOpenForBookingClient(st, nowTick, BOOKING_CUTOFF_MINUTES)) {
        return;
      }

      const mId = Number(st.movieId);
      if (!Number.isFinite(mId)) return;

      // Chỉ giữ các phim NowShowing thuộc rạp đang chọn
      const meta = movieLookup.get(mId);
      if (!meta || meta.status !== 'NowShowing') return;

      if (!groupsMap.has(mId)) {
        groupsMap.set(mId, {
          movieId: mId,
          movie: {
            movieId: mId,
            title: meta.title || st.movieTitle || 'Phim đang chiếu',
            posterUrl: meta.posterUrl || meta.poster || '',
            poster: meta.poster || meta.posterUrl || '',
            trailerUrl: meta.trailerUrl || '',
            ageRating: meta.ageRating || '',
            duration: meta.duration ?? meta.durationMinutes ?? 0,
            genresText: formatGenresText(meta),
          },
          showtimes: [],
        });
      }

      groupsMap.get(mId).showtimes.push({
        ...st,
        displayTime: formatShowtimeTime(st.startTime || st.startHour),
      });
    });

    const grouped = Array.from(groupsMap.values())
      .filter((group) => group.showtimes.length > 0)
      .map((group) => ({
        ...group,
        showtimes: group.showtimes.sort((a, b) =>
          a.displayTime.localeCompare(b.displayTime)
        ),
      }));

    // Khi vào từ /movie/:id/showtime: nếu phim đó không phải NowShowing hoặc không còn suất -> Empty State bình thường
    const preferredMovieId = id ? parseInt(id, 10) : null;
    if (preferredMovieId) {
      const idx = grouped.findIndex((g) => g.movieId === preferredMovieId);
      if (idx === -1) {
        return [];
      }
      if (idx > 0) {
        const [preferred] = grouped.splice(idx, 1);
        grouped.unshift(preferred);
      }
    }

    return grouped;
  }, [rawShowtimes, movieLookup, id, nowTick]);

  // Kiểm tra JWT hợp lệ (chưa hết hạn) trước khi điều hướng đặt vé
  const handleBook = useCallback(
    (st, movie) => {
      if (!movie || !selectedCinema) return;

      const resolvedPoster = resolveMediaUrl(movie.posterUrl || movie.poster);
      const bookingPayload = {
        movieId: movie.movieId,
        movieTitle: movie.title,
        moviePoster: resolvedPoster,
        theaterId: selectedCinema.cinemaId,
        theaterName: selectedCinema.cinemaName,
        theaterAddress: selectedCinema.address,
        showtimeId: st.showtimeId,
        time: st.displayTime || formatShowtimeTime(st.startTime || st.startHour),
        room: st.roomName || 'Phòng chiếu',
        date: selectedDate?.fullDateDash || '',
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
    },
    [selectedCinema, selectedDate, navigate]
  );

  const isLoading =
    loadingCinemas ||
    loadingShowtimes ||
    (loadingMovies && allMovies.length === 0);
  const featuredMovie = movieGroups[0] || null;
  const remainingMovies = movieGroups.slice(1);

  return (
    <MainLayout className="bg-[#F8F8F8] text-gray-900" footerClassName="mt-0">
      <div className="bg-[#F8F8F8] text-gray-900 min-h-screen py-8 md:py-10 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto space-y-5">
          {/* Phần đầu trang (nằm ngoài vùng cuộn để luôn hiển thị) */}
          <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1">
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 tracking-tight">
                {selectedCinema
                  ? `Lịch chiếu tại ${selectedCinema.cinemaName}`
                  : 'Lịch chiếu theo rạp'}
              </h1>
              {selectedCinema?.address && (
                <p className="mt-1 text-sm text-gray-500 flex items-center gap-1.5">
                  <MapPin className="size-4 text-[#005198] shrink-0" />
                  <span>{selectedCinema.address}</span>
                </p>
              )}
            </div>
          </header>

          {/* Khung nội dung chính: Card trắng bo góc nhẹ, đổ bóng mảnh */}
          <section className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 md:p-8">
            {/* A. Thanh chọn ngày chiếu (nằm ngoài vùng cuộn để luôn hiển thị) */}
            <div className="mb-8">
              <ShowtimeDateTabs
                dates={dateList}
                activeDateId={selectedDate?.id}
                onSelectDate={(dateId) => setSelectedDateId(dateId)}
              />
            </div>

            {/* Trạng thái Loading (Skeleton đúng bố cục 1 Featured + 2 Grid) */}
            {isLoading && <ShowtimeSkeleton />}

            {/* Trạng thái lỗi tải dữ liệu (không dùng màu đỏ) */}
            {!isLoading && showtimeError && (
              <div className="py-12 px-6 rounded-xl bg-amber-50/60 border border-amber-200 text-center space-y-3">
                <AlertCircle className="size-9 text-amber-600 mx-auto" />
                <p className="text-sm font-medium text-gray-800">
                  {showtimeError}
                </p>
                <button
                  type="button"
                  onClick={retryShowtimes}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#005198] hover:bg-[#337ABF] text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <RefreshCw className="size-3.5" />
                  Tải lại lịch chiếu
                </button>
              </div>
            )}

            {/* Trạng thái rỗng khi rạp hoặc ngày đang chọn chưa có suất chiếu */}
            {!isLoading && !showtimeError && movieGroups.length === 0 && (
              <div className="py-16 px-6 text-center space-y-3">
                <div className="size-14 rounded-full bg-[#005198]/10 text-[#005198] flex items-center justify-center mx-auto">
                  <CalendarOff className="size-7" />
                </div>
                <h2 className="text-base sm:text-lg font-bold text-gray-900">
                  Chưa có suất chiếu cho ngày {selectedDate?.fullDateSlash}
                </h2>
                <p className="text-sm text-gray-500 max-w-md mx-auto">
                  {selectedCinema
                    ? `Hiện tại ${selectedCinema.cinemaName} chưa có lịch chiếu phù hợp vào ngày này. Vui lòng chọn ngày khác hoặc đổi cụm rạp trên thanh điều hướng.`
                    : 'Hiện chưa có suất chiếu nào cho ngày đã chọn. Vui lòng chọn ngày khác hoặc chọn cụm rạp.'}
                </p>
              </div>
            )}

            {/* B. Vùng cuộn duy nhất cho toàn bộ danh sách phim (Featured + Lưới 2 cột) */}
            {!isLoading && !showtimeError && featuredMovie && (
              <div className="max-h-[70vh] overflow-y-auto pr-2 sm:pr-3 showtime-movies-scroll">
                {/* 1. Phim đầu tiên (Featured / Full-width Card) */}
                <div
                  className={cn(
                    remainingMovies.length > 0 &&
                      'border-b border-gray-200 pb-8 mb-8'
                  )}
                >
                  <ShowtimeMovieCard
                    key={featuredMovie.movieId}
                    movieGroup={featuredMovie}
                    featured
                    onOpenTrailer={setActiveTrailerMovie}
                    onSelectShowtime={handleBook}
                  />
                </div>

                {/* 2. Các phim còn lại (Lưới 2 cột desktop, 1 cột mobile) */}
                {remainingMovies.length > 0 && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-8 pb-1">
                    {remainingMovies.map((group) => (
                      <ShowtimeMovieCard
                        key={group.movieId}
                        movieGroup={group}
                        onOpenTrailer={setActiveTrailerMovie}
                        onSelectShowtime={handleBook}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Modal phát Trailer (YouTube embed 16:9 hoặc <video> cho file .mp4 nội bộ) */}
      <TrailerModal
        isOpen={Boolean(activeTrailerMovie)}
        trailerUrl={activeTrailerMovie?.trailerUrl}
        title={activeTrailerMovie?.title}
        onClose={() => setActiveTrailerMovie(null)}
      />
    </MainLayout>
  );
};

export default Showtime;
