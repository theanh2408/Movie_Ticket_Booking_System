import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import showtimeApi from '../api/showtimeApi';
import { waitForPendingSeatReleases } from '../utils/checkoutHold';

/**
 * Chu kỳ Short Polling mặc định cho sơ đồ ghế (5 giây).
 * Lưu ý kiến trúc:
 * - Hook này được tách hoàn toàn khỏi component hiển thị để phục vụ đồ án demo ít người dùng (chỉ dùng Short Polling).
 * - Nếu sau này hệ thống mở rộng quy mô nhiều người dùng đồng thời, chỉ cần thay thế tầng triển khai bên trong
 *   hook này bằng SignalR/WebSocket mà không phải sửa UI trang chọn ghế.
 */
export const SEAT_POLL_INTERVAL_MS =
  Number(import.meta.env?.VITE_SEAT_POLL_INTERVAL_MS) || 5000;

export const SEAT_POLL_BACKOFF_STEPS_MS = [
  SEAT_POLL_INTERVAL_MS,
  Math.max(SEAT_POLL_INTERVAL_MS * 2, 10000),
  Math.max(SEAT_POLL_INTERVAL_MS * 4, 20000),
  30000,
];

const isAbortError = (err) =>
  axios.isCancel(err) ||
  err?.name === 'CanceledError' ||
  err?.name === 'AbortError' ||
  err?.code === 'ERR_CANCELED';

const isRetryablePollError = (err) => {
  const status = err?.status ?? err?.response?.status;
  // Lỗi mạng (không có HTTP status) hoặc lỗi server 5xx
  if (!status || status >= 500) {
    return true;
  }
  return false;
};

const normalizeStatus = (status) => String(status || '').trim();

const extractShowtimeInfo = (payload) => {
  if (!payload || typeof payload !== 'object') return null;
  const hasMetadata =
    payload.movieTitle != null ||
    payload.cinemaName != null ||
    payload.roomName != null ||
    payload.posterUrl != null ||
    payload.duration != null ||
    payload.ageRating != null ||
    Array.isArray(payload.genres) ||
    payload.date != null ||
    payload.startHour != null;

  if (!hasMetadata) return null;

  return {
    showtimeId: payload.showtimeId ?? null,
    movieId: payload.movieId ?? null,
    movieTitle: payload.movieTitle || '',
    genres: Array.isArray(payload.genres) ? payload.genres.filter(Boolean) : [],
    duration: payload.duration ?? null,
    ageRating: payload.ageRating || '',
    posterUrl: payload.posterUrl || '',
    cinemaId: payload.cinemaId ?? null,
    cinemaName: payload.cinemaName || '',
    roomId: payload.roomId ?? null,
    roomName: payload.roomName || '',
    date: payload.date || '',
    startHour: payload.startHour || '',
    startTime: payload.startTime || null,
    basePrice: payload.basePrice ?? null,
  };
};

const buildSeatsSignature = (seats = []) =>
  seats
    .map(
      (s) =>
        `${Number(s.seatId)}:${s.seatNumber || ''}:${normalizeStatus(s.status)}:${
          s.heldByMe ? 1 : 0
        }:${Number(s.price) || 0}`
    )
    .join('|');

