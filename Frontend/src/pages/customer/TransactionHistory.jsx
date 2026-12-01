import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  History,
  ReceiptText,
  RefreshCw,
  AlertCircle,
  Loader2,
  Printer,
} from 'lucide-react';
import { MainLayout } from '../../layouts/MainLayout';
import bookingApi from '../../api/bookingApi';
import authApi from '../../api/authApi';
import { useToast } from '../../context/toastContextValue';
import { InvoicePrintPreview } from '../../components/admin/InvoicePrintPreview';
import { buildCustomerInvoicePrintBundle } from '../../utils/invoicePrintBundle';
import {
  USER_KEY,
  LEGACY_USER_KEY,
  getAuthToken,
  decodeJwtPayload,
} from '../../utils/auth';
import { cn } from '../../lib/cn';
import '../../styles/invoicePrint.css';

const TOKEN_KEY = import.meta.env?.VITE_AUTH_TOKEN_KEY || 'vibe_cinema_access_token';

/**
 * Định dạng ngày chiếu sang DD/MM/YYYY bằng cách parse chuỗi trực tiếp (tránh new Date() lệch múi giờ)
 */
const formatShowDateDDMMYYYY = (raw) => {
  if (!raw) return '--/--/----';
  const str = String(raw).trim();

  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  }

  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmy) {
    return `${dmy[1].padStart(2, '0')}/${dmy[2].padStart(2, '0')}/${dmy[3]}`;
  }

  return str;
};

/**
 * Định dạng giờ bắt đầu sang HH:mm trực tiếp từ chuỗi HH:mm:ss hoặc HH:mm
 */
const formatStartTimeHHMM = (raw) => {
  if (!raw) return '--:--';
  const str = String(raw).trim();
  const hm = str.match(/^(\d{1,2}):(\d{2})/);
  if (hm) {
    return `${hm[1].padStart(2, '0')}:${hm[2]}`;
  }
  return str;
};

/**
 * Định dạng tiền Việt Nam kèm đơn vị "₫" (VD: 255.000 ₫)
 */
const formatVND = (amount) => {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return '0 ₫';
  return `${Math.round(num).toLocaleString('vi-VN')} ₫`;
};

/**
 * Map trạng thái hiển thị từ trạng thái hóa đơn / đơn đặt vé / thanh toán
 */
const resolveTransactionStatusBadge = (item) => {
  const invoiceStatus = String(item?.invoiceStatus || '').trim().toLowerCase();
  const bookingStatus = String(item?.bookingStatus || '').trim().toLowerCase();
  const paymentStatus = String(item?.paymentStatus || '').trim().toLowerCase();

  if (invoiceStatus === 'cancelled' || bookingStatus === 'cancelled') {
    return {
      label: 'Đã hủy',
      badgeClass: 'bg-red-50 text-red-700 border border-red-200',
    };
  }

  if (paymentStatus === 'success') {
    return {
      label: 'Thanh toán thành công',
      badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    };
  }

  return {
    label: 'Chưa ghi nhận giao dịch',
    badgeClass: 'bg-amber-50 text-amber-700 border border-amber-200',
  };
};

/**
 * Chuẩn hóa bản ghi hóa đơn trả về từ GET /api/customers/me/transactions
 */
const normalizeTransactionItem = (item) => {
  const statusInfo = resolveTransactionStatusBadge(item);
  const seats = Array.isArray(item?.seats) ? item.seats.filter(Boolean) : [];

  const invoiceStatus = String(item?.invoiceStatus || 'Issued').trim().toLowerCase();
  const bookingStatus = String(item?.bookingStatus || 'Confirmed').trim().toLowerCase();
  const paymentStatus = String(item?.paymentStatus || 'Pending').trim().toLowerCase();

  return {
    invoiceId: item.invoiceId,
    invoiceCode: item.invoiceCode || `HD${String(item.invoiceId).padStart(6, '0')}`,
    invoiceStatus: item.invoiceStatus || 'Issued',
    bookingId: item.bookingId,
    bookingStatus: item.bookingStatus || 'Confirmed',
    movieTitle: item.movieTitle || '',
    showDate: item.showDate || '',
    startTime: item.startTime || '',
    totalPrice: Number(item.totalPrice ?? 0),
    paymentStatus: item.paymentStatus || 'Pending',
    canPrint:
      paymentStatus === 'success' &&
      invoiceStatus !== 'cancelled' &&
      bookingStatus !== 'cancelled',
    statusLabel: statusInfo.label,
    statusBadgeClass: statusInfo.badgeClass,
    cinemaName: item.cinemaName || '',
    cinemaAddress: item.cinemaAddress || '',
    roomName: item.roomName || '',
    seats,
  };
};

