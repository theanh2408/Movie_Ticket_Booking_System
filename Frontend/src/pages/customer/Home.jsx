import { useState, useMemo } from 'react';
import { MainLayout } from '../../layouts/MainLayout';
import { MovieCardGrid } from '../../components/MovieCardGrid';
import { GenreFilterDropdown } from '../../components/GenreFilterDropdown';
import { HomePromotionSection } from '../../components/promotions/HomePromotionSection';
import { useMovies } from '../../hooks/useMovies';
import { useDebounce } from '../../hooks/useDebounce';
import { useCinema } from '../../context/cinemaContextValue';
import { cn } from '../../lib/cn';

export const Home = () => {
  const { selectedCinemaId, loading: loadingCinemas } = useCinema();
  const [statusTab, setStatusTab] = useState('now-showing'); // 'now-showing' | 'coming-soon'
  const [selectedGenreIds, setSelectedGenreIds] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('duration');

  // Debounce từ khóa tìm kiếm 350ms (reset về '' sẽ tải lại ngay lập tức)
  const debouncedSearch = useDebounce(searchQuery, 350);

  // NowShowing lọc theo rạp đang chọn trên Header; ComingSoon hiển thị toàn hệ thống
  const {
    items: movies,
    genres,
    genresLoading,
    genresError,
    loading,
    error,
    refetch,
  } = useMovies({
    status: statusTab === 'now-showing' ? 'NowShowing' : 'ComingSoon',
    cinemaId: statusTab === 'now-showing' ? selectedCinemaId : null,
    skip: statusTab === 'now-showing' && loadingCinemas && !selectedCinemaId,
    search: debouncedSearch,
    genreIds: selectedGenreIds,
  });

  const selectedGenres = useMemo(
    () =>
      selectedGenreIds
        .map((id) => genres.find((g) => g.genreId === id))
        .filter(Boolean),
    [genres, selectedGenreIds]
  );

  const isSearchPending =
    searchQuery.trim() !== '' && (loading || searchQuery !== debouncedSearch);

  // Lọc và sắp xếp phía client nếu cần thêm tiêu chí bổ sung
  const sortedMovies = useMemo(() => {
    return [...movies].sort((a, b) => {
      if (sortBy === 'duration') return (b.duration || 0) - (a.duration || 0);
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return 0;
    });
  }, [movies, sortBy]);

  return (
    <MainLayout className="bg-[#F8F8F8] text-gray-900" footerClassName="mt-0">
      <div className="bg-[#F8F8F8] text-gray-900">
        {/* 3. FILTER & SEARCH BAR */}
        <section className="w-full px-4 sm:px-8 lg:px-12 py-5 bg-white sticky top-20 z-40 border-b border-gray-200 shadow-sm">
          <div className="max-w-[1155px] mx-auto flex flex-col gap-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Status Tabs */}
              <div className="inline-flex items-center gap-1.5 p-1.5 rounded-2xl bg-gray-100 shrink-0 self-start border border-gray-200">
                <button
                  onClick={() => setStatusTab('now-showing')}
                  className={cn(
                    'px-4 sm:px-5 py-2 rounded-xl font-headline text-xs sm:text-sm flex items-center gap-2 cursor-pointer',
                    statusTab === 'now-showing'
                      ? 'bg-[#005198] text-white font-semibold shadow-sm'
                      : 'bg-slate-500 hover:bg-[#337ABF] text-white font-medium transition-colors'
                  )}
                  type="button"
                >
                  <span className="material-symbols-outlined text-[18px]">theaters</span>
                  <span>Phim Đang Chiếu</span>
                </button>
                <button
                  onClick={() => setStatusTab('coming-soon')}
                  className={cn(
                    'px-4 sm:px-5 py-2 rounded-xl font-headline text-xs sm:text-sm flex items-center gap-2 cursor-pointer',
                    statusTab === 'coming-soon'
                      ? 'bg-[#005198] text-white font-semibold shadow-sm'
                      : 'bg-slate-500 hover:bg-[#337ABF] text-white font-medium transition-colors'
                  )}
                  type="button"
                >
                  <span className="material-symbols-outlined text-[18px]">upcoming</span>
                  <span>Phim Sắp Chiếu</span>
                </button>
              </div>

              {/* Search & Filter Controls */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 flex-1 lg:justify-end">
                {/* Search Bar */}
                <div className="flex-1 min-w-[180px] max-w-md relative">
                  <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none text-[18px]">
                    search
                  </span>
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-white border border-gray-300 text-gray-900 placeholder:text-gray-500 text-xs sm:text-sm pl-10 pr-16 py-2.5 rounded-xl focus:border-[#005198] focus:ring-2 focus:ring-[#005198]/20 outline-none transition-all"
                    placeholder="Tìm theo tên phim..."
                    type="text"
                  />
                  {isSearchPending && (
                    <span
                      aria-label="Đang tìm kiếm"
                      className="pointer-events-none absolute right-9 top-1/2 -translate-y-1/2 size-4 rounded-full border-2 border-[#005198] border-t-transparent animate-spin"
                    />
                  )}
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-900 cursor-pointer"
                      aria-label="Xóa từ khóa tìm kiếm"
                      type="button"
                    >
                      <span className="material-symbols-outlined text-[16px]">clear</span>
                    </button>
                  )}
                </div>

                {/* Multi-select Genre Dropdown */}
                <GenreFilterDropdown
                  genres={genres}
                  selectedGenreIds={selectedGenreIds}
                  onApply={setSelectedGenreIds}
                  loading={genresLoading}
                  error={genresError}
                />

                {/* Sorter */}
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-gray-900 font-medium text-xs hidden xl:inline">Sắp xếp:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="px-3 py-2.5 rounded-xl bg-white border border-gray-300 text-gray-900 text-xs font-medium focus:border-[#005198] focus:ring-2 focus:ring-[#005198]/20 outline-none cursor-pointer"
                  >
                    <option value="duration">Thời lượng dài nhất</option>
                    <option value="title">Tên phim A-Z</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Selected Genre Chips */}
            {selectedGenres.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="text-xs font-medium text-gray-600">Đang lọc:</span>
                {selectedGenres.map((genre) => {
                  const genreLabel = genre.genreName || genre.name;
                  return (
                    <span
                      key={genre.genreId}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#005198]/10 border border-[#005198]/25 text-[#005198] text-xs font-semibold"
                    >
                      <span>{genreLabel}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedGenreIds((prev) =>
                            prev.filter((id) => id !== genre.genreId)
                          )
                        }
                        aria-label={`Bỏ lọc thể loại ${genreLabel}`}
                        className="inline-flex items-center justify-center rounded-full hover:bg-[#005198]/15 p-0.5 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">close</span>
                      </button>
                    </span>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setSelectedGenreIds([])}
                  className="text-xs font-semibold text-gray-600 hover:text-[#005198] underline cursor-pointer ml-1"
                >
                  Xóa tất cả
                </button>
              </div>
            )}
          </div>
        </section>

        {/* 4. MOVIE GRID */}
        <section className="w-full px-4 sm:px-8 lg:px-12 py-10 bg-[#F8F8F8]">
          <div className="max-w-7xl mx-auto space-y-8 min-h-[420px]">
            {/* Error Message State */}
            {!loading && error ? (
              <div className="min-h-[420px] py-16 text-center bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col items-center justify-center space-y-3">
                <span className="material-symbols-outlined text-[48px] text-[#005198]">error</span>
                <h3 className="text-base font-semibold text-gray-900">Không thể tải dữ liệu phim</h3>
                <p className="text-xs text-gray-600 max-w-md mx-auto">{error}</p>
                <button
                  onClick={() => refetch()}
                  className="px-5 py-2.5 rounded-lg bg-[#005198] hover:bg-[#003D73] text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            ) : (
              <MovieCardGrid
                movies={sortedMovies}
                loading={loading}
                skeletonCount={8}
                cinemaId={statusTab === 'now-showing' ? selectedCinemaId : null}
                emptyTitle="Không tìm thấy phim phù hợp"
                emptyDescription="Vui lòng thử tìm kiếm với từ khóa khác hoặc chuyển sang thể loại khác."
                emptyAction={
                  (selectedGenreIds.length > 0 || searchQuery.trim() !== '') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGenreIds([]);
                        setSearchQuery('');
                      }}
                      className="px-4 py-2 rounded-lg bg-[#005198] hover:bg-[#003D73] text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      Xóa bộ lọc
                    </button>
                  )
                }
              />
            )}
          </div>
        </section>

        {/* FEATURED PROMOTIONS */}
        <HomePromotionSection />

        {/* 2. EXPERIENCE HIGHLIGHTS */}
        <section className="w-full px-4 sm:px-8 lg:px-12 py-12 bg-white border-t border-gray-200">
          <div className="max-w-6xl mx-auto space-y-8">
            <div className="text-center space-y-2">
              <div className="text-xs font-bold text-[#337ABF] uppercase tracking-wider">
                Quy trình tiện lợi
              </div>
              <h2 className="font-headline text-2xl lg:text-3xl font-bold text-gray-900">
                Trải Nghiệm Đặt Vé 4 Bước Nhanh Chóng
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                {
                  step: '01',
                  title: 'Chọn Phim Yêu Thích',
                  desc: 'Khám phá các bom tấn điện ảnh đang chiếu và xem trailer chất lượng cao.',
                  icon: 'movie',
                },
                {
                  step: '02',
                  title: 'Chọn Suất & Rạp Chiếu',
                  desc: 'Hệ thống rạp phủ sóng rộng khắp với lịch chiếu cập nhật liên tục.',
                  icon: 'schedule',
                },
                {
                  step: '03',
                  title: 'Chọn Ghế Trực Quan',
                  desc: 'Sơ đồ phòng chiếu sắc nét, hiển thị trạng thái ghế thực tế tức thì.',
                  icon: 'event_seat',
                },
                {
                  step: '04',
                  title: 'Thanh Toán & Nhận Vé',
                  desc: 'Thanh toán an toàn đa phương thức, nhận ngay vé điện tử QR vào rạp.',
                  icon: 'qr_code_2',
                },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="p-6 rounded-xl bg-[#F8F8F8] border border-gray-200 hover:border-[#005198]/40 hover:shadow-sm transition-all space-y-3 relative group"
                >
                  <div className="flex items-center justify-between">
                    <div className="size-10 rounded-xl bg-[#005198]/10 text-[#005198] flex items-center justify-center font-bold">
                      <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                    </div>
                    <span className="font-headline text-2xl font-bold text-gray-300 group-hover:text-[#005198]/30 transition-colors">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="font-headline text-base font-bold text-[#005198]">
                    {item.title}
                  </h3>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </MainLayout>
  );
};

export default Home;
