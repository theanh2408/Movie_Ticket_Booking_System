import { useState, useEffect, useCallback, useMemo } from 'react';
import cinemaApi from '../api/cinemaApi';
import { CinemaContext } from './cinemaContextValue';

const SELECTED_CINEMA_STORAGE_KEY = 'vibe_cinema_selected_cinema_id';

const readSavedCinemaId = () => {
  try {
    const raw = localStorage.getItem(SELECTED_CINEMA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
};

const isCinemaOpened = (cinema) => {
  const status = String(cinema?.status || 'Opened').trim().toLowerCase();
  return status === 'opened' || status === 'open' || status === 'active';
};

export const CinemaProvider = ({ children }) => {
  const [cinemas, setCinemas] = useState([]);
  const [selectedCinemaId, setSelectedCinemaId] = useState(readSavedCinemaId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [refreshTick, setRefreshTick] = useState(0);

  const refetchCinemas = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadCinemas = async () => {
      try {
        const res = await cinemaApi.getCinemas();
        if (cancelled) return;
        const rawList = Array.isArray(res?.data) ? res.data : [];
        const normalized = rawList.map((c) => ({
          cinemaId: c.cinemaId,
          cinemaName: c.cinemaName || '',
          address: c.address || '',
          status: c.status || 'Opened',
          isOpened: isCinemaOpened(c),
        }));

        setCinemas(normalized);
        setError(null);

        const openedList = normalized.filter((c) => c.isOpened);
        setSelectedCinemaId((prevId) => {
          const currentValid = openedList.find((c) => c.cinemaId === prevId);
          const nextId = currentValid
            ? currentValid.cinemaId
            : openedList[0]?.cinemaId ?? normalized[0]?.cinemaId ?? null;

          try {
            if (nextId != null) {
              localStorage.setItem(SELECTED_CINEMA_STORAGE_KEY, String(nextId));
            }
          } catch {
            // no-op
          }
          return nextId;
        });
      } catch (err) {
        if (cancelled) return;
        console.error('Lỗi khi tải danh sách rạp:', err);
        setError(err?.message || 'Không thể tải danh sách rạp.');
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadCinemas();
    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  const openedCinemas = useMemo(
    () => cinemas.filter((c) => c.isOpened),
    [cinemas]
  );

  const selectedCinema = useMemo(() => {
    if (selectedCinemaId != null) {
      const matched = cinemas.find((c) => c.cinemaId === selectedCinemaId);
      if (matched) return matched;
    }
    return openedCinemas[0] || cinemas[0] || null;
  }, [cinemas, openedCinemas, selectedCinemaId]);

  const selectCinema = useCallback(
    (cinemaOrId) => {
      const targetId =
        typeof cinemaOrId === 'object' && cinemaOrId !== null
          ? Number(cinemaOrId.cinemaId ?? cinemaOrId.id)
          : Number(cinemaOrId);

      if (!Number.isInteger(targetId) || targetId <= 0) return;

      const found = cinemas.find((c) => c.cinemaId === targetId);
      if (found && !found.isOpened) return;

      setSelectedCinemaId(targetId);
      try {
        localStorage.setItem(SELECTED_CINEMA_STORAGE_KEY, String(targetId));
      } catch {
        // no-op
      }
    },
    [cinemas]
  );

  const value = useMemo(
    () => ({
      cinemas,
      openedCinemas,
      selectedCinema,
      selectedCinemaId: selectedCinema?.cinemaId ?? null,
      selectCinema,
      loading,
      error,
      refetchCinemas,
    }),
    [cinemas, openedCinemas, selectedCinema, selectCinema, loading, error, refetchCinemas]
  );

  return (
    <CinemaContext.Provider value={value}>{children}</CinemaContext.Provider>
  );
};

export default CinemaProvider;
