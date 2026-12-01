import { useState, useEffect, useMemo, useRef } from 'react';
import { cn } from '../lib/cn';

/**
 * Dropdown đa lựa chọn lọc phim theo thể loại (OR logic).
 * Phân biệt lựa chọn tạm thời (draftIds) và lựa chọn đã áp dụng (selectedGenreIds).
 */
export const GenreFilterDropdown = ({
  genres = [],
  selectedGenreIds = [],
  onApply,
  loading = false,
  error = null,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [draftIds, setDraftIds] = useState([]);
  const [genreSearch, setGenreSearch] = useState('');
  const containerRef = useRef(null);

  const openDropdown = () => {
    setDraftIds(selectedGenreIds);
    setGenreSearch('');
    setIsOpen(true);
  };

  const closeWithoutApply = () => {
    setIsOpen(false);
    setGenreSearch('');
    setDraftIds(selectedGenreIds);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        closeWithoutApply();
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closeWithoutApply();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  });

  const filteredGenres = useMemo(() => {
    const q = genreSearch.trim().toLowerCase();
    if (!q) return genres;
    return genres.filter((g) =>
      String(g.genreName || g.name || '')
        .toLowerCase()
        .includes(q)
    );
  }, [genres, genreSearch]);

  const toggleDraftId = (genreId) => {
    setDraftIds((prev) =>
      prev.includes(genreId)
        ? prev.filter((id) => id !== genreId)
        : [...prev, genreId]
    );
  };

  const handleSelectAll = () => {
    const visibleIds = filteredGenres.map((g) => g.genreId);
    setDraftIds((prev) => {
      const next = new Set(prev);
      visibleIds.forEach((id) => next.add(id));
      return Array.from(next);
    });
  };

  const handleClearDraft = () => {
    setDraftIds([]);
  };

  const handleApply = () => {
    onApply?.(draftIds);
    setIsOpen(false);
    setGenreSearch('');
  };

  const selectedCount = selectedGenreIds.length;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => (isOpen ? closeWithoutApply() : openDropdown())}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={cn(
          'inline-flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap',
          selectedCount > 0 || isOpen
            ? 'bg-[#005198]/5 border-[#005198] text-[#005198] ring-2 ring-[#005198]/15'
            : 'bg-white border-gray-300 text-gray-900 hover:border-[#005198]'
        )}
      >
        <span className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            filter_list
          </span>
          <span>{selectedCount > 0 ? `Thể loại (${selectedCount})` : 'Thể loại'}</span>
        </span>
        <span
          className={cn(
            'material-symbols-outlined text-[18px] transition-transform',
            isOpen && 'rotate-180'
          )}
          aria-hidden="true"
        >
          expand_more
        </span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Lọc theo thể loại phim"
          className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-[min(calc(100vw-2rem),320px)] rounded-2xl bg-white border border-gray-200 shadow-xl z-50 overflow-hidden"
        >
          {/* Search inside dropdown */}
          <div className="p-3 border-b border-gray-100 space-y-2">
            <div className="relative">
              <span
                className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-[16px] pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="text"
                value={genreSearch}
                onChange={(e) => setGenreSearch(e.target.value)}
                placeholder="Tìm thể loại..."
                aria-label="Tìm thể loại"
                className="w-full rounded-lg border border-gray-200 bg-gray-50 pl-8 pr-7 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 focus:bg-white focus:border-[#005198] outline-none"
              />
              {genreSearch && (
                <button
                  type="button"
                  onClick={() => setGenreSearch('')}
                  aria-label="Xóa tìm kiếm thể loại"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]">close</span>
                </button>
              )}
            </div>

            {!loading && genres.length > 0 && (
              <div className="flex items-center justify-between text-[11px] font-medium">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="text-[#005198] hover:text-[#003D73] hover:underline cursor-pointer"
                >
                  Chọn tất cả
                </button>
                <button
                  type="button"
                  onClick={handleClearDraft}
                  disabled={draftIds.length === 0}
                  className="text-gray-500 hover:text-gray-900 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Xóa lựa chọn ({draftIds.length})
                </button>
              </div>
            )}
          </div>

          {/* Checkbox list */}
          <div className="max-h-60 overflow-y-auto p-2 space-y-0.5">
            {loading ? (
              <div className="py-6 flex flex-col items-center justify-center gap-2 text-xs text-gray-500">
                <span className="size-5 rounded-full border-2 border-[#005198] border-t-transparent animate-spin" />
                <span>Đang tải thể loại...</span>
              </div>
            ) : error ? (
              <div className="py-6 px-3 text-center text-xs text-red-600">
                {error}
              </div>
            ) : filteredGenres.length === 0 ? (
              <div className="py-6 px-3 text-center text-xs text-gray-500">
                {genres.length === 0
                  ? 'Chưa có dữ liệu thể loại.'
                  : 'Không tìm thấy thể loại phù hợp.'}
              </div>
            ) : (
              filteredGenres.map((genre) => {
                const label = genre.genreName || genre.name;
                const checked = draftIds.includes(genre.genreId);
                return (
                  <label
                    key={genre.genreId}
                    className={cn(
                      'flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors select-none',
                      checked
                        ? 'bg-[#005198]/8 text-[#005198] font-semibold'
                        : 'text-gray-700 hover:bg-gray-100'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDraftId(genre.genreId)}
                      className="size-4 rounded border-gray-300 text-[#005198] focus:ring-[#005198] accent-[#005198] cursor-pointer"
                    />
                    <span className="truncate">{label}</span>
                  </label>
                );
              })
            )}
          </div>

          {/* Footer actions */}
          <div className="p-2.5 border-t border-gray-100 bg-gray-50 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={closeWithoutApply}
              className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-100 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="px-3.5 py-1.5 rounded-lg bg-[#005198] hover:bg-[#003D73] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              Áp dụng
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default GenreFilterDropdown;
