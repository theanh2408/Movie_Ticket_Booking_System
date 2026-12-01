import { useState, useEffect, useCallback } from 'react';
import movieApi from '../api/movieApi';

export const normalizeMovieStatus = (status) => {
  const key = String(status || '')
    .trim()
    .replace(/[-_\s]/g, '')
    .toLowerCase();
  if (key === 'comingsoon' || key === 'upcoming') return 'ComingSoon';
  if (key === 'nowshowing') return 'NowShowing';
  if (key === 'ended') return 'Ended';
  return '';
};

export const useMovies = (filters = {}) => {
  const [items, setItems] = useState([]);
  const [genres, setGenres] = useState([]);
  const [genresLoading, setGenresLoading] = useState(true);
  const [genresError, setGenresError] = useState(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [internalPage, setInternalPage] = useState(filters.page || 1);
  const [internalPageSize, setInternalPageSize] = useState(filters.pageSize || 10);
  const [internalSearch, setInternalSearch] = useState(filters.search || '');
  const [internalGenreId, setInternalGenreId] = useState(filters.genreId || null);
  const [internalStatus, setInternalStatus] = useState(filters.status || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const activeStatus = filters.status !== undefined ? filters.status : internalStatus;
  const activeSearch = filters.search !== undefined ? filters.search : internalSearch;
  const activeGenreId = filters.genreId !== undefined ? filters.genreId : internalGenreId;
  const activeGenreIdsKey = Array.isArray(filters.genreIds)
    ? [...new Set(filters.genreIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))]
        .sort((a, b) => a - b)
        .join(',')
    : '';
  const activeCinemaId = filters.cinemaId !== undefined ? filters.cinemaId : null;
  const activeOnlyWithShowtimes = Boolean(filters.onlyWithShowtimes);
  const skipFetch = Boolean(filters.skip);
  const activePage = filters.page !== undefined ? filters.page : internalPage;
  const activePageSize = filters.pageSize !== undefined ? filters.pageSize : internalPageSize;

  // Chuẩn hóa dữ liệu phim theo quy định Status: ComingSoon, NowShowing, Ended
  const normalizeMovie = useCallback((m) => {
    const normalizedStatus = normalizeMovieStatus(m.status) || 'NowShowing';
    const isComingSoon = normalizedStatus === 'ComingSoon';
    const isNowShowing = normalizedStatus === 'NowShowing';
    const isEnded = normalizedStatus === 'Ended';
    const normalizedStatusTab = isComingSoon
      ? 'coming-soon'
      : isEnded
      ? 'ended'
      : 'now-showing';

    return {
      ...m,
      id: m.movieId ?? m.id,
      movieId: m.movieId ?? m.id,
      poster: m.posterUrl || m.poster || '',
      posterUrl: m.posterUrl || m.poster || '',
      backdrop: m.posterUrl || m.poster || '',
      duration: m.durationMinutes ?? m.duration ?? 0,
      durationMinutes: m.durationMinutes ?? m.duration ?? 0,
      synopsis: m.description || m.synopsis || '',
      description: m.description || m.synopsis || '',
      genre: Array.isArray(m.genres) && m.genres.length > 0
        ? m.genres.map((g) => (typeof g === 'object' && g !== null ? (g.genreName || g.name || '') : g)).filter(Boolean).join(', ')
        : (typeof m.genre === 'string' && m.genre.trim() ? m.genre : ''),
      ageRating: m.ageRating || '',
      releaseDate: m.releaseDate || '',
      trailerUrl: m.trailerUrl || '',
      status: normalizedStatus,
      statusTab: normalizedStatusTab,
      isNowShowing,
      isComingSoon,
      isEnded,
      hasActiveShowtimes: m.hasActiveShowtimes,
    };
  }, []);

  const [refreshTick, setRefreshTick] = useState(0);

  const refetchMovies = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const loadGenres = async () => {
      setGenresLoading(true);
      setGenresError(null);
      try {
        const res = await movieApi.getGenres({ signal: controller.signal });
        if (!cancelled && !controller.signal.aborted && res && res.data) {
          setGenres(res.data);
        }
      } catch (err) {
        if (
          cancelled ||
          controller.signal.aborted ||
          err?.name === 'CanceledError' ||
          err?.name === 'AbortError' ||
          err?.code === 'ERR_CANCELED'
        ) {
          return;
        }
        console.error('Lỗi khi tải danh sách thể loại:', err);
        setGenresError(err?.message || 'Không thể tải danh sách thể loại.');
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setGenresLoading(false);
        }
      }
    };
    loadGenres();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    const loadMovies = async () => {
      await Promise.resolve();
      if (cancelled || controller.signal.aborted) return;

      if (skipFetch) {
        setLoading(true);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const params = {
          page: activePage,
          pageSize: activePageSize,
        };

        if (activeSearch && activeSearch.trim()) {
          params.name = activeSearch.trim();
        }

        if (activeGenreIdsKey) {
          params.genreIds = activeGenreIdsKey;
        } else if (activeGenreId) {
          params.genreId = activeGenreId;
        }

        const normalizedStatusParam = activeStatus
          ? normalizeMovieStatus(activeStatus) || activeStatus
          : '';

        if (normalizedStatusParam) {
          params.status = normalizedStatusParam;
        }

        // Chỉ lọc theo cinemaId khi không phải phim ComingSoon
        if (activeCinemaId && normalizedStatusParam !== 'ComingSoon') {
          params.cinemaId = activeCinemaId;
        }

        if (activeOnlyWithShowtimes) {
          params.onlyWithShowtimes = true;
        }

        const res = await movieApi.getMovies(params, { signal: controller.signal });
        if (cancelled || controller.signal.aborted) return;
        if (res && res.data) {
          const rawItems = Array.isArray(res.data) ? res.data : (res.data?.items || []);
          setItems(rawItems.map(normalizeMovie));
          setTotalItems(res.data.totalItems || rawItems.length);
          setTotalPages(res.data.totalPages || 1);
        } else {
          setItems([]);
          setTotalItems(0);
          setTotalPages(1);
        }
      } catch (err) {
        if (
          cancelled ||
          controller.signal.aborted ||
          err?.name === 'CanceledError' ||
          err?.name === 'AbortError' ||
          err?.code === 'ERR_CANCELED'
        ) {
          return;
        }
        console.error('Lỗi khi tải danh sách phim:', err);
        setError(err?.message || 'Không thể kết nối đến máy chủ để tải danh sách phim.');
        setItems([]);
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadMovies();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    activePage,
    activePageSize,
    activeSearch,
    activeGenreId,
    activeGenreIdsKey,
    activeStatus,
    activeCinemaId,
    activeOnlyWithShowtimes,
    skipFetch,
    normalizeMovie,
    refreshTick,
  ]);

  const resetFilters = useCallback(() => {
    setInternalSearch('');
    setInternalGenreId(null);
    setInternalStatus('');
    setInternalPage(1);
  }, []);

  return {
    items,
    genres,
    genresLoading,
    genresError,
    totalItems,
    totalPages,
    page: activePage,
    setPage: setInternalPage,
    pageSize: activePageSize,
    setPageSize: setInternalPageSize,
    search: activeSearch,
    setSearch: setInternalSearch,
    genreId: activeGenreId,
    setGenreId: setInternalGenreId,
    status: activeStatus,
    setStatus: setInternalStatus,
    loading,
    error,
    refetch: refetchMovies,
    resetFilters,
  };
};

export default useMovies;
