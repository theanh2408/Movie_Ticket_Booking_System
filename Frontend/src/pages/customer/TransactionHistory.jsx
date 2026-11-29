import { useState, useEffect } from 'react';
import {
  History,
  ReceiptText,
  RefreshCw,
  X,
  Copy,
  Check,
  Printer,
  Film,
  Calendar,
  Clock,
  MapPin,
  Armchair,
  CreditCard,
  AlertCircle,
  Loader2,
  Hash,
} from 'lucide-react';
import { MainLayout } from '../../layouts/MainLayout';
import bookingApi from '../../api/bookingApi';
import { cn } from '../../lib/cn';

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
 * Định dạng ngày giờ giao dịch (DD/MM/YYYY HH:mm:ss)
 */
const formatDateTimeFull = (raw) => {
  if (!raw) return '--';
  const str = String(raw).trim();
  const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (iso) {
    return `${iso[3]}/${iso[2]}/${iso[1]} ${iso[4]}:${iso[5]}:${iso[6] || '00'}`;
  }

  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;
};

/**
 * Định dạng tiền Việt Nam kèm đơn vị "đ" (VD: 255.000 đ)
 */
const formatVND = (amount) => {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return '0 đ';
  return `${Math.round(num).toLocaleString('vi-VN')} đ`;
};

/**
 * Map trạng thái thanh toán từ Payment.PaymentStatus (không phân biệt hoa/thường, Light Mode, không dùng màu đỏ)
 */