function resolveCachedCustomerId() {
  for (const key of [USER_KEY, LEGACY_USER_KEY]) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const user = JSON.parse(raw);
        const cid = Number(user?.customerId ?? user?.CustomerID);
        if (Number.isInteger(cid) && cid > 0) return cid;
      }
    } catch {
      // Ignore parse errors
    }
  }
  const payload = decodeJwtPayload(getAuthToken());
  const claimId = Number(payload?.customerId ?? payload?.CustomerID);
  return Number.isInteger(claimId) && claimId > 0 ? claimId : null;
}

/**
 * Component bảng Lịch Sử Giao Dịch tái sử dụng được ở trang độc lập (/transactions).
 * Nút "Xem Chi Tiết" điều hướng sang trang chi tiết hóa đơn (/invoices/:invoiceId).
 */
export const TransactionHistorySection = ({ className = '' }) => {
  const { error: toastError } = useToast();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [printingInvoiceId, setPrintingInvoiceId] = useState(null);
  const [printBundle, setPrintBundle] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const loadTransactions = async () => {
      await Promise.resolve();
      if (cancelled) return;

      setLoading(true);
      setError(null);

      try {
        const token = localStorage.getItem(TOKEN_KEY);
        if (!token) {
          if (!cancelled) {
            setTransactions([]);
            setLoading(false);
          }
          return;
        }

        const res = await bookingApi.getTransactionHistory();
        if (cancelled) return;

        const items = Array.isArray(res?.data) ? res.data : [];
        setTransactions(items.map(normalizeTransactionItem));
      } catch (err) {
        if (cancelled) return;
        console.error('Lỗi khi tải lịch sử giao dịch từ cơ sở dữ liệu:', err);
        setError(err?.message || 'Không thể tải lịch sử giao dịch. Vui lòng thử lại.');
        setTransactions([]);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadTransactions();
    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  const handleRetry = () => {
    setRefreshTick((t) => t + 1);
  };

  const handlePrintInvoice = async (item) => {
    if (!item?.canPrint || printingInvoiceId) return;
    setPrintingInvoiceId(item.invoiceId);
    try {
      let customerId = resolveCachedCustomerId();
      if (!customerId) {
        const profileRes = await authApi.getProfile();
        const profile = profileRes?.data || profileRes;
        customerId = Number(profile?.customerId ?? profile?.CustomerID);
      }
      if (!Number.isInteger(customerId) || customerId <= 0) {
        toastError('Không xác định được thông tin khách hàng. Vui lòng đăng nhập lại.');
        return;
      }

      const detailRes = await bookingApi.getInvoiceDetail(customerId, item.invoiceId);
      const detail = detailRes?.data || detailRes;
      const bundle = buildCustomerInvoicePrintBundle(detail);
      if (!bundle) {
        toastError('Không thể tải dữ liệu hóa đơn để in.');
        return;
      }
      setPrintBundle(bundle);
    } catch (err) {
      if (err?.status === 401) return;
      toastError(err?.message || 'Không thể tải hóa đơn để in. Vui lòng thử lại.');
    } finally {
      setPrintingInvoiceId(null);
    }
  };

  return (
    <section
      className={cn(
        'max-w-7xl mx-auto bg-white rounded-xl border border-[#E5E7EB] shadow-sm overflow-hidden',
        className
      )}
    >
      {/* a. Thanh tiêu đề (Card Header Banner) */}
      <div className="w-full bg-[#005198] px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <History className="size-6 text-white shrink-0" />
          <h1 className="text-white font-semibold text-xl tracking-tight">
            Lịch Sử Giao Dịch
          </h1>
        </div>
        {!loading && (
          <span className="px-3 py-1 rounded-full bg-white/15 text-white text-xs font-medium whitespace-nowrap">
            {transactions.length} giao dịch
          </span>
        )}
      </div>

      {/* b. Phần thân bảng (Table Section) */}
      <div className="p-6 bg-white">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#4B5563]">
            <Loader2 className="size-8 text-[#005198] animate-spin" />
            <p className="text-sm font-medium">Đang tải lịch sử giao dịch...</p>
          </div>
        ) : error ? (
          <div className="py-14 px-4 flex flex-col items-center justify-center text-center gap-3">
            <div className="size-12 rounded-full bg-[#EEF5FC] text-[#005198] flex items-center justify-center">
              <AlertCircle className="size-6" />
            </div>
            <p className="text-sm font-medium text-[#111827]">{error}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-2 bg-[#005198] hover:bg-[#337ABF] text-white rounded-lg px-4 py-2 text-sm font-medium active:scale-[0.98] transition-all cursor-pointer"
            >
              <RefreshCw className="size-4" />
              <span>Thử lại</span>
            </button>
          </div>
        ) : transactions.length === 0 ? (
          <div className="py-16 px-4 flex flex-col items-center justify-center text-center gap-3">
            <div className="size-14 rounded-full bg-[#EEF5FC] text-[#005198] flex items-center justify-center">
              <ReceiptText className="size-7" />
            </div>
            <p className="text-base font-semibold text-[#111827]">
              Bạn chưa có giao dịch nào
            </p>
            <p className="text-sm text-[#4B5563] max-w-md">
              Khi bạn đặt vé xem phim thành công tại hệ thống, hóa đơn và thông tin giao dịch sẽ hiển thị tại đây.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-gray-100">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="bg-[#EEF5FC] text-[#005198] text-xs font-bold uppercase tracking-wider">
                  <th scope="col" className="py-3.5 px-5 rounded-tl-lg whitespace-nowrap">
                    MÃ HÓA ĐƠN
                  </th>
                  <th scope="col" className="py-3.5 px-5 whitespace-nowrap">
                    TÊN PHIM
                  </th>
                  <th scope="col" className="py-3.5 px-5 whitespace-nowrap">
                    NGÀY CHIẾU
                  </th>
                  <th scope="col" className="py-3.5 px-5 whitespace-nowrap">
                    GIỜ BẮT ĐẦU
                  </th>
                  <th scope="col" className="py-3.5 px-5 whitespace-nowrap">
                    TỔNG TIỀN
                  </th>
                  <th scope="col" className="py-3.5 px-5 whitespace-nowrap">
                    TRẠNG THÁI
                  </th>
                  <th scope="col" className="py-3.5 px-5 rounded-tr-lg text-center whitespace-nowrap">
                    HÀNH ĐỘNG
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white text-sm">
                {transactions.map((item) => (
                  <tr
                    key={item.invoiceId}
                    className="hover:bg-[#F5F9FD] transition-colors"
                  >
                    {/* 1. MÃ HÓA ĐƠN */}
                    <td className="py-4 px-5 font-mono font-semibold text-gray-900 whitespace-nowrap">
                      {item.invoiceCode}
                    </td>

                    {/* 2. TÊN PHIM */}
                    <td className="py-4 px-5 font-medium text-gray-800 max-w-[260px]">
                      <span className="line-clamp-1" title={item.movieTitle}>
                        {item.movieTitle}
                      </span>
                    </td>

                    {/* 3. NGÀY CHIẾU */}
                    <td className="py-4 px-5 text-gray-600 whitespace-nowrap">
                      {formatShowDateDDMMYYYY(item.showDate)}
                    </td>

                    {/* 4. GIỜ BẮT ĐẦU */}
                    <td className="py-4 px-5 text-gray-600 font-mono whitespace-nowrap">
                      {formatStartTimeHHMM(item.startTime)}
                    </td>

                    {/* 5. TỔNG TIỀN */}
                    <td className="py-4 px-5 font-bold text-gray-900 whitespace-nowrap">
                      {formatVND(item.totalPrice)}
                    </td>

                    {/* 6. TRẠNG THÁI */}
                    <td className="py-4 px-5 whitespace-nowrap">
                      <span
                        className={cn(
                          'rounded-full px-3.5 py-1 text-xs font-semibold inline-flex items-center',
                          item.statusBadgeClass
                        )}
                      >
                        {item.statusLabel}
                      </span>
                    </td>

                    {/* 7. HÀNH ĐỘNG */}
                    <td className="py-4 px-5 text-center whitespace-nowrap">
                      <div className="inline-flex items-center justify-center gap-2">
                        <Link
                          to={`/invoices/${item.invoiceId}`}
                          className="inline-flex items-center justify-center bg-[#005198] hover:bg-[#337ABF] text-white rounded-lg px-3.5 py-2 text-sm font-medium active:scale-[0.98] transition-all shadow-xs"
                        >
                          Xem Chi Tiết
                        </Link>
                        {item.canPrint && (
                          <button
                            type="button"
                            onClick={() => handlePrintInvoice(item)}
                            disabled={printingInvoiceId === item.invoiceId}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 bg-white hover:bg-[#F5F9FD] text-gray-800 px-3 py-2 text-sm font-medium active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
                          >
                            {printingInvoiceId === item.invoiceId ? (
                              <Loader2 className="size-4 animate-spin text-[#005198]" />
                            ) : (
                              <Printer className="size-4 text-[#005198]" />
                            )}
                            <span>In hóa đơn</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <InvoicePrintPreview
        isOpen={Boolean(printBundle)}
        onClose={() => setPrintBundle(null)}
        bundle={printBundle}
        subtitle="Bản in hóa đơn điện tử — VIBE CINEMA"
      />
    </section>
  );
};

export const TransactionHistory = () => {
  return (
    <MainLayout className="bg-[#F8F8F8] text-[#111827]" footerClassName="mt-0">
      <div className="w-full min-h-[calc(100vh-5rem)] bg-[#F8F8F8] px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <TransactionHistorySection />
      </div>
    </MainLayout>
  );
};

export default TransactionHistory;
