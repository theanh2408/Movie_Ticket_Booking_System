import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Armchair,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Film,
  MapPin,
  QrCode,
  Receipt,
  Search,
  Tag,
  Ticket,
  Timer,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { SeatMapGrid } from './SeatMapGrid';
import { cn } from '../../lib/cn';
import {
  addDaysISO,
  formatCurrencyVND,
  formatDateVN,
  formatTimeShort,
  getTodayISO,
} from '../../utils/adminFormatters';

const AGE_RATING_STYLES = {
  P: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  C13: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  T13: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  C16: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  T16: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  C18: 'bg-red-600/25 text-red-300 border-red-500/40',
  T18: 'bg-red-600/25 text-red-300 border-red-500/40',
};

const MOVIES_PER_PAGE = 4;

const WEEKDAY_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function formatDatePillParts(isoDate) {
  const today = getTodayISO();
  const tomorrow = addDaysISO(today, 1);
  const shortDate = formatDateVN(isoDate);

  if (isoDate === today) return { top: 'Hôm nay', bottom: shortDate };
  if (isoDate === tomorrow) return { top: 'Ngày mai', bottom: shortDate };

  const d = new Date(`${isoDate}T00:00:00`);
  const weekday = Number.isNaN(d.getTime()) ? '' : WEEKDAY_VI[d.getDay()];
  return { top: weekday || 'Ngày', bottom: shortDate };
}

function StepSectionHeader({ stepNumber, title, subtitle, rightContent }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/90">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg bg-[#3B82F6]/20 border border-[#3B82F6]/50 text-xs font-extrabold text-blue-200 shadow-sm">
          {stepNumber}
        </span>
        <div className="min-w-0">
          <h2 className="font-headline text-sm sm:text-base font-bold text-white leading-tight truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-slate-300 truncate mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {rightContent && <div className="flex items-center gap-2 shrink-0">{rightContent}</div>}
    </div>
  );
}

