import { useState, useEffect, useMemo } from 'react';
import { Film, X } from 'lucide-react';
import { MovieCard, MovieCardSkeleton } from './MovieCard';
import showtimeApi from '../api/showtimeApi';
import { cn } from '../lib/cn';

const isEndedMovie = (movie) => {
  if (!movie) return true;
  if (movie.isEnded === true) return true;
  const key = String(movie.status || '')
    .trim()
    .replace(/[-_\s]/g, '')
    .toLowerCase();
  return key === 'ended';
};

const isNowShowingMovie = (movie) => {
  if (!movie || isEndedMovie(movie)) return false;
  const key = String(movie.status || '')
    .trim()
    .replace(/[-_\s]/g, '')
    .toLowerCase();
  if (movie.isComingSoon === true || key === 'comingsoon' || key === 'upcoming') {
    return false;
  }
  return movie.isNowShowing === true || key === 'nowshowing' || key === '';
};

export const MovieCardGrid = ({
  movies = [],
  loading = false,
  skeletonCount = 8,
  cinemaId = null,
  onBuyTicket,
  emptyTitle = 'Không tìm thấy phim phù hợp',
  emptyDescription = 'Hiện chưa có phim nào để hiển thị.',
  emptyAction = null,
  className = '',
}) => {
  const [activeTrailer, setActiveTrailer] = useState(null);
  const [activeShowtimeMovieIds, setActiveShowtimeMovieIds] = useState(null);

  // Loại bỏ hoàn toàn phim Status === 'Ended' khỏi danh sách hiển thị
  const visibleMovies = useMemo(
    () => (Array.isArray(movies) ? movies.filter((m) => !isEndedMovie(m)) : []),
    [movies]
  );

  // Nếu API chưa trả kèm hasActiveShowtimes cho phim NowShowing, truy xuất 1 lần danh sách suất chiếu Active theo rạp
  const needsShowtimeCheck = useMemo(
    () =>
      visibleMovies.some(
        (m) =>
          isNowShowingMovie(m) &&
          typeof m.hasActiveShowtimes !== 'boolean' &&
          typeof m.activeShowtimeCount !== 'number' &&
          !Array.isArray(m.showtimes)
      ),
    [visibleMovies]
  );

  useEffect(() => {
    let cancelled = false;

    const loadActiveShowtimeMovieIds = async () => {
      await Promise.resolve();
      if (cancelled) return;

      if (!needsShowtimeCheck) {
        setActiveShowtimeMovieIds(null);
        return;
      }

      try {
        const params = { page: 1, pageSize: 100 };
        if (cinemaId) {
          params.cinemaId = cinemaId;
        }
        const firstRes = await showtimeApi.getShowtimes(params);
        if (cancelled) return;

        const firstData = firstRes?.data;
        let combined = Array.isArray(firstData)
          ? firstData
          : Array.isArray(firstData?.items)
            ? [...firstData.items]
            : [];

        const totalPages = Number(firstData?.totalPages || 1);
        if (totalPages > 1) {
          const rest = [];
          for (let page = 2; page <= totalPages; page++) {
            rest.push(showtimeApi.getShowtimes({ ...params, page }));
          }
          const restResponses = await Promise.all(rest);
          if (cancelled) return;
          restResponses.forEach((r) => {
            const items = Array.isArray(r?.data) ? r.data : r?.data?.items || [];
            combined = combined.concat(items);
          });
        }

        const today = new Date();
        const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

        const idSet = new Set();
        combined.forEach((st) => {
          if (!st.status || st.status === 'Active') {
            const rawDate = String(st.date || st.startTime || '').trim();
            const match = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
            if (match && match[1] < todayKey) return;
            if (st.movieId != null) idSet.add(Number(st.movieId));
          }
        });
        setActiveShowtimeMovieIds(idSet);
      } catch (err) {
        console.error('Lỗi khi kiểm tra suất chiếu khả dụng:', err);
        if (!cancelled) {
          setActiveShowtimeMovieIds(null);
        }
      }
    };

    loadActiveShowtimeMovieIds();
    return () => {
      cancelled = true;
    };
  }, [needsShowtimeCheck, cinemaId]);

  // Đóng Modal Trailer khi nhấn phím Escape
  useEffect(() => {
    if (!activeTrailer) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setActiveTrailer(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTrailer]);

  // Trạng thái đang tải (Skeleton Loading)
  if (loading) {
    return (
      <div
        className={cn(
          'grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 lg:gap-6 min-h-[420px]',
          className
        )}
      >
        {Array.from({ length: skeletonCount }).map((_, idx) => (
          <MovieCardSkeleton key={idx} />
        ))}
      </div>
    );
  }

  // Trạng thái trống
  if (visibleMovies.length === 0) {
    return (
      <div className="min-h-[420px] py-16 px-6 text-center rounded-xl bg-white border border-gray-200 shadow-sm flex flex-col items-center justify-center space-y-3">
        <Film className="size-12 text-gray-400 mx-auto" />
        <h3 className="text-base font-bold text-gray-900">{emptyTitle}</h3>
        <p className="text-xs sm:text-sm text-gray-600 max-w-md mx-auto">
          {emptyDescription}
        </p>
        {emptyAction && <div className="pt-2">{emptyAction}</div>}
      </div>
    );
  }

  return (
    <>
      <div
        className={cn(
          'grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 lg:gap-6 min-h-[420px] content-start',
          className
        )}
      >
        {visibleMovies.map((movie) => {
          const idNum = Number(movie.movieId ?? movie.id);
          let hasShowtimes;
          if (typeof movie.hasActiveShowtimes === 'boolean') {
            hasShowtimes = movie.hasActiveShowtimes;
          } else if (typeof movie.activeShowtimeCount === 'number') {
            hasShowtimes = movie.activeShowtimeCount > 0;
          } else if (activeShowtimeMovieIds instanceof Set) {
            hasShowtimes = activeShowtimeMovieIds.has(idNum);
          }

          return (
            <MovieCard
              key={movie.movieId ?? movie.id}
              movie={movie}
              hasShowtimes={hasShowtimes}
              onBuyTicket={onBuyTicket}
              onOpenTrailer={(m, embedUrl) =>
                setActiveTrailer({ title: m.title, embedUrl })
              }
            />
          );
        })}
      </div>

      {/* Modal xem nhanh Trailer YouTube dùng chung cho cả Grid */}
      {activeTrailer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Trailer ${activeTrailer.title}`}
          onClick={() => setActiveTrailer(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl aspect-video bg-black rounded-2xl overflow-hidden shadow-modal border border-white/15 animate-modal-scale"
          >
            <button
              type="button"
              onClick={() => setActiveTrailer(null)}
              aria-label="Đóng trailer"
              className="absolute top-3 right-3 z-10 size-10 rounded-full bg-black/75 text-white border border-white/15 flex items-center justify-center hover:bg-[#005198] hover:border-[#005198] transition-colors cursor-pointer"
            >
              <X className="size-5" />
            </button>
            <iframe
              src={activeTrailer.embedUrl}
              title={`${activeTrailer.title} Trailer`}
              className="size-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      )}
    </>
  );
};

export default MovieCardGrid;
