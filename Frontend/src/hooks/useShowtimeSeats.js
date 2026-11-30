import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSeatPolling } from './useSeatPolling';

const MAX_SEATS = Number(import.meta.env?.VITE_MAX_SEATS_PER_BOOKING) || 8;
const SEAT_CHANGE_ANIMATION_MS = 350;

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

export const useShowtimeSeats = (
  showtimeId,
  initialRestoreSeatIds = null,
  options = {}
) => {
  const { enabled = true, onSeatsTaken } = options || {};

  const [selectedSeats, setSelectedSeats] = useState([]);
  const [warningMessage, setWarningMessage] = useState('');
  const [changedSeatIds, setChangedSeatIds] = useState(() => new Set());

  const selectedSeatsRef = useRef([]);
  const hasHydratedRef = useRef(false);
  const changeAnimTimerRef = useRef(null);
  const onSeatsTakenRef = useRef(onSeatsTaken);

  useEffect(() => {
    onSeatsTakenRef.current = onSeatsTaken;
  }, [onSeatsTaken]);

  const restoreIdsRef = useRef(
    Array.isArray(initialRestoreSeatIds) && initialRestoreSeatIds.length > 0
      ? initialRestoreSeatIds.map(Number).filter(Boolean)
      : readSavedSeatIds(showtimeId)
  );

  // Reset trạng thái chọn cục bộ khi đổi suất chiếu
  useEffect(() => {
    hasHydratedRef.current = false;
    selectedSeatsRef.current = [];
    restoreIdsRef.current =
      Array.isArray(initialRestoreSeatIds) && initialRestoreSeatIds.length > 0
        ? initialRestoreSeatIds.map(Number).filter(Boolean)
        : readSavedSeatIds(showtimeId);

    Promise.resolve().then(() => {
      setSelectedSeats([]);
      setWarningMessage('');
      setChangedSeatIds(new Set());
    });

    return () => {
      if (changeAnimTimerRef.current) {
        clearTimeout(changeAnimTimerRef.current);
        changeAnimTimerRef.current = null;
      }
    };
  }, [showtimeId, initialRestoreSeatIds]);

  const handleSeatsUpdate = useCallback(
    (fetchedSeats, { prevSeats = [], isInitial = false } = {}) => {
      // 1. Đánh dấu các ghế vừa đổi trạng thái giữa 2 lần polling để chạy hiệu ứng ~300ms
      if (!isInitial && Array.isArray(prevSeats) && prevSeats.length > 0) {
        const prevStatusMap = new Map(
          prevSeats.map((s) => [Number(s.seatId), String(s.status || '').trim().toLowerCase()])
        );
        const changed = new Set();
        fetchedSeats.forEach((seat) => {
          const seatId = Number(seat.seatId);
          const prevStatus = prevStatusMap.get(seatId);
          const nextStatus = String(seat.status || '').trim().toLowerCase();
          if (prevStatus && prevStatus !== nextStatus) {
            changed.add(seatId);
          }
        });

        if (changed.size > 0) {
          setChangedSeatIds(changed);
          if (changeAnimTimerRef.current) {
            clearTimeout(changeAnimTimerRef.current);
          }
          changeAnimTimerRef.current = setTimeout(() => {
            changeAnimTimerRef.current = null;
            setChangedSeatIds(new Set());
          }, SEAT_CHANGE_ANIMATION_MS);
        }
      }

      // 2. Khôi phục lần đầu hoặc đối chiếu ghế đang chọn với dữ liệu mới nhất từ server
      const fetchedById = new Map(fetchedSeats.map((s) => [Number(s.seatId), s]));

      if (!hasHydratedRef.current) {
        hasHydratedRef.current = true;
        const desiredIds =
          restoreIdsRef.current.length > 0
            ? restoreIdsRef.current
            : readSavedSeatIds(showtimeId);

        if (!desiredIds || desiredIds.length === 0) {
          selectedSeatsRef.current = [];
          setSelectedSeats([]);
          return;
        }

        const desiredSet = new Set(desiredIds.map(Number));
        const stillAvailable = fetchedSeats
          .filter(
            (s) =>
              desiredSet.has(Number(s.seatId)) &&
              String(s.status || '').trim().toLowerCase() === 'available'
          )
          .slice(0, MAX_SEATS);

        selectedSeatsRef.current = stillAvailable;
        writeSavedSeatIds(
          showtimeId,
          stillAvailable.map((s) => Number(s.seatId))
        );
        setSelectedSeats(stillAvailable);
        return;
      }

      const currentSelected = selectedSeatsRef.current;
      if (currentSelected.length === 0) return;

      const stillAvailable = [];
      const takenSeatNumbers = [];

      currentSelected.forEach((selected) => {
        const latest = fetchedById.get(Number(selected.seatId));
        const latestStatus = String(latest?.status || '').trim().toLowerCase();
        if (latest && latestStatus === 'available') {
          stillAvailable.push(latest);
        } else {
          takenSeatNumbers.push(latest?.seatNumber || selected.seatNumber);
        }
      });

      const selectionChanged =
        takenSeatNumbers.length > 0 ||
        stillAvailable.length !== currentSelected.length ||
        stillAvailable.some((s, idx) => s.price !== currentSelected[idx]?.price);

      if (selectionChanged) {
        selectedSeatsRef.current = stillAvailable;
        writeSavedSeatIds(
          showtimeId,
          stillAvailable.map((s) => Number(s.seatId))
        );
        setSelectedSeats(stillAvailable);
      }

      if (takenSeatNumbers.length > 0 && typeof onSeatsTakenRef.current === 'function') {
        onSeatsTakenRef.current(takenSeatNumbers);
      }
    },
    [showtimeId]
  );

  const {
    seats,
    showtimeStatus,
    showtimeInfo,
    serverTime,
    loading,
    isRefreshing,
    error,
    pollWarning,
    lastUpdatedAt,
    refetch,
  } = useSeatPolling(showtimeId, {
    enabled,
    onSeatsUpdate: handleSeatsUpdate,
  });

  const isShowtimeClosed = Boolean(
    showtimeStatus && String(showtimeStatus).trim().toLowerCase() !== 'active'
  );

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

      if (isShowtimeClosed) {
        setWarningMessage('Suất chiếu đã đóng đặt vé.');
        return;
      }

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
            ? `Ghế ${targetSeat.seatNumber} đang được người khác giữ, có thể trống lại sau.`
            : `Ghế ${targetSeat.seatNumber} đã được đặt.`
        );
        return;
      }

      const prev = selectedSeatsRef.current;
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
          return;
        }
        next = [...prev, targetSeat];
      }

      selectedSeatsRef.current = next;
      writeSavedSeatIds(
        showtimeId,
        next.map((s) => Number(s.seatId))
      );
      setSelectedSeats(next);
    },
    [seats, showtimeId, isShowtimeClosed]
  );

  // Bỏ chọn các ghế bị người khác giữ/đặt khi nhận 409 Conflict
  const removeSeatIds = useCallback(
    (seatIdsToRemove = []) => {
      if (!Array.isArray(seatIdsToRemove) || seatIdsToRemove.length === 0) return;
      const removeSet = new Set(seatIdsToRemove.map(Number));
      const next = selectedSeatsRef.current.filter(
        (s) => !removeSet.has(Number(s.seatId))
      );
      selectedSeatsRef.current = next;
      writeSavedSeatIds(
        showtimeId,
        next.map((s) => Number(s.seatId))
      );
      setSelectedSeats(next);
    },
    [showtimeId]
  );

  const clearSelectedSeats = useCallback(() => {
    selectedSeatsRef.current = [];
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
    showtimeStatus,
    showtimeInfo,
    isShowtimeClosed,
    serverTime,
    warningMessage,
    setWarningMessage,
    toggleSeat,
    removeSeatIds,
    clearSelectedSeats,
    loading,
    isRefreshing,
    error,
    pollWarning,
    lastUpdatedAt,
    changedSeatIds,
    refetch,
  };
};

export default useShowtimeSeats;