export const PosCounterPanel = ({
  isAdmin = false,
  nowShowingMovies = [],
  effectiveMovieId = null,
  onSelectMovie,
  availableDates = [],
  effectiveDate = null,
  onSelectDate,
  dateShowtimes = [],
  activePosShowtime = null,
  onSelectShowtime,
  posShowtimeSeats = [],
  selectedSsIds = [],
  selectedSeatObjects = [],
  onToggleSeat,
  onRemoveSeat,
  onClearSeats,
  seatError = '',
  holdSecondsLeft = 0,
  customerMode = 'walkin',
  onCustomerModeChange,
  customerPhoneQuery = '',
  onCustomerPhoneQueryChange,
  onSearchCustomer,
  customerSearchLoading = false,
  hasSearchedCustomer = false,
  matchingCustomers = [],
  selectedCustomerId = null,
  selectedCustomer = null,
  onSelectCustomer,
  onOpenQuickCustomer,
  promoCodeInput = '',
  onPromoCodeInputChange,
  eligiblePromotions = [],
  onApplyPromo,
  appliedVouchers = [],
  maxVouchers = 5,
  isValidatingPromo = false,
  appliedPromoWarning = '',
  onRemovePromo,
  onRemoveAllPromos,
  promoError = '',
  paymentMethod = 'CASH',
  onPaymentMethodChange,
  cashReceived = '',
  onCashReceivedChange,
  posSubTotal = 0,
  posDiscount = 0,
  posTotalAmount = 0,
  lastPosError = '',
  onCheckout,
}) => {
  const [movieSearch, setMovieSearch] = useState('');
  const [moviePage, setMoviePage] = useState(1);
  const [brokenPosters, setBrokenPosters] = useState({});

  const filteredMovies = useMemo(() => {
    const q = movieSearch.trim().toLowerCase();
    if (!q) return nowShowingMovies;
    return nowShowingMovies.filter((m) => {
      const titleMatch = String(m.Title || '').toLowerCase().includes(q);
      const genreMatch = (m.genreNames || []).some((g) => g.toLowerCase().includes(q));
      return titleMatch || genreMatch;
    });
  }, [movieSearch, nowShowingMovies]);

  const totalMoviePages = Math.max(1, Math.ceil(filteredMovies.length / MOVIES_PER_PAGE));
  const safeMoviePage = Math.min(moviePage, totalMoviePages);

  const paginatedMovies = useMemo(() => {
    const start = (safeMoviePage - 1) * MOVIES_PER_PAGE;
    return filteredMovies.slice(start, start + MOVIES_PER_PAGE);
  }, [filteredMovies, safeMoviePage]);

  const handleMovieSearchChange = (value) => {
    setMovieSearch(value);
    setMoviePage(1);
  };

  const activeMovie = useMemo(
    () => nowShowingMovies.find((m) => m.MovieID === effectiveMovieId) || null,
    [effectiveMovieId, nowShowingMovies]
  );

  const holdMin = String(Math.floor(holdSecondsLeft / 60)).padStart(2, '0');
  const holdSec = String(holdSecondsLeft % 60).padStart(2, '0');

  // Cash calculation
  const numericCash = useMemo(() => {
    const digits = String(cashReceived || '').replace(/\D/g, '');
    if (!digits) return null;
    return Number(digits);
  }, [cashReceived]);

  const isCashInsufficient =
    paymentMethod === 'CASH' &&
    posTotalAmount > 0 &&
    numericCash !== null &&
    numericCash < posTotalAmount;

  const cashShortage = isCashInsufficient ? posTotalAmount - numericCash : 0;
  const cashChange =
    paymentMethod === 'CASH' && numericCash !== null && numericCash >= posTotalAmount
      ? numericCash - posTotalAmount
      : 0;

  const isMemberWithoutSelection =
    customerMode === 'member' && !selectedCustomerId;

  const canSubmitCheckout =
    Boolean(activePosShowtime) &&
    selectedSeatObjects.length > 0 &&
    !isCashInsufficient &&
    !isMemberWithoutSelection;

  const quickCashOptions = useMemo(() => {
    const presets = [100000, 200000, 500000];
    const items = [];
    if (posTotalAmount > 0) {
      items.push({ label: 'Đúng tiền', value: posTotalAmount });
    }
    for (const amount of presets) {
      if (amount >= posTotalAmount && amount !== posTotalAmount) {
        items.push({ label: `${amount / 1000}k`, value: amount });
      }
    }
    if (posTotalAmount > 500000) {
      const rounded = Math.ceil(posTotalAmount / 100000) * 100000;
      if (rounded !== posTotalAmount) {
        items.push({ label: `${rounded / 1000}k`, value: rounded });
      }
      if (1000000 > posTotalAmount) {
        items.push({ label: '1 triệu', value: 1000000 });
      }
    }
    return items.slice(0, 4);
  }, [posTotalAmount]);

  const appliedCodeSet = useMemo(
    () => new Set(appliedVouchers.map((v) => String(v.code || '').toUpperCase())),
    [appliedVouchers]
  );

  const isVoucherLimitReached = appliedVouchers.length >= maxVouchers;
  const canStackMore =
    appliedVouchers.length > 0 &&
    !isVoucherLimitReached &&
    appliedVouchers.every((v) => Boolean(v.isStackable));

  const handlePromoKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!isValidatingPromo && !isVoucherLimitReached) {
        onApplyPromo();
      }
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* LEFT WORKSPACE: STEPS 1, 2, 3 */}
      <div className="xl:col-span-7 2xl:col-span-8 space-y-5">
        {/* STEP 1: CHỌN PHIM MUỐN XEM */}
        <section
          aria-label="Bước 1: Chọn phim muốn xem"
          className="rounded-2xl border border-slate-800 bg-[#131826] p-4 sm:p-5 space-y-4 shadow-sm"
        >
          <StepSectionHeader
            stepNumber={1}
            title="Chọn phim muốn xem"
            subtitle={`${nowShowingMovies.length} phim đang chiếu`}
            rightContent={
              <div className="relative w-full sm:w-64">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="pos-movie-search"
                  type="text"
                  value={movieSearch}
                  onChange={(e) => handleMovieSearchChange(e.target.value)}
                  placeholder="Tìm nhanh theo tên phim..."
                  aria-label="Tìm nhanh theo tên phim"
                  className="w-full rounded-xl border border-slate-800 bg-[#0B0E17] pl-9 pr-8 py-2 text-xs text-slate-100 placeholder:text-slate-400 focus:border-[#3B82F6] focus:outline-none focus:ring-1 focus:ring-[#3B82F6]/40 transition-colors"
                />
                {movieSearch && (
                  <button
                    type="button"
                    onClick={() => handleMovieSearchChange('')}
                    aria-label="Xóa từ khóa tìm phim"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            }
          />

          {filteredMovies.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B0E17] p-6 text-center space-y-2">
              <Film className="size-7 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="text-xs text-slate-300">
                Không tìm thấy phim đang chiếu phù hợp với từ khóa &ldquo;{movieSearch}&rdquo;.
              </p>
              {movieSearch && (
                <button
                  type="button"
                  onClick={() => handleMovieSearchChange('')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  Xóa bộ lọc tìm kiếm
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {paginatedMovies.map((movie) => {
                const isSelected = movie.MovieID === effectiveMovieId;
                const ageStyle =
                  AGE_RATING_STYLES[movie.AgeRating] ||
                  'bg-slate-700/60 text-slate-200 border-slate-600';
                const posterFailed = Boolean(brokenPosters[movie.MovieID]);

                return (
                  <button
                    key={movie.MovieID}
                    type="button"
                    onClick={() => onSelectMovie(movie.MovieID)}
                    aria-pressed={isSelected}
                    className={cn(
                      'group relative flex items-stretch gap-3 rounded-xl border p-2.5 text-left transition-all cursor-pointer admin-focus-ring',
                      isSelected
                        ? 'border-[#3B82F6] bg-[#3B82F6]/12 ring-1 ring-[#3B82F6]/45 shadow-[0_0_20px_rgba(59,130,246,0.18)]'
                        : 'border-slate-800 bg-[#0B0E17] hover:border-slate-600 hover:bg-slate-900/80'
                    )}
                  >
                    {/* Poster */}
                    <div className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-800 bg-slate-900 flex items-center justify-center">
                      {movie.PosterURL && !posterFailed ? (
                        <img
                          src={movie.PosterURL}
                          alt={movie.Title}
                          loading="lazy"
                          onError={() =>
                            setBrokenPosters((prev) => ({ ...prev, [movie.MovieID]: true }))
                          }
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <Film className="size-6 text-slate-500" aria-hidden="true" />
                      )}
                      {isSelected && (
                        <span className="absolute right-1 top-1 inline-flex size-5 items-center justify-center rounded-full bg-[#3B82F6] text-white shadow">
                          <Check className="size-3" strokeWidth={3} />
                        </span>
                      )}
                    </div>

                    {/* Metadata */}
                    <div className="flex flex-1 flex-col justify-between min-w-0 py-0.5">
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-headline text-sm font-bold text-white leading-snug line-clamp-1">
                            {movie.Title}
                          </h3>
                          <span
                            className={cn(
                              'shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold leading-none',
                              ageStyle
                            )}
                          >
                            {movie.AgeRating || 'P'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3 text-amber-400" aria-hidden="true" />
                            {movie.Duration} phút
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-200">
                            <Ticket className="size-3 text-blue-400" aria-hidden="true" />
                            {movie.openShowtimeCount} suất mở
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1 pt-1.5">
                        {(movie.genreNames || []).length > 0 ? (
                          movie.genreNames.slice(0, 3).map((genre) => (
                            <span
                              key={genre}
                              className="rounded-md border border-slate-700/80 bg-[#131826] px-1.5 py-0.5 text-[10px] font-medium text-slate-200"
                            >
                              {genre}
                            </span>
                          ))
                        ) : (
                          <span className="text-[10px] text-slate-400">Chưa phân loại</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
              </div>

              {filteredMovies.length > MOVIES_PER_PAGE && (
                <div
                  aria-label="Phân trang danh sách phim"
                  className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80"
                >
                  <span className="text-xs text-slate-400">
                    Trang{' '}
                    <strong className="text-white tabular-nums">{safeMoviePage}</strong> /{' '}
                    <strong className="text-slate-200 tabular-nums">{totalMoviePages}</strong>
                    <span className="ml-2 text-[11px] text-slate-500">
                      ({filteredMovies.length} phim)
                    </span>
                  </span>

                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safeMoviePage <= 1}
                      onClick={() => setMoviePage((p) => Math.max(1, Math.min(p, totalMoviePages) - 1))}
                      aria-label="Trang trước"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-600 hover:bg-slate-800/80 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="size-3.5" aria-hidden="true" />
                      <span>Trước</span>
                    </button>

                    <button
                      type="button"
                      disabled={safeMoviePage >= totalMoviePages}
                      onClick={() => setMoviePage((p) => Math.min(totalMoviePages, Math.min(p, totalMoviePages) + 1))}
                      aria-label="Trang sau"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-600 hover:bg-slate-800/80 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <span>Sau</span>
                      <ChevronRight className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* STEP 2: CHỌN SUẤT CHIẾU */}
        <section
          aria-label="Bước 2: Chọn suất chiếu"
          className="rounded-2xl border border-slate-800 bg-[#131826] p-4 sm:p-5 space-y-4 shadow-sm"
        >
          <StepSectionHeader
            stepNumber={2}
            title="Chọn suất chiếu"
            subtitle={
              activeMovie
                ? `Lịch chiếu đang mở của "${activeMovie.Title}"`
                : 'Chọn phim ở Bước 1 để xem các suất chiếu khả dụng'
            }
          />

          {availableDates.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B0E17] p-6 text-center space-y-1.5">
              <Calendar className="size-6 text-slate-500 mx-auto" aria-hidden="true" />
              <p className="text-xs text-slate-400">
                Phim này hiện chưa có suất chiếu nào đang mở bán tại rạp.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Date Pills */}
              <div
                role="tablist"
                aria-label="Chọn ngày chiếu"
                className="flex flex-wrap items-center gap-2"
              >
                {availableDates.map((dateStr) => {
                  const isActiveDate = dateStr === effectiveDate;
                  const parts = formatDatePillParts(dateStr);
                  return (
                    <button
                      key={dateStr}
                      type="button"
                      role="tab"
                      aria-selected={isActiveDate}
                      onClick={() => onSelectDate(dateStr)}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer admin-focus-ring',
                        isActiveDate
                          ? 'border-active-border bg-active text-on-active shadow-glow-active hover:bg-active-hover'
                          : 'border-slate-800 bg-[#0B0E17] text-slate-300 hover:border-slate-600 hover:text-white'
                      )}
                    >
                      <Calendar className="size-3.5 shrink-0 opacity-85" aria-hidden="true" />
                      <span>{parts.top}</span>
                      <span
                        className={cn(
                          'rounded-md px-1.5 py-0.5 text-[11px] font-bold',
                          isActiveDate ? 'bg-black/20 text-white' : 'bg-slate-800 text-slate-300'
                        )}
                      >
                        {parts.bottom}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Showtime Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {dateShowtimes.map((st) => {
                  const isSelected = activePosShowtime?.ShowtimeID === st.ShowtimeID;
                  const isSoldOut = st.availableSeats <= 0;
                  const isLowSeats = st.availableSeats > 0 && st.availableSeats <= 10;

                  return (
                    <button
                      key={st.ShowtimeID}
                      type="button"
                      onClick={() => onSelectShowtime(st.ShowtimeID)}
                      aria-pressed={isSelected}
                      className={cn(
                        'flex flex-col justify-between gap-2 rounded-xl border p-3.5 text-left transition-all cursor-pointer admin-focus-ring',
                        isSelected
                          ? 'border-[#3B82F6] bg-[#3B82F6]/12 ring-1 ring-[#3B82F6]/45 shadow-[0_0_18px_rgba(59,130,246,0.18)]'
                          : 'border-slate-800 bg-[#0B0E17] hover:border-slate-600 hover:bg-slate-900/75'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-headline text-xl font-extrabold tracking-tight text-white leading-none">
                            {formatTimeShort(st.Start_hour)}
                          </p>
                          <p className="mt-1.5 text-xs font-semibold text-slate-200">
                            {st.roomName}
                          </p>
                          {isAdmin && (
                            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-300 line-clamp-1">
                              <MapPin className="size-3 shrink-0 text-slate-400" aria-hidden="true" />
                              <span className="truncate">{st.cinemaName}</span>
                            </p>
                          )}
                        </div>
                        {isSelected && (
                          <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#3B82F6] text-white">
                            <Check className="size-3" strokeWidth={3} />
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-slate-800/90 pt-2 text-[11px]">
                        <span className="font-bold text-amber-400">
                          {formatCurrencyVND(st.BasePrice)}
                        </span>
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold',
                            isSoldOut
                              ? 'bg-[#DC2626]/20 text-red-200 border border-[#DC2626]/60'
                              : isLowSeats
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-emerald-600/15 text-emerald-300 border border-emerald-500/30'
                          )}
                        >
                          <Armchair className="size-3" aria-hidden="true" />
                          Còn {st.availableSeats}/{st.totalSeats} ghế
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* STEP 3: CHỌN GHẾ TRỰC QUAN */}
        <section
          aria-label="Bước 3: Chọn ghế trực quan"
          className="rounded-2xl border border-slate-800 bg-[#131826] p-4 sm:p-5 space-y-4 shadow-sm"
        >
          <StepSectionHeader
            stepNumber={3}
            title="Chọn ghế trực quan"
            subtitle={
              activePosShowtime
                ? `${activePosShowtime.movieTitle} · ${formatTimeShort(activePosShowtime.Start_hour)} · ${activePosShowtime.roomName} (Tối đa 8 ghế/giao dịch)`
                : 'Chọn suất chiếu ở Bước 2 để mở sơ đồ ghế'
            }
            rightContent={
              <>
                {activePosShowtime && (
                  <span className="rounded-lg border border-slate-800 bg-[#0B0E17] px-2.5 py-1 text-xs text-slate-300">
                    Giá chuẩn:{' '}
                    <strong className="text-amber-400">
                      {formatCurrencyVND(activePosShowtime.BasePrice)}
                    </strong>
                  </span>
                )}
                {holdSecondsLeft > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300">
                    <Timer className="size-3.5" aria-hidden="true" />
                    {holdMin}:{holdSec}
                  </span>
                )}
                {selectedSeatObjects.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearSeats}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-600/10 px-2.5 py-1 text-xs font-semibold text-red-300 hover:bg-red-600/20 hover:text-red-200 transition-colors cursor-pointer"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Bỏ chọn tất cả
                  </button>
                )}
              </>
            }
          />

          {seatError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200"
            >
              <AlertCircle className="size-4 shrink-0 text-red-400" aria-hidden="true" />
              <span>{seatError}</span>
            </div>
          )}

          {activePosShowtime ? (
            <SeatMapGrid
              seats={posShowtimeSeats}
              mode="pos"
              selectedIds={selectedSsIds}
              onSeatClick={onToggleSeat}
            />
          ) : (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#0B0E17] p-8 text-center text-xs text-slate-400">
              Vui lòng chọn phim và suất chiếu để hiển thị sơ đồ ghế.
            </div>
          )}
        </section>
      </div>

      {/* RIGHT STICKY WORKSPACE: SUMMARY, CUSTOMER, STEP 4, STEP 5 */}
      <aside
        aria-label="Tóm tắt đơn vé và thanh toán"
        className="xl:col-span-5 2xl:col-span-4 rounded-2xl border border-slate-800 bg-[#131826] p-4 sm:p-5 space-y-4 xl:sticky xl:top-20 shadow-lg"
      >
        {/* TICKET SUMMARY */}
        <div className="space-y-3 pb-4 border-b border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Receipt className="size-4 text-amber-400" aria-hidden="true" />
              <span>Tóm tắt đơn vé</span>
            </h2>
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-xs font-bold border',
                selectedSeatObjects.length > 0
                  ? 'border-emerald-500/40 bg-emerald-600/20 text-emerald-300'
                  : 'border-slate-700 bg-slate-800/80 text-slate-400'
              )}
            >
              {selectedSeatObjects.length}/8 ghế
            </span>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0B0E17] p-3.5 space-y-2.5">
            {activePosShowtime ? (
              <div className="space-y-1">
                <p className="font-headline text-sm font-bold text-white leading-snug">
                  {activePosShowtime.movieTitle}
                </p>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300">
                  <span>{formatDateVN(activePosShowtime.Date)}</span>
                  <span className="text-slate-500">•</span>
                  <strong className="text-amber-400">
                    {formatTimeShort(activePosShowtime.Start_hour)}
                  </strong>
                  <span className="text-slate-500">•</span>
                  <span className="text-slate-200">{activePosShowtime.roomName}</span>
                </div>
                {isAdmin && (
                  <p className="text-[11px] text-slate-400">{activePosShowtime.cinemaName}</p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">Chưa chọn suất chiếu.</p>
            )}

            <div className="border-t border-slate-800/90 pt-2.5">
              {selectedSeatObjects.length === 0 ? (
                <p className="text-xs text-slate-400 italic">
                  Chạm vào ghế trống trên sơ đồ để thêm vào đơn.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selectedSeatObjects.map((seat) => {
                    const seatCode = `${seat.Row}${seat.Column}`;
                    return (
                      <span
                        key={seat.Showtime_SeatID}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-600/20 pl-2.5 pr-1.5 py-1 text-xs font-bold text-emerald-200"
                      >
                        <span>{seatCode}</span>
                        <button
                          type="button"
                          onClick={() => onRemoveSeat(seat.Showtime_SeatID)}
                          aria-label={`Bỏ chọn ghế ${seatCode}`}
                          title={`Bỏ chọn ghế ${seatCode}`}
                          className="inline-flex size-4 items-center justify-center rounded hover:bg-emerald-500/30 text-emerald-200 hover:text-white transition-colors cursor-pointer"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* CUSTOMER (WALK-IN OR MEMBER) */}
        <div className="space-y-2.5 pb-4 border-b border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Users className="size-3.5 text-slate-400" aria-hidden="true" />
              <span>Khách hàng</span>
            </span>
            <button
              type="button"
              onClick={onOpenQuickCustomer}
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
            >
              <UserPlus className="size-3.5" aria-hidden="true" />
              <span>+ Thêm khách nhanh</span>
            </button>
          </div>

          <div
            role="radiogroup"
            aria-label="Loại khách hàng"
            className="grid grid-cols-1 gap-2"
          >
            <label
              className={cn(
                'flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition-colors',
                customerMode === 'walkin'
                  ? 'border-[#3B82F6] bg-[#3B82F6]/12 text-white'
                  : 'border-slate-800 bg-[#0B0E17] text-slate-300 hover:border-slate-700'
              )}
            >
              <input
                type="radio"
                name="pos-customer-mode"
                value="walkin"
                checked={customerMode === 'walkin'}
                onChange={() => onCustomerModeChange?.('walkin')}
                className="accent-[#3B82F6] size-3.5 cursor-pointer"
              />
              <span>Khách vãng lai (Không gắn tài khoản)</span>
            </label>

            <label
              className={cn(
                'flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition-colors',
                customerMode === 'member'
                  ? 'border-[#3B82F6] bg-[#3B82F6]/12 text-white'
                  : 'border-slate-800 bg-[#0B0E17] text-slate-300 hover:border-slate-700'
              )}
            >
              <input
                type="radio"
                name="pos-customer-mode"
                value="member"
                checked={customerMode === 'member'}
                onChange={() => onCustomerModeChange?.('member')}
                className="accent-[#3B82F6] size-3.5 cursor-pointer"
              />
              <span>Khách hàng có tài khoản</span>
            </label>
          </div>

          {customerMode === 'member' && (
            <div className="space-y-2 pt-0.5">
              {selectedCustomer ? (
                <div className="flex items-start justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2
                        className="size-3.5 shrink-0 text-emerald-400"
                        aria-hidden="true"
                      />
                      <span className="font-bold text-white truncate">
                        {selectedCustomer.account?.FullName || 'Khách hàng thành viên'}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-200 font-mono">
                      SĐT: {selectedCustomer.account?.Phone || '—'}
                    </p>
                    {selectedCustomer.account?.Email && (
                      <p className="text-[11px] text-slate-300 truncate">
                        {selectedCustomer.account.Email}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectCustomer?.(null)}
                    aria-label="Đổi tài khoản khách hàng"
                    className="shrink-0 rounded-lg border border-white/15 bg-black/25 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-black/40 hover:text-white cursor-pointer"
                  >
                    Đổi khách
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="pos-cust-search"
                        type="tel"
                        value={customerPhoneQuery}
                        onChange={(e) => onCustomerPhoneQueryChange?.(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            onSearchCustomer?.();
                          }
                        }}
                        placeholder="Nhập số điện thoại khách hàng..."
                        aria-label="Tìm khách hàng theo số điện thoại"
                        className="w-full rounded-xl border border-slate-800 bg-[#0B0E17] pl-8 pr-8 py-2 text-xs text-slate-100 placeholder:text-slate-400 focus:border-[#3B82F6] focus:outline-none focus:ring-1 focus:ring-[#3B82F6]/40"
                      />
                      {customerPhoneQuery && (
                        <button
                          type="button"
                          onClick={() => onCustomerPhoneQueryChange?.('')}
                          aria-label="Xóa tìm khách hàng"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={customerSearchLoading || !customerPhoneQuery.trim()}
                      onClick={() => onSearchCustomer?.()}
                      className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700 transition-colors cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {customerSearchLoading ? 'Đang tìm...' : 'Tìm'}
                    </button>
                  </div>

                  {customerSearchLoading ? (
                    <p className="text-[11px] text-slate-400 italic px-1">
                      Đang tìm kiếm tài khoản khách hàng...
                    </p>
                  ) : hasSearchedCustomer && matchingCustomers.length > 0 ? (
                    <div
                      role="listbox"
                      aria-label="Kết quả tìm kiếm khách hàng"
                      className="max-h-40 overflow-y-auto rounded-xl border border-slate-800 bg-[#0B0E17] divide-y divide-slate-800/80"
                    >
                      {matchingCustomers.map((c) => (
                        <button
                          key={c.CustomerID}
                          type="button"
                          onClick={() => onSelectCustomer?.(c)}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[#3B82F6]/15 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {c.account?.FullName || '—'}
                            </p>
                            <p className="text-[11px] text-slate-400 font-mono truncate">
                              {c.account?.Phone || '—'}
                              {c.account?.Email ? ` · ${c.account.Email}` : ''}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-lg bg-[#3B82F6]/20 border border-[#3B82F6]/40 px-2 py-0.5 text-[10px] font-bold text-blue-200">
                            Chọn
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : hasSearchedCustomer && customerPhoneQuery.trim() ? (
                    <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                      Không tìm thấy khách hàng nào với SĐT &ldquo;{customerPhoneQuery.trim()}&rdquo;. Bạn có thể bấm <strong>+ Thêm khách nhanh</strong> để tạo tài khoản mới.
                    </p>
                  ) : (
                    <p className="text-[11px] text-amber-300/90 px-1">
                      Vui lòng nhập số điện thoại để tìm kiếm và chọn tài khoản khách hàng trước khi thanh toán.
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* STEP 4: NHẬP MÃ KHUYẾN MÃI */}
        <div className="space-y-2 pb-4 border-b border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-md bg-[#3B82F6]/20 border border-[#3B82F6]/50 text-[11px] font-extrabold text-blue-200">
                4
              </span>
              <label
                htmlFor="pos-promo-code"
                className="text-xs font-bold uppercase tracking-wider text-slate-200"
              >
                Nhập mã khuyến mãi
              </label>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[10px] font-bold border',
                  isVoucherLimitReached
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                    : appliedVouchers.length > 0
                      ? 'border-emerald-500/40 bg-emerald-600/20 text-emerald-300'
                      : 'border-slate-700 bg-slate-800/80 text-slate-400'
                )}
              >
                {appliedVouchers.length}/{maxVouchers} mã
              </span>
              {appliedVouchers.length > 1 && onRemoveAllPromos && (
                <button
                  type="button"
                  disabled={isValidatingPromo}
                  onClick={onRemoveAllPromos}
                  className="text-[11px] font-semibold text-slate-400 hover:text-red-300 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Gỡ tất cả
                </button>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Tag
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="pos-promo-code"
                type="text"
                value={promoCodeInput}
                onChange={(e) => onPromoCodeInputChange(e.target.value.toUpperCase())}
                onKeyDown={handlePromoKeyDown}
                disabled={isValidatingPromo || isVoucherLimitReached}
                placeholder={
                  isVoucherLimitReached
                    ? `Đã đạt tối đa ${maxVouchers} mã voucher`
                    : canStackMore
                      ? 'Nhập thêm mã cộng dồn...'
                      : 'VD: VIBE50K, SUMMER20'
                }
                aria-invalid={Boolean(promoError)}
                aria-describedby={promoError ? 'pos-promo-error' : undefined}
                className={cn(
                  'w-full rounded-xl border bg-[#0B0E17] pl-8 pr-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-100 placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-1 transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
                  promoError
                    ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/40'
                    : 'border-slate-800 focus:border-[#3B82F6] focus:ring-[#3B82F6]/40'
                )}
              />
            </div>
            <button
              type="button"
              disabled={isValidatingPromo || isVoucherLimitReached}
              onClick={() => onApplyPromo()}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-700 transition-colors cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isValidatingPromo ? 'Đang kiểm...' : 'Áp dụng'}
            </button>
          </div>

          {eligiblePromotions.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-slate-300">
                Mã phù hợp với đơn ({formatCurrencyVND(posSubTotal)}):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {eligiblePromotions.map((promo) => {
                  const upperCode = String(promo.code || '').toUpperCase();
                  const isApplied = appliedCodeSet.has(upperCode);
                  const minOrder =
                    promo.minOrderAmount != null ? Number(promo.minOrderAmount) : 0;
                  const chipDisabled = isValidatingPromo || (!isApplied && isVoucherLimitReached);
                  return (
                    <button
                      key={promo.voucherId ?? promo.promotionId ?? promo.code}
                      type="button"
                      disabled={chipDisabled}
                      onClick={() =>
                        isApplied ? onRemovePromo(upperCode) : onApplyPromo(promo.code)
                      }
                      title={
                        isApplied
                          ? `Bấm để gỡ mã ${promo.code}`
                          : promo.promotionName || `Áp dụng mã voucher ${promo.code}`
                      }
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
                        isApplied
                          ? 'border-emerald-500/60 bg-emerald-600/20 text-emerald-200'
                          : 'border-[#3B82F6]/40 bg-[#3B82F6]/10 text-blue-200 hover:border-[#3B82F6]/70 hover:bg-[#3B82F6]/20'
                      )}
                    >
                      <Tag className="size-3 shrink-0" aria-hidden="true" />
                      <span className="font-bold tracking-wide">{promo.code}</span>
                      {promo.promotionIsStackable && (
                        <span className="rounded bg-blue-500/20 border border-blue-400/35 px-1 py-0.2 text-[9px] font-bold text-blue-200">
                          Cộng dồn
                        </span>
                      )}
                      {promo.estimatedDiscount > 0 && (
                        <span className="text-emerald-300">
                          (-{formatCurrencyVND(promo.estimatedDiscount)})
                        </span>
                      )}
                      {minOrder > 0 && (
                        <span className="text-[10px] text-slate-300">
                          · từ {formatCurrencyVND(minOrder)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {promoError && (
            <p
              id="pos-promo-error"
              role="alert"
              className="flex items-start gap-1.5 text-xs text-red-400"
            >
              <AlertCircle className="size-3.5 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{promoError}</span>
            </p>
          )}

          {appliedPromoWarning && (
            <p
              role="alert"
              className="flex items-start gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200"
            >
              <AlertCircle className="size-4 shrink-0 text-amber-400 mt-0.5" aria-hidden="true" />
              <span>{appliedPromoWarning}</span>
            </p>
          )}

          {appliedVouchers.length > 0 && (
            <div className="space-y-1.5">
              {appliedVouchers.map((v) => (
                <div
                  key={v.code}
                  className="rounded-xl border border-emerald-500/40 bg-emerald-600/15 p-2.5 flex items-start justify-between gap-2 text-xs text-emerald-200"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <CheckCircle2
                      className="size-4 shrink-0 text-emerald-400 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold tracking-wide text-emerald-100">
                          {v.code}
                        </span>
                        {v.isStackable && (
                          <span className="rounded border border-blue-400/40 bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-blue-200">
                            Cộng dồn
                          </span>
                        )}
                        <span className="font-bold text-emerald-300">
                          (-{formatCurrencyVND(v.discountAmount)})
                        </span>
                      </div>
                      {v.promotionName && (
                        <p className="text-[11px] opacity-85 truncate">{v.promotionName}</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isValidatingPromo}
                    onClick={() => onRemovePromo(v.code)}
                    aria-label={`Gỡ mã ${v.code}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-current/25 px-2 py-1 text-[11px] font-semibold hover:bg-black/20 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <X className="size-3" aria-hidden="true" />
                    <span>Gỡ</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* STEP 5: PHƯƠNG THỨC THANH TOÁN & XUẤT HÓA ĐƠN */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-md bg-[#3B82F6]/20 border border-[#3B82F6]/50 text-[11px] font-extrabold text-blue-200">
              5
            </span>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Chọn phương thức thanh toán
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'CASH', label: 'Tiền mặt', Icon: Banknote },
              { id: 'QR_PAY', label: 'QR Pay', Icon: QrCode },
              { id: 'CARD_POS', label: 'Thẻ POS', Icon: CreditCard },
            ].map(({ id, label, Icon }) => {
              const active = paymentMethod === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onPaymentMethodChange(id)}
                  aria-pressed={active}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1.5 rounded-xl border py-2.5 px-2 text-xs font-semibold transition-all cursor-pointer admin-focus-ring',
                    active
                      ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-white ring-1 ring-[#3B82F6]/45 shadow-[0_0_16px_rgba(59,130,246,0.16)]'
                      : 'border-slate-800 bg-[#0B0E17] text-slate-300 hover:border-slate-600 hover:text-white'
                  )}
                >
                  <Icon
                    className={cn('size-4', active ? 'text-[#3B82F6]' : 'text-slate-400')}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* CASHIER CHANGE CALCULATOR (Tiền mặt) */}
          {paymentMethod === 'CASH' && posTotalAmount > 0 && (
            <div className="rounded-xl border border-slate-800 bg-[#0B0E17] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="pos-cash-received"
                  className="text-xs font-semibold text-slate-300"
                >
                  Tiền khách đưa (VNĐ)
                </label>
                {cashReceived && (
                  <button
                    type="button"
                    onClick={() => onCashReceivedChange('')}
                    className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Xóa
                  </button>
                )}
              </div>

              <input
                id="pos-cash-received"
                type="text"
                inputMode="numeric"
                value={numericCash !== null ? numericCash.toLocaleString('vi-VN') : ''}
                onChange={(e) => onCashReceivedChange(e.target.value.replace(/\D/g, ''))}
                placeholder={`Tối thiểu ${formatCurrencyVND(posTotalAmount)}`}
                aria-invalid={isCashInsufficient}
                aria-describedby={isCashInsufficient ? 'pos-cash-error' : undefined}
                className={cn(
                  'w-full rounded-lg border bg-[#131826] px-3 py-2 text-sm font-bold text-white placeholder:text-xs placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-1',
                  isCashInsufficient
                    ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/40'
                    : 'border-slate-700 focus:border-[#3B82F6] focus:ring-[#3B82F6]/35'
                )}
              />

              {/* Quick Cash Denominations */}
              <div className="flex flex-wrap gap-1.5">
                {quickCashOptions.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => onCashReceivedChange(String(opt.value))}
                    className="rounded-lg border border-slate-700 bg-[#131826] px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-amber-400/60 hover:text-amber-300 transition-colors cursor-pointer"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {isCashInsufficient ? (
                <p
                  id="pos-cash-error"
                  role="alert"
                  className="flex items-center gap-1.5 text-xs font-semibold text-red-400"
                >
                  <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Tiền khách đưa còn thiếu {formatCurrencyVND(cashShortage)}.</span>
                </p>
              ) : (
                <div className="flex items-center justify-between border-t border-slate-800/90 pt-2 text-xs">
                  <span className="text-slate-400">Tiền thối lại:</span>
                  <span
                    className={cn(
                      'font-headline text-sm font-bold',
                      numericCash !== null && cashChange > 0
                        ? 'text-emerald-400'
                        : 'text-slate-300'
                    )}
                  >
                    {numericCash !== null ? formatCurrencyVND(cashChange) : '0 đ'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* PRICE BREAKDOWN */}
          <div className="rounded-xl border border-slate-800 bg-[#0B0E17] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between text-slate-300">
              <span>Tạm tính ({selectedSeatObjects.length} vé):</span>
              <span className="font-semibold text-slate-100">
                {formatCurrencyVND(posSubTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-emerald-400">
              <span>
                Giảm giá khuyến mãi
                {appliedVouchers.length > 0 ? ` (${appliedVouchers.length} mã)` : ''}:
              </span>
              <span className="font-semibold">
                {posDiscount > 0 ? `-${formatCurrencyVND(posDiscount)}` : '0 đ'}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-800 pt-2.5">
              <span className="text-sm font-bold text-white">Tổng thu khách:</span>
              <span className="font-headline text-xl font-extrabold text-amber-400">
                {formatCurrencyVND(posTotalAmount)}
              </span>
            </div>
          </div>

          {lastPosError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/45 bg-red-950/40 p-3 text-xs text-red-200"
            >
              <AlertCircle className="size-4 shrink-0 text-red-400 mt-0.5" aria-hidden="true" />
              <span>{lastPosError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={!canSubmitCheckout}
            onClick={onCheckout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-4 py-3.5 text-sm font-bold text-white shadow-[0_0_20px_rgba(59,130,246,0.35)] hover:bg-blue-500 active:scale-[0.99] transition-all disabled:opacity-40 disabled:shadow-none cursor-pointer disabled:cursor-not-allowed admin-focus-ring"
          >
            <Receipt className="size-4" aria-hidden="true" />
            <span>Xác nhận Thanh toán &amp; Xuất hóa đơn</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
