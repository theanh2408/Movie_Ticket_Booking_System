import { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleStop, Eye, Film, Info, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { PermissionGate } from '../../components/admin/PermissionGate';
import { FilterBar } from '../../components/admin/FilterBar';
import { DataTable } from '../../components/admin/DataTable';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { FormModal } from '../../components/admin/FormModal';
import { FormField } from '../../components/admin/FormField';
import { ErrorSummary } from '../../components/admin/ErrorSummary';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import { DateInput } from '../../components/DateInput';
import adminApi from '../../api/adminApi';
import { getApiErrorMessage } from '../../services/adminAxiosClient';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useToast } from '../../context/toastContextValue';
import { formatDateVN } from '../../utils/adminFormatters';
import {
  ALLOWED_AGE_RATINGS,
  validateMovieForm,
} from '../../utils/adminValidators';
import { adminInputClasses } from '../../utils/adminUiHelpers';
import { resolveMediaUrl, resolveTrailerMedia } from '../../utils/mediaUrl';

function normalizeMovieStatus(status) {
  const s = String(status || '').replace(/[-_]/g, '').toUpperCase();
  if (s === 'NOWSHOWING') return 'NOW_SHOWING';
  if (s === 'COMINGSOON' || s === 'UPCOMING') return 'COMING_SOON';
  if (s === 'ENDED' || s === 'INACTIVE') return 'ENDED';
  return 'NOW_SHOWING';
}

const EMPTY_MOVIE_FORM = {
  Title: '',
  Description: '',
  Duration: '120',
  posterMode: 'url',
  PosterURL: '',
  PosterFile: null,
  trailerMode: 'url',
  TrailerURL: '',
  TrailerFile: null,
  AgeRating: 'C13',
  ReleaseDate: '',
  GenreIDs: [],
};

const MOVIE_FIELD_LABELS = {
  Title: 'Tên phim',
  Duration: 'Thời lượng',
  AgeRating: 'Phân loại độ tuổi',
  ReleaseDate: 'Ngày khởi chiếu',
  PosterURL: 'Đường dẫn ảnh Poster',
  TrailerURL: 'Đường dẫn Trailer',
  GenreIDs: 'Thể loại',
};

