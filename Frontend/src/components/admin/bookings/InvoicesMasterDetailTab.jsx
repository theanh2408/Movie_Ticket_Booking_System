import { useCallback, useEffect, useMemo, useState } from 'react';
import { FilterBar } from '../FilterBar';
import { DataTable } from '../DataTable';
import { StatusBadge } from '../StatusBadge';
import { ConfirmDialog } from '../ConfirmDialog';
import { InvoiceDetailPanel } from '../InvoiceDetailPanel';
import { DateInput } from '../../DateInput';
import adminApi from '../../../api/adminApi';
import { getApiErrorMessage } from '../../../services/adminAxiosClient';
import { useToast } from '../../../context/toastContextValue';
import {
  formatBookingCode,
  formatCurrencyVND,
  formatDateTimeSlashVN,
  formatInvoiceCode,
} from '../../../utils/adminFormatters';
import { adminInputClasses } from '../../../utils/adminUiHelpers';

export const InvoicesMasterDetailTab = ({
  isAdmin,
  isStaff,
  scopedCinemaId,
  cinemasList,
  refreshTick,
  onPrintBooking,
  onInvoiceMutated,
}) => {
  const { success, error: toastError } = useToast();

  const [invoicesList, setInvoicesList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceCinemaFilter, setInvoiceCinemaFilter] = useState('ALL');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('ALL');
  const [invoiceFromDate, setInvoiceFromDate] = useState('');
  const [invoiceToDate, setInvoiceToDate] = useState('');
  const [cancelInvoiceTarget, setCancelInvoiceTarget] = useState(null);

  // Master-Detail state
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(null);
  const [selectedInvoiceDetail, setSelectedInvoiceDetail] = useState(null);
  const [invoiceDetailLoading, setInvoiceDetailLoading] = useState(false);
  const [invoiceDetailError, setInvoiceDetailError] = useState('');
  const [invoiceDetailReloadTick, setInvoiceDetailReloadTick] = useState(0);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getInvoices({
        ...(scopedCinemaId ? { cinemaId: scopedCinemaId } : {}),
        page: 1,
        pageSize: 100,
      });
      setInvoicesList(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải danh sách hóa đơn.'));
    } finally {
      setLoading(false);
    }
  }, [scopedCinemaId, toastError]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadInvoices();
    }, 0);
    return () => clearTimeout(id);
  }, [loadInvoices, refreshTick]);

  const filteredInvoices = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    return invoicesList.filter((inv) => {
      const code = formatInvoiceCode(inv.invoiceId).toLowerCase();
      const bCode = formatBookingCode(inv.bookingId).toLowerCase();
      if (q && !code.includes(q) && !bCode.includes(q) && !String(inv.invoiceId).includes(q)) {
        return false;
      }
      if (!isStaff) {
        if (isAdmin && invoiceCinemaFilter !== 'ALL' && String(inv.cinemaId) !== invoiceCinemaFilter) {
          return false;
        }
        const statusUpper = String(inv.status || '').toUpperCase();
        if (invoiceStatusFilter !== 'ALL' && statusUpper !== invoiceStatusFilter) {
          return false;
        }
        const rawDate = inv.createDate ?? inv.createdDate;
        const dateIso = rawDate ? String(rawDate).slice(0, 10) : '';
        if (invoiceFromDate && dateIso && dateIso < invoiceFromDate) return false;
        if (invoiceToDate && dateIso && dateIso > invoiceToDate) return false;
      }
      return true;
    });
  }, [
    invoiceCinemaFilter,
    invoiceFromDate,
    invoiceSearch,
    invoiceStatusFilter,
    invoiceToDate,
    invoicesList,
    isAdmin,
    isStaff,
  ]);

  const activeSelectedInvoiceId = useMemo(
    () =>
      selectedInvoiceId != null &&
      filteredInvoices.some((inv) => inv.invoiceId === selectedInvoiceId)
        ? selectedInvoiceId
        : null,
    [filteredInvoices, selectedInvoiceId]
  );

  useEffect(() => {
    if (!activeSelectedInvoiceId) return undefined;

    let cancelled = false;
    const timer = setTimeout(() => {
      setInvoiceDetailLoading(true);
      setInvoiceDetailError('');

      adminApi
        .getInvoice(activeSelectedInvoiceId)
        .then((detail) => {
          if (cancelled) return;
          setSelectedInvoiceDetail(detail || null);
        })
        .catch((err) => {
          if (cancelled) return;
          setSelectedInvoiceDetail(null);
          setInvoiceDetailError(getApiErrorMessage(err, 'Không thể tải chi tiết hóa đơn.'));
        })
        .finally(() => {
          if (!cancelled) setInvoiceDetailLoading(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeSelectedInvoiceId, invoiceDetailReloadTick]);

  // Keyboard navigation: ↑ ↓ to switch invoices, Esc to close detail panel
  useEffect(() => {
    if (!activeSelectedInvoiceId || cancelInvoiceTarget) return undefined;

    const handleKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        e.target?.isContentEditable
      ) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedInvoiceId(null);
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const idx = filteredInvoices.findIndex(
          (inv) => inv.invoiceId === activeSelectedInvoiceId
        );
        if (idx === -1) return;
        const nextIdx =
          e.key === 'ArrowDown'
            ? Math.min(filteredInvoices.length - 1, idx + 1)
            : Math.max(0, idx - 1);
        if (nextIdx !== idx) {
          e.preventDefault();
          setSelectedInvoiceId(filteredInvoices[nextIdx].invoiceId);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeSelectedInvoiceId, cancelInvoiceTarget, filteredInvoices]);

  const handleExportInvoicePdf = async (inv) => {
    try {
      const blob = await adminApi.exportInvoice(inv.invoiceId, 'pdf');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `hoa-don-${formatInvoiceCode(inv.invoiceId)}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      success(`Đã xuất PDF hóa đơn ${formatInvoiceCode(inv.invoiceId)}.`);
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể xuất file PDF hóa đơn.'));
    }
  };

  const handleConfirmCancelInvoice = async () => {
    if (!cancelInvoiceTarget) return;
    try {
      await adminApi.cancelInvoice(cancelInvoiceTarget.invoiceId);
      success(`Đã hủy hóa đơn ${formatInvoiceCode(cancelInvoiceTarget.invoiceId)}.`);
      const cancelledId = cancelInvoiceTarget.invoiceId;
      setCancelInvoiceTarget(null);
      await loadInvoices();
      onInvoiceMutated?.();
      if (selectedInvoiceId === cancelledId) {
        setInvoiceDetailReloadTick((t) => t + 1);
      }
    } catch (err) {
      toastError(
        getApiErrorMessage(err, 'Chỉ có thể hủy hóa đơn khi khách hàng đã hủy vé.')
      );
      setCancelInvoiceTarget(null);
    }
  };

  return (
    <div className="space-y-4">
      <FilterBar
        searchValue={invoiceSearch}
        onSearchChange={setInvoiceSearch}
        searchPlaceholder="Tìm theo mã hóa đơn (INV-...) hoặc mã đơn..."
        activeCount={
          (invoiceSearch ? 1 : 0) +
          (!isStaff && isAdmin && invoiceCinemaFilter !== 'ALL' ? 1 : 0) +
          (!isStaff && invoiceStatusFilter !== 'ALL' ? 1 : 0) +
          (!isStaff && invoiceFromDate ? 1 : 0) +
          (!isStaff && invoiceToDate ? 1 : 0)
        }
        onReset={() => {
          setInvoiceSearch('');
          setInvoiceCinemaFilter('ALL');
          setInvoiceStatusFilter('ALL');
          setInvoiceFromDate('');
          setInvoiceToDate('');
        }}
      >
        {!isStaff && (
          <>
            {isAdmin && (
              <select
                aria-label="Lọc hóa đơn theo rạp"
                value={invoiceCinemaFilter}
                onChange={(e) => setInvoiceCinemaFilter(e.target.value)}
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
              aria-label="Lọc hóa đơn theo trạng thái"
              value={invoiceStatusFilter}
              onChange={(e) => setInvoiceStatusFilter(e.target.value)}
              className={`${adminInputClasses()} w-auto py-2 text-xs`}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="ISSUED">Đã phát hành</option>
              <option value="CANCELLED">Đã hủy</option>
            </select>

            <DateInput
              aria-label="Từ ngày"
              theme="light"
              value={invoiceFromDate}
              onChange={(e) => setInvoiceFromDate(e.target.value)}
              className={`${adminInputClasses()} w-auto py-1.5 text-xs`}
            />
            <DateInput
              aria-label="Đến ngày"
              theme="light"
              value={invoiceToDate}
              onChange={(e) => setInvoiceToDate(e.target.value)}
              className={`${adminInputClasses()} w-auto py-1.5 text-xs`}
            />
          </>
        )}
      </FilterBar>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0">
          <DataTable
            rowKey="invoiceId"
            loading={loading}
            data={filteredInvoices}
            selectedRowKey={activeSelectedInvoiceId}
            onRowClick={(row) => setSelectedInvoiceId(row.invoiceId)}
            emptyTitle="Chưa có hóa đơn"
            emptyDescription="Không tìm thấy hóa đơn phù hợp trong phạm vi rạp của bạn."
            columns={[
              {
                key: 'invoiceId',
                label: 'Mã hóa đơn',
                render: (row) => (
                  <p className="font-mono font-bold text-[#005198] whitespace-nowrap">
                    {formatInvoiceCode(row.invoiceId)}
                  </p>
                ),
              },
              {
                key: 'createdDate',
                label: 'Ngày phát hành',
                render: (row) => (
                  <p className="font-medium text-gray-700 tabular-nums whitespace-nowrap">
                    {formatDateTimeSlashVN(row.createDate ?? row.createdDate)}
                  </p>
                ),
              },
              {
                key: 'customerName',
                label: 'Khách hàng',
                render: (row) => (
                  <div>
                    <p className="font-semibold text-gray-900">{row.customerName || 'Khách vãng lai'}</p>
                    {row.cinemaName && (
                      <p className="text-[11px] text-gray-500">{row.cinemaName}</p>
                    )}
                  </div>
                ),
              },
              {
                key: 'totalPrice',
                label: 'Tổng tiền',
                align: 'right',
                render: (row) => (
                  <span className="font-semibold text-[#005198] tabular-nums whitespace-nowrap">
                    {formatCurrencyVND(row.totalPrice ?? row.totalAmount ?? 0)}
                  </span>
                ),
              },
              {
                key: 'status',
                label: 'Trạng thái',
                render: (row) => <StatusBadge status={String(row.status || 'ISSUED').toUpperCase()} size="xs" />,
              },
              {
                key: 'actions',
                label: 'Thao tác',
                align: 'right',
                render: (row) => (
                  <div className="inline-flex items-center gap-1">
                    {row.bookingId && String(row.status || '').toUpperCase() !== 'CANCELLED' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPrintBooking(row.bookingId);
                        }}
                        title="Xuất / In Hóa đơn"
                        aria-label="Xuất / In Hóa đơn"
                        className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          print
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleExportInvoicePdf(row);
                      }}
                      title="Xuất PDF hóa đơn"
                      aria-label="Xuất PDF hóa đơn"
                      className="rounded-lg p-1.5 text-gray-400 hover:bg-[#005198]/10 hover:text-[#005198] transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        picture_as_pdf
                      </span>
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </div>

        {/* Desktop Split-View Detail Panel (~40%, sticky) */}
        <div className="hidden lg:block lg:sticky lg:top-4 min-w-0">
          <InvoiceDetailPanel
            selectedInvoiceId={activeSelectedInvoiceId}
            invoice={
              activeSelectedInvoiceId &&
              selectedInvoiceDetail?.invoiceId === activeSelectedInvoiceId
                ? selectedInvoiceDetail
                : null
            }
            loading={Boolean(activeSelectedInvoiceId && invoiceDetailLoading)}
            error={activeSelectedInvoiceId ? invoiceDetailError : ''}
            isStaff={isStaff}
            onRetry={() => setInvoiceDetailReloadTick((t) => t + 1)}
            onClose={() => setSelectedInvoiceId(null)}
            onPrint={(bookingId) => onPrintBooking(bookingId)}
            onExportPdf={(inv) => handleExportInvoicePdf(inv)}
          />
        </div>
      </div>

      {/* Responsive Slide-over Drawer for screens < lg */}
      {activeSelectedInvoiceId && (
        <div
          className="fixed inset-0 z-50 flex justify-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết hóa đơn"
        >
          <div
            className="fixed inset-0 bg-gray-900/40 backdrop-blur-[1px] transition-opacity"
            onClick={() => setSelectedInvoiceId(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full w-full max-w-md overflow-y-auto bg-[#F8F8F8] p-3 shadow-2xl sm:p-4">
            <InvoiceDetailPanel
              selectedInvoiceId={activeSelectedInvoiceId}
              invoice={
                selectedInvoiceDetail?.invoiceId === activeSelectedInvoiceId
                  ? selectedInvoiceDetail
                  : null
              }
              loading={Boolean(invoiceDetailLoading)}
              error={invoiceDetailError}
              isStaff={isStaff}
              onRetry={() => setInvoiceDetailReloadTick((t) => t + 1)}
              onClose={() => setSelectedInvoiceId(null)}
              onPrint={(bookingId) => onPrintBooking(bookingId)}
              onExportPdf={(inv) => handleExportInvoicePdf(inv)}
            />
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(cancelInvoiceTarget)}
        onClose={() => setCancelInvoiceTarget(null)}
        onConfirm={handleConfirmCancelInvoice}
        variant="danger"
        title="Xác nhận hủy hóa đơn"
        message={`Chuyển hóa đơn ${cancelInvoiceTarget ? formatInvoiceCode(cancelInvoiceTarget.invoiceId) : ''} sang trạng thái Cancelled? Chỉ thực hiện khi khách hàng đã hủy vé (việc hủy hóa đơn không đồng nghĩa với đã hoàn tiền).`}
      />
    </div>
  );
};
