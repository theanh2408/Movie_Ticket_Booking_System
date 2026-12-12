import { useCallback, useEffect, useRef, useState } from 'react';
import { FormModal } from './FormModal';
import { StatusBadge } from './StatusBadge';
import adminApi from '../../api/adminApi';
import { getApiErrorMessage } from '../../services/adminAxiosClient';
import { formatDateVN } from '../../utils/adminFormatters';
import { adminInputClasses } from '../../utils/adminUiHelpers';
import {
  formatMovieCode,
  getMovieShowtimeEligibility,
  normalizeMovieForShowtime,
} from '../../utils/movieLookupHelpers';

const MOVIE_STATUS_OPTIONS = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'NowShowing', label: 'Đang chiếu' },
  { value: 'ComingSoon', label: 'Sắp chiếu' },
  { value: 'Ended', label: 'Ngừng chiếu' },
  { value: 'Inactive', label: 'Tạm dừng' },
];

export const MovieLookupModal = ({
  isOpen,
  onClose,
  selectedMovieId = '',
  onSelect,
  pageSize = 8,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [genreFilter, setGenreFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [genres, setGenres] = useState([]);
  const [items, setItems] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const requestSeqRef = useRef(0);
  const genresLoadedRef = useRef(false);

  // Debounce từ khóa tìm kiếm (300ms) và tự động đưa về trang 1
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedKeyword(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Tải danh sách thể loại 1 lần duy nhất khi mở modal
  useEffect(() => {
    if (!isOpen || genresLoadedRef.current) return;
    let active = true;
    adminApi
      .getPublicGenres()
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setGenres(
          list.map((g) => ({
            GenreID: g.genreId ?? g.GenreId,
            GenreName: g.genreName ?? g.name ?? g.GenreName ?? '',
          }))
        );
        genresLoadedRef.current = true;
      })
      .catch(() => {
        // Không chặn luồng tra cứu phim nếu không tải được danh sách thể loại
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const fetchMovies = useCallback(async () => {
    if (!isOpen) return;
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setErrorMsg('');

    try {
      const params = {
        page,
        pageSize,
        ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}),
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        ...(genreFilter !== 'ALL' ? { genreId: Number(genreFilter) } : {}),
      };

      const res = await adminApi.getAdminMovies(params);
      if (seq !== requestSeqRef.current) return;

      const payload = res?.items ? res : res?.data || {};
      const rawItems = Array.isArray(payload.items)
        ? payload.items
        : Array.isArray(res)
          ? res
          : [];
      const normalized = rawItems.map(normalizeMovieForShowtime);
      const total = Number(payload.totalItems ?? normalized.length);
      const pages = Math.max(1, Number(payload.totalPages ?? Math.ceil(total / pageSize)));

      setItems(normalized);
      setTotalItems(total);
      setTotalPages(pages);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setItems([]);
      setTotalItems(0);
      setTotalPages(1);
      setErrorMsg(getApiErrorMessage(err, 'Không thể tải danh sách phim. Vui lòng thử lại.'));
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [debouncedKeyword, genreFilter, isOpen, page, pageSize, statusFilter]);

  useEffect(() => {
    const id = setTimeout(() => {
      fetchMovies();
    }, 0);
    return () => clearTimeout(id);
  }, [fetchMovies]);

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedKeyword('');
    setStatusFilter('ALL');
    setGenreFilter('ALL');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(searchInput.trim()) || statusFilter !== 'ALL' || genreFilter !== 'ALL';

  const handleSelectMovie = (movie) => {
    const { eligible } = getMovieShowtimeEligibility(movie);
    if (!eligible) return;
    onSelect?.(movie);
    onClose?.();
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      title="Tra cứu & Chọn phim"
      subtitle="Tìm kiếm theo tên phim, lọc theo trạng thái hoặc thể loại để chọn phim xếp lịch chiếu"
      size="xl"
      zIndexClass="z-[80]"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-gray-500">
            {totalItems > 0
              ? `Trang ${page} / ${totalPages} · Tổng ${totalItems} phim`
              : '0 phim phù hợp'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                chevron_left
              </span>
              <span>Trước</span>
            </button>
            <button
              type="button"
              disabled={loading || page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>Sau</span>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                chevron_right
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-gray-200 bg-white px-4 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Thanh tìm kiếm & Bộ lọc */}
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <span
              className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-gray-400"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              aria-label="Tìm kiếm phim theo tên"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo tên phim..."
              className={`${adminInputClasses()} pl-9 pr-8 py-2 text-xs`}
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => setSearchInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  close
                </span>
              </button>
            )}
          </div>

          <select
            aria-label="Lọc theo trạng thái phim"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className={`${adminInputClasses()} md:w-auto py-2 text-xs`}
          >
            {MOVIE_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {genres.length > 0 && (
            <select
              aria-label="Lọc theo thể loại phim"
              value={genreFilter}
              onChange={(e) => {
                setGenreFilter(e.target.value);
                setPage(1);
              }}
              className={`${adminInputClasses()} md:w-auto py-2 text-xs`}
            >
              <option value="ALL">Tất cả thể loại</option>
              {genres.map((g) => (
                <option key={g.GenreID} value={String(g.GenreID)}>
                  {g.GenreName}
                </option>
              ))}
            </select>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                restart_alt
              </span>
              <span>Đặt lại</span>
            </button>
          )}
        </div>

        {/* Trạng thái lỗi API */}
        {errorMsg && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200/70 bg-rose-50 px-4 py-3 text-xs text-rose-700"
          >
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-rose-600" aria-hidden="true">
                error
              </span>
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={fetchMovies}
              className="rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100/60 cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Bảng danh sách phim */}
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50/80 text-[11px] font-medium uppercase tracking-wide text-gray-500">
                <th className="px-3.5 py-3 whitespace-nowrap">Mã phim</th>
                <th className="px-3.5 py-3">Tên phim</th>
                <th className="px-3.5 py-3">Thể loại</th>
                <th className="px-3.5 py-3 whitespace-nowrap">Thời lượng</th>
                <th className="px-3.5 py-3 whitespace-nowrap">Ngày khởi chiếu</th>
                <th className="px-3.5 py-3 whitespace-nowrap">Trạng thái</th>
                <th className="px-3.5 py-3 text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                    <div className="inline-flex items-center gap-2">
                      <span
                        className="material-symbols-outlined animate-spin text-[18px] text-[#005198]"
                        aria-hidden="true"
                      >
                        progress_activity
                      </span>
                      <span>Đang tải danh sách phim...</span>
                    </div>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                    Không tìm thấy phim nào phù hợp với điều kiện tìm kiếm.
                  </td>
                </tr>
              ) : (
                items.map((movie) => {
                  const isSelected = Number(selectedMovieId) === Number(movie.MovieID);
                  const { eligible, reason } = getMovieShowtimeEligibility(movie);

                  return (
                    <tr
                      key={movie.MovieID}
                      onClick={() => {
                        if (eligible) handleSelectMovie(movie);
                      }}
                      className={`transition-colors ${
                        eligible
                          ? isSelected
                            ? 'bg-[#005198]/10 cursor-pointer'
                            : 'hover:bg-gray-50/70 cursor-pointer'
                          : 'opacity-55 cursor-not-allowed'
                      }`}
                    >
                      <td className="px-3.5 py-3 font-mono text-[11px] text-gray-700 whitespace-nowrap">
                        {formatMovieCode(movie.MovieID)}
                      </td>
                      <td className="px-3.5 py-3">
                        <p className="font-semibold text-gray-900 leading-snug">{movie.Title}</p>
                        {!eligible && (
                          <p className="mt-0.5 text-[10px] text-amber-700">{reason}</p>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-gray-700 max-w-[180px]">
                        {movie.Genres.length > 0 ? movie.Genres.join(', ') : '—'}
                      </td>
                      <td className="px-3.5 py-3 text-gray-700 whitespace-nowrap">
                        {movie.Duration > 0 ? `${movie.Duration} phút` : 'Chưa cập nhật'}
                      </td>
                      <td className="px-3.5 py-3 text-gray-700 whitespace-nowrap">
                        {movie.ReleaseDate ? formatDateVN(movie.ReleaseDate) : '—'}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <StatusBadge status={movie.Status} size="xs" />
                      </td>
                      <td className="px-3.5 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={!eligible}
                          title={eligible ? `Chọn phim ${movie.Title}` : reason}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectMovie(movie);
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            !eligible
                              ? 'border border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed'
                              : isSelected
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer'
                                : 'bg-[#005198] text-white hover:bg-[#337ABF] cursor-pointer'
                          }`}
                        >
                          {isSelected ? 'Đang chọn' : 'Chọn'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </FormModal>
  );
};

export default MovieLookupModal;
