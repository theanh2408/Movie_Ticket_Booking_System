import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Ticket, Film, X } from 'lucide-react';
import { cn } from '../lib/cn';
import { toYouTubeEmbedUrl } from '../utils/youtube';

const resolveStatusKey = (movie) =>
  String(movie?.status || '')
    .trim()
    .replace(/[-_\s]/g, '')
    .toLowerCase();

const formatGenres = (movie) => {
  if (Array.isArray(movie?.genres) && movie.genres.length > 0) {
    const names = movie.genres
      .map((g) => (typeof g === 'object' && g !== null ? g.genreName || g.name || '' : g))
      .filter(Boolean);
    if (names.length > 0) return names.join(', ');
  }
  if (typeof movie?.genre === 'string' && movie.genre.trim()) {
    return movie.genre.replace(/\s*•\s*/g, ', ').trim();
  }
  return 'Đang cập nhật';
};

/**
 * Skeleton Loading cho thẻ phim khi đang chờ API GET /api/movies
 */
export const MovieCardSkeleton = ({ className = '' }) => (
  <div
    className={cn(
      'flex flex-col justify-between h-full bg-white border border-gray-200 rounded-xl p-3 shadow-sm animate-pulse',
      className
    )}
  >
    <div>
      <div className="w-full aspect-[2/3] rounded-lg bg-gray-200" />
      <div className="mt-3 h-5 w-4/5 rounded-md bg-gray-200" />
      <div className="mt-2 space-y-1.5">
        <div className="h-3.5 w-11/12 rounded bg-gray-200" />
        <div className="h-3.5 w-1/2 rounded bg-gray-200" />
      </div>
    </div>
    <div className="pt-4">
      <div className="h-10 w-full rounded-lg bg-gray-200" />
    </div>
  </div>
);

