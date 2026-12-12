import { useEffect, useState } from 'react';
import { FilterBar } from '../FilterBar';
import { DataTable } from '../DataTable';
import { StatusBadge } from '../StatusBadge';
import { DateInput } from '../../DateInput';
import adminApi from '../../../api/adminApi';
import { getApiErrorMessage } from '../../../services/adminAxiosClient';
import { useToast } from '../../../context/toastContextValue';
import {
  formatCurrencyVND,
  formatDateTimeVN,
  maskEmail,
} from '../../../utils/adminFormatters';
import { adminInputClasses } from '../../../utils/adminUiHelpers';
import { mapBookingListItem } from './bookingMappers';

export const BookingsLookupTab = ({
  isAdmin,
  isStaff,
  scopedCinemaId,
  cinemasList,
  moviesList,
  refreshTick,
  onOpenBookingDetail,
}) => {
  const { error: toastError } = useToast();

  const [bookingsList, setBookingsList] = useState([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);

  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingCinemaFilter, setBookingCinemaFilter] = useState('ALL');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('ALL');
  const [bookingDateFilter, setBookingDateFilter] = useState('');
  const [advancedSearchOpen, setAdvancedSearchOpen] = useState(false);
  const [bookingFromDate, setBookingFromDate] = useState('');
  const [bookingToDate, setBookingToDate] = useState('');
  const [bookingMovieFilter, setBookingMovieFilter] = useState('ALL');
  const [bookingMinAmount, setBookingMinAmount] = useState('');
  const [bookingMaxAmount, setBookingMaxAmount] = useState('');
  const [bookingPaymentMethodFilter, setBookingPaymentMethodFilter] = useState('ALL');
  const [bookingChannelFilter, setBookingChannelFilter] = useState('ALL');
  const [bookingVoucherFilter, setBookingVoucherFilter] = useState('ALL');

  const advancedBookingFilterCount =
    (bookingFromDate ? 1 : 0) +
    (bookingToDate ? 1 : 0) +
    (bookingMovieFilter !== 'ALL' ? 1 : 0) +
    (bookingMinAmount !== '' ? 1 : 0) +
    (bookingMaxAmount !== '' ? 1 : 0) +
    (bookingPaymentMethodFilter !== 'ALL' ? 1 : 0) +
    (bookingChannelFilter !== 'ALL' ? 1 : 0) +
    (bookingVoucherFilter !== 'ALL' ? 1 : 0);

  const resetAllBookingFilters = () => {
    setBookingSearch('');
    setBookingCinemaFilter('ALL');
    setBookingStatusFilter('ALL');
    setBookingDateFilter('');
    setBookingFromDate('');
    setBookingToDate('');
    setBookingMovieFilter('ALL');
    setBookingMinAmount('');
    setBookingMaxAmount('');
    setBookingPaymentMethodFilter('ALL');
    setBookingChannelFilter('ALL');
    setBookingVoucherFilter('ALL');
  };

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setBookingsLoading(true);
      try {
        const effectiveFrom = bookingDateFilter || bookingFromDate || undefined;
        const effectiveTo = bookingDateFilter || bookingToDate || undefined;
        const params = {
          ...(scopedCinemaId
            ? { cinemaId: scopedCinemaId }
            : isAdmin && bookingCinemaFilter !== 'ALL'
              ? { cinemaId: Number(bookingCinemaFilter) }
              : {}),
          ...(bookingSearch.trim() ? { keyword: bookingSearch.trim() } : {}),
          ...(bookingStatusFilter !== 'ALL' ? { status: bookingStatusFilter } : {}),
          ...(effectiveFrom ? { from: effectiveFrom } : {}),
          ...(effectiveTo ? { to: effectiveTo } : {}),
          ...(bookingMovieFilter !== 'ALL' ? { movieId: Number(bookingMovieFilter) } : {}),
          ...(bookingMinAmount !== '' && !Number.isNaN(Number(bookingMinAmount))
            ? { minAmount: Number(bookingMinAmount) }
            : {}),
          ...(bookingMaxAmount !== '' && !Number.isNaN(Number(bookingMaxAmount))
            ? { maxAmount: Number(bookingMaxAmount) }
            : {}),
          ...(bookingPaymentMethodFilter !== 'ALL' ? { paymentMethod: bookingPaymentMethodFilter } : {}),
          ...(bookingChannelFilter !== 'ALL' ? { channel: bookingChannelFilter } : {}),
          ...(bookingVoucherFilter === 'HAS_VOUCHER'
            ? { hasVoucher: true }
            : bookingVoucherFilter === 'NO_VOUCHER'
              ? { hasVoucher: false }
              : {}),
          page: 1,
          pageSize: 100,
        };

        const res = await adminApi.getBookings(params);
        if (!cancelled) {
          const items = Array.isArray(res?.items) ? res.items : [];
          setBookingsList(items.map(mapBookingListItem));
        }
      } catch (err) {
        if (!cancelled) {
          toastError(getApiErrorMessage(err, 'Không thể tải danh sách đơn đặt vé.'));
        }
      } finally {
        if (!cancelled) setBookingsLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    scopedCinemaId,
    isAdmin,
    bookingCinemaFilter,
    bookingSearch,
    bookingStatusFilter,
    bookingDateFilter,
    bookingFromDate,
    bookingToDate,
    bookingMovieFilter,
    bookingMinAmount,
    bookingMaxAmount,
    bookingPaymentMethodFilter,
    bookingChannelFilter,
    bookingVoucherFilter,
    refreshTick,
    toastError,
  ]);

  return (
    <div className="space-y-4">
      <FilterBar
        searchValue={bookingSearch}
        onSearchChange={setBookingSearch}
        searchPlaceholder="Mã BK, SĐT, email, Mã GD, Barcode, QR, Voucher..."
        activeCount={
          (bookingSearch ? 1 : 0) +
          (isAdmin && bookingCinemaFilter !== 'ALL' ? 1 : 0) +
          (bookingStatusFilter !== 'ALL' ? 1 : 0) +
          (bookingDateFilter ? 1 : 0) +
          advancedBookingFilterCount
        }
        onReset={resetAllBookingFilters}
      >
        {isAdmin && (
          <select
            aria-label="Lọc đơn theo rạp"
            value={bookingCinemaFilter}
            onChange={(e) => setBookingCinemaFilter(e.target.value)}
            className={`${adminInputClasses()} w-auto py-2 text-xs`}
          >
            <option value="ALL">Tất cả rạp</option>
            {cinemasList.map((c) => (
              <option key={c.cinemaId} value={String(c.cinemaId)}>
                {c.cinemaName}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Lọc theo trạng thái đơn"
          value={bookingStatusFilter}
          onChange={(e) => setBookingStatusFilter(e.target.value)}
          className={`${adminInputClasses()} w-auto py-2 text-xs`}
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="PAID">Đã thanh toán (Confirmed)</option>
          <option value="PENDING">Chờ thanh toán (Pending)</option>
          <option value="CANCELLED">Đã hủy (Cancelled)</option>
          <option value="EXPIRED">Hết hạn dùng (Expired)</option>
        </select>

        <DateInput
          aria-label="Ngày tạo đơn"
          theme="light"
          value={bookingDateFilter}
          onChange={(e) => setBookingDateFilter(e.target.value)}
          className={`${adminInputClasses()} w-auto py-1.5 text-xs`}
        />

        <button
          type="button"
          onClick={() => setAdvancedSearchOpen((v) => !v)}
          aria-expanded={advancedSearchOpen}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            advancedSearchOpen || advancedBookingFilterCount > 0
              ? 'border-[#005198]/30 bg-[#005198]/10 text-[#005198]'
              : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            tune
          </span>
          <span>Tìm kiếm nâng cao</span>
          {advancedBookingFilterCount > 0 && (
            <span className="inline-flex size-4 items-center justify-center rounded-full bg-[#005198] text-[10px] font-bold text-white">
              {advancedBookingFilterCount}
            </span>
          )}
        </button>
      </FilterBar>

      {advancedSearchOpen && (
        <div className="rounded-2xl border border-gray-100 bg-white p-4 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[#005198]" aria-hidden="true">
                manage_search
              </span>
              <span>Bộ lọc tìm kiếm nâng cao (Truy vấn trực tiếp máy chủ)</span>
            </p>
            {bookingsLoading && (
              <span className="text-[11px] text-gray-500">Đang truy vấn dữ liệu...</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-500">Từ ngày tạo đơn</label>
              <DateInput
                aria-label="Từ ngày tạo đơn"
                theme="light"
                value={bookingFromDate}
                onChange={(e) => {
                  setBookingDateFilter('');
                  setBookingFromDate(e.target.value);
                }}
                className={`${adminInputClasses()} py-2 text-xs`}
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-500">Đến ngày tạo đơn</label>
              <DateInput
                aria-label="Đến ngày tạo đơn"
                theme="light"
                value={bookingToDate}
                onChange={(e) => {
                  setBookingDateFilter('');
                  setBookingToDate(e.target.value);
                }}
                className={`${adminInputClasses()} py-2 text-xs`}
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-500">Phim</label>
              <select
                aria-label="Lọc theo phim"
                value={bookingMovieFilter}
                onChange={(e) => setBookingMovieFilter(e.target.value)}
                className={`${adminInputClasses()} py-2 text-xs`}
              >
                <option value="ALL">Tất cả phim</option>
                {moviesList.map((m) => (
                  <option key={m.MovieID} value={String(m.MovieID)}>
                    {m.Title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-500">Tổng tiền từ (VNĐ)</label>
              <input
                type="number"
                min={0}
                aria-label="Tổng tiền từ"
                placeholder="VD: 100000"
                value={bookingMinAmount}
                onChange={(e) => setBookingMinAmount(e.target.value)}
                className={`${adminInputClasses()} py-2 text-xs`}
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-500">Tổng tiền đến (VNĐ)</label>
              <input
                type="number"
                min={0}
                aria-label="Tổng tiền đến"
                placeholder="VD: 500000"
                value={bookingMaxAmount}
                onChange={(e) => setBookingMaxAmount(e.target.value)}
                className={`${adminInputClasses()} py-2 text-xs`}
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-500">Phương thức thanh toán</label>
              <select
                aria-label="Lọc phương thức thanh toán"
                value={bookingPaymentMethodFilter}
                onChange={(e) => setBookingPaymentMethodFilter(e.target.value)}
                className={`${adminInputClasses()} py-2 text-xs`}
              >
                <option value="ALL">Tất cả phương thức</option>
                <option value="Cash">Tiền mặt (Cash)</option>
                <option value="QR">Chuyển khoản / QR</option>
                <option value="MOCK">Thanh toán Online (Mock)</option>
                <option value="VNPAY">VNPAY</option>
                <option value="MOMO">MoMo</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-500">Kênh bán</label>
              <select
                aria-label="Lọc theo kênh bán"
                value={bookingChannelFilter}
                onChange={(e) => setBookingChannelFilter(e.target.value)}
                className={`${adminInputClasses()} py-2 text-xs`}
              >
                <option value="ALL">Tất cả kênh</option>
                <option value="POS">Tại quầy (POS)</option>
                <option value="ONLINE">Trực tuyến (Online)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-gray-500">Áp dụng Voucher</label>
              <select
                aria-label="Lọc theo trạng thái dùng voucher"
                value={bookingVoucherFilter}
                onChange={(e) => setBookingVoucherFilter(e.target.value)}
                className={`${adminInputClasses()} py-2 text-xs`}
              >
                <option value="ALL">Tất cả đơn</option>
                <option value="HAS_VOUCHER">Có sử dụng Voucher</option>
                <option value="NO_VOUCHER">Không sử dụng Voucher</option>
              </select>
            </div>
          </div>
        </div>
      )}

      <DataTable
        rowKey="BookingID"
        loading={bookingsLoading}
        data={bookingsList}
        columns={[
          {
            key: 'bookingCode',
            label: 'Mã đơn & Kênh',
            render: (row) => (
              <div>
                <p className="font-mono font-bold text-gray-900">{row.bookingCode}</p>
                <p className="text-[11px] text-gray-500">
                  {row.channel === 'POS' || row.channel === 'COUNTER' ? 'Tại quầy POS' : 'Trực tuyến'} · {formatDateTimeVN(row.CreatedDate)}
                </p>
                {row.voucherCode && (
                  <p className="text-[11px] text-emerald-700 font-mono">
                    Voucher: {row.voucherCode}
                  </p>
                )}
              </div>
            ),
          },
          {
            key: 'customerName',
            label: 'Khách hàng',
            render: (row) => (
              <div>
                <p className="font-semibold text-gray-900">{row.customerName}</p>
                <p className="text-[11px] text-gray-500">
                  {row.customerPhone}
                  {row.customerEmail !== '—' &&
                    ` · ${isStaff ? maskEmail(row.customerEmail) : row.customerEmail}`}
                </p>
              </div>
            ),
          },
          {
            key: 'movieTitle',
            label: 'Phim & Rạp',
            render: (row) => (
              <div className="max-w-[240px]">
                <p className="font-semibold text-gray-900 truncate" title={row.movieTitle}>
                  {row.movieTitle}
                </p>
                <p className="text-[11px] text-gray-500 truncate">
                  {row.cinemaName}
                  {row.roomName ? ` · ${row.roomName}` : ''}
                  {row.ticketCount > 0 ? ` · ${row.ticketCount} vé` : ''}
                </p>
              </div>
            ),
          },
          {
            key: 'TotalAmount',
            label: 'Tổng tiền',
            align: 'right',
            sortable: true,
            render: (row) => (
              <span className="font-semibold text-[#005198] whitespace-nowrap">
                {formatCurrencyVND(row.TotalAmount)}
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
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenBookingDetail(row.BookingID)}
                  className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 hover:text-[#005198] hover:border-[#005198]/30 transition-colors cursor-pointer"
                >
                  Chi tiết
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
};