export const useSeatPolling = (showtimeId, options = {}) => {
  const { enabled = true, onSeatsUpdate } = options || {};

  const [seats, setSeats] = useState([]);
  const [showtimeStatus, setShowtimeStatus] = useState('Active');
  const [showtimeInfo, setShowtimeInfo] = useState(null);
  const [serverTime, setServerTime] = useState(null);
  const [loading, setLoading] = useState(Boolean(showtimeId && enabled));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [pollWarning, setPollWarning] = useState('');
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  const onSeatsUpdateRef = useRef(onSeatsUpdate);
  useEffect(() => {
    onSeatsUpdateRef.current = onSeatsUpdate;
  }, [onSeatsUpdate]);

  const timerRef = useRef(null);
  const abortControllerRef = useRef(null);
  const etagRef = useRef(null);
  const lastSignatureRef = useRef('');
  const hasLoadedOnceRef = useRef(false);
  const backoffIndexRef = useRef(0);
  const stoppedRef = useRef(false);
  const inFlightRef = useRef(false);
  const epochRef = useRef(0);
  const latestSeatsRef = useRef([]);

  const clearScheduledTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const abortInFlightRequest = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    inFlightRef.current = false;
  }, []);

  const scheduleNextRef = useRef(null);
  const executeFetchRef = useRef(null);

  useEffect(() => {
    const currentEpoch = ++epochRef.current;

    // Reset các biến phiên làm việc khi showtimeId hoặc enabled thay đổi
    clearScheduledTimer();
    abortInFlightRequest();
    etagRef.current = null;
    lastSignatureRef.current = '';
    hasLoadedOnceRef.current = false;
    backoffIndexRef.current = 0;
    stoppedRef.current = false;
    latestSeatsRef.current = [];

    if (!showtimeId || !enabled) {
      scheduleNextRef.current = null;
      executeFetchRef.current = null;
      return undefined;
    }

    let isDisposed = false;

    const isStillActive = () => !isDisposed && epochRef.current === currentEpoch;

    const scheduleNext = (delayMs) => {
      clearScheduledTimer();
      if (!isStillActive() || stoppedRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }

      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        if (!isStillActive() || stoppedRef.current) return;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          return;
        }
        executeFetch({ isManual: false, skipEtag: false });
      }, delayMs);
    };

    const executeFetch = async ({ isManual = false, skipEtag = false } = {}) => {
      if (!isStillActive()) return [];

      // Hủy lịch chờ hiện có để tránh 2 chu kỳ chạy song song
      clearScheduledTimer();

      if (inFlightRef.current) {
        if (!isManual) {
          return latestSeatsRef.current;
        }
        // Khi người dùng bấm Tải lại / gọi refetch() sau thao tác -> hủy request cũ để lấy trạng thái mới nhất ngay
        abortInFlightRequest();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      inFlightRef.current = true;

      const isInitialFetch = !hasLoadedOnceRef.current;
      if (isInitialFetch) {
        setLoading(true);
        setError(null);
      } else {
        setIsRefreshing(true);
      }

      try {
        // Đợi các request nhả ghế từ bước 3 hoàn tất trước khi tải sơ đồ (tránh race condition khi bấm Back)
        await waitForPendingSeatReleases(showtimeId);
        if (!isStillActive() || controller.signal.aborted) {
          return latestSeatsRef.current;
        }

        const response = await showtimeApi.getShowtimeSeats(showtimeId, {
          signal: controller.signal,
          etag: skipEtag ? null : etagRef.current,
          withMeta: true,
        });

        if (!isStillActive() || controller.signal.aborted) {
          return latestSeatsRef.current;
        }

        // Thành công -> khôi phục chu kỳ 5 giây và xóa cảnh báo mạng
        backoffIndexRef.current = 0;
        setPollWarning('');
        setError(null);
        setLastUpdatedAt(new Date());

        if (response?.etag) {
          etagRef.current = response.etag;
        }

        if (response?.notModified) {
          hasLoadedOnceRef.current = true;
          if (!stoppedRef.current) {
            scheduleNext(SEAT_POLL_INTERVAL_MS);
          }
          return latestSeatsRef.current;
        }

        const payload = response?.data || {};
        const fetchedSeats = Array.isArray(payload.seats) ? payload.seats : [];
        const nextShowtimeStatus =
          normalizeStatus(payload.showtimeStatus) || 'Active';
        const nextServerTime = payload.serverTime || null;
        const nextShowtimeInfo = extractShowtimeInfo(payload);

        setShowtimeStatus((prev) =>
          prev === nextShowtimeStatus ? prev : nextShowtimeStatus
        );
        if (nextShowtimeInfo) {
          setShowtimeInfo(nextShowtimeInfo);
        }
        if (nextServerTime) {
          setServerTime(nextServerTime);
        }

        const nextSignature = buildSeatsSignature(fetchedSeats);
        const hasDataChanged =
          !hasLoadedOnceRef.current || nextSignature !== lastSignatureRef.current;

        const wasInitial = !hasLoadedOnceRef.current;
        hasLoadedOnceRef.current = true;

        if (hasDataChanged) {
          const prevSeats = latestSeatsRef.current;
          lastSignatureRef.current = nextSignature;
          latestSeatsRef.current = fetchedSeats;
          setSeats(fetchedSeats);

          if (typeof onSeatsUpdateRef.current === 'function') {
            onSeatsUpdateRef.current(fetchedSeats, {
              prevSeats,
              isInitial: wasInitial,
              showtimeStatus: nextShowtimeStatus,
              serverTime: nextServerTime,
            });
          }
        }

        // Khi suất chiếu không còn Active (Inactive / Cancelled / quá cutoff) -> dừng polling
        if (nextShowtimeStatus.toLowerCase() !== 'active') {
          stoppedRef.current = true;
          clearScheduledTimer();
        } else {
          stoppedRef.current = false;
          scheduleNext(SEAT_POLL_INTERVAL_MS);
        }

        return latestSeatsRef.current;
      } catch (err) {
        if (!isStillActive() || isAbortError(err)) {
          return latestSeatsRef.current;
        }

        const status = err?.status ?? err?.response?.status;

        // 401 Unauthorized: dừng polling, để interceptor hiện có chuyển /login kèm returnUrl
        if (status === 401) {
          stoppedRef.current = true;
          clearScheduledTimer();
          return latestSeatsRef.current;
        }

        // Lỗi mạng hoặc 5xx: giữ nguyên sơ đồ cũ, hiện cảnh báo nhỏ, giãn chu kỳ dần 5s -> 10s -> 20s -> 30s
        if (isRetryablePollError(err)) {
          const stepIndex = Math.min(
            backoffIndexRef.current,
            SEAT_POLL_BACKOFF_STEPS_MS.length - 1
          );
          const nextDelay = SEAT_POLL_BACKOFF_STEPS_MS[stepIndex];
          backoffIndexRef.current = Math.min(
            backoffIndexRef.current + 1,
            SEAT_POLL_BACKOFF_STEPS_MS.length - 1
          );

          if (hasLoadedOnceRef.current) {
            setPollWarning('Không thể cập nhật, đang thử lại...');
          } else {
            setError(
              err?.message || 'Không thể tải sơ đồ ghế cho suất chiếu này.'
            );
            setPollWarning('Không thể cập nhật, đang thử lại...');
          }

          scheduleNext(nextDelay);
          return latestSeatsRef.current;
        }

        // Các lỗi 4xx khác (404 không tìm thấy suất chiếu, 400...): dừng polling và hiển thị lỗi
        stoppedRef.current = true;
        clearScheduledTimer();
        setError(err?.message || 'Không thể tải sơ đồ ghế cho suất chiếu này.');
        return latestSeatsRef.current;
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          inFlightRef.current = false;
        }
        if (isStillActive()) {
          setLoading(false);
          setIsRefreshing(false);
        }
      }
    };

    scheduleNextRef.current = scheduleNext;
    executeFetchRef.current = executeFetch;

    const handleVisibilityChange = () => {
      if (!isStillActive() || stoppedRef.current) return;
      if (document.visibilityState === 'hidden') {
        clearScheduledTimer();
        abortInFlightRequest();
      } else if (document.visibilityState === 'visible') {
        // Tab hiện lại -> tải ngay 1 lần rồi tiếp tục chu kỳ
        executeFetch({ isManual: false, skipEtag: false });
      }
    };

    const handleOnline = () => {
      if (!isStillActive() || stoppedRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      // Mạng trở lại -> tải ngay 1 lần và khôi phục chu kỳ
      backoffIndexRef.current = 0;
      executeFetch({ isManual: true, skipEtag: false });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);

    // Khởi chạy tải lần đầu ở microtask (tương thích an toàn với React 19 StrictMode)
    Promise.resolve().then(() => {
      if (!isStillActive()) return;
      setSeats([]);
      setShowtimeStatus('Active');
      setShowtimeInfo(null);
      setServerTime(null);
      setError(null);
      setPollWarning('');
      setLastUpdatedAt(null);
      executeFetch({ isManual: false, skipEtag: true });
    });

    return () => {
      isDisposed = true;
      clearScheduledTimer();
      abortInFlightRequest();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
    };
  }, [showtimeId, enabled, clearScheduledTimer, abortInFlightRequest]);

  // Gọi refetch ngay sau thao tác của khách hoặc bấm nút "Tải lại" (không chờ chu kỳ)
  const refetch = useCallback(async () => {
    if (!showtimeId || !enabled) return [];
    if (typeof executeFetchRef.current !== 'function') return [];
    stoppedRef.current = false;
    backoffIndexRef.current = 0;
    return executeFetchRef.current({ isManual: true, skipEtag: true });
  }, [showtimeId, enabled]);

  return {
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
  };
};

export default useSeatPolling;
