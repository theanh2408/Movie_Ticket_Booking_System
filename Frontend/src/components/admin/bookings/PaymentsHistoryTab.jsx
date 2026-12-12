import { useEffect, useMemo, useState } from 'react';
import { FilterBar } from '../FilterBar';
import { DataTable } from '../DataTable';
import { StatusBadge } from '../StatusBadge';
import { DetailDrawer } from '../DetailDrawer';
import { DateInput } from '../../DateInput';
import adminApi from '../../../api/adminApi';
import { getApiErrorMessage } from '../../../services/adminAxiosClient';
import { useToast } from '../../../context/toastContextValue';
import {
  formatBookingCode,
  formatCurrencyVND,
  formatDateTimeVN,
  formatInvoiceCode,
} from '../../../utils/adminFormatters';
import { adminInputClasses } from '../../../utils/adminUiHelpers';

export const PaymentsHistoryTab = ({
  isAdmin,
  scopedCinemaId,
  cinemasList,
  refreshTick,
  onOpenBookingDetail,
}) => {
  const { error: toastError } = useToast();

  const [paymentsList, setPaymentsList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentCinemaFilter, setPaymentCinemaFilter] = useState('ALL');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('ALL');
  const [paymentFromDate, setPaymentFromDate] = useState('');
  const [paymentToDate, setPaymentToDate] = useState('');
  const [detailPayment, setDetailPayment] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await adminApi.getPayments({
          ...(scopedCinemaId ? { cinemaId: scopedCinemaId } : {}),
          page: 1,
          pageSize: 100,
        });
        if (!cancelled) {
          setPaymentsList(Array.isArray(res?.items) ? res.items : []);
        }
      } catch (err) {
        if (!cancelled) {
          toastError(getApiErrorMessage(err, 'Không thể tải lịch sử giao dịch.'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [scopedCinemaId, refreshTick, toastError]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return paymentsList.filter((p) => {
      if (isAdmin && paymentCinemaFilter !== 'ALL' && String(p.cinemaId) !== paymentCinemaFilter) {
        return false;
      }
      const statusUpper = String(p.paymentStatus || p.status || '').toUpperCase();
      if (paymentStatusFilter !== 'ALL' && statusUpper !== paymentStatusFilter) {
        return false;
      }
      const dateIso = p.paymentDate ? String(p.paymentDate).slice(0, 10) : '';
      if (paymentFromDate && dateIso && dateIso < paymentFromDate) return false;
      if (paymentToDate && dateIso && dateIso > paymentToDate) return false;
      if (!q) return true;
      return (
        String(p.transactionNo || '').toLowerCase().includes(q) ||
        formatBookingCode(p.bookingId).toLowerCase().includes(q) ||
        String(p.customerName || '').toLowerCase().includes(q)
      );
    });
  }, [
    isAdmin,
    paymentCinemaFilter,
    paymentFromDate,
    paymentSearch,
    paymentStatusFilter,
    paymentToDate,
    paymentsList,
  ]);

  return (
    <div className="space-y-4">
      <FilterBar
        searchValue={paymentSearch}
        onSearchChange={setPaymentSearch}
        searchPlaceholder="Tìm mã giao dịch, mã đơn hoặc tên khách..."
        activeCount={
          (paymentSearch ? 1 : 0) +
          (isAdmin && paymentCinemaFilter !== 'ALL' ? 1 : 0) +
          (paymentStatusFilter !== 'ALL' ? 1 : 0) +
          (paymentFromDate ? 1 : 0) +
          (paymentToDate ? 1 : 0)
        }
        onReset={() => {
          setPaymentSearch('');
          setPaymentCinemaFilter('ALL');
          setPaymentStatusFilter('ALL');
          setPaymentFromDate('');
          setPaymentToDate('');
        }}
      >
        {isAdmin && (
          <select
            aria-label="Lọc giao dịch theo rạp"
            value={paymentCinemaFilter}
            onChange={(e) => setPaymentCinemaFilter(e.target.value)}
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
          aria-label="Lọc giao dịch theo trạng thái"
          value={paymentStatusFilter}
          onChange={(e) => setPaymentStatusFilter(e.target.value)}
          className={`${adminInputClasses()} w-auto py-2 text-xs`}
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="SUCCESS">Thành công</option>
          <option value="PENDING">Đang chờ</option>
          <option value="FAILED">Thất bại</option>
          <option value="REFUNDED">Đã hoàn tiền</option>
        </select>

        <DateInput
          aria-label="Từ ngày"
          theme="light"
          value={paymentFromDate}
          onChange={(e) => setPaymentFromDate(e.target.value)}
          className={`${adminInputClasses()} w-auto py-1.5 text-xs`}
        />
        <DateInput
          aria-label="Đến ngày"
          theme="light"
          value={paymentToDate}
          onChange={(e) => setPaymentToDate(e.target.value)}
          className={`${adminInputClasses()} w-auto py-1.5 text-xs`}
        />
      </FilterBar>

      <DataTable
        rowKey="paymentId"
        loading={loading}
        data={filteredPayments}
        emptyTitle="Chưa có giao dịch"
        emptyDescription="Không tìm thấy lịch sử giao dịch thanh toán phù hợp."
        columns={[
          {
            key: 'transactionNo',
            label: 'Mã giao dịch & Đơn',
            render: (row) => (
              <div>
                <p className="admin-mono text-sm font-semibold text-gray-900">
                  {row.transactionNo || '—'}
                </p>
                <p className="admin-mono mt-0.5 text-xs text-gray-500">
                  Đơn {formatBookingCode(row.bookingId)} · {formatDateTimeVN(row.paymentDate)}
                </p>
              </div>
            ),
          },
          {
            key: 'paymentMethod',
            label: 'Phương thức',
            render: (row) => <span className="text-sm text-gray-700">{row.paymentMethod || '—'}</span>,
          },
          {
            key: 'amount',
            label: 'Số tiền',
            align: 'right',
            render: (row) => (
              <span className="admin-mono text-sm font-semibold text-[#005198]">
                {formatCurrencyVND(row.amount || 0)}
              </span>
            ),
          },
          {
            key: 'paymentStatus',
            label: 'Trạng thái',
            render: (row) => (
              <StatusBadge
                status={String(row.paymentStatus || row.status || 'PENDING').toUpperCase()}
                size="xs"
              />
            ),
          },
          {
            key: 'actions',
            label: 'Thao tác',
            align: 'right',
            render: (row) => (
              <button
                type="button"
                onClick={() => setDetailPayment(row)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-[#005198]/10 hover:text-[#005198] transition-colors duration-150 cursor-pointer admin-focus-ring"
              >
                Chi tiết
              </button>
            ),
          },
        ]}
      />

      <DetailDrawer
        isOpen={Boolean(detailPayment)}
        onClose={() => setDetailPayment(null)}
        title={detailPayment ? `Chi tiết giao dịch #${detailPayment.paymentId}` : ''}
        subtitle={detailPayment ? formatDateTimeVN(detailPayment.paymentDate) : ''}
        footer={
          detailPayment?.bookingId && (
            <button
              type="button"
              onClick={() => {
                const bId = detailPayment.bookingId;
                setDetailPayment(null);
                onOpenBookingDetail(bId);
              }}
              className="rounded-xl bg-[#005198] px-4 py-2 text-xs font-semibold text-white hover:bg-[#337ABF] transition-colors cursor-pointer"
            >
              Xem chi tiết đơn {formatBookingCode(detailPayment.bookingId)}
            </button>
          )
        }
      >
        {detailPayment && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
              <div>
                <p className="text-xs font-medium text-gray-500">
                  Mã giao dịch
                </p>
                <p className="mt-1 admin-mono text-sm font-semibold text-gray-900 break-all">
                  {detailPayment.transactionNo || '—'}
                </p>
              </div>
              <StatusBadge
                status={String(
                  detailPayment.paymentStatus || detailPayment.status || 'PENDING'
                ).toUpperCase()}
              />
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-2.5">
              <p className="text-xs font-medium text-gray-500">
                Thông tin thanh toán
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-500">Phương thức</span>
                <span className="font-medium text-gray-900">
                  {detailPayment.paymentMethod || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-500">Số tiền</span>
                <span className="admin-mono font-semibold text-[#005198]">
                  {formatCurrencyVND(detailPayment.amount || 0)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-500">Thời gian giao dịch</span>
                <span className="admin-mono text-gray-800">
                  {formatDateTimeVN(detailPayment.paymentDate)}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4 space-y-2.5">
              <p className="text-xs font-medium text-gray-500">
                Liên kết đơn &amp; hóa đơn
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-500">Mã đơn đặt vé</span>
                <span className="admin-mono font-semibold text-gray-900">
                  {detailPayment.bookingId ? formatBookingCode(detailPayment.bookingId) : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-500">Mã hóa đơn</span>
                <span className="admin-mono font-semibold text-gray-900">
                  {detailPayment.invoiceId ? formatInvoiceCode(detailPayment.invoiceId) : '—'}
                </span>
              </div>
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
};