const resolvePaymentStatusBadge = (paymentStatus) => {
  const normalized = String(paymentStatus || '').trim().toLowerCase();

  if (normalized === 'success') {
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
  const statusInfo = resolvePaymentStatusBadge(item?.paymentStatus);
  const seats = Array.isArray(item?.seats) ? item.seats.filter(Boolean) : [];

  return {
    invoiceId: item.invoiceId,
    invoiceCode: item.invoiceCode || `HD${String(item.invoiceId).padStart(6, '0')}`,
    bookingId: item.bookingId,
    movieTitle: item.movieTitle || '',
    showDate: item.showDate || '',
    startTime: item.startTime || '',
    totalPrice: Number(item.totalPrice ?? 0),
    paymentStatus: item.paymentStatus || 'Pending',
    statusLabel: statusInfo.label,
    statusBadgeClass: statusInfo.badgeClass,
    cinemaName: item.cinemaName || '',
    cinemaAddress: item.cinemaAddress || '',
    roomName: item.roomName || '',
    seats,
    subTotal: item.subTotal != null ? Number(item.subTotal) : null,
    discountAmount: item.discountAmount != null ? Number(item.discountAmount) : 0,
    paymentMethod: item.paymentMethod || '',
    transactionNo: item.transactionNo || '',
    paymentDate: item.paymentDate || null,
    createdDate: item.createdDate || null,
  };
};

/**
 * Component bảng Lịch Sử Giao Dịch tái sử dụng được ở cả trang độc lập (/transactions)
 * và tab Lịch sử giao dịch trong AccountProfile (/profile?tab=transactions)
 */
export const TransactionHistorySection = ({ className = '' }) => {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [selectedTx, setSelectedTx] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [copiedCode, setCopiedCode] = useState(null);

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

  // Đóng modal khi nhấn phím Escape
  useEffect(() => {
    if (!selectedTx) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedTx(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedTx]);

  const handleRetry = () => {
    setRefreshTick((t) => t + 1);
  };

  const handleOpenDetail = async (tx) => {
    setSelectedTx(tx);
    if (!tx?.invoiceId) return;

    setLoadingDetail(true);
    try {
      const res = await bookingApi.getTransactionDetail(tx.invoiceId);
      if (res?.data) {
        const freshDetail = normalizeTransactionItem(res.data);
        setSelectedTx((current) =>
          current && current.invoiceId === freshDetail.invoiceId ? freshDetail : current
        );
      }
    } catch (err) {
      console.error('Lỗi khi tải chi tiết hóa đơn:', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleCopyInvoiceCode = (code) => {
    if (!code || !navigator.clipboard) return;
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <>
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
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(item)}
                          className="bg-[#005198] hover:bg-[#337ABF] text-white rounded-lg px-4 py-2 text-sm font-medium active:scale-[0.98] transition-all cursor-pointer shadow-xs"
                        >
                          Xem Chi Tiết
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Modal Xem Chi Tiết Hóa Đơn (Light Mode - Không sử dụng màu đỏ) */}
      {selectedTx && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Chi tiết hóa đơn ${selectedTx.invoiceCode}`}
          onClick={() => setSelectedTx(null)}
          className="fixed inset-0 z-50 bg-gray-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-xl border border-[#E5E7EB] shadow-xl overflow-hidden animate-modal-scale"
          >
            {/* Modal Banner */}
            <div className="bg-[#005198] px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 text-white">
                <ReceiptText className="size-5 shrink-0" />
                <h2 className="font-semibold text-lg">Chi Tiết Hóa Đơn</h2>
                {loadingDetail && <Loader2 className="size-4 text-white/80 animate-spin" />}
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                aria-label="Đóng chi tiết hóa đơn"
                className="size-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5 text-sm">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-gray-100">
                <div>
                  <p className="text-xs text-[#4B5563]">Mã hóa đơn</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono font-bold text-base text-[#111827]">
                      {selectedTx.invoiceCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyInvoiceCode(selectedTx.invoiceCode)}
                      title="Sao chép mã hóa đơn"
                      className="p-1 rounded-md text-[#4B5563] hover:text-[#005198] hover:bg-[#EEF5FC] transition-colors cursor-pointer"
                    >
                      {copiedCode === selectedTx.invoiceCode ? (
                        <Check className="size-4 text-emerald-700" />
                      ) : (
                        <Copy className="size-4" />
                      )}
                    </button>
                  </div>
                </div>
                <span
                  className={cn(
                    'rounded-full px-3.5 py-1 text-xs font-semibold inline-flex items-center',
                    selectedTx.statusBadgeClass
                  )}
                >
                  {selectedTx.statusLabel}
                </span>
              </div>

              <div className="rounded-lg bg-[#F8F8F8] border border-[#E5E7EB] p-4 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <span className="inline-flex items-center gap-2 text-[#4B5563] shrink-0">
                    <Film className="size-4 text-[#005198]" />
                    <span>Tên phim</span>
                  </span>
                  <span className="font-semibold text-[#111827] text-right">
                    {selectedTx.movieTitle}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-4">
                  <span className="inline-flex items-center gap-2 text-[#4B5563] shrink-0">
                    <MapPin className="size-4 text-[#005198]" />
                    <span>Rạp & Phòng</span>
                  </span>
                  <div className="text-right">
                    <div className="font-medium text-[#111827]">{selectedTx.cinemaName}</div>
                    {selectedTx.roomName && (
                      <div className="text-xs text-[#4B5563]">{selectedTx.roomName}</div>
                    )}
                    {selectedTx.cinemaAddress && (
                      <div className="text-xs text-[#4B5563]">{selectedTx.cinemaAddress}</div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="inline-flex items-center gap-2 text-[#4B5563] shrink-0">
                    <Calendar className="size-4 text-[#005198]" />
                    <span>Ngày chiếu</span>
                  </span>
                  <span className="font-medium text-[#111827]">
                    {formatShowDateDDMMYYYY(selectedTx.showDate)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="inline-flex items-center gap-2 text-[#4B5563] shrink-0">
                    <Clock className="size-4 text-[#005198]" />
                    <span>Giờ bắt đầu</span>
                  </span>
                  <span className="font-mono font-medium text-[#111827]">
                    {formatStartTimeHHMM(selectedTx.startTime)}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-4">
                  <span className="inline-flex items-center gap-2 text-[#4B5563] shrink-0">
                    <Armchair className="size-4 text-[#005198]" />
                    <span>Ghế ({selectedTx.seats.length})</span>
                  </span>
                  <span className="font-mono font-medium text-[#111827] text-right">
                    {selectedTx.seats.join(', ')}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="inline-flex items-center gap-2 text-[#4B5563] shrink-0">
                    <CreditCard className="size-4 text-[#005198]" />
                    <span>Phương thức</span>
                  </span>
                  <span className="font-medium text-[#111827]">
                    {selectedTx.paymentMethod || '--'}
                  </span>
                </div>

                {selectedTx.transactionNo && (
                  <div className="flex items-center justify-between gap-4">
                    <span className="inline-flex items-center gap-2 text-[#4B5563] shrink-0">
                      <Hash className="size-4 text-[#005198]" />
                      <span>Mã giao dịch</span>
                    </span>
                    <span className="font-mono text-xs font-medium text-[#111827] truncate max-w-[220px]" title={selectedTx.transactionNo}>
                      {selectedTx.transactionNo}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-4 pt-2 border-t border-gray-200">
                  <span className="text-xs text-[#4B5563]">Thời gian thanh toán</span>
                  <span className="text-xs font-medium text-[#4B5563]">
                    {formatDateTimeFull(selectedTx.paymentDate || selectedTx.createdDate)}
                  </span>
                </div>
              </div>

              {/* Tổng tiền */}
              <div className="space-y-1.5 pt-1">
                {selectedTx.discountAmount > 0 && selectedTx.subTotal != null && (
                  <>
                    <div className="flex items-center justify-between text-xs text-[#4B5563]">
                      <span>Tạm tính</span>
                      <span>{formatVND(selectedTx.subTotal)}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-emerald-700">
                      <span>Giảm giá khuyến mãi</span>
                      <span>-{formatVND(selectedTx.discountAmount)}</span>
                    </div>
                  </>
                )}
                <div className="flex items-baseline justify-between pt-2 border-t border-gray-100">
                  <span className="font-semibold text-[#111827]">Tổng tiền thanh toán</span>
                  <span className="text-xl font-bold text-[#005198]">
                    {formatVND(selectedTx.totalPrice)}
                  </span>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F9FD] text-[#111827] text-sm font-medium transition-colors cursor-pointer"
                >
                  <Printer className="size-4 text-[#005198]" />
                  <span>In hóa đơn</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTx(null)}
                  className="px-5 py-2 rounded-lg bg-[#005198] hover:bg-[#337ABF] text-white text-sm font-medium active:scale-[0.98] transition-all cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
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