export const MovieCard = ({
  movie,
  hasShowtimes,
  onOpenTrailer,
  onBuyTicket,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const [localTrailerOpen, setLocalTrailerOpen] = useState(false);

  if (!movie) return null;

  const statusKey = resolveStatusKey(movie);
  const isEnded = movie.isEnded === true || statusKey === 'ended';
  // Không hiển thị các phim đã ngừng chiếu (Ended) ở giao diện người dùng
  if (isEnded) return null;

  const isComingSoon =
    movie.isComingSoon === true ||
    statusKey === 'comingsoon' ||
    statusKey === 'upcoming';

  const isNowShowing =
    !isComingSoon &&
    (movie.isNowShowing === true || statusKey === 'nowshowing' || statusKey === '');

  const movieId = movie.movieId ?? movie.id;
  const detailPath = `/movies/${movieId}`;
  const posterUrl = (movie.posterUrl || movie.poster || '').trim();
  const showPosterImage = Boolean(posterUrl) && !imgError;
  const trailerUrl = (movie.trailerUrl || '').trim();
  const trailerEmbedUrl = toYouTubeEmbedUrl(trailerUrl);
  const ageRating = (movie.ageRating || '').trim();
  const duration = movie.duration ?? movie.durationMinutes ?? 0;
  const genreText = formatGenres(movie);

  // Xác định phim có suất chiếu Active hay không (nếu NowShowing mà không có suất chiếu -> ẩn nút MUA VÉ)
  const resolvedHasShowtimes = (() => {
    if (typeof hasShowtimes === 'boolean') return hasShowtimes;
    if (typeof movie.hasActiveShowtimes === 'boolean') return movie.hasActiveShowtimes;
    if (typeof movie.activeShowtimeCount === 'number') return movie.activeShowtimeCount > 0;
    if (Array.isArray(movie.showtimes)) {
      return movie.showtimes.some((s) => !s?.status || s.status === 'Active');
    }
    return true;
  })();

  const showBuyButton = isNowShowing && resolvedHasShowtimes;

  const handleTrailerClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!trailerEmbedUrl) return;
    if (typeof onOpenTrailer === 'function') {
      onOpenTrailer(movie, trailerEmbedUrl);
    } else {
      setLocalTrailerOpen(true);
    }
  };

  return (
    <>
      <article
        className={cn(
          'group flex flex-col justify-between h-full bg-white border border-gray-200 rounded-xl p-3 shadow-sm hover:shadow-md transition-shadow',
          className
        )}
      >
        <div>
          {/* 1. Poster Card */}
          <div className="relative w-full aspect-[2/3] rounded-lg overflow-hidden bg-gray-100">
            <Link
              to={detailPath}
              className="block size-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005198] rounded-lg"
              aria-label={`Xem chi tiết phim ${movie.title}`}
            >
              {showPosterImage ? (
                <img
                  src={posterUrl}
                  alt={movie.title}
                  loading="lazy"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gray-100 text-gray-400">
                  <Film className="size-10" />
                  <span className="text-xs font-medium text-gray-500">Chưa có poster</span>
                </div>
              )}
            </Link>

            {/* Nhãn độ tuổi (AgeRating) — góc trên bên trái, nền cam, chữ trắng */}
            {ageRating && (
              <span className="absolute top-3 left-3 z-10 px-2.5 py-0.5 rounded-md bg-orange-500 text-white text-xs font-bold tracking-wide shadow-md pointer-events-none">
                {ageRating}
              </span>
            )}

            {/* Nút tròn xem nhanh Trailer YouTube */}
            {trailerEmbedUrl && (
              <button
                type="button"
                onClick={handleTrailerClick}
                aria-label={`Xem trailer phim ${movie.title}`}
                title="Xem trailer"
                className="absolute inset-0 m-auto size-12 rounded-full bg-black/55 backdrop-blur-sm border border-white/30 text-white flex items-center justify-center opacity-70 group-hover:opacity-100 group-hover:scale-110 hover:bg-[#005198] hover:border-[#005198] transition-all duration-300 shadow-xl cursor-pointer z-10"
              >
                <Play className="size-5 fill-current ml-0.5" />
              </button>
            )}
          </div>

          {/* 2. Tên phim */}
          <h3 className="mt-3">
            <Link
              to={detailPath}
              title={movie.title}
              className="block truncate text-base md:text-lg text-[#005198] font-extrabold tracking-tight hover:text-[#003D73] transition-colors"
            >
              {movie.title}
            </Link>
          </h3>

          {/* 3 & 4. Thể loại & Thời lượng */}
          <div className="mt-1.5 space-y-1 text-xs md:text-sm">
            <p className="truncate text-[#593340] font-medium" title={genreText}>
              <strong className="text-gray-900 font-bold">Thể loại:</strong> {genreText}
            </p>
            <p className="text-[#593340] font-medium">
              <strong className="text-gray-900 font-bold">Thời lượng:</strong>{' '}
              {duration > 0 ? `${duration} phút` : 'Đang cập nhật'}
            </p>
          </div>
        </div>

        {/* 5. Nút Mua vé (chỉ hiện với NowShowing có suất chiếu Active) */}
        {showBuyButton && (
          <div className="pt-4">
            {typeof onBuyTicket === 'function' ? (
              <button
                type="button"
                onClick={() => onBuyTicket(movie)}
                className="w-full py-2.5 px-4 bg-[#005198] hover:bg-[#003D73] active:scale-[0.98] text-white font-semibold text-sm tracking-wide uppercase rounded-lg flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <Ticket className="size-4 shrink-0" />
                <span>MUA VÉ</span>
              </button>
            ) : (
              <Link
                to={detailPath}
                className="w-full py-2.5 px-4 bg-[#005198] hover:bg-[#003D73] active:scale-[0.98] text-white font-semibold text-sm tracking-wide uppercase rounded-lg flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <Ticket className="size-4 shrink-0" />
                <span>MUA VÉ</span>
              </Link>
            )}
          </div>
        )}
      </article>

      {/* Fallback Trailer Modal khi dùng MovieCard độc lập ngoài MovieCardGrid */}
      {localTrailerOpen && trailerEmbedUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Trailer ${movie.title}`}
          onClick={() => setLocalTrailerOpen(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl aspect-video bg-black rounded-2xl overflow-hidden shadow-modal border border-white/15 animate-modal-scale"
          >
            <button
              type="button"
              onClick={() => setLocalTrailerOpen(false)}
              aria-label="Đóng trailer"
              className="absolute top-3 right-3 z-10 size-10 rounded-full bg-black/75 text-white border border-white/15 flex items-center justify-center hover:bg-[#005198] hover:border-[#005198] transition-colors cursor-pointer"
            >
              <X className="size-5" />
            </button>
            <iframe
              src={trailerEmbedUrl}
              title={`${movie.title} Trailer`}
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

export default MovieCard;
