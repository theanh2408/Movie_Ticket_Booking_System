import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import showtimeApi from '../api/showtimeApi';

const MAX_SEATS = Number(import.meta.env?.VITE_MAX_SEATS_PER_BOOKING) || 8;

const getSelectionStorageKey = (showtimeId) => `vibe_selected_seats_${showtimeId}`;

const readSavedSeatIds = (showtimeId) => {
  if (!showtimeId) return [];
  try {
    const raw = sessionStorage.getItem(getSelectionStorageKey(showtimeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(Number).filter(Boolean) : [];
  } catch {
    return [];
  }
};

const writeSavedSeatIds = (showtimeId, seatIds) => {
  if (!showtimeId) return;
  try {
    if (!seatIds || seatIds.length === 0) {
      sessionStorage.removeItem(getSelectionStorageKey(showtimeId));
    } else {
      sessionStorage.setItem(getSelectionStorageKey(showtimeId), JSON.stringify(seatIds));
    }
  } catch {
    // no-op
  }
};

export const useShowtimeSeats = (showtimeId, initialRestoreSeatIds = null) => {
  const [seats, setSeats] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [warningMessage, setWarningMessage] = useState('');

  const restoreIdsRef = useRef(
    Array.isArray(initialRestoreSeatIds) && initialRestoreSeatIds.length > 0
      ? initialRestoreSeatIds.map(Number).filter(Boolean)
      : readSavedSeatIds(showtimeId)
  );
  const hasHydratedRef = useRef(false);

  // Tải danh sách ghế của suất chiếu từ Backend (chỉ đọc, không giữ ghế)
  const fetchSeats = useCallback(async () => {
    if (!showtimeId) return [];
    setLoading(true);
    setError(null);
    try {
      const res = await showtimeApi.getShowtimeSeats(showtimeId);
      const fetchedSeats =
        res && res.data && Array.isArray(res.data.seats) ? res.data.seats : [];
      setSeats(fetchedSeats);

      // Đồng bộ lại danh sách ghế đang chọn với trạng thái thực tế từ DB
      setSelectedSeats((prevSelected) => {
        const desiredIds = !hasHydratedRef.current
          ? restoreIdsRef.current
          : prevSelected.map((s) => Number(s.seatId));

        hasHydratedRef.current = true;

        if (!desiredIds || desiredIds.length === 0) {
          return [];
        }

        const desiredSet = new Set(desiredIds.map(Number));
        const stillAvailable = fetchedSeats
          .filter(
            (s) =>
              desiredSet.has(Number(s.seatId)) &&
              String(s.status || '').trim().toLowerCase() === 'available'
          )
          .slice(0, MAX_SEATS);

        writeSavedSeatIds(
          showtimeId,
          stillAvailable.map((s) => Number(s.seatId))
        );
        return stillAvailable;
      });

      return fetchedSeats;
    } catch (err) {
      console.error('Lỗi khi tải sơ đồ ghế:', err);
      setError(err?.message || 'Không thể tải sơ đồ ghế cho suất chiếu này.');
      setSeats([]);
      return [];
    } finally {
      setLoading(false);
    }
  }, [showtimeId]);

  useEffect(() => {
    hasHydratedRef.current = false;
    restoreIdsRef.current =
      Array.isArray(initialRestoreSeatIds) && initialRestoreSeatIds.length > 0
        ? initialRestoreSeatIds.map(Number).filter(Boolean)
        : readSavedSeatIds(showtimeId);

    let cancelled = false;
    const init = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setWarningMessage('');
      await fetchSeats();
    };

    init();
    return () => {
      cancelled = true;
    };
  }, [showtimeId, fetchSeats, initialRestoreSeatIds]);

  // Phân nhóm ghế theo hàng (Row: A, B, C...)
  const { rows, seatsByRow, maxCols } = useMemo(() => {
    const rowMap = {};
    let maxColNum = 8;

    seats.forEach((seat) => {
      const row = seat.seatNumber?.charAt(0) || 'A';
      const colNum = parseInt(seat.seatNumber?.slice(1), 10) || 1;
      if (colNum > maxColNum) maxColNum = colNum;

      if (!rowMap[row]) {
        rowMap[row] = [];
      }
      rowMap[row].push(seat);
    });

    const sortedRows = Object.keys(rowMap).sort();
    sortedRows.forEach((r) => {
      rowMap[r].sort((a, b) => {
        const colA = parseInt(a.seatNumber?.slice(1), 10) || 0;
        const colB = parseInt(b.seatNumber?.slice(1), 10) || 0;
        return colA - colB;
      });
    });

    return {
      rows: sortedRows,
      seatsByRow: rowMap,
      maxCols: maxColNum,
    };
  }, [seats]);

  const selectedSeatNumbers = useMemo(
    () => selectedSeats.map((s) => s.seatNumber),
    [selectedSeats]
  );

  const totalPrice = useMemo(
    () => selectedSeats.reduce((sum, s) => sum + (s.price || 0), 0),
    [selectedSeats]
  );

  // Chọn hoặc bỏ chọn một ghế (chỉ lưu state + sessionStorage, không ghi DB)
  const toggleSeat = useCallback(
    (seatOrNumber) => {
      setWarningMessage('');

      const targetSeat =
        typeof seatOrNumber === 'string'
          ? seats.find((s) => s.seatNumber === seatOrNumber)
          : seatOrNumber;

      if (!targetSeat) return;

      const rawStatus = (targetSeat.status || '').trim();
      const isAvailable = rawStatus.toLowerCase() === 'available';
      const isHeld = rawStatus.toLowerCase() === 'held';

      if (!isAvailable) {
        setWarningMessage(
          isHeld
            ? `Ghế ${targetSeat.seatNumber} đang được người khác giữ chỗ tạm thời.`
            : `Ghế ${targetSeat.seatNumber} đã được đặt.`
        );
        return;
      }

      setSelectedSeats((prev) => {
        const isAlreadySelected = prev.some(
          (s) => s.seatId === targetSeat.seatId || s.seatNumber === targetSeat.seatNumber
        );

        let next;
        if (isAlreadySelected) {
          next = prev.filter(
            (s) => s.seatId !== targetSeat.seatId && s.seatNumber !== targetSeat.seatNumber
          );
        } else {
          if (prev.length >= MAX_SEATS) {
            setWarningMessage(
              `Bạn chỉ có thể chọn tối đa ${MAX_SEATS} ghế trong một lượt đặt vé!`
            );
            return prev;
          }
          next = [...prev, targetSeat];
        }

        writeSavedSeatIds(
          showtimeId,
          next.map((s) => Number(s.seatId))
        );
        return next;
      });
    },
    [seats, showtimeId]
  );

  // Bỏ chọn các ghế bị người khác giữ/đặt khi nhận 409 Conflict
  const removeSeatIds = useCallback(
    (seatIdsToRemove = []) => {
      if (!Array.isArray(seatIdsToRemove) || seatIdsToRemove.length === 0) return;
      const removeSet = new Set(seatIdsToRemove.map(Number));
      setSelectedSeats((prev) => {
        const next = prev.filter((s) => !removeSet.has(Number(s.seatId)));
        writeSavedSeatIds(
          showtimeId,
          next.map((s) => Number(s.seatId))
        );
        return next;
      });
    },
    [showtimeId]
  );

  const clearSelectedSeats = useCallback(() => {
    setSelectedSeats([]);
    writeSavedSeatIds(showtimeId, []);
    setWarningMessage('');
  }, [showtimeId]);

  return {
    seats,
    rows,
    seatsByRow,
    maxCols,
    selectedSeats,
    selectedSeatNumbers,
    totalPrice,
    maxSeats: MAX_SEATS,
    warningMessage,
    setWarningMessage,
    toggleSeat,
    removeSeatIds,
    clearSelectedSeats,
    loading,
    error,
    refetch: fetchSeats,
  };
};

export default useShowtimeSeats;
