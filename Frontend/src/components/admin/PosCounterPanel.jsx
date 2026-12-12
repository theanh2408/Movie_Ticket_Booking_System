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
  P: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  C13: 'bg-amber-50 text-amber-700 border-amber-200/70',
  T13: 'bg-amber-50 text-amber-700 border-amber-200/70',
  C16: 'bg-orange-50 text-orange-700 border-orange-200/70',
  T16: 'bg-orange-50 text-orange-700 border-orange-200/70',
  C18: 'bg-rose-50 text-rose-700 border-rose-200/70',
  T18: 'bg-rose-50 text-rose-700 border-rose-200/70',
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
    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg bg-[#005198]/10 border border-[#005198]/25 text-xs font-extrabold text-[#005198]">
          {stepNumber}
        </span>
        <div className="min-w-0">
          <h2 className="font-headline text-sm sm:text-base font-bold text-gray-900 leading-tight truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-gray-500 truncate mt-0.5">{subtitle}</p>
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
          className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5 space-y-4 shadow-sm"
        >
          <StepSectionHeader
            stepNumber={1}
            title="Chọn phim muốn xem"
            subtitle={`${nowShowingMovies.length} phim đang chiếu`}
            rightContent={
              <div className="relative w-full sm:w-64">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-gray-400"
                  aria-hidden="true"
                />
                <input
                  id="pos-movie-search"
                  type="text"
                  value={movieSearch}
                  onChange={(e) => handleMovieSearchChange(e.target.value)}
                  placeholder="Tìm nhanh theo tên phim..."
                  aria-label="Tìm nhanh theo tên phim"
                  className="w-full rounded-xl border border-gray-200 bg-white pl-9 pr-8 py-2 text-xs text-gray-900 placeholder:text-gray-400 hover:border-gray-300 focus:border-[#005198] focus:outline-none focus:ring-2 focus:ring-[#005198]/15 transition-colors"
                />
                {movieSearch && (
                  <button
                    type="button"
                    onClick={() => handleMovieSearchChange('')}
                    aria-label="Xóa từ khóa tìm phim"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            }
          />

          {filteredMovies.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/70 p-6 text-center space-y-2">
              <Film className="size-7 text-gray-400 mx-auto" aria-hidden="true" />
              <p className="text-xs text-gray-600">
                Không tìm thấy phim đang chiếu phù hợp với từ khóa &ldquo;{movieSearch}&rdquo;.
              </p>
              {movieSearch && (
                <button
                  type="button"
                  onClick={() => handleMovieSearchChange('')}
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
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
                  'bg-gray-100 text-gray-700 border-gray-200';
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
                        ? 'border-[#005198] bg-[#005198]/5 ring-1 ring-[#005198]/25'
                        : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/70'
                    )}
                  >
                    {/* Poster */}
                    <div className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-gray-100 flex items-center justify-center">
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
                        <Film className="size-6 text-gray-400" aria-hidden="true" />
                      )}
                      {isSelected && (
                        <span className="absolute right-1 top-1 inline-flex size-5 items-center justify-center rounded-full bg-[#005198] text-white shadow">
                          <Check className="size-3" strokeWidth={3} />
                        </span>
                      )}
                    </div>

                    {/* Metadata */}
                    <div className="flex flex-1 flex-col justify-between min-w-0 py-0.5">
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-headline text-sm font-bold text-gray-900 leading-snug line-clamp-1">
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

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-600">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3 text-amber-600" aria-hidden="true" />
                            {movie.Duration} phút
                          </span>
                          <span className="inline-flex items-center gap-1 text-gray-700">
                            <Ticket className="size-3 text-[#005198]" aria-hidden="true" />
                            {movie.openShowtimeCount} suất mở
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1 pt-1.5">
                        {(movie.genreNames || []).length > 0 ? (
                          movie.genreNames.slice(0, 3).map((genre) => (
                            <span
                              key={genre}
                              className="rounded-md border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium text-gray-600"
                            >
                              {genre}
                            </span>
                          ))
                        ) : (
                          <span className="text-[10px] text-gray-500">Chưa phân loại</span>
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
                  className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100"
                >
                  <span className="text-xs text-gray-500">
                    Trang{' '}
                    <strong className="text-gray-900 tabular-nums">{safeMoviePage}</strong> /{' '}
                    <strong className="text-gray-700 tabular-nums">{totalMoviePages}</strong>
                    <span className="ml-2 text-[11px] text-gray-500">
                      ({filteredMovies.length} phim)
                    </span>
                  </span>

                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safeMoviePage <= 1}
                      onClick={() => setMoviePage((p) => Math.max(1, Math.min(p, totalMoviePages) - 1))}
                      aria-label="Trang trước"
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="size-3.5" aria-hidden="true" />
                      <span>Trước</span>
                    </button>

                    <button
                      type="button"
                      disabled={safeMoviePage >= totalMoviePages}
                      onClick={() => setMoviePage((p) => Math.min(totalMoviePages, Math.min(p, totalMoviePages) + 1))}
                      aria-label="Trang sau"
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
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
          className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5 space-y-4 shadow-sm"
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
            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/70 p-6 text-center space-y-1.5">
              <Calendar className="size-6 text-gray-400 mx-auto" aria-hidden="true" />
              <p className="text-xs text-gray-500">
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
                          ? 'border-[#005198]/30 bg-[#005198]/10 text-[#005198]'
                          : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:text-gray-900'
                      )}
                    >
                      <Calendar className="size-3.5 shrink-0 opacity-85" aria-hidden="true" />
                      <span>{parts.top}</span>
                      <span
                        className={cn(
                          'rounded-md px-1.5 py-0.5 text-[11px] font-bold',
                          isActiveDate ? 'bg-[#005198] text-white' : 'bg-gray-100 text-gray-600'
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
                          ? 'border-[#005198] bg-[#005198]/5 ring-1 ring-[#005198]/25'
                          : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/70'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-headline text-xl font-extrabold tracking-tight text-gray-900 leading-none">
                            {formatTimeShort(st.Start_hour)}
                          </p>
                          <p className="mt-1.5 text-xs font-semibold text-gray-700">
                            {st.roomName}
                          </p>
                          {isAdmin && (
                            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-gray-500 line-clamp-1">
                              <MapPin className="size-3 shrink-0 text-gray-400" aria-hidden="true" />
                              <span className="truncate">{st.cinemaName}</span>
                            </p>
                          )}
                        </div>
                        {isSelected && (
                          <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#005198] text-white">
                            <Check className="size-3" strokeWidth={3} />
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-2 text-[11px]">
                        <span className="font-bold text-[#005198]">
                          {formatCurrencyVND(st.BasePrice)}
                        </span>
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold',
                            isSoldOut
                              ? 'bg-rose-50 text-rose-700 border border-rose-200/70'
                              : isLowSeats
                              ? 'bg-amber-50 text-amber-700 border border-amber-200/70'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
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
          className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5 space-y-4 shadow-sm"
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
                  <span className="rounded-lg border border-gray-200 bg-gray-50/70 px-2.5 py-1 text-xs text-gray-600">
                    Giá chuẩn:{' '}
                    <strong className="text-[#005198]">
                      {formatCurrencyVND(activePosShowtime.BasePrice)}
                    </strong>
                  </span>
                )}
                {holdSecondsLeft > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200/70 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
                    <Timer className="size-3.5" aria-hidden="true" />
                    {holdMin}:{holdSec}
                  </span>
                )}
                {selectedSeatObjects.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearSeats}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200/70 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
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
              className="flex items-center gap-2 rounded-xl border border-rose-200/70 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
            >
              <AlertCircle className="size-4 shrink-0 text-rose-600" aria-hidden="true" />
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
            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/70 p-8 text-center text-xs text-gray-500">
              Vui lòng chọn phim và suất chiếu để hiển thị sơ đồ ghế.
            </div>
          )}
        </section>
      </div>

      {/* RIGHT STICKY WORKSPACE: SUMMARY, CUSTOMER, STEP 4, STEP 5 */}
      <aside
        aria-label="Tóm tắt đơn vé và thanh toán"
        className="xl:col-span-5 2xl:col-span-4 rounded-2xl border border-gray-100 bg-white p-4 sm:p-5 space-y-4 xl:sticky xl:top-20 shadow-sm"
      >
        {/* TICKET SUMMARY */}
        <div className="space-y-3 pb-4 border-b border-gray-100">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-sm sm:text-base font-bold text-gray-900 flex items-center gap-2">
              <Receipt className="size-4 text-[#005198]" aria-hidden="true" />
              <span>Tóm tắt đơn vé</span>
            </h2>
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-xs font-bold border',
                selectedSeatObjects.length > 0
                  ? 'border-emerald-200/70 bg-emerald-50 text-emerald-700'
                  : 'border-gray-200 bg-gray-50 text-gray-500'
              )}
            >
              {selectedSeatObjects.length}/8 ghế
            </span>
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 space-y-2.5">
            {activePosShowtime ? (
              <div className="space-y-1">
                <p className="font-headline text-sm font-bold text-gray-900 leading-snug">
                  {activePosShowtime.movieTitle}
                </p>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gray-600">
                  <span>{formatDateVN(activePosShowtime.Date)}</span>
                  <span className="text-gray-500">•</span>
                  <strong className="text-[#005198]">
                    {formatTimeShort(activePosShowtime.Start_hour)}
                  </strong>
                  <span className="text-gray-500">•</span>
                  <span className="text-gray-700">{activePosShowtime.roomName}</span>
                </div>
                {isAdmin && (
                  <p className="text-[11px] text-gray-500">{activePosShowtime.cinemaName}</p>
                )}
              </div>
            ) : (
              <p className="text-xs text-gray-500 italic">Chưa chọn suất chiếu.</p>
            )}

            <div className="border-t border-gray-200 pt-2.5">
              {selectedSeatObjects.length === 0 ? (
                <p className="text-xs text-gray-500 italic">
                  Chạm vào ghế trống trên sơ đồ để thêm vào đơn.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selectedSeatObjects.map((seat) => {
                    const seatCode = `${seat.Row}${seat.Column}`;
                    return (
                      <span
                        key={seat.Showtime_SeatID}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200/70 bg-emerald-50 pl-2.5 pr-1.5 py-1 text-xs font-bold text-emerald-700"
                      >
                        <span>{seatCode}</span>
                        <button
                          type="button"
                          onClick={() => onRemoveSeat(seat.Showtime_SeatID)}
                          aria-label={`Bỏ chọn ghế ${seatCode}`}
                          title={`Bỏ chọn ghế ${seatCode}`}
                          className="inline-flex size-4 items-center justify-center rounded hover:bg-emerald-200/60 text-emerald-700 hover:text-emerald-900 transition-colors cursor-pointer"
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
        <div className="space-y-2.5 pb-4 border-b border-gray-100">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-700">
              <Users className="size-3.5 text-gray-400" aria-hidden="true" />
              <span>Khách hàng</span>
            </span>
            <button
              type="button"
              onClick={onOpenQuickCustomer}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#005198] hover:text-[#337ABF] transition-colors cursor-pointer"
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
                  ? 'border-[#005198] bg-[#005198]/10 text-[#005198]'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
              )}
            >
              <input
                type="radio"
                name="pos-customer-mode"
                value="walkin"
                checked={customerMode === 'walkin'}
                onChange={() => onCustomerModeChange?.('walkin')}
                className="accent-[#005198] size-3.5 cursor-pointer"
              />
              <span>Khách vãng lai (Không gắn tài khoản)</span>
            </label>

            <label
              className={cn(
                'flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition-colors',
                customerMode === 'member'
                  ? 'border-[#005198] bg-[#005198]/10 text-[#005198]'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
              )}
            >
              <input
                type="radio"
                name="pos-customer-mode"
                value="member"
                checked={customerMode === 'member'}
                onChange={() => onCustomerModeChange?.('member')}
                className="accent-[#005198] size-3.5 cursor-pointer"
              />
              <span>Khách hàng có tài khoản</span>
            </label>
          </div>

          {customerMode === 'member' && (
            <div className="space-y-2 pt-0.5">
              {selectedCustomer ? (
                <div className="flex items-start justify-between gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50 px-3 py-2.5 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2
                        className="size-3.5 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                      <span className="font-bold text-gray-900 truncate">
                        {selectedCustomer.account?.FullName || 'Khách hàng thành viên'}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-700 font-mono">
                      SĐT: {selectedCustomer.account?.Phone || '—'}
                    </p>
                    {selectedCustomer.account?.Email && (
                      <p className="text-[11px] text-gray-600 truncate">
                        {selectedCustomer.account.Email}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectCustomer?.(null)}
                    aria-label="Đổi tài khoản khách hàng"
                    className="shrink-0 rounded-lg border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                  >
                    Đổi khách
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-gray-400"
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
                        className="w-full rounded-xl border border-gray-200 bg-white pl-8 pr-8 py-2 text-xs text-gray-900 placeholder:text-gray-400 hover:border-gray-300 focus:border-[#005198] focus:outline-none focus:ring-2 focus:ring-[#005198]/15"
                      />
                      {customerPhoneQuery && (
                        <button
                          type="button"
                          onClick={() => onCustomerPhoneQueryChange?.('')}
                          aria-label="Xóa tìm khách hàng"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={customerSearchLoading || !customerPhoneQuery.trim()}
                      onClick={() => onSearchCustomer?.()}
                      className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 hover:text-[#005198] hover:border-[#005198]/30 transition-colors cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {customerSearchLoading ? 'Đang tìm...' : 'Tìm'}
                    </button>
                  </div>

                  {customerSearchLoading ? (
                    <p className="text-[11px] text-gray-500 italic px-1">
                      Đang tìm kiếm tài khoản khách hàng...
                    </p>
                  ) : hasSearchedCustomer && matchingCustomers.length > 0 ? (
                    <div
                      role="listbox"
                      aria-label="Kết quả tìm kiếm khách hàng"
                      className="max-h-40 overflow-y-auto rounded-xl border border-gray-200 bg-white divide-y divide-gray-100"
                    >
                      {matchingCustomers.map((c) => (
                        <button
                          key={c.CustomerID}
                          type="button"
                          onClick={() => onSelectCustomer?.(c)}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[#005198]/5 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-gray-900 truncate">
                              {c.account?.FullName || '—'}
                            </p>
                            <p className="text-[11px] text-gray-500 font-mono truncate">
                              {c.account?.Phone || '—'}
                              {c.account?.Email ? ` · ${c.account.Email}` : ''}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-lg bg-[#005198]/10 border border-[#005198]/25 px-2 py-0.5 text-[10px] font-bold text-[#005198]">
                            Chọn
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : hasSearchedCustomer && customerPhoneQuery.trim() ? (
                    <p className="rounded-xl border border-amber-200/70 bg-amber-50 px-3 py-2 text-[11px] text-amber-700">
                      Không tìm thấy khách hàng nào với SĐT &ldquo;{customerPhoneQuery.trim()}&rdquo;. Bạn có thể bấm <strong>+ Thêm khách nhanh</strong> để tạo tài khoản mới.
                    </p>
                  ) : (
                    <p className="text-[11px] text-amber-700 px-1">
                      Vui lòng nhập số điện thoại để tìm kiếm và chọn tài khoản khách hàng trước khi thanh toán.
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* STEP 4: NHẬP MÃ KHUYẾN MÃI */}
        <div className="space-y-2 pb-4 border-b border-gray-100">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-md bg-[#005198]/10 border border-[#005198]/25 text-[11px] font-extrabold text-[#005198]">
                4
              </span>
              <label
                htmlFor="pos-promo-code"
                className="text-xs font-bold uppercase tracking-wider text-gray-700"
              >
                Nhập mã khuyến mãi
              </label>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[10px] font-bold border',
                  isVoucherLimitReached
                    ? 'border-amber-200/70 bg-amber-50 text-amber-700'
                    : appliedVouchers.length > 0
                      ? 'border-emerald-200/70 bg-emerald-50 text-emerald-700'
                      : 'border-gray-200 bg-gray-50 text-gray-500'
                )}
              >
                {appliedVouchers.length}/{maxVouchers} mã
              </span>
              {appliedVouchers.length > 1 && onRemoveAllPromos && (
                <button
                  type="button"
                  disabled={isValidatingPromo}
                  onClick={onRemoveAllPromos}
                  className="text-[11px] font-semibold text-gray-500 hover:text-red-600 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Gỡ tất cả
                </button>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Tag
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-gray-400"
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
                  'w-full rounded-xl border bg-white pl-8 pr-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-900 placeholder:normal-case placeholder:font-normal placeholder:text-gray-400 focus:outline-none focus:ring-2 transition-colors disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed',
                  promoError
                    ? 'border-red-400 bg-red-50/40 focus:border-red-500 focus:ring-red-500/15'
                    : 'border-gray-200 hover:border-gray-300 focus:border-[#005198] focus:ring-[#005198]/15'
                )}
              />
            </div>
            <button
              type="button"
              disabled={isValidatingPromo || isVoucherLimitReached}
              onClick={() => onApplyPromo()}
              className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 hover:text-[#005198] hover:border-[#005198]/30 transition-colors cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isValidatingPromo ? 'Đang kiểm...' : 'Áp dụng'}
            </button>
          </div>

          {eligiblePromotions.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-gray-500">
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
                          ? 'border-emerald-200/70 bg-emerald-50 text-emerald-700'
                          : 'border-sky-200/70 bg-sky-50 text-[#005198] hover:bg-[#005198]/15'
                      )}
                    >
                      <Tag className="size-3 shrink-0" aria-hidden="true" />
                      <span className="font-bold tracking-wide">{promo.code}</span>
                      {promo.promotionIsStackable && (
                        <span className="rounded bg-[#005198]/10 border border-[#005198]/25 px-1 py-0.2 text-[9px] font-bold text-[#005198]">
                          Cộng dồn
                        </span>
                      )}
                      {promo.estimatedDiscount > 0 && (
                        <span className="text-emerald-700">
                          (-{formatCurrencyVND(promo.estimatedDiscount)})
                        </span>
                      )}
                      {minOrder > 0 && (
                        <span className="text-[10px] text-gray-500">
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
              className="flex items-start gap-1.5 text-xs text-rose-700"
            >
              <AlertCircle className="size-3.5 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{promoError}</span>
            </p>
          )}

          {appliedPromoWarning && (
            <p
              role="alert"
              className="flex items-start gap-1.5 rounded-xl border border-amber-200/70 bg-amber-50 p-2.5 text-xs text-amber-700"
            >
              <AlertCircle className="size-4 shrink-0 text-amber-600 mt-0.5" aria-hidden="true" />
              <span>{appliedPromoWarning}</span>
            </p>
          )}

          {appliedVouchers.length > 0 && (
            <div className="space-y-1.5">
              {appliedVouchers.map((v) => (
                <div
                  key={v.code}
                  className="rounded-xl border border-emerald-200/70 bg-emerald-50 p-2.5 flex items-start justify-between gap-2 text-xs text-emerald-700"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <CheckCircle2
                      className="size-4 shrink-0 text-emerald-600 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold tracking-wide text-emerald-900">
                          {v.code}
                        </span>
                        {v.isStackable && (
                          <span className="rounded border border-sky-200/70 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#005198]">
                            Cộng dồn
                          </span>
                        )}
                        <span className="font-bold text-emerald-700">
                          (-{formatCurrencyVND(v.discountAmount)})
                        </span>
                      </div>
                      {v.promotionName && (
                        <p className="text-[11px] text-emerald-700/80 truncate">{v.promotionName}</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isValidatingPromo}
                    onClick={() => onRemovePromo(v.code)}
                    aria-label={`Gỡ mã ${v.code}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100/60 shrink-0 cursor-pointer disabled:opacity-50"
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
            <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-md bg-[#005198]/10 border border-[#005198]/25 text-[11px] font-extrabold text-[#005198]">
              5
            </span>
            <p className="text-xs font-bold uppercase tracking-wider text-gray-700">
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
                      ? 'border-[#005198] bg-[#005198]/10 text-[#005198] ring-1 ring-[#005198]/25'
                      : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:text-gray-900'
                  )}
                >
                  <Icon
                    className={cn('size-4', active ? 'text-[#005198]' : 'text-gray-400')}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* CASHIER CHANGE CALCULATOR (Tiền mặt) */}
          {paymentMethod === 'CASH' && posTotalAmount > 0 && (
            <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="pos-cash-received"
                  className="text-xs font-semibold text-gray-700"
                >
                  Tiền khách đưa (VNĐ)
                </label>
                {cashReceived && (
                  <button
                    type="button"
                    onClick={() => onCashReceivedChange('')}
                    className="text-[11px] text-gray-500 hover:text-gray-900 cursor-pointer"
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
                  'w-full rounded-lg border bg-white px-3 py-2 text-sm font-bold text-gray-900 placeholder:text-xs placeholder:font-normal placeholder:text-gray-400 focus:outline-none focus:ring-2',
                  isCashInsufficient
                    ? 'border-red-400 bg-red-50/40 focus:border-red-500 focus:ring-red-500/15'
                    : 'border-gray-200 hover:border-gray-300 focus:border-[#005198] focus:ring-[#005198]/15'
                )}
              />

              {/* Quick Cash Denominations */}
              <div className="flex flex-wrap gap-1.5">
                {quickCashOptions.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => onCashReceivedChange(String(opt.value))}
                    className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700 hover:border-[#005198]/40 hover:bg-[#005198]/5 hover:text-[#005198] transition-colors cursor-pointer"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {isCashInsufficient ? (
                <p
                  id="pos-cash-error"
                  role="alert"
                  className="flex items-center gap-1.5 text-xs font-semibold text-rose-700"
                >
                  <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Tiền khách đưa còn thiếu {formatCurrencyVND(cashShortage)}.</span>
                </p>
              ) : (
                <div className="flex items-center justify-between border-t border-gray-200 pt-2 text-xs">
                  <span className="text-gray-500">Tiền thối lại:</span>
                  <span
                    className={cn(
                      'font-headline text-sm font-bold',
                      numericCash !== null && cashChange > 0
                        ? 'text-emerald-700'
                        : 'text-gray-700'
                    )}
                  >
                    {numericCash !== null ? formatCurrencyVND(cashChange) : '0 đ'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* PRICE BREAKDOWN */}
          <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between text-gray-600">
              <span>Tạm tính ({selectedSeatObjects.length} vé):</span>
              <span className="font-semibold text-gray-900">
                {formatCurrencyVND(posSubTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-emerald-700">
              <span>
                Giảm giá khuyến mãi
                {appliedVouchers.length > 0 ? ` (${appliedVouchers.length} mã)` : ''}:
              </span>
              <span className="font-semibold">
                {posDiscount > 0 ? `-${formatCurrencyVND(posDiscount)}` : '0 đ'}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-gray-200 pt-2.5">
              <span className="text-sm font-bold text-gray-900">Tổng thu khách:</span>
              <span className="font-headline text-xl font-extrabold text-[#005198]">
                {formatCurrencyVND(posTotalAmount)}
              </span>
            </div>
          </div>

          {lastPosError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200/70 bg-rose-50 p-3 text-xs text-rose-700"
            >
              <AlertCircle className="size-4 shrink-0 text-rose-600 mt-0.5" aria-hidden="true" />
              <span>{lastPosError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={!canSubmitCheckout}
            onClick={onCheckout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#005198] px-4 py-3.5 text-sm font-semibold text-white hover:bg-[#337ABF] active:scale-[0.99] transition-all disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed admin-focus-ring"
          >
            <Receipt className="size-4" aria-hidden="true" />
            <span>Xác nhận Thanh toán &amp; Xuất hóa đơn</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