const PosterThumb = ({ src, alt, className = 'h-14 w-10 rounded-lg object-cover border border-gray-200 shrink-0' }) => {
  const cleanSrc = resolveMediaUrl(src);
  if (!cleanSrc) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-gray-100 text-gray-400`}
        aria-label={alt || 'Chưa có poster'}
      >
        <Film size={16} strokeWidth={1.5} aria-hidden="true" />
      </div>
    );
  }
  return (
    <img
      src={cleanSrc}
      alt={alt}
      onError={(e) => {
        e.currentTarget.style.display = 'none';
      }}
      className={className}
    />
  );
};

export const ManageMovies = () => {
  const { role } = useAdminAuth();
  const { success, error: toastError, warning } = useToast();

  const isAdmin = role === 'ADMIN';
  const [movies, setMovies] = useState([]);
  const [genresList, setGenresList] = useState([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState('movies');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [genreFilter, setGenreFilter] = useState('ALL');
  const [ratingFilter, setRatingFilter] = useState('ALL');

  // Form Modal State
  const [formOpen, setFormOpen] = useState(false);
  const [editingMovie, setEditingMovie] = useState(null);
  const [formValues, setFormValues] = useState(EMPTY_MOVIE_FORM);
  const [touched, setTouched] = useState({});
  const [errors, setErrors] = useState({});
  const [submitCount, setSubmitCount] = useState(0);

  // Preview & Confirm State
  const [trailerMovie, setTrailerMovie] = useState(null);
  const [detailMovie, setDetailMovie] = useState(null);
  const [confirmState, setConfirmState] = useState(null);

  // Genre Quick Add & Edit State
  const [newGenreName, setNewGenreName] = useState('');
  const [genreError, setGenreError] = useState('');
  const [editingGenreId, setEditingGenreId] = useState(null);
  const [editingGenreName, setEditingGenreName] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [genresRes, moviesRes] = await Promise.all([
        adminApi.getGenres(),
        isAdmin
          ? adminApi.getAdminMovies({ page: 1, pageSize: 100 })
          : adminApi.getPublicMovies({ page: 1, pageSize: 100 }),
      ]);
      const normalizedGenres = (Array.isArray(genresRes) ? genresRes : []).map((g) => ({
        Genre_ID: g.genreId ?? g.GenreId,
        GenreName: g.genreName ?? g.GenreName ?? '',
      }));
      setGenresList(normalizedGenres);

      const rawMovies = Array.isArray(moviesRes?.items)
        ? moviesRes.items
        : Array.isArray(moviesRes?.data?.items)
          ? moviesRes.data.items
          : Array.isArray(moviesRes?.data)
            ? moviesRes.data
            : Array.isArray(moviesRes)
              ? moviesRes
              : [];

      const genreByName = new Map(
        normalizedGenres.map((g) => [g.GenreName.toLowerCase(), g])
      );

      setMovies(
        rawMovies.map((m) => {
          const rawGenreNames = Array.isArray(m.genres) ? m.genres : [];
          const matchedGenres = rawGenreNames
            .map((gItem) => {
              if (typeof gItem === 'string') return genreByName.get(gItem.toLowerCase());
              const id = gItem?.genreId ?? gItem?.GenreId;
              const name = gItem?.genreName ?? gItem?.name ?? '';
              return normalizedGenres.find((x) => x.Genre_ID === id) || { Genre_ID: id, GenreName: name };
            })
            .filter(Boolean);
          return {
            MovieID: m.movieId ?? m.MovieID,
            Title: m.title ?? m.Title ?? '',
            Description: m.description ?? m.Description ?? '',
            Duration: m.duration ?? m.Duration ?? 0,
            PosterURL: m.posterUrl ?? m.PosterURL ?? '',
            TrailerURL: m.trailerUrl ?? m.TrailerURL ?? '',
            AgeRating: m.ageRating ?? m.AgeRating ?? 'P',
            ReleaseDate: m.releaseDate ? String(m.releaseDate).slice(0, 10) : '',
            Status: normalizeMovieStatus(m.status ?? m.Status),
            GenreIDs: matchedGenres.map((g) => g.Genre_ID),
            genres: matchedGenres,
            showtimesCount: m.showtimesCount ?? 0,
          };
        })
      );
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải danh sách phim và thể loại.'));
    } finally {
      setLoading(false);
    }
  }, [isAdmin, toastError]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(id);
  }, [loadData]);

  const enrichedMovies = movies;

  const filteredMovies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedMovies.filter((m) => {
      if (q && !m.Title.toLowerCase().includes(q)) return false;
      if (statusFilter !== 'ALL' && m.Status !== statusFilter) return false;
      if (ratingFilter !== 'ALL' && m.AgeRating !== ratingFilter) return false;
      if (genreFilter !== 'ALL' && !m.GenreIDs.includes(Number(genreFilter))) return false;
      return true;
    });
  }, [enrichedMovies, genreFilter, ratingFilter, search, statusFilter]);

  const activeFiltersCount =
    (search ? 1 : 0) +
    (statusFilter !== 'ALL' ? 1 : 0) +
    (genreFilter !== 'ALL' ? 1 : 0) +
    (ratingFilter !== 'ALL' ? 1 : 0);

  const openCreateModal = () => {
    setEditingMovie(null);
    setFormValues(EMPTY_MOVIE_FORM);
    setTouched({});
    setErrors({});
    setSubmitCount(0);
    setFormOpen(true);
  };

  const openEditModal = (movie) => {
    setEditingMovie(movie);
    setFormValues({
      Title: movie.Title,
      Description: movie.Description || '',
      Duration: String(movie.Duration || 120),
      posterMode: 'url',
      PosterURL: movie.PosterURL || '',
      PosterFile: null,
      trailerMode: 'url',
      TrailerURL: movie.TrailerURL || '',
      TrailerFile: null,
      AgeRating: movie.AgeRating || 'C13',
      ReleaseDate: movie.ReleaseDate || '',
      GenreIDs: movie.GenreIDs || [],
    });
    setTouched({});
    setErrors({});
    setSubmitCount(0);
    setFormOpen(true);
  };

  const handleFieldChange = (name, val) => {
    const next = { ...formValues, [name]: val };
    setFormValues(next);
  };

  const handleFieldBlur = (name) => {
    setTouched((prev) => ({ ...prev, [name]: true }));
  };

  const toggleGenreSelection = (genreId) => {
    const exists = formValues.GenreIDs.includes(genreId);
    const nextIds = exists
      ? formValues.GenreIDs.filter((id) => id !== genreId)
      : [...formValues.GenreIDs, genreId];
    handleFieldChange('GenreIDs', nextIds);
    setTouched((prev) => ({ ...prev, GenreIDs: true }));
  };

  const handleSubmitMovie = async (e) => {
    e.preventDefault();
    const allTouched = Object.keys(MOVIE_FIELD_LABELS).reduce(
      (acc, k) => ({ ...acc, [k]: true }),
      {}
    );
    setTouched(allTouched);
    const valErrors = validateMovieForm(formValues);
    setErrors(valErrors);
    setSubmitCount((c) => c + 1);

    if (Object.keys(valErrors).length > 0) return;

    const fd = new FormData();
    fd.append('Title', formValues.Title.trim());
    fd.append('Description', formValues.Description || '');
    fd.append('Duration', String(Number(formValues.Duration)));
    if (formValues.posterMode === 'file' && formValues.PosterFile) {
      fd.append('PosterFile', formValues.PosterFile);
    } else {
      fd.append('PosterUrl', formValues.PosterURL.trim());
    }
    if (formValues.trailerMode === 'file' && formValues.TrailerFile) {
      fd.append('TrailerFile', formValues.TrailerFile);
    } else {
      fd.append('TrailerUrl', formValues.TrailerURL.trim());
    }
    fd.append('AgeRating', formValues.AgeRating);
    if (formValues.ReleaseDate) fd.append('ReleaseDate', formValues.ReleaseDate);
    for (const gid of formValues.GenreIDs || []) {
      fd.append('GenreIds', String(gid));
    }

    try {
      if (editingMovie) {
        await adminApi.updateMovie(editingMovie.MovieID, fd);
        success('Cập nhật thông tin phim thành công.');
      } else {
        await adminApi.createMovie(fd);
        success('Thêm phim mới thành công.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể lưu thông tin phim.'));
    }
  };

  const handleRequestEndMovie = (movie) => {
    setConfirmState({
      movie,
      variant: 'warning',
      title: 'Xác nhận ngừng chiếu phim',
      message: `Bạn có chắc chắn muốn chuyển phim "${movie.Title}" sang trạng thái Ngừng chiếu (Ended)?`,
      confirmLabel: 'Ngừng chiếu',
      forceEnd: true,
    });
  };

  const handleRequestDeleteMovie = (movie) => {
    setConfirmState({
      movie,
      variant: 'danger',
      title: 'Xác nhận xóa phim',
      message: `Bạn có chắc chắn muốn xóa phim "${movie.Title}" khỏi danh sách? Nếu phim đã có lịch chiếu, hệ thống sẽ đề nghị chuyển sang Ngừng chiếu.`,
      confirmLabel: 'Xóa phim',
      forceEnd: false,
    });
  };

  const handleConfirmDeleteOrEnd = async () => {
    if (!confirmState) return;
    const { movie, forceEnd } = confirmState;
    try {
      if (forceEnd) {
        await adminApi.updateMovieStatus(movie.MovieID, 'Ended');
        success(`Đã chuyển "${movie.Title}" sang trạng thái Ngừng chiếu.`);
        setConfirmState(null);
        await loadData();
        return;
      }
      await adminApi.deleteMovie(movie.MovieID);
      success(`Đã xóa phim "${movie.Title}".`);
      setConfirmState(null);
      await loadData();
    } catch (err) {
      if (err?.status === 409 && !forceEnd) {
        setConfirmState({
          movie,
          variant: 'warning',
          title: 'Không thể xóa vĩnh viễn phim đang có lịch chiếu',
          message: `${getApiErrorMessage(err, 'Phim đã có suất chiếu.')} Bạn có muốn chuyển "${movie.Title}" sang trạng thái Ngừng chiếu (ENDED) không?`,
          confirmLabel: 'Chuyển sang Ngừng chiếu',
          forceEnd: true,
        });
        return;
      }
      toastError(
        getApiErrorMessage(
          err,
          forceEnd ? 'Không thể chuyển trạng thái ngừng chiếu.' : 'Không thể xóa phim.'
        )
      );
      setConfirmState(null);
    }
  };

  const handleAddGenre = async (e) => {
    e.preventDefault();
    const clean = String(newGenreName || '').trim();
    if (!clean) {
      setGenreError('Vui lòng nhập tên thể loại.');
      return;
    }
    try {
      await adminApi.createGenre({ genreName: clean });
      setGenreError('');
      setNewGenreName('');
      success(`Đã thêm thể loại "${clean}".`);
      await loadData();
    } catch (err) {
      setGenreError(getApiErrorMessage(err, 'Không thể thêm thể loại.'));
    }
  };

  const handleUpdateGenre = async (genreId) => {
    const clean = String(editingGenreName || '').trim();
    if (!clean) {
      warning('Tên thể loại không được để trống.');
      return;
    }
    try {
      await adminApi.updateGenre(genreId, { genreName: clean });
      success(`Đã cập nhật thể loại thành "${clean}".`);
      setEditingGenreId(null);
      setEditingGenreName('');
      await loadData();
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể cập nhật thể loại.'));
    }
  };

  const handleDeleteGenre = async (genre) => {
    try {
      await adminApi.deleteGenre(genre.Genre_ID);
      success(`Đã xóa thể loại "${genre.GenreName}".`);
      await loadData();
    } catch (err) {
      warning(getApiErrorMessage(err, 'Không thể xóa thể loại đang được sử dụng.'));
    }
  };

  const posterPreviewUrl = useMemo(
    () => (formValues.PosterFile ? URL.createObjectURL(formValues.PosterFile) : ''),
    [formValues.PosterFile]
  );

  useEffect(() => {
    return () => {
      if (posterPreviewUrl) URL.revokeObjectURL(posterPreviewUrl);
    };
  }, [posterPreviewUrl]);

  const trailerPreviewUrl = useMemo(
    () => (formValues.TrailerFile ? URL.createObjectURL(formValues.TrailerFile) : ''),
    [formValues.TrailerFile]
  );

  useEffect(() => {
    return () => {
      if (trailerPreviewUrl) URL.revokeObjectURL(trailerPreviewUrl);
    };
  }, [trailerPreviewUrl]);

  const trailerMedia = trailerMovie ? resolveTrailerMedia(trailerMovie.TrailerURL) : null;

  return (
    <AdminLayout
      title="Quản lý & Tra cứu Phim"
      subtitle={
        isAdmin
          ? 'Quản lý danh mục phim, thể loại, độ tuổi, poster và trailer toàn hệ thống'
          : 'Chế độ Tra cứu (Read-only): Xem thông tin phim, thời lượng, độ tuổi và trailer'
      }
    >
      {/* Top Tabs & Primary CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex h-10 items-center gap-1 rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab('movies')}
            className={`h-8 rounded-lg px-3 text-xs sm:text-sm transition-colors duration-150 cursor-pointer admin-focus-ring ${
              activeTab === 'movies'
                ? 'bg-[#005198]/10 text-[#005198] font-medium'
                : 'text-gray-500 font-normal hover:text-gray-900 hover:bg-gray-50'
            }`}
          >
            Danh sách phim ({loading ? '...' : movies.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('genres')}
            className={`h-8 rounded-lg px-3 text-xs sm:text-sm transition-colors duration-150 cursor-pointer admin-focus-ring ${
              activeTab === 'genres'
                ? 'bg-[#005198]/10 text-[#005198] font-medium'
                : 'text-gray-500 font-normal hover:text-gray-900 hover:bg-gray-50'
            }`}
          >
            Thể loại ({genresList.length})
          </button>
        </div>

        <PermissionGate allowedRoles={['ADMIN']}>
          {activeTab === 'movies' && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#005198] px-4 text-xs font-semibold text-white hover:bg-[#337ABF] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer admin-focus-ring"
            >
              <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>Thêm phim mới</span>
            </button>
          )}
        </PermissionGate>
      </div>

      {!isAdmin && (
        <div className="rounded-xl border border-sky-200/70 bg-sky-50 px-4 py-2.5 text-xs text-[#005198] flex items-center gap-2">
          <Eye size={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
          <span>
            Vai trò của bạn đang xem danh mục phim ở chế độ <strong className="font-semibold text-[#005198]">chỉ đọc</strong>. Chỉ quản trị viên mới có quyền thêm/sửa/xóa phim.
          </span>
        </div>
      )}

      {activeTab === 'movies' ? (
        <>
          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Tìm theo tên phim..."
            activeCount={activeFiltersCount}
            onReset={() => {
              setSearch('');
              setStatusFilter('ALL');
              setGenreFilter('ALL');
              setRatingFilter('ALL');
            }}
          >
            <select
              aria-label="Lọc theo thể loại"
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Tất cả thể loại</option>
              {genresList.map((g) => (
                <option key={g.Genre_ID} value={String(g.Genre_ID)}>
                  {g.GenreName}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="NOW_SHOWING">Đang chiếu</option>
              <option value="COMING_SOON">Sắp chiếu</option>
              <option value="ENDED">Ngừng chiếu</option>
            </select>

            <select
              aria-label="Lọc theo độ tuổi"
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Mọi độ tuổi</option>
              {ALLOWED_AGE_RATINGS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </FilterBar>

          <DataTable
            rowKey="MovieID"
            data={filteredMovies}
            columns={[
              {
                key: 'Title',
                label: 'Phim',
                sortable: true,
                render: (row) => (
                  <div className="flex items-center gap-3 min-w-[220px]">
                    <PosterThumb src={row.PosterURL} alt={row.Title} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 leading-5 truncate max-w-[240px]">
                        {row.Title}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {row.genres.map((g) => (
                          <span
                            key={g.Genre_ID}
                            className="inline-flex items-center rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-normal leading-4 text-gray-600 whitespace-nowrap"
                          >
                            {g.GenreName}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ),
              },
              {
                key: 'Duration',
                label: 'Thời lượng',
                sortable: true,
                render: (row) => (
                  <span className="admin-mono text-xs text-gray-700 whitespace-nowrap">
                    {row.Duration} phút
                  </span>
                ),
              },
              {
                key: 'AgeRating',
                label: 'Độ tuổi',
                render: (row) => <StatusBadge status={row.AgeRating} size="xs" />,
              },
              {
                key: 'ReleaseDate',
                label: 'Khởi chiếu',
                sortable: true,
                render: (row) => (
                  <span className="admin-mono text-xs text-gray-700 whitespace-nowrap">
                    {formatDateVN(row.ReleaseDate)}
                  </span>
                ),
              },
              {
                key: 'Status',
                label: 'Trạng thái',
                render: (row) => <StatusBadge status={row.Status} size="xs" />,
              },
              {
                key: 'actions',
                label: 'Thao tác',
                align: 'right',
                render: (row) => (
                  <div className="inline-flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setDetailMovie(row)}
                      title="Xem chi tiết phim"
                      aria-label={`Xem chi tiết ${row.Title}`}
                      className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 active:scale-[0.96] transition-colors duration-150 cursor-pointer admin-focus-ring"
                    >
                      <Info size={16} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrailerMovie(row)}
                      title="Xem trailer"
                      aria-label={`Xem trailer ${row.Title}`}
                      className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-[#005198]/10 hover:text-[#005198] active:scale-[0.96] transition-colors duration-150 cursor-pointer admin-focus-ring"
                    >
                      <Play size={16} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    <PermissionGate allowedRoles={['ADMIN']}>
                      <button
                        type="button"
                        onClick={() => openEditModal(row)}
                        title="Chỉnh sửa phim"
                        aria-label={`Chỉnh sửa ${row.Title}`}
                        className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-[#005198]/10 hover:text-[#005198] active:scale-[0.96] transition-colors duration-150 cursor-pointer admin-focus-ring"
                      >
                        <Pencil size={16} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                      {row.Status !== 'ENDED' ? (
                        <button
                          type="button"
                          onClick={() => handleRequestEndMovie(row)}
                          title="Ngừng chiếu"
                          aria-label={`Ngừng chiếu ${row.Title}`}
                          className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-amber-50 hover:text-amber-600 active:scale-[0.96] transition-colors duration-150 cursor-pointer admin-focus-ring"
                        >
                          <CircleStop size={16} strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="size-8 shrink-0" aria-hidden="true" />
                      )}
                      <button
                        type="button"
                        onClick={() => handleRequestDeleteMovie(row)}
                        title="Xóa phim"
                        aria-label={`Xóa ${row.Title}`}
                        className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 active:scale-[0.96] transition-colors duration-150 cursor-pointer admin-focus-ring"
                      >
                        <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    </PermissionGate>
                  </div>
                ),
              },
            ]}
          />
        </>
      ) : (
        /* GENRE TAB */
        <div className="space-y-4">
          <PermissionGate allowedRoles={['ADMIN']}>
            <form
              onSubmit={handleAddGenre}
              className="rounded-2xl border border-gray-100 bg-white shadow-sm p-4 flex flex-col sm:flex-row sm:items-start gap-3"
            >
              <div className="flex-1">
                <FormField id="new-genre-name" label="Thêm thể loại mới" error={genreError}>
                  <input
                    id="new-genre-name"
                    type="text"
                    value={newGenreName}
                    onChange={(e) => {
                      setNewGenreName(e.target.value);
                      setGenreError('');
                    }}
                    placeholder="VD: Phiêu lưu, Tài liệu..."
                    className={adminInputClasses(Boolean(genreError))}
                  />
                </FormField>
              </div>
              <button
                type="submit"
                className="sm:mt-6 rounded-xl bg-[#005198] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#337ABF] cursor-pointer shrink-0 admin-focus-ring"
              >
                + Thêm thể loại
              </button>
            </form>
          </PermissionGate>

          <DataTable
            rowKey="Genre_ID"
            data={genresList.map((g) => ({
              ...g,
              movieCount: movies.filter((m) => m.GenreIDs.includes(g.Genre_ID)).length,
            }))}
            columns={[
              { key: 'Genre_ID', label: 'ID', render: (r) => <span className="text-gray-700">#{r.Genre_ID}</span> },
              {
                key: 'GenreName',
                label: 'Tên thể loại',
                sortable: true,
                render: (r) =>
                  editingGenreId === r.Genre_ID ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingGenreName}
                        onChange={(e) => setEditingGenreName(e.target.value)}
                        className={`${adminInputClasses()} py-1 text-xs max-w-[220px]`}
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateGenre(r.Genre_ID)}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        Lưu
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGenreId(null);
                          setEditingGenreName('');
                        }}
                        className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <span className="font-semibold text-gray-900">{r.GenreName}</span>
                  ),
              },
              {
                key: 'movieCount',
                label: 'Số phim gắn thẻ',
                align: 'center',
                render: (r) => <span className="text-gray-700">{r.movieCount} phim</span>,
              },
              {
                key: 'actions',
                label: 'Thao tác',
                align: 'right',
                render: (r) => (
                  <PermissionGate
                    allowedRoles={['ADMIN']}
                    fallback={<span className="text-[11px] text-gray-500">Chỉ đọc</span>}
                  >
                    <div className="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGenreId(r.Genre_ID);
                          setEditingGenreName(r.GenreName);
                        }}
                        title="Sửa thể loại"
                        aria-label={`Sửa thể loại ${r.GenreName}`}
                        className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-[#005198]/10 hover:text-[#005198] active:scale-[0.96] transition-colors duration-150 cursor-pointer admin-focus-ring"
                      >
                        <Pencil size={16} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGenre(r)}
                        title="Xóa thể loại"
                        aria-label={`Xóa thể loại ${r.GenreName}`}
                        className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 active:scale-[0.96] transition-colors duration-150 cursor-pointer admin-focus-ring"
                      >
                        <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    </div>
                  </PermissionGate>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* Create / Edit Movie Modal */}
      <FormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingMovie ? `Cập nhật Phim: ${editingMovie.Title}` : 'Thêm Phim Mới'}
        subtitle="Mọi trường có dấu (*) là bắt buộc nhập"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="movie-crud-form"
              className="rounded-xl bg-[#005198] px-5 py-2 text-xs font-semibold text-white hover:bg-[#337ABF] cursor-pointer"
            >
              {editingMovie ? 'Lưu cập nhật' : 'Tạo phim'}
            </button>
          </>
        }
      >
        <form id="movie-crud-form" onSubmit={handleSubmitMovie} noValidate className="space-y-4">
          <ErrorSummary
            errors={{
              Title: touched.Title ? errors.Title : '',
              Duration: touched.Duration ? errors.Duration : '',
              AgeRating: touched.AgeRating ? errors.AgeRating : '',
              Status: touched.Status ? errors.Status : '',
              ReleaseDate: touched.ReleaseDate ? errors.ReleaseDate : '',
              PosterURL: touched.PosterURL ? errors.PosterURL : '',
              TrailerURL: touched.TrailerURL ? errors.TrailerURL : '',
              GenreIDs: touched.GenreIDs ? errors.GenreIDs : '',
            }}
            fieldLabels={MOVIE_FIELD_LABELS}
            submitCount={submitCount}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              id="Title"
              label="Tên phim"
              required
              error={touched.Title ? errors.Title : ''}
              className="md:col-span-2"
            >
              <input
                id="Title"
                type="text"
                value={formValues.Title}
                onChange={(e) => handleFieldChange('Title', e.target.value)}
                onBlur={() => handleFieldBlur('Title')}
                placeholder="VD: Dune: Hành Tinh Cát - Phần 2"
                aria-invalid={Boolean(touched.Title && errors.Title)}
                aria-describedby={touched.Title && errors.Title ? 'Title-error' : undefined}
                className={adminInputClasses(Boolean(touched.Title && errors.Title))}
              />
            </FormField>

            <FormField
              id="Duration"
              label="Thời lượng (phút)"
              required
              hint="Giá trị hợp lệ từ 30 đến 360 phút"
              error={touched.Duration ? errors.Duration : ''}
            >
              <input
                id="Duration"
                type="number"
                value={formValues.Duration}
                onChange={(e) => handleFieldChange('Duration', e.target.value)}
                onBlur={() => handleFieldBlur('Duration')}
                aria-invalid={Boolean(touched.Duration && errors.Duration)}
                aria-describedby={touched.Duration && errors.Duration ? 'Duration-error' : undefined}
                className={adminInputClasses(Boolean(touched.Duration && errors.Duration))}
              />
            </FormField>

            <FormField
              id="ReleaseDate"
              label="Ngày khởi chiếu"
              required
              error={touched.ReleaseDate ? errors.ReleaseDate : ''}
            >
              <DateInput
                id="ReleaseDate"
                theme="light"
                value={formValues.ReleaseDate}
                onChange={(e) => handleFieldChange('ReleaseDate', e.target.value)}
                onBlur={() => handleFieldBlur('ReleaseDate')}
                aria-invalid={Boolean(touched.ReleaseDate && errors.ReleaseDate)}
                className={adminInputClasses(Boolean(touched.ReleaseDate && errors.ReleaseDate))}
              />
            </FormField>

            <FormField
              id="AgeRating"
              label="Phân loại độ tuổi"
              required
              error={touched.AgeRating ? errors.AgeRating : ''}
            >
              <select
                id="AgeRating"
                value={formValues.AgeRating}
                onChange={(e) => handleFieldChange('AgeRating', e.target.value)}
                onBlur={() => handleFieldBlur('AgeRating')}
                className={adminInputClasses(Boolean(touched.AgeRating && errors.AgeRating))}
              >
                {ALLOWED_AGE_RATINGS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              id="PosterURL"
              label="Ảnh Poster"
              required
              error={touched.PosterURL ? errors.PosterURL : ''}
            >
              <div className="space-y-2.5">
                <div className="inline-flex rounded-xl border border-gray-200 bg-gray-50/70 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setFormValues((prev) => ({ ...prev, posterMode: 'url', PosterFile: null }));
                      setTouched((prev) => ({ ...prev, PosterURL: false }));
                    }}
                    className={`rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                      formValues.posterMode === 'url'
                        ? 'bg-[#005198]/10 text-[#005198] font-medium'
                        : 'text-gray-500 hover:bg-gray-100/70 hover:text-gray-900'
                    }`}
                  >
                    Nhập link URL
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormValues((prev) => ({ ...prev, posterMode: 'file' }));
                      setTouched((prev) => ({ ...prev, PosterURL: false }));
                    }}
                    className={`rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                      formValues.posterMode === 'file'
                        ? 'bg-[#005198]/10 text-[#005198] font-medium'
                        : 'text-gray-500 hover:bg-gray-100/70 hover:text-gray-900'
                    }`}
                  >
                    Tải file từ máy
                  </button>
                </div>

                {formValues.posterMode === 'url' ? (
                  <div className="relative">
                    <span
                      className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-gray-400"
                      aria-hidden="true"
                    >
                      link
                    </span>
                    <input
                      id="PosterURL"
                      type="url"
                      value={formValues.PosterURL}
                      onChange={(e) => handleFieldChange('PosterURL', e.target.value)}
                      onBlur={() => handleFieldBlur('PosterURL')}
                      placeholder="https://image.tmdb.org/t/p/w500/..."
                      className={`${adminInputClasses(Boolean(touched.PosterURL && errors.PosterURL))} pl-9`}
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label
                      htmlFor="PosterFile"
                      className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-gray-300 bg-gray-50/70 px-3.5 py-2.5 text-xs text-gray-600 hover:border-[#005198]/60 hover:bg-[#005198]/[0.02] cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span className="material-symbols-outlined text-[18px] text-[#005198]" aria-hidden="true">
                          upload_file
                        </span>
                        <span className="truncate">
                          {formValues.PosterFile
                            ? `${formValues.PosterFile.name} (${(formValues.PosterFile.size / (1024 * 1024)).toFixed(2)} MB)`
                            : 'Chọn ảnh Poster (.jpg, .png, .webp - tối đa 5MB)'}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700">
                        Chọn file
                      </span>
                    </label>
                    <input
                      id="PosterFile"
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        handleFieldChange('PosterFile', file);
                        setTouched((prev) => ({ ...prev, PosterURL: true }));
                      }}
                    />
                    {posterPreviewUrl && (
                      <img
                        src={posterPreviewUrl}
                        alt="Xem trước Poster"
                        className="h-24 w-16 rounded-lg object-cover border border-gray-200"
                      />
                    )}
                  </div>
                )}
              </div>
            </FormField>

            <FormField
              id="TrailerURL"
              label="Video Trailer"
              required
              error={touched.TrailerURL ? errors.TrailerURL : ''}
            >
              <div className="space-y-2.5">
                <div className="inline-flex rounded-xl border border-gray-200 bg-gray-50/70 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setFormValues((prev) => ({ ...prev, trailerMode: 'url', TrailerFile: null }));
                      setTouched((prev) => ({ ...prev, TrailerURL: false }));
                    }}
                    className={`rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                      formValues.trailerMode === 'url'
                        ? 'bg-[#005198]/10 text-[#005198] font-medium'
                        : 'text-gray-500 hover:bg-gray-100/70 hover:text-gray-900'
                    }`}
                  >
                    Nhập link URL
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormValues((prev) => ({ ...prev, trailerMode: 'file' }));
                      setTouched((prev) => ({ ...prev, TrailerURL: false }));
                    }}
                    className={`rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                      formValues.trailerMode === 'file'
                        ? 'bg-[#005198]/10 text-[#005198] font-medium'
                        : 'text-gray-500 hover:bg-gray-100/70 hover:text-gray-900'
                    }`}
                  >
                    Tải file từ máy
                  </button>
                </div>

                {formValues.trailerMode === 'url' ? (
                  <div className="relative">
                    <span
                      className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-gray-400"
                      aria-hidden="true"
                    >
                      link
                    </span>
                    <input
                      id="TrailerURL"
                      type="url"
                      value={formValues.TrailerURL}
                      onChange={(e) => handleFieldChange('TrailerURL', e.target.value)}
                      onBlur={() => handleFieldBlur('TrailerURL')}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className={`${adminInputClasses(Boolean(touched.TrailerURL && errors.TrailerURL))} pl-9`}
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label
                      htmlFor="TrailerFile"
                      className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-gray-300 bg-gray-50/70 px-3.5 py-2.5 text-xs text-gray-600 hover:border-[#005198]/60 hover:bg-[#005198]/[0.02] cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span className="material-symbols-outlined text-[18px] text-[#005198]" aria-hidden="true">
                          video_file
                        </span>
                        <span className="truncate">
                          {formValues.TrailerFile
                            ? `${formValues.TrailerFile.name} (${(formValues.TrailerFile.size / (1024 * 1024)).toFixed(2)} MB)`
                            : 'Chọn video Trailer (.mp4, .webm, .mov - tối đa 100MB)'}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700">
                        Chọn file
                      </span>
                    </label>
                    <input
                      id="TrailerFile"
                      type="file"
                      accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        handleFieldChange('TrailerFile', file);
                        setTouched((prev) => ({ ...prev, TrailerURL: true }));
                      }}
                    />
                    {trailerPreviewUrl && (
                      <video
                        src={trailerPreviewUrl}
                        controls
                        className="h-28 w-full rounded-lg border border-gray-200 bg-gray-950 object-contain"
                      />
                    )}
                  </div>
                )}
              </div>
            </FormField>

            <FormField
              id="GenreIDs"
              label="Thể loại phim"
              required
              error={touched.GenreIDs ? errors.GenreIDs : ''}
              className="md:col-span-2"
            >
              <div id="GenreIDs" tabIndex={-1} className="flex flex-wrap gap-2 pt-1">
                {genresList.map((g) => {
                  const selected = formValues.GenreIDs.includes(g.Genre_ID);
                  return (
                    <button
                      key={g.Genre_ID}
                      type="button"
                      onClick={() => toggleGenreSelection(g.Genre_ID)}
                      aria-pressed={selected}
                      className={`rounded-xl border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#005198]/10 border-[#005198]/30 text-[#005198] font-medium'
                          : 'bg-white border-gray-200 text-gray-600 font-medium hover:border-[#005198]/40 hover:text-gray-900 hover:bg-gray-50'
                      }`}
                    >
                      {g.GenreName}
                    </button>
                  );
                })}
              </div>
            </FormField>

            <FormField id="Description" label="Mô tả nội dung" className="md:col-span-2">
              <textarea
                id="Description"
                rows={3}
                value={formValues.Description}
                onChange={(e) => handleFieldChange('Description', e.target.value)}
                placeholder="Tóm tắt nội dung phim..."
                className={adminInputClasses()}
              />
            </FormField>
          </div>
        </form>
      </FormModal>

      {/* Movie Detail Modal */}
      <FormModal
        isOpen={Boolean(detailMovie)}
        onClose={() => setDetailMovie(null)}
        title={detailMovie?.Title || 'Chi tiết phim'}
        size="md"
      >
        {detailMovie && (
          <div className="flex flex-col sm:flex-row gap-4 text-xs text-gray-700">
            <PosterThumb
              src={detailMovie.PosterURL}
              alt={detailMovie.Title}
              className="w-36 aspect-[2/3] rounded-2xl object-cover border border-gray-200 self-center sm:self-start shrink-0"
            />
            <div className="space-y-2.5 flex-1">
              <div className="flex flex-wrap gap-2">
                <StatusBadge status={detailMovie.Status} size="xs" />
                <StatusBadge status={detailMovie.AgeRating} size="xs" />
              </div>
              <p className="text-gray-600 leading-relaxed">{detailMovie.Description || 'Chưa có mô tả.'}</p>
              <p>
                <strong className="text-gray-900">Thời lượng:</strong> {detailMovie.Duration} phút
              </p>
              <p>
                <strong className="text-gray-900">Khởi chiếu:</strong> {formatDateVN(detailMovie.ReleaseDate)}
              </p>
              <p>
                <strong className="text-gray-900">Số suất chiếu hiện có:</strong> {detailMovie.showtimesCount} suất
              </p>
            </div>
          </div>
        )}
      </FormModal>

      {/* Trailer Preview Modal */}
      <FormModal
        isOpen={Boolean(trailerMovie)}
        onClose={() => setTrailerMovie(null)}
        title={`Trailer: ${trailerMovie?.Title || ''}`}
        size="lg"
      >
        {trailerMovie && (
          <div className="space-y-3">
            {trailerMedia?.type === 'video' ? (
              <div className="aspect-video w-full overflow-hidden rounded-2xl border border-gray-200 bg-gray-950">
                <video
                  key={trailerMedia.src}
                  src={trailerMedia.src}
                  controls
                  playsInline
                  className="size-full bg-gray-950"
                />
              </div>
            ) : trailerMedia?.type === 'youtube' || trailerMedia?.type === 'iframe' ? (
              <div className="aspect-video w-full overflow-hidden rounded-2xl border border-gray-200 bg-gray-950">
                <iframe
                  key={trailerMedia.src}
                  title={`Trailer ${trailerMovie.Title}`}
                  src={trailerMedia.src}
                  className="size-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50/70 p-6 text-center space-y-2 text-xs">
                <p className="text-gray-600">
                  Không thể nhúng trực tiếp định dạng liên kết này trong khung preview.
                </p>
                <a
                  href={resolveMediaUrl(trailerMovie.TrailerURL)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#005198] hover:text-[#337ABF] underline font-semibold"
                >
                  <span>Mở liên kết Trailer ở tab mới</span>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    open_in_new
                  </span>
                </a>
              </div>
            )}
          </div>
        )}
      </FormModal>

      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={handleConfirmDeleteOrEnd}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Xác nhận'}
        variant={confirmState?.variant || 'warning'}
      />
    </AdminLayout>
  );
};

export default ManageMovies;
