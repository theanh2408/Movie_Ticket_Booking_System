import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { PermissionGate } from '../../components/admin/PermissionGate';
import { FilterBar } from '../../components/admin/FilterBar';
import { DataTable } from '../../components/admin/DataTable';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { FormModal } from '../../components/admin/FormModal';
import { FormField } from '../../components/admin/FormField';
import { ErrorSummary } from '../../components/admin/ErrorSummary';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import { SeatMapGrid } from '../../components/admin/SeatMapGrid';
import { MovieLookupModal } from '../../components/admin/MovieLookupModal';
import {
  formatMovieCode,
  normalizeMovieForShowtime,
} from '../../utils/movieLookupHelpers';
import { DateInput } from '../../components/DateInput';
import adminApi from '../../api/adminApi';
import { getApiErrorMessage } from '../../services/adminAxiosClient';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useToast } from '../../context/toastContextValue';
import {
  addDaysISO,
  computeEndHour,
  computeScreeningEndHour,
  formatCurrencyVND,
  formatDateVN,
  formatTimeShort,
  getTodayISO,
} from '../../utils/adminFormatters';
import { validateShowtimeForm } from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';

function normalizeShowtimeStatus(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'ACTIVE' || s === 'OPEN') return 'OPEN';
  if (s === 'CANCELLED' || s === 'CANCELED') return 'CANCELLED';
  return 'CLOSED';
}

const SHOWTIME_FIELD_LABELS = {
  MovieID: 'Phim chiếu',
  CinemaID: 'Rạp chiếu',
  RoomID: 'Phòng chiếu',
  Date: 'Ngày chiếu',
  Start_hour: 'Giờ bắt đầu',
  BasePrice: 'Giá vé cơ bản',
};

