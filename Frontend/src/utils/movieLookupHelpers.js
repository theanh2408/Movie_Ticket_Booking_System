export function normalizeMovieStatus(rawStatus) {
  const s = String(rawStatus || '')
    .trim()
    .replace(/-/g, '_')
    .toUpperCase();
  if (s === 'ENDED') return 'ENDED';
  if (s === 'INACTIVE') return 'INACTIVE';
  if (s === 'COMINGSOON' || s === 'COMING_SOON' || s === 'UPCOMING') return 'COMING_SOON';
  return 'NOW_SHOWING';
}

export function normalizeMovieForShowtime(m) {
  const rawGenres = Array.isArray(m?.genres) ? m.genres : [];
  const genres = rawGenres
    .map((g) => (typeof g === 'string' ? g : g?.genreName || g?.name || ''))
    .filter(Boolean);

  return {
    MovieID: m.movieId ?? m.MovieID,
    Title: m.title ?? m.Title ?? '',
    Duration: m.duration ?? m.Duration ?? 0,
    ReleaseDate: m.releaseDate
      ? String(m.releaseDate).slice(0, 10)
      : m.ReleaseDate
        ? String(m.ReleaseDate).slice(0, 10)
        : '',
    Status: normalizeMovieStatus(m.status ?? m.Status),
    Genres: genres,
  };
}

/**
 * Tái sử dụng đúng quy tắc nghiệp vụ của ShowtimeService.CreateAsync:
 * - Không cho phép chọn phim đã ngừng chiếu (ENDED) hoặc tạm dừng (INACTIVE).
 * - Không cho phép chọn phim chưa có thời lượng hợp lệ (Duration <= 0).
 */
export function getMovieShowtimeEligibility(movie) {
  if (!movie) return { eligible: false, reason: 'Phim không hợp lệ' };
  if (movie.Status === 'ENDED') {
    return { eligible: false, reason: 'Phim đã ngừng chiếu, không thể xếp lịch' };
  }
  if (movie.Status === 'INACTIVE') {
    return { eligible: false, reason: 'Phim đang tạm dừng hiển thị, không thể xếp lịch' };
  }
  if (!movie.Duration || Number(movie.Duration) <= 0) {
    return { eligible: false, reason: 'Phim chưa có thời lượng hợp lệ' };
  }
  return { eligible: true, reason: '' };
}

export function formatMovieCode(movieId) {
  return `MV-${String(movieId ?? 0).padStart(4, '0')}`;
}