export const ManageShowtimes = () => {
  const navigate = useNavigate();
  const { role, assignedCinemaId } = useAdminAuth();
  const { success, error: toastError } = useToast();

  const isAdmin = role === 'ADMIN';
  const canEdit = role === 'ADMIN' || role === 'MANAGER';
  const today = getTodayISO();

  const [cinemas, setCinemas] = useState([]);
  const [movies, setMovies] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [showtimes, setShowtimes] = useState([]);
  const [drawerSeats, setDrawerSeats] = useState([]);

  const [viewMode, setViewMode] = useState('table'); // 'table' | 'timeline'
  const [dateFilter, setDateFilter] = useState(today);
  const [cinemaFilter, setCinemaFilter] = useState(
    !isAdmin && assignedCinemaId ? String(assignedCinemaId) : 'ALL'
  );
  const [movieFilter, setMovieFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [movieLookupOpen, setMovieLookupOpen] = useState(false);
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [editingShowtime, setEditingShowtime] = useState(null);
  const [formValues, setFormValues] = useState({
    MovieID: '',
    CinemaID: '',
    RoomID: '',
    Date: today,
    Start_hour: '14:00',
    BasePrice: '85000',
  });
  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState({});
  const [submitCount, setSubmitCount] = useState(0);

  // Drawer & Cancel Confirm
  const [seatDrawerShowtime, setSeatDrawerShowtime] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [cinemasRes, moviesRes, roomsRes, showtimesRes] = await Promise.all([
        adminApi.getCinemas(),
        canEdit
          ? adminApi.getAdminMovies({ page: 1, pageSize: 100 })
          : adminApi.getPublicMovies({ page: 1, pageSize: 100 }),
        canEdit
          ? adminApi.getRooms({ page: 1, pageSize: 100 })
          : assignedCinemaId
            ? adminApi.getPublicCinemaRooms(assignedCinemaId)
            : Promise.resolve([]),
        canEdit
          ? adminApi.getAdminShowtimes({ page: 1, pageSize: 100 })
          : adminApi.getPublicShowtimes({
              ...(assignedCinemaId ? { cinemaId: assignedCinemaId } : {}),
              page: 1,
              pageSize: 100,
            }),
      ]);

      const normCinemas = (Array.isArray(cinemasRes) ? cinemasRes : []).map((c) => ({
        CinemaID: c.cinemaId,
        CinemaName: c.cinemaName || '',
      }));
      setCinemas(normCinemas);

      const rawMovies = Array.isArray(moviesRes?.items)
        ? moviesRes.items
        : Array.isArray(moviesRes?.data?.items)
          ? moviesRes.data.items
          : Array.isArray(moviesRes?.data)
            ? moviesRes.data
            : Array.isArray(moviesRes)
              ? moviesRes
              : [];
      setMovies(rawMovies.map(normalizeMovieForShowtime));

      const rawRooms = Array.isArray(roomsRes?.items)
        ? roomsRes.items
        : Array.isArray(roomsRes?.data)
          ? roomsRes.data
          : Array.isArray(roomsRes)
            ? roomsRes
            : [];
      setRooms(
        rawRooms.map((r) => ({
          RoomID: r.roomId,
          RoomName: r.roomName || '',
          CinemaID: r.cinemaId ?? assignedCinemaId,
          Status: String(r.status || 'Active').toUpperCase() === 'ACTIVE' ? 'ACTIVE' : 'MAINTENANCE',
          seatCount: r.seatCount ?? 0,
        }))
      );

      const rawSt = Array.isArray(showtimesRes?.items)
        ? showtimesRes.items
        : Array.isArray(showtimesRes?.data)
          ? showtimesRes.data
          : Array.isArray(showtimesRes)
            ? showtimesRes
            : [];
      setShowtimes(
        rawSt.map((s) => ({
          ShowtimeID: s.showtimeId,
          CinemaID: s.cinemaId,
          CinemaName: s.cinemaName || '',
          RoomID: s.roomId,
          RoomName: s.roomName || '',
          MovieID: s.movieId,
          MovieTitle: s.movieTitle || '',
          Date: s.date ? String(s.date).slice(0, 10) : '',
          Start_hour: s.startTime ? String(s.startTime).slice(0, 5) : '00:00',
          BasePrice: Number(s.basePrice || 0),
          Status: normalizeShowtimeStatus(s.status),
          bookedTickets: s.bookedTickets ?? 0,
        }))
      );
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải danh sách suất chiếu.'));
    }
  }, [assignedCinemaId, canEdit, toastError]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(id);
  }, [loadData]);

  const effectiveCinemaId =
    !isAdmin && assignedCinemaId
      ? Number(assignedCinemaId)
      : cinemaFilter === 'ALL'
        ? null
        : Number(cinemaFilter);

  const scopedRooms = useMemo(
    () => rooms.filter((r) => (effectiveCinemaId ? r.CinemaID === effectiveCinemaId : true)),
    [rooms, effectiveCinemaId]
  );

  const availableFormCinemas = useMemo(() => {
    if (!isAdmin && assignedCinemaId) {
      return cinemas.filter((c) => Number(c.CinemaID) === Number(assignedCinemaId));
    }
    return cinemas;
  }, [cinemas, isAdmin, assignedCinemaId]);

  const formCinemaRooms = useMemo(() => {
    if (!formValues.CinemaID) return [];
    return rooms.filter((r) => Number(r.CinemaID) === Number(formValues.CinemaID));
  }, [rooms, formValues.CinemaID]);

  const enrichedShowtimes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return showtimes
      .map((s) => {
        const movie = movies.find((m) => m.MovieID === s.MovieID);
        const room = rooms.find((r) => r.RoomID === s.RoomID);
        const cinema = cinemas.find((c) => c.CinemaID === (s.CinemaID ?? room?.CinemaID));
        const screeningEnd = computeScreeningEndHour(s.Start_hour, movie?.Duration || 120);
        const readyEnd = computeEndHour(s.Start_hour, movie?.Duration || 120);

        return {
          ...s,
          movieTitle: s.MovieTitle || movie?.Title || '—',
          movieDuration: movie?.Duration || 120,
          roomName: s.RoomName || room?.RoomName || '—',
          cinemaId: s.CinemaID ?? room?.CinemaID ?? null,
          cinemaName: s.CinemaName || cinema?.CinemaName || '—',
          soldCount: s.bookedTickets || 0,
          heldCount: 0,
          capacity: room?.seatCount || 0,
          activeTicketsCount: s.bookedTickets || 0,
          activeTicketsTotal: (s.bookedTickets || 0) * Number(s.BasePrice || 0),
          screeningEnd,
          readyEnd,
        };
      })
      .filter((s) => {
        if (effectiveCinemaId && s.cinemaId !== effectiveCinemaId) return false;
        if (dateFilter !== 'ALL' && s.Date !== dateFilter) return false;
        if (movieFilter !== 'ALL' && s.MovieID !== Number(movieFilter)) return false;
        if (statusFilter !== 'ALL' && s.Status !== statusFilter) return false;
        if (
          q &&
          !s.movieTitle.toLowerCase().includes(q) &&
          !s.roomName.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => `${a.Date} ${a.Start_hour}`.localeCompare(`${b.Date} ${b.Start_hour}`));
  }, [cinemas, dateFilter, effectiveCinemaId, movieFilter, movies, rooms, search, showtimes, statusFilter]);

  const dateButtons = [
    { value: today, label: 'Hôm nay' },
    { value: addDaysISO(today, 1), label: formatDateVN(addDaysISO(today, 1)) },
    { value: addDaysISO(today, 2), label: formatDateVN(addDaysISO(today, 2)) },
    { value: 'ALL', label: 'Tất cả ngày' },
  ];

  const openCreateModal = () => {
    const initialCinemaId =
      !isAdmin && assignedCinemaId
        ? String(assignedCinemaId)
        : effectiveCinemaId
          ? String(effectiveCinemaId)
          : '';
    setEditingShowtime(null);
    setSelectedMovie(null);
    setMovieLookupOpen(false);
    setFormValues({
      MovieID: '',
      CinemaID: initialCinemaId,
      RoomID: '',
      Date: dateFilter === 'ALL' ? today : dateFilter,
      Start_hour: '19:00',
      BasePrice: '90000',
    });
    setTouched({});
    setErrors({});
    setSubmitCount(0);
    setFormOpen(true);
  };

  const openEditModal = (st) => {
    const matchedMovie = movies.find((m) => Number(m.MovieID) === Number(st.MovieID)) || {
      MovieID: st.MovieID,
      Title: st.movieTitle || '',
      Duration: st.movieDuration || 120,
      ReleaseDate: '',
      Status: 'NOW_SHOWING',
      Genres: [],
    };
    const matchedRoom = rooms.find((r) => Number(r.RoomID) === Number(st.RoomID));
    const resolvedCinemaId = st.cinemaId ?? matchedRoom?.CinemaID ?? '';
    setEditingShowtime(st);
    setSelectedMovie(matchedMovie);
    setMovieLookupOpen(false);
    setFormValues({
      MovieID: String(st.MovieID),
      CinemaID: resolvedCinemaId ? String(resolvedCinemaId) : '',
      RoomID: String(st.RoomID),
      Date: st.Date,
      Start_hour: formatTimeShort(st.Start_hour),
      BasePrice: String(st.BasePrice),
    });
    setTouched({});
    setErrors({});
    setSubmitCount(0);
    setFormOpen(true);
  };

  const validationMovies = useMemo(() => {
    if (!selectedMovie) return movies;
    const exists = movies.some((m) => Number(m.MovieID) === Number(selectedMovie.MovieID));
    return exists ? movies : [...movies, selectedMovie];
  }, [movies, selectedMovie]);

  const runValidation = (nextVals) => {
    const baseErrors = validateShowtimeForm({
      values: nextVals,
      movies: validationMovies,
      rooms,
      existingShowtimes: showtimes,
      editingId: editingShowtime?.ShowtimeID || null,
    });
    if (!nextVals.CinemaID) {
      baseErrors.CinemaID = 'Vui lòng chọn rạp chiếu.';
    } else if (nextVals.RoomID) {
      const selectedRoom = rooms.find((r) => Number(r.RoomID) === Number(nextVals.RoomID));
      if (selectedRoom && Number(selectedRoom.CinemaID) !== Number(nextVals.CinemaID)) {
        baseErrors.RoomID = 'Phòng chiếu không thuộc rạp đã chọn. Vui lòng chọn lại.';
      }
    }
    return baseErrors;
  };

  const handleSelectMovieFromLookup = (movie) => {
    setSelectedMovie(movie);
    setFormValues((prev) => ({ ...prev, MovieID: String(movie.MovieID) }));
    setTouched((prev) => ({ ...prev, MovieID: true }));
    setErrors((prev) => {
      if (!prev.MovieID) return prev;
      const next = { ...prev };
      delete next.MovieID;
      return next;
    });
  };

  const handleClearSelectedMovie = () => {
    if (editingShowtime) return;
    setSelectedMovie(null);
    setFormValues((prev) => ({ ...prev, MovieID: '' }));
    setTouched((prev) => ({ ...prev, MovieID: true }));
  };

  const handleFieldChange = (name, val) => {
    const next = { ...formValues, [name]: val };
    setFormValues(next);
  };

  const handleCinemaChange = (nextCinemaId) => {
    setFormValues((prev) => ({
      ...prev,
      CinemaID: nextCinemaId,
      RoomID: '',
    }));
    setTouched((prev) => ({ ...prev, CinemaID: true, RoomID: false }));
    setErrors((prev) => {
      if (!prev.CinemaID && !prev.RoomID) return prev;
      const next = { ...prev };
      delete next.CinemaID;
      delete next.RoomID;
      return next;
    });
  };

  const handleFieldBlur = (name) => {
    setTouched((p) => ({ ...p, [name]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({
      MovieID: true,
      CinemaID: true,
      RoomID: true,
      Date: true,
      Start_hour: true,
      BasePrice: true,
    });
    const errs = runValidation(formValues);
    setErrors(errs);
    setSubmitCount((c) => c + 1);
    if (Object.keys(errs).length > 0) return;

    const startHourStr =
      formValues.Start_hour.length === 5 ? `${formValues.Start_hour}:00` : formValues.Start_hour;

    try {
      if (editingShowtime) {
        await adminApi.updateShowtime(editingShowtime.ShowtimeID, {
          roomId: Number(formValues.RoomID),
          basePrice: Number(formValues.BasePrice),
        });
        if (
          formValues.Date !== editingShowtime.Date ||
          formValues.Start_hour !== formatTimeShort(editingShowtime.Start_hour)
        ) {
          await adminApi.updateShowtimeStartTime(editingShowtime.ShowtimeID, {
            date: formValues.Date,
            startHour: startHourStr,
          });
        }
        success('Cập nhật suất chiếu thành công.');
      } else {
        await adminApi.createShowtime({
          movieId: Number(formValues.MovieID),
          roomId: Number(formValues.RoomID),
          date: formValues.Date,
          startHour: startHourStr,
          basePrice: Number(formValues.BasePrice),
        });
        success('Tạo suất chiếu mới thành công.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể lưu suất chiếu.'));
    }
  };

  const handleConfirmCancelShowtime = async (reason) => {
    if (!cancelTarget) return;
    try {
      await adminApi.cancelShowtime(
        cancelTarget.ShowtimeID,
        reason ? { reason } : null
      );
      success('Đã hủy suất chiếu.');
      setCancelTarget(null);
      await loadData();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể hủy suất chiếu.'));
    }
  };

  const isEditLocked = Boolean(
    editingShowtime && (editingShowtime.activeTicketsCount > 0 || editingShowtime.soldCount > 0)
  );

  const previewSelectedMovie =
    selectedMovie && Number(selectedMovie.MovieID) === Number(formValues.MovieID)
      ? selectedMovie
      : validationMovies.find((m) => Number(m.MovieID) === Number(formValues.MovieID)) || null;
  const computedEndWithBuffer =
    previewSelectedMovie && formValues.Start_hour
      ? computeEndHour(formValues.Start_hour, previewSelectedMovie.Duration)
      : '—';

  const [targetSeatStatus, setTargetSeatStatus] = useState('Held');

  const handleToggleShowtimeSeatStatus = async (seat) => {
    if (!canEdit || !seatDrawerShowtime) return;
    try {
      await adminApi.setShowtimeSeatStatus(
        seatDrawerShowtime.ShowtimeID,
        seat.SeatID,
        targetSeatStatus
      );
      const upperStatus = targetSeatStatus.toUpperCase();
      setDrawerSeats((prev) =>
        prev.map((s) =>
          s.SeatID === seat.SeatID
            ? {
                ...s,
                Status: upperStatus,
                isMaintenance: upperStatus === 'DISABLED',
              }
            : s
        )
      );
      success(`Đã cập nhật ghế ${seat.Row}${seat.Column} sang trạng thái ${targetSeatStatus}.`);
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể cập nhật trạng thái ghế.'));
    }
  };

  useEffect(() => {
    if (!seatDrawerShowtime) {
      const id = setTimeout(() => setDrawerSeats([]), 0);
      return () => clearTimeout(id);
    }
    const fetchSeatMap = async () => {
      try {
        const res = canEdit
          ? await adminApi.getShowtimeSeatMap(seatDrawerShowtime.ShowtimeID)
          : await adminApi.getPublicShowtimeSeats(seatDrawerShowtime.ShowtimeID);
        const rows = res?.rows || res?.data?.rows || [];
        const flat = rows.flatMap((r) =>
          (r.seats || []).map((s) => ({
            Showtime_SeatID: s.showtimeSeatId || s.seatId,
            SeatID: s.seatId,
            ShowtimeID: seatDrawerShowtime.ShowtimeID,
            Row: s.row || r.row,
            Column: Number(s.column) || s.column,
            Status: String(s.status || 'Available').toUpperCase(),
            Price: s.price ?? seatDrawerShowtime.BasePrice,
            isMaintenance: String(s.status || '').toUpperCase() === 'DISABLED',
          }))
        );
        setDrawerSeats(flat);
      } catch {
        setDrawerSeats([]);
      }
    };
    fetchSeatMap();
  }, [canEdit, seatDrawerShowtime]);

  return (
    <AdminLayout
      title="Quản lý & Tra cứu Suất chiếu"
      subtitle={
        canEdit
          ? 'Xếp lịch chiếu theo phòng, tự kiểm tra xung đột 15 phút dọn phòng và hủy suất chiếu'
          : 'Tra cứu lịch chiếu và tình trạng ghế trống theo suất (Chế độ Chỉ đọc)'
      }
    >
      {/* Top Bar: Date Strip + View Switcher + Add CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-gray-200 bg-white p-1 shadow-sm">
          {dateButtons.map((d) => (
            <button
              key={d.value}
              type="button"
              onClick={() => setDateFilter(d.value)}
              className={`rounded-xl px-3 py-1.5 text-xs transition-colors cursor-pointer admin-focus-ring ${
                dateFilter === d.value
                  ? 'bg-[#005198]/10 text-[#005198] font-medium'
                  : 'text-gray-500 font-medium hover:bg-gray-50 hover:text-gray-900'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-[#005198]/10 text-[#005198] font-medium'
                  : 'text-gray-500 font-medium hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                table_rows
              </span>
              <span>Bảng</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                viewMode === 'timeline'
                  ? 'bg-[#005198]/10 text-[#005198] font-medium'
                  : 'text-gray-500 font-medium hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                view_timeline
              </span>
              <span>Theo phòng</span>
            </button>
          </div>

          <PermissionGate allowedRoles={['ADMIN', 'MANAGER']}>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-xl bg-[#005198] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#337ABF] transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add
              </span>
              <span>Tạo suất chiếu</span>
            </button>
          </PermissionGate>
        </div>
      </div>

      {/* Filters */}
      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Tìm phim hoặc phòng chiếu..."
        activeCount={
          (search ? 1 : 0) +
          (movieFilter !== 'ALL' ? 1 : 0) +
          (statusFilter !== 'ALL' ? 1 : 0) +
          (isAdmin && cinemaFilter !== 'ALL' ? 1 : 0)
        }
        onReset={() => {
          setSearch('');
          setMovieFilter('ALL');
          setStatusFilter('ALL');
          if (isAdmin) setCinemaFilter('ALL');
        }}
      >
        <select
          aria-label="Lọc theo rạp"
          disabled={!isAdmin}
          value={effectiveCinemaId ? String(effectiveCinemaId) : 'ALL'}
          onChange={(e) => setCinemaFilter(e.target.value)}
          className={`${adminInputClasses(false, !isAdmin)} w-auto py-2 text-xs`}
        >
          {isAdmin && <option value="ALL">Tất cả rạp</option>}
          {cinemas.map((c) => (
            <option key={c.CinemaID} value={String(c.CinemaID)}>
              {c.CinemaName}
            </option>
          ))}
        </select>

        <select
          aria-label="Lọc theo phim"
          value={movieFilter}
          onChange={(e) => setMovieFilter(e.target.value)}
          className={`${adminInputClasses()} w-auto py-2 text-xs`}
        >
          <option value="ALL">Tất cả phim</option>
          {movies.map((m) => (
            <option key={m.MovieID} value={String(m.MovieID)}>
              {m.Title}
            </option>
          ))}
        </select>

        <select
          aria-label="Lọc theo trạng thái suất"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`${adminInputClasses()} w-auto py-2 text-xs`}
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="OPEN">Đang mở bán</option>
          <option value="CLOSED">Đã đóng</option>
          <option value="CANCELLED">Đã hủy</option>
        </select>
      </FilterBar>

      {viewMode === 'table' ? (
        <DataTable
          rowKey="ShowtimeID"
          data={enrichedShowtimes}
          columns={[
            {
              key: 'Start_hour',
              label: 'Khung giờ',
              sortable: true,
              render: (row) => (
                <div className="space-y-1.5">
                  <p className="font-headline font-semibold text-gray-900 leading-snug whitespace-nowrap">
                    {formatTimeShort(row.Start_hour)} – {row.screeningEnd}
                  </p>
                  <p className="text-[11px] text-gray-500 leading-snug">
                    {formatDateVN(row.Date)} · Dọn đến {row.readyEnd}
                  </p>
                </div>
              ),
            },
            {
              key: 'movieTitle',
              label: 'Phim & Phòng',
              sortable: true,
              render: (row) => (
                <div className="space-y-1.5">
                  <p className="font-headline font-semibold text-gray-900 leading-snug">
                    {row.movieTitle}
                  </p>
                  <p className="text-xs text-gray-500 leading-snug">
                    {row.roomName} · {row.cinemaName}
                  </p>
                </div>
              ),
            },
            {
              key: 'BasePrice',
              label: 'Giá cơ bản',
              align: 'right',
              sortable: true,
              render: (row) => (
                <span className="font-semibold text-[#005198] whitespace-nowrap">
                  {formatCurrencyVND(row.BasePrice)}
                </span>
              ),
            },
            {
              key: 'soldCount',
              label: 'Tình trạng ghế',
              align: 'center',
              render: (row) => (
                <div className="text-xs">
                  <span className="font-headline font-semibold text-gray-900">
                    {row.soldCount}/{row.capacity}
                  </span>
                  {row.heldCount > 0 && (
                    <span className="block text-[10px] text-amber-700">
                      +{row.heldCount} giữ chỗ
                    </span>
                  )}
                </div>
              ),
            },
            {
              key: 'Status',
              label: 'Trạng thái',
              render: (row) => (
                <div className="space-y-1">
                  <StatusBadge status={row.Status} size="xs" />
                  {row.Status === 'CANCELLED' && row.cancelReason && (
                    <p className="text-[10px] text-rose-700 max-w-[160px] truncate" title={row.cancelReason}>
                      Lý do: {row.cancelReason}
                    </p>
                  )}
                </div>
              ),
            },
            {
              key: 'actions',
              label: 'Thao tác',
              align: 'right',
              render: (row) => (
                <div className="inline-flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => setSeatDrawerShowtime(row)}
                    title="Xem sơ đồ ghế suất chiếu"
                    className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors cursor-pointer admin-focus-ring"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      event_seat
                    </span>
                  </button>
                  <PermissionGate allowedRoles={['STAFF']}>
                    {row.Status === 'OPEN' && (
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/bookings?tab=pos&showtimeId=${row.ShowtimeID}`)}
                        title="Bán vé tại quầy"
                        className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-emerald-50 hover:text-emerald-600 transition-colors cursor-pointer admin-focus-ring"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          point_of_sale
                        </span>
                      </button>
                    )}
                  </PermissionGate>
                  <PermissionGate allowedRoles={['ADMIN', 'MANAGER']}>
                    {row.Status === 'OPEN' && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(row)}
                          title="Chỉnh sửa suất chiếu"
                          className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-[#005198]/10 hover:text-[#005198] transition-colors cursor-pointer admin-focus-ring"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            edit
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCancelTarget(row)}
                          title="Hủy suất chiếu"
                          className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer admin-focus-ring"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            event_busy
                          </span>
                        </button>
                      </>
                    )}
                  </PermissionGate>
                </div>
              ),
            },
          ]}
        />
      ) : (
        /* ROOM TIMELINE GRID VIEW */
        <div className="space-y-3">
          {scopedRooms.map((room) => {
            const roomShows = enrichedShowtimes.filter((s) => s.RoomID === room.RoomID);
            const cinema = cinemas.find((c) => c.CinemaID === room.CinemaID);
            return (
              <div
                key={room.RoomID}
                className="rounded-2xl border border-gray-100 bg-white shadow-sm p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-headline text-sm font-semibold text-gray-900">
                      {room.RoomName} · <span className="text-gray-500 font-normal">{cinema?.CinemaName}</span>
                    </h3>
                  </div>
                  <StatusBadge status={room.Status} size="xs" />
                </div>

                {roomShows.length === 0 ? (
                  <p className="text-xs text-gray-500 italic">Không có suất chiếu trong bộ lọc.</p>
                ) : (
                  <div className="flex flex-wrap gap-2.5">
                    {roomShows.map((st) => (
                      <button
                        key={st.ShowtimeID}
                        type="button"
                        onClick={() => setSeatDrawerShowtime(st)}
                        className={`rounded-xl border p-3 text-left transition-all cursor-pointer min-w-[200px] ${
                          st.Status === 'CANCELLED'
                            ? 'border-rose-200/70 bg-rose-50/70 opacity-80'
                            : 'border-gray-200 bg-gray-50/70 hover:border-[#005198]/50 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-headline text-xs font-bold text-[#005198]">
                            {formatTimeShort(st.Start_hour)} – {st.screeningEnd}
                          </span>
                          <StatusBadge status={st.Status} size="xs" />
                        </div>
                        <p className="mt-1 text-xs font-semibold text-gray-900 truncate max-w-[210px]">
                          {st.movieTitle}
                        </p>
                        <p className="mt-0.5 text-[11px] text-gray-500">
                          {formatDateVN(st.Date)} · Đã bán {st.soldCount}/{st.capacity}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Showtime Modal */}
      <FormModal
        isOpen={formOpen}
        onClose={() => {
          if (!movieLookupOpen) setFormOpen(false);
        }}
        title={editingShowtime ? 'Cập nhật Suất chiếu' : 'Tạo Suất chiếu Mới'}
        subtitle="Hệ thống tự tính +15 phút dọn vệ sinh phòng sau khi kết thúc phim"
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Hủy
            </button>
            {!isEditLocked && (
              <button
                type="submit"
                form="showtime-crud-form"
                className="rounded-xl bg-[#005198] px-5 py-2 text-xs font-semibold text-white hover:bg-[#337ABF] cursor-pointer"
              >
                {editingShowtime ? 'Lưu thay đổi' : 'Tạo suất chiếu'}
              </button>
            )}
          </>
        }
      >
        <form id="showtime-crud-form" onSubmit={handleSubmit} noValidate className="space-y-4">
          {isEditLocked && (
            <div
              role="status"
              className="rounded-2xl border border-amber-200/70 bg-amber-50 px-4 py-3 text-xs text-amber-800 flex items-center gap-2.5"
            >
              <span className="material-symbols-outlined text-[18px] text-amber-600 shrink-0" aria-hidden="true">
                lock
              </span>
              <span>
                Suất chiếu này đã có khách đặt vé (<strong>{editingShowtime?.soldCount}</strong> ghế), nên không thể chỉnh sửa bất kỳ thông tin nào.
              </span>
            </div>
          )}

          <ErrorSummary
            errors={errors}
            fieldLabels={SHOWTIME_FIELD_LABELS}
            submitCount={submitCount}
          />

          <FormField
            id="MovieID"
            label="Chọn phim"
            required
            hint={
              editingShowtime
                ? 'Không thể thay đổi phim khi chỉnh sửa suất chiếu'
                : 'Nhấn nút ⋮ để tra cứu và chọn phim từ danh sách hệ thống'
            }
            error={touched.MovieID ? errors.MovieID : ''}
          >
            <div className="flex items-stretch gap-2">
              <div className="relative flex-1 min-w-0">
                <input
                  id="MovieID"
                  type="text"
                  readOnly
                  disabled={Boolean(editingShowtime)}
                  value={
                    previewSelectedMovie
                      ? `${previewSelectedMovie.Title} (${formatMovieCode(previewSelectedMovie.MovieID)} · ${previewSelectedMovie.Duration} phút)`
                      : ''
                  }
                  placeholder="Chưa chọn phim — nhấn nút ⋮ để tra cứu"
                  onBlur={() => handleFieldBlur('MovieID')}
                  className={`${adminInputClasses(
                    Boolean(touched.MovieID && errors.MovieID),
                    Boolean(editingShowtime)
                  )} ${!editingShowtime && formValues.MovieID ? 'pr-9' : ''} truncate cursor-default`}
                />
                {!editingShowtime && formValues.MovieID && (
                  <button
                    type="button"
                    aria-label="Xóa phim đã chọn"
                    title="Xóa phim đã chọn"
                    onClick={handleClearSelectedMovie}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors cursor-pointer admin-focus-ring"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={Boolean(editingShowtime)}
                aria-label="Tra cứu và chọn phim"
                title={
                  editingShowtime
                    ? 'Không thể đổi phim khi chỉnh sửa suất chiếu'
                    : 'Tra cứu và chọn phim'
                }
                onClick={() => setMovieLookupOpen(true)}
                className="inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-3 text-gray-600 hover:bg-gray-50 hover:text-gray-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0 admin-focus-ring"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  more_vert
                </span>
              </button>
            </div>
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              id="CinemaID"
              label="Bước 1: Chọn rạp chiếu"
              required
              error={touched.CinemaID ? errors.CinemaID : ''}
            >
              <select
                id="CinemaID"
                disabled={isEditLocked || (!isAdmin && Boolean(assignedCinemaId))}
                value={formValues.CinemaID}
                onChange={(e) => handleCinemaChange(e.target.value)}
                onBlur={() => handleFieldBlur('CinemaID')}
                className={adminInputClasses(
                  Boolean(touched.CinemaID && errors.CinemaID),
                  isEditLocked || (!isAdmin && Boolean(assignedCinemaId))
                )}
              >
                <option value="">-- Chọn rạp chiếu --</option>
                {availableFormCinemas.map((c) => (
                  <option key={c.CinemaID} value={String(c.CinemaID)}>
                    {c.CinemaName}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              id="RoomID"
              label="Bước 2: Chọn phòng chiếu"
              required
              hint={
                !formValues.CinemaID
                  ? 'Chọn rạp ở bước 1 để hiển thị danh sách phòng'
                  : undefined
              }
              error={touched.RoomID ? errors.RoomID : ''}
            >
              <select
                id="RoomID"
                disabled={isEditLocked || !formValues.CinemaID}
                value={formValues.RoomID}
                onChange={(e) => handleFieldChange('RoomID', e.target.value)}
                onBlur={() => handleFieldBlur('RoomID')}
                className={adminInputClasses(
                  Boolean(touched.RoomID && errors.RoomID),
                  isEditLocked || !formValues.CinemaID
                )}
              >
                <option value="">
                  {!formValues.CinemaID
                    ? '-- Chọn rạp trước --'
                    : formCinemaRooms.length === 0
                      ? '-- Rạp chưa có phòng chiếu --'
                      : '-- Chọn phòng chiếu --'}
                </option>
                {formCinemaRooms.map((r) => (
                  <option
                    key={r.RoomID}
                    value={String(r.RoomID)}
                    disabled={r.Status !== 'ACTIVE'}
                  >
                    {r.RoomName} ({r.Status === 'ACTIVE' ? 'Hoạt động' : 'Bảo trì'})
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              id="Date"
              label="Ngày chiếu"
              required
              error={touched.Date ? errors.Date : ''}
            >
              <DateInput
                id="Date"
                theme="light"
                disabled={isEditLocked}
                value={formValues.Date}
                onChange={(e) => handleFieldChange('Date', e.target.value)}
                onBlur={() => handleFieldBlur('Date')}
                className={adminInputClasses(
                  Boolean(touched.Date && errors.Date),
                  isEditLocked
                )}
              />
            </FormField>

            <FormField
              id="Start_hour"
              label="Giờ bắt đầu (24h)"
              required
              hint={`Dự kiến trống phòng lúc: ${computedEndWithBuffer}`}
              error={touched.Start_hour ? errors.Start_hour : ''}
            >
              {(() => {
                const [rawH = '19', rawM = '00'] = String(formValues.Start_hour || '19:00').split(':');
                const currentH = rawH.padStart(2, '0');
                const currentM = rawM.padStart(2, '0');
                return (
                  <div className="flex items-center gap-2">
                    <select
                      id="Start_hour"
                      aria-label="Giờ bắt đầu (24h)"
                      disabled={isEditLocked}
                      value={currentH}
                      onChange={(e) => handleFieldChange('Start_hour', `${e.target.value}:${currentM}`)}
                      onBlur={() => handleFieldBlur('Start_hour')}
                      className={adminInputClasses(
                        Boolean(touched.Start_hour && errors.Start_hour),
                        isEditLocked
                      )}
                    >
                      {Array.from({ length: 24 }, (_, i) => {
                        const h = String(i).padStart(2, '0');
                        return (
                          <option key={h} value={h}>
                            {h} giờ
                          </option>
                        );
                      })}
                    </select>
                    <span className="font-bold text-gray-500">:</span>
                    <select
                      aria-label="Phút bắt đầu"
                      disabled={isEditLocked}
                      value={currentM}
                      onChange={(e) => handleFieldChange('Start_hour', `${currentH}:${e.target.value}`)}
                      onBlur={() => handleFieldBlur('Start_hour')}
                      className={adminInputClasses(
                        Boolean(touched.Start_hour && errors.Start_hour),
                        isEditLocked
                      )}
                    >
                      {Array.from({ length: 60 }, (_, i) => {
                        const m = String(i).padStart(2, '0');
                        return (
                          <option key={m} value={m}>
                            {m} phút
                          </option>
                        );
                      })}
                    </select>
                  </div>
                );
              })()}
            </FormField>
          </div>

          <FormField
            id="BasePrice"
            label="Giá vé tiêu chuẩn (VNĐ)"
            required
            hint="Áp dụng đồng nhất cho toàn bộ ghế trong suất chiếu này"
            error={touched.BasePrice ? errors.BasePrice : ''}
          >
            <input
              id="BasePrice"
              type="number"
              step="5000"
              disabled={isEditLocked}
              value={formValues.BasePrice}
              onChange={(e) => handleFieldChange('BasePrice', e.target.value)}
              onBlur={() => handleFieldBlur('BasePrice')}
              className={adminInputClasses(
                Boolean(touched.BasePrice && errors.BasePrice),
                isEditLocked
              )}
            />
          </FormField>
        </form>
      </FormModal>

      {/* Movie Lookup Modal (3-dot picker for Create Showtime) */}
      <MovieLookupModal
        isOpen={movieLookupOpen}
        onClose={() => setMovieLookupOpen(false)}
        selectedMovieId={formValues.MovieID}
        onSelect={handleSelectMovieFromLookup}
      />

      {/* Seat Map Modal */}
      <FormModal
        isOpen={Boolean(seatDrawerShowtime)}
        onClose={() => setSeatDrawerShowtime(null)}
        title={seatDrawerShowtime ? `Ghế: ${seatDrawerShowtime.movieTitle}` : ''}
        subtitle={
          seatDrawerShowtime
            ? `${seatDrawerShowtime.roomName} · ${formatDateVN(seatDrawerShowtime.Date)} · ${formatTimeShort(seatDrawerShowtime.Start_hour)}`
            : ''
        }
        size="xl"
        footer={
          <>
            <PermissionGate allowedRoles={['STAFF']}>
              {seatDrawerShowtime?.Status === 'OPEN' && (
                <button
                  type="button"
                  onClick={() => {
                    const stId = seatDrawerShowtime.ShowtimeID;
                    setSeatDrawerShowtime(null);
                    navigate(`/admin/bookings?tab=pos&showtimeId=${stId}`);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#005198] px-4 py-2 text-xs font-semibold text-white hover:bg-[#337ABF] cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    point_of_sale
                  </span>
                  <span>Mở POS bán vé suất này</span>
                </button>
              )}
            </PermissionGate>
            <button
              type="button"
              onClick={() => setSeatDrawerShowtime(null)}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Đóng
            </button>
          </>
        }
      >
        {seatDrawerShowtime && (
          <div className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 rounded-2xl border border-gray-200 bg-gray-50/70 p-3.5 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <p className="text-gray-500">
                    Giá chuẩn:{' '}
                    <strong className="text-[#005198]">
                      {formatCurrencyVND(seatDrawerShowtime.BasePrice)}
                    </strong>
                  </p>
                  <p className="text-gray-500 mt-0.5">
                    Đã bán:{' '}
                    <strong className="text-gray-900">{seatDrawerShowtime.soldCount}</strong> /{' '}
                    {seatDrawerShowtime.capacity} ghế
                  </p>
                </div>
                <StatusBadge status={seatDrawerShowtime.Status} />
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
                  <span className="text-gray-600 whitespace-nowrap">
                    Chọn trạng thái áp dụng khi nhấn vào ghế
                  </span>
                  <select
                    aria-label="Trạng thái ghế mục tiêu"
                    value={targetSeatStatus}
                    onChange={(e) => setTargetSeatStatus(e.target.value)}
                    className={`${adminInputClasses()} !w-auto min-w-[210px] py-1.5 text-xs shrink-0`}
                  >
                    <option value="Available">Available (Trống)</option>
                    <option value="Held">Held (Đang giữ)</option>
                    <option value="Booked">Booked (Đã đặt)</option>
                    <option value="Disabled">Disabled (Bảo trì / Hỏng)</option>
                  </select>
                </div>
              )}
            </div>

            <SeatMapGrid
              seats={drawerSeats}
              mode={canEdit ? 'editor' : 'readonly'}
              onSeatClick={canEdit ? handleToggleShowtimeSeatStatus : undefined}
              showPriceInTooltip
            />
          </div>
        )}
      </FormModal>

      {/* Cancel Showtime Dialog */}
      <ConfirmDialog
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancelShowtime}
        variant={cancelTarget?.activeTicketsCount > 0 ? 'danger' : 'warning'}
        title={
          cancelTarget?.activeTicketsCount > 0
            ? 'Cảnh báo nghiêm trọng: Suất chiếu đã có vé bán!'
            : 'Xác nhận hủy suất chiếu'
        }
        message={
          cancelTarget?.activeTicketsCount > 0
            ? `Suất "${cancelTarget.movieTitle}" lúc ${formatTimeShort(cancelTarget.Start_hour)} (${formatDateVN(cancelTarget.Date)}) đã có ${cancelTarget.activeTicketsCount} vé (Tổng trị giá: ${formatCurrencyVND(cancelTarget.activeTicketsTotal)}). Hủy suất sẽ chuyển toàn bộ vé sang trạng thái Cần hoàn tiền và thu hồi mã QR.`
            : `Bạn có chắc chắn muốn hủy suất chiếu "${cancelTarget?.movieTitle}" lúc ${formatTimeShort(cancelTarget?.Start_hour)}? (Hiện chưa có vé nào bán).`
        }
        confirmLabel="Xác nhận hủy suất chiếu"
        requireReason={Boolean(cancelTarget?.activeTicketsCount > 0)}
        reasonLabel="Lý do hủy suất chiếu (Bắt buộc)"
        reasonMinLength={10}
        reasonPlaceholder="VD: Sự cố máy chiếu phòng 1, đã thông báo chuyển suất cho khách..."
        requireAck={Boolean(cancelTarget?.activeTicketsCount > 0)}
        ackLabel="Tôi cam kết đã/sẽ thông báo hoàn tiền hoặc đổi suất cho các khách hàng bị ảnh hưởng."
      />
    </AdminLayout>
  );
};

export default ManageShowtimes;
