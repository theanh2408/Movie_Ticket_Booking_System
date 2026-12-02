import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  ReceiptText,
  Info,
  Film,
  Calendar,
  Clock,
  DoorOpen,
  MapPin,
  Armchair,
  CreditCard,
  Download,
  Printer,
  XCircle,
  AlertCircle,
  RefreshCw,
  Copy,
  Check,
  CheckCircle2,
  Tag,
  Timer,
} from 'lucide-react';
import { MainLayout } from '../../layouts/MainLayout';
import bookingApi from '../../api/bookingApi';
import authApi from '../../api/authApi';
import {
  USER_KEY,
  LEGACY_USER_KEY,
  SESSION_EXPIRED_MESSAGE,
  getAuthToken,
  decodeJwtPayload,
  isTokenValid,
  clearAuthStorage,
  saveAuthRedirectState,
} from '../../utils/auth';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import { InvoiceStatusBadge } from '../../components/invoice/InvoiceStatusBadge';
import { resolveInvoiceVisualState } from '../../utils/invoiceStatus';
import { InvoiceQrCard } from '../../components/invoice/InvoiceQrCard';
import { InvoiceCancelDialog } from '../../components/invoice/InvoiceCancelDialog';
import { InvoicePrintPreview } from '../../components/admin/InvoicePrintPreview';
import { buildCustomerInvoicePrintBundle } from '../../utils/invoicePrintBundle';
import '../../styles/invoicePrint.css';

const POLLING_INTERVAL_MS = 7000;

/**
 * Định dạng tiền Việt Nam: 70.000 ₫
 */
function formatVND(amount) {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '0 ₫';
  return `${Math.round(num).toLocaleString('vi-VN')} ₫`;
}

/**
 * Định dạng ngày chiếu yyyy-MM-dd sang dd/MM/yyyy (parse trực tiếp, tránh lệch múi giờ)
 */
function formatShowDate(raw) {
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
}

/**
 * Định dạng giờ chiếu sang HH:mm
 */
function formatHourHHMM(raw) {
  if (!raw) return '--:--';
  const str = String(raw).trim();
  const match = str.match(/^(\d{1,2}):(\d{2})/);
  if (match) {
    return `${match[1].padStart(2, '0')}:${match[2]}`;
  }
  return str;
}

/**
 * Định dạng thời gian thanh toán theo múi giờ Việt Nam (UTC+7): HH:mm dd/MM/yyyy
 */
function formatVietnamDateTime(raw) {
  if (!raw) return '--';
  const str = String(raw).trim();
  // Nếu server trả ISO không có offset, hiểu là UTC (nhất quán với DateTime.UtcNow ở Backend)
  const hasOffset = /[zZ]|[+-]\d{2}:?\d{2}$/.test(str);
  const normalized =
    /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(str) && !hasOffset
      ? `${str.replace(' ', 'T')}Z`
      : str;

  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return str;

  try {
    const parts = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);

    const get = (type) => parts.find((p) => p.type === type)?.value || '00';
    return `${get('hour')}:${get('minute')} ${get('day')}/${get('month')}/${get('year')}`;
  } catch {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = date.getFullYear();
    const hh = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${hh}:${min} ${dd}/${mm}/${yyyy}`;
  }
}

/**
 * Định dạng số giây đếm ngược thành mm:ss
 */
function formatCountdownMMSS(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/**
 * Tính số giây còn lại đến mốc cancelDeadline
 */
function computeRemainingSeconds(deadlineRaw, nowMs) {
  if (!deadlineRaw) return 0;
  const str = String(deadlineRaw).trim();
  const hasOffset = /[zZ]|[+-]\d{2}:?\d{2}$/.test(str);
  const normalized =
    /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(str) && !hasOffset
      ? `${str.replace(' ', 'T')}Z`
      : str;

  const deadlineMs = Date.parse(normalized);
  if (Number.isNaN(deadlineMs)) return 0;
  return Math.max(0, Math.floor((deadlineMs - nowMs) / 1000));
}

/**
 * Lấy customerId từ localStorage hoặc payload JWT (đồng bộ).
 */
function readCachedCustomerId() {
  try {
    const stored =
      localStorage.getItem(USER_KEY) || localStorage.getItem(LEGACY_USER_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      const id = Number(parsed?.customerId);
      if (Number.isInteger(id) && id > 0) return id;
    }
  } catch {
    // ignore
  }

  const token = getAuthToken();
  const payload = decodeJwtPayload(token);
  const claimId = Number(payload?.customerId);
  if (Number.isInteger(claimId) && claimId > 0) return claimId;

  return null;
}

/**
 * Skeleton loading mô phỏng bố cục trang Chi tiết hóa đơn
 */
const InvoiceDetailSkeleton = () => (
  <div className="space-y-6 animate-pulse">
    <div className="h-16 rounded-xl bg-[#005198]/20" />
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-6 space-y-4">
        <div className="h-6 w-44 bg-gray-200 rounded" />
        <div className="h-11 w-full bg-[#EEF5FC] rounded-xl" />
        <div className="space-y-3 pt-2">
          <div className="h-4 bg-gray-100 rounded w-full" />
          <div className="h-4 bg-gray-100 rounded w-5/6" />
          <div className="h-4 bg-gray-100 rounded w-4/6" />
          <div className="h-4 bg-gray-100 rounded w-full" />
        </div>
      </div>
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-6 space-y-4">
        <div className="h-6 w-36 bg-gray-200 rounded" />
        <div className="w-32 h-48 bg-gray-200 rounded-xl mx-auto" />
        <div className="h-5 w-48 bg-gray-200 rounded mx-auto" />
        <div className="space-y-2.5 pt-2">
          <div className="h-9 bg-gray-100 rounded-xl" />
          <div className="h-9 bg-gray-100 rounded-xl" />
          <div className="h-9 bg-gray-100 rounded-xl" />
        </div>
      </div>
    </div>
    <div className="bg-white rounded-xl border border-[#E5E7EB] p-6 space-y-3">
      <div className="h-6 w-48 bg-gray-200 rounded" />
      <div className="h-10 bg-[#EEF5FC] rounded-lg" />
      <div className="h-12 bg-gray-50 rounded-lg" />
    </div>
    <div className="bg-white rounded-xl border border-[#E5E7EB] p-8 flex flex-col items-center gap-4">
      <div className="h-5 w-60 bg-gray-200 rounded" />
      <div className="size-60 bg-gray-200 rounded-2xl" />
    </div>
  </div>
);

export const InvoiceDetail = () => {
  const { invoiceId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const parsedInvoiceId = useMemo(() => {
    const n = Number(invoiceId);
    return Number.isInteger(n) && n > 0 ? n : null;
  }, [invoiceId]);

  const [customerId, setCustomerId] = useState(() => readCachedCustomerId());
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(null); // { type: 'not_found' | 'network', message: string }
  const [failedPosterUrl, setFailedPosterUrl] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Cancel modal & countdown clock state
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState(() =>
    location.state?.fromCheckout
      ? 'Đặt vé và thanh toán thành công! Mã QR vé của bạn đã sẵn sàng sử dụng tại rạp.'
      : ''
  );

  const canvasWrapperRef = useRef(null);
  const isFetchingRef = useRef(false);

  const visualState = useMemo(
    () => resolveInvoiceVisualState(invoice),
    [invoice]
  );

  const printBundle = useMemo(
    () => buildCustomerInvoicePrintBundle(invoice),
    [invoice]
  );

  const redirectToLogin = useCallback(() => {
    const returnUrl = `${location.pathname}${location.search || ''}`;
    clearAuthStorage();
    saveAuthRedirectState({
      returnUrl,
      message: SESSION_EXPIRED_MESSAGE,
    });
    navigate('/login', {
      state: { returnUrl, message: SESSION_EXPIRED_MESSAGE },
      replace: true,
    });
  }, [location.pathname, location.search, navigate]);

  /**
   * Giải quyết customerId hiện tại (cache -> JWT -> /auth/me)
   */
  const resolveCustomerIdAsync = useCallback(async () => {
    const cached = customerId || readCachedCustomerId();
    if (cached) return cached;

    try {
      const meRes = await authApi.getMe();
      const fetchedId = Number(meRes?.data?.customerId);
      if (Number.isInteger(fetchedId) && fetchedId > 0) {
        setCustomerId(fetchedId);
        return fetchedId;
      }
    } catch {
      // Interceptor sẽ xử lý nếu 401
    }
    return null;
  }, [customerId]);

  /**
   * Tải dữ liệu chi tiết hóa đơn (hỗ trợ chế độ silent cho visibilitychange & polling)
   */
  const fetchInvoiceDetail = useCallback(
    async ({ silent = false } = {}) => {
      await Promise.resolve();

      if (!isTokenValid()) {
        redirectToLogin();
        return;
      }

      if (!parsedInvoiceId) {
        setInvoice(null);
        setErrorState({
          type: 'not_found',
          message: 'Không tìm thấy hóa đơn.',
        });
        setLoading(false);
        return;
      }

      if (isFetchingRef.current && silent) return;
      isFetchingRef.current = true;

      if (!silent) {
        setLoading(true);
        setErrorState(null);
      }

      try {
        const resolvedCustomerId = await resolveCustomerIdAsync();
        if (!resolvedCustomerId) {
          if (!isTokenValid()) {
            redirectToLogin();
            return;
          }
          if (!silent) {
            setErrorState({
              type: 'not_found',
              message: 'Không tìm thấy thông tin khách hàng hợp lệ.',
            });
          }
          return;
        }

        const res = await bookingApi.getInvoiceDetail(
          resolvedCustomerId,
          parsedInvoiceId
        );
        const data = res?.data ?? null;

        if (!data) {
          if (!silent) {
            setInvoice(null);
            setErrorState({
              type: 'not_found',
              message: 'Không tìm thấy hóa đơn.',
            });
          }
          return;
        }

        setInvoice(data);
        setNowMs(Date.now());
        setErrorState(null);
      } catch (err) {
        // Nếu 401, interceptor toàn cục đã kích hoạt điều hướng /login
        if (err?.status === 401) {
          return;
        }

        if (!silent) {
          if (err?.status === 404) {
            setInvoice(null);
            setErrorState({
              type: 'not_found',
              message: err?.message || 'Không tìm thấy hóa đơn.',
            });
          } else {
            setErrorState({
              type: 'network',
              message:
                err?.message ||
                'Không thể kết nối máy chủ để tải chi tiết hóa đơn. Vui lòng thử lại.',
            });
          }
        }
      } finally {
        isFetchingRef.current = false;
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [parsedInvoiceId, redirectToLogin, resolveCustomerIdAsync]
  );

  // 1. Tải dữ liệu khi vào trang hoặc đổi invoiceId
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (!cancelled) {
        await fetchInvoiceDetail({ silent: false });
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [fetchInvoiceDetail]);

  // 2. Làm mới khi người dùng quay lại tab (visibilitychange)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchInvoiceDetail({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchInvoiceDetail]);

  // 3. Polling nhẹ mỗi 7 giây khi QR đang Active và tab đang hiển thị; dừng ngay khi không còn Active
  useEffect(() => {
    if (!visualState.shouldPoll || !parsedInvoiceId) return undefined;

    const timerId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchInvoiceDetail({ silent: true });
      }
    }, POLLING_INTERVAL_MS);

    return () => {
      window.clearInterval(timerId);
    };
  }, [visualState.shouldPoll, parsedInvoiceId, fetchInvoiceDetail]);

  // 4. Đếm ngược từng giây tới cancelDeadline; hết giờ tự ẩn nút Hủy vé
  const remainingCancelSeconds =
    invoice?.canCancel && invoice?.cancelDeadline
      ? computeRemainingSeconds(invoice.cancelDeadline, nowMs)
      : 0;

  useEffect(() => {
    if (!invoice?.canCancel || !invoice?.cancelDeadline) {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      const nextNow = Date.now();
      setNowMs(nextNow);
      if (computeRemainingSeconds(invoice.cancelDeadline, nextNow) <= 0) {
        window.clearInterval(intervalId);
      }
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [invoice?.canCancel, invoice?.cancelDeadline]);

  const showCancelButton = Boolean(
    invoice?.canCancel && remainingCancelSeconds > 0
  );

  // Xử lý sao chép mã hóa đơn
  const handleCopyInvoiceCode = () => {
    if (!invoice?.invoiceCode || !navigator.clipboard) return;
    navigator.clipboard.writeText(invoice.invoiceCode).then(() => {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    }).catch(() => {});
  };

  // Xử lý tải ảnh PNG mã QR từ canvas
  const handleDownloadQr = () => {
    if (!visualState.canDownloadQr || !canvasWrapperRef.current) return;
    const canvas = canvasWrapperRef.current.querySelector('canvas');
    if (!canvas) return;

    try {
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `ve-${invoice?.invoiceCode || 'QR'}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Không thể xuất ảnh QR:', err);
    }
  };

  // Xử lý mở bản xem trước & in hóa đơn (dùng chung mẫu hóa đơn Admin)
  const handlePrint = () => {
    if (!visualState.canPrint || !printBundle) return;
    setPrintPreviewOpen(true);
  };

  // Xử lý xác nhận hủy vé (gọi lại API hủy hiện có)
  const handleConfirmCancel = async () => {
    if (!invoice || isCancelling) return;

    const activeCustomerId = customerId || readCachedCustomerId();
    if (!activeCustomerId) {
      redirectToLogin();
      return;
    }

    setIsCancelling(true);
    setCancelError('');

    try {
      await bookingApi.cancelBooking(activeCustomerId, invoice.bookingId);
      setShowCancelDialog(false);
      setStatusNotice('Đã hủy vé thành công. Ghế đã được hoàn trả và mã QR đã bị vô hiệu hóa.');
      await fetchInvoiceDetail({ silent: true });
    } catch (err) {
      if (err?.status === 401) return;
      setCancelError(
        err?.message || 'Không thể hủy vé vào lúc này. Vui lòng thử lại.'
      );
    } finally {
      setIsCancelling(false);
    }
  };

  const rawPosterUrl = invoice?.movie?.posterUrl || '';
  const resolvedPoster = rawPosterUrl ? resolveMediaUrl(rawPosterUrl) : '';
  const posterSrc =
    resolvedPoster && failedPosterUrl !== resolvedPoster ? resolvedPoster : '';

  const seats = Array.isArray(invoice?.seats) ? invoice.seats : [];
  const hasDiscount = Number(invoice?.discountAmount || 0) > 0;
  const promoCodes =
    Array.isArray(invoice?.promotions) && invoice.promotions.length > 0
      ? invoice.promotions.map((p) => p?.code).filter(Boolean)
      : invoice?.promotion?.code
      ? [invoice.promotion.code]
      : [];
  const promoCode = promoCodes.join(', ');

  return (
    <MainLayout
      className="bg-[#F8F8F8] text-[#111827] invoice-print-page"
      mainClassName="bg-[#F8F8F8]"
      footerClassName="mt-0"
    >
      <div
        style={{ colorScheme: 'light' }}
        className="w-full min-h-[calc(100vh-5rem)] bg-[#F8F8F8] text-[#111827] px-4 sm:px-6 lg:px-8 py-6 sm:py-8 invoice-print-page"
      >
        <div className="max-w-5xl mx-auto space-y-6 invoice-print-container">
          {loading ? (
            <InvoiceDetailSkeleton />
          ) : errorState ? (
            /* Trạng thái lỗi 404 hoặc lỗi mạng */
            <div className="bg-white rounded-xl border border-[#E5E7EB] shadow-sm overflow-hidden">
              <div className="bg-[#005198] px-6 py-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-white">
                  <ReceiptText className="size-6 shrink-0" />
                  <h1 className="text-lg sm:text-xl font-bold">Chi tiết hóa đơn</h1>
                </div>
                <Link
                  to="/transactions"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-medium transition-colors"
                >
                  <ArrowLeft className="size-4" />
                  <span>Vé của tôi</span>
                </Link>
              </div>

              <div className="p-10 sm:p-14 flex flex-col items-center justify-center text-center gap-4">
                <div
                  className={`size-16 rounded-full flex items-center justify-center ${
                    errorState.type === 'not_found'
                      ? 'bg-[#EEF5FC] text-[#005198] border border-[#005198]/15'
                      : 'bg-amber-50 text-amber-600 border border-amber-200'
                  }`}
                >
                  <AlertCircle className="size-8" />
                </div>

                <div className="space-y-1.5 max-w-md">
                  <h2 className="text-lg font-bold text-[#111827]">
                    {errorState.type === 'not_found'
                      ? 'Không tìm thấy hóa đơn'
                      : 'Không thể tải dữ liệu hóa đơn'}
                  </h2>
                  <p className="text-sm text-[#4B5563]">{errorState.message}</p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  {errorState.type === 'network' && (
                    <button
                      type="button"
                      onClick={() => fetchInvoiceDetail({ silent: false })}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#005198] hover:bg-[#337ABF] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                    >
                      <RefreshCw className="size-4" />
                      <span>Thử lại</span>
                    </button>
                  )}
                  <Link
                    to="/transactions"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F9FD] text-[#111827] text-sm font-semibold transition-colors"
                  >
                    <ArrowLeft className="size-4 text-[#005198]" />
                    <span>Về danh sách vé</span>
                  </Link>
                </div>
              </div>
            </div>
          ) : invoice ? (
            <>
              {/* Header Banner Light Mode đồng bộ hệ thống */}
              <div className="bg-[#005198] rounded-xl px-5 sm:px-6 py-4 shadow-sm flex items-center justify-between gap-4 invoice-print-card">
                <div className="flex items-center gap-3 text-white min-w-0">
                  <div className="size-10 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                    <ReceiptText className="size-5.5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-lg sm:text-xl font-bold tracking-tight truncate">
                      Chi tiết hóa đơn
                    </h1>
                  </div>
                </div>

                <Link
                  to="/transactions"
                  className="no-print inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-semibold transition-colors shrink-0"
                >
                  <ArrowLeft className="size-4" />
                  <span>Lịch sử giao dịch</span>
                </Link>
              </div>

              {/* Thông báo trạng thái (sau khi thanh toán thành công hoặc vừa hủy vé) */}
              {statusNotice && (
                <div className="no-print rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="size-5 text-emerald-600 shrink-0" />
                    <span className="font-medium">{statusNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStatusNotice('')}
                    className="text-emerald-700 hover:text-emerald-900 text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Đóng
                  </button>
                </div>
              )}

              {/* Nội dung chính: Mobile đưa QR lên đầu (order-1), Desktop giữ bố cục 2 card -> Bảng ghế -> QR */}
              <div className="flex flex-col gap-6 invoice-print-stack">
                {/* 1. Hàng 2 card song song: Thông tin hóa đơn | Thông tin phim */}
                <div className="order-2 lg:order-1 grid grid-cols-1 lg:grid-cols-2 gap-6 invoice-print-top-grid">
                  {/* Card Trái: Thông tin hóa đơn */}
                  <section className="bg-white rounded-xl border border-[#E5E7EB] shadow-sm overflow-hidden flex flex-col invoice-print-card">
                    <div className="px-5 sm:px-6 py-4 border-b border-[#E5E7EB] flex items-center gap-2.5 bg-white">
                      <div className="size-8 rounded-lg bg-[#EEF5FC] text-[#005198] flex items-center justify-center shrink-0">
                        <Info className="size-4.5" />
                      </div>
                      <h2 className="text-base sm:text-lg font-bold text-[#111827]">
                        Thông tin hóa đơn
                      </h2>
                    </div>

                    <div className="p-5 sm:p-6 space-y-4 flex-1 text-sm bg-white">
                      {/* Thanh mã hóa đơn nổi bật (Light Mode) */}
                      <div className="rounded-xl bg-[#EEF5FC] border border-[#005198]/20 text-[#005198] px-4 py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[#4B5563] font-medium text-xs sm:text-sm shrink-0">
                            Mã hóa đơn:
                          </span>
                          <span className="font-mono font-bold text-sm sm:text-base tracking-wide text-[#005198] truncate">
                            {invoice.invoiceCode}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyInvoiceCode}
                          title="Sao chép mã hóa đơn"
                          className="no-print p-1.5 rounded-lg bg-white hover:bg-[#DCEBFA] text-[#005198] border border-[#005198]/15 transition-colors cursor-pointer shrink-0"
                        >
                          {copiedCode ? (
                            <Check className="size-4 text-emerald-700" />
                          ) : (
                            <Copy className="size-4" />
                          )}
                        </button>
                      </div>

                      {/* Các dòng chi tiết hóa đơn */}
                      <div className="divide-y divide-gray-100">
                        <div className="py-3 flex items-center justify-between gap-4">
                          <span className="text-[#4B5563] font-medium">Trạng thái:</span>
                          <InvoiceStatusBadge invoice={invoice} />
                        </div>

                        <div className="py-3 flex items-center justify-between gap-4">
                          <span className="text-[#4B5563] font-medium">
                            Phương thức thanh toán:
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#111827] text-right">
                            <CreditCard className="size-4 text-[#005198] shrink-0" />
                            <span>{invoice.paymentMethod || '--'}</span>
                          </span>
                        </div>

                        <div className="py-3 flex items-center justify-between gap-4">
                          <span className="text-[#4B5563] font-medium">Ngày thanh toán:</span>
                          <span className="font-semibold text-[#111827] text-right">
                            {formatVietnamDateTime(
                              invoice.paymentDate || invoice.createDate
                            )}
                          </span>
                        </div>

                        {hasDiscount && (
                          <>
                            <div className="py-3 flex items-center justify-between gap-4">
                              <span className="text-[#4B5563] font-medium">Tạm tính:</span>
                              <span className="font-semibold text-[#374151] text-right">
                                {formatVND(invoice.subTotal)}
                              </span>
                            </div>

                            <div className="py-3 flex items-center justify-between gap-4">
                              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                                <Tag className="size-4 shrink-0" />
                                <span>
                                  Giảm giá{promoCode ? ` (mã ${promoCode})` : ''}:
                                </span>
                              </span>
                              <span className="font-bold text-emerald-700 text-right">
                                -{formatVND(invoice.discountAmount)}
                              </span>
                            </div>
                          </>
                        )}

                        <div className="py-3.5 flex items-baseline justify-between gap-4">
                          <span className="text-[#111827] font-bold">Tổng tiền:</span>
                          <span className="text-lg sm:text-xl font-extrabold text-[#005198] text-right">
                            {formatVND(invoice.totalPrice)}
                          </span>
                        </div>
                      </div>

                      
                    </div>
                  </section>

                  {/* Card Phải: Thông tin phim */}
                  <section className="bg-white rounded-xl border border-[#E5E7EB] shadow-sm overflow-hidden flex flex-col invoice-print-card">
                    <div className="px-5 sm:px-6 py-4 border-b border-[#E5E7EB] flex items-center gap-2.5 bg-white">
                      <div className="size-8 rounded-lg bg-[#EEF5FC] text-[#005198] flex items-center justify-center shrink-0">
                        <Film className="size-4.5" />
                      </div>
                      <h2 className="text-base sm:text-lg font-bold text-[#111827]">
                        Thông tin phim
                      </h2>
                    </div>

                    <div className="p-5 sm:p-6 flex-1 flex flex-col gap-5 bg-white">
                      {/* Poster + Tên phim + Độ tuổi + Thời lượng */}
                      <div className="flex flex-col items-center text-center gap-3">
                        <div className="w-32 sm:w-36 aspect-[2/3] rounded-xl overflow-hidden bg-[#F8F8F8] border border-[#E5E7EB] shadow-sm shrink-0 flex items-center justify-center">
                          {posterSrc ? (
                            <img
                              src={posterSrc}
                              alt={invoice.movie?.title || 'Poster phim'}
                              onError={() => setFailedPosterUrl(posterSrc)}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center gap-2 p-3 text-gray-400">
                              <Film className="size-9" />
                              <span className="text-[11px] font-medium text-[#6B7280]">
                                Không có poster
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <h3 className="text-lg sm:text-xl font-bold text-[#111827] leading-snug">
                            {invoice.movie?.title || 'Chưa cập nhật tên phim'}
                          </h3>
                          <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                            {invoice.movie?.ageRating && (
                              <span className="px-2.5 py-0.5 rounded-md bg-[#EEF5FC] text-[#005198] border border-[#005198]/20 font-bold">
                                {invoice.movie.ageRating}
                              </span>
                            )}
                            {invoice.movie?.duration ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#F3F4F6] text-[#374151] font-medium">
                                <Clock className="size-3.5 text-[#6B7280]" />
                                <span>{invoice.movie.duration} phút</span>
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      {/* Thông tin suất chiếu & rạp */}
                      <div className="space-y-2.5 text-sm">
                        <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-xl bg-[#F8F8F8] border border-[#E5E7EB]">
                          <span className="inline-flex items-center gap-2 text-[#4B5563] font-medium shrink-0">
                            <Calendar className="size-4 text-[#005198]" />
                            <span>Ngày chiếu:</span>
                          </span>
                          <span className="font-semibold text-[#111827] text-right">
                            {formatShowDate(invoice.showtime?.date)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-xl bg-[#F8F8F8] border border-[#E5E7EB]">
                          <span className="inline-flex items-center gap-2 text-[#4B5563] font-medium shrink-0">
                            <Clock className="size-4 text-[#005198]" />
                            <span>Giờ chiếu:</span>
                          </span>
                          <span className="font-mono font-semibold text-[#111827] text-right">
                            {formatHourHHMM(invoice.showtime?.startHour)}
                            {invoice.showtime?.endTime
                              ? ` - ${formatHourHHMM(invoice.showtime.endTime)}`
                              : ''}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-xl bg-[#F8F8F8] border border-[#E5E7EB]">
                          <span className="inline-flex items-center gap-2 text-[#4B5563] font-medium shrink-0">
                            <DoorOpen className="size-4 text-[#005198]" />
                            <span>Phòng chiếu:</span>
                          </span>
                          <span className="font-semibold text-[#111827] text-right">
                            {invoice.showtime?.roomName || '--'}
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-4 px-3.5 py-2.5 rounded-xl bg-[#F8F8F8] border border-[#E5E7EB]">
                          <span className="inline-flex items-center gap-2 text-[#4B5563] font-medium shrink-0 pt-0.5">
                            <MapPin className="size-4 text-[#005198]" />
                            <span>Rạp chiếu:</span>
                          </span>
                          <div className="text-right min-w-0">
                            <div className="font-semibold text-[#111827]">
                              {invoice.showtime?.cinemaName || '--'}
                            </div>
                            {invoice.showtime?.cinemaAddress && (
                              <div className="text-xs text-[#6B7280] mt-0.5 leading-relaxed">
                                {invoice.showtime.cinemaAddress}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </section>
                </div>

                {/* 2. Card Chi tiết ghế đã đặt */}
                <section className="order-3 lg:order-2 bg-white rounded-xl border border-[#E5E7EB] shadow-sm overflow-hidden invoice-print-card invoice-print-seats">
                  <div className="px-5 sm:px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3 bg-white">
                    <div className="flex items-center gap-2.5">
                      <div className="size-8 rounded-lg bg-[#EEF5FC] text-[#005198] flex items-center justify-center shrink-0">
                        <Armchair className="size-4.5" />
                      </div>
                      <h2 className="text-base sm:text-lg font-bold text-[#111827]">
                        Chi tiết ghế đã đặt
                      </h2>
                    </div>
                    <span className="text-xs font-semibold text-[#005198] bg-[#EEF5FC] px-3 py-1 rounded-full">
                      {seats.length} ghế
                    </span>
                  </div>

                  {/* Bảng ghế (Desktop & In) */}
                  <div className="hidden sm:block overflow-x-auto invoice-print-seats-table bg-white">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#EEF5FC] border-b border-[#E5E7EB] text-xs font-bold text-[#005198] uppercase tracking-wider">
                          <th scope="col" className="py-3.5 px-6 w-20">
                            STT
                          </th>
                          <th scope="col" className="py-3.5 px-6">
                            Tên ghế
                          </th>
                          <th scope="col" className="py-3.5 px-6">
                            Vị trí
                          </th>
                          <th scope="col" className="py-3.5 px-6 text-right">
                            Giá vé
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-sm bg-white">
                        {seats.length === 0 ? (
                          <tr>
                            <td
                              colSpan={4}
                              className="py-8 px-6 text-center text-[#6B7280]"
                            >
                              Không có thông tin ghế.
                            </td>
                          </tr>
                        ) : (
                          seats.map((seat, idx) => (
                            <tr
                              key={seat.ticketId || `${seat.seatLabel}-${idx}`}
                              className="hover:bg-[#F5F9FD] transition-colors"
                            >
                              <td className="py-3.5 px-6 font-medium text-[#4B5563]">
                                {idx + 1}
                              </td>
                              <td className="py-3.5 px-6">
                                <span className="inline-flex items-center justify-center min-w-[40px] px-2.5 py-1 rounded-lg bg-[#005198] text-white font-mono text-xs font-bold shadow-2xs">
                                  {seat.seatLabel || '--'}
                                </span>
                              </td>
                              <td className="py-3.5 px-6 text-[#374151] font-medium">
                                Hàng {seat.row || '-'} - Cột {seat.column || '-'}
                              </td>
                              <td className="py-3.5 px-6 text-right font-bold text-[#111827] whitespace-nowrap">
                                {formatVND(seat.price)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      <tfoot className="bg-[#F8F8F8] border-t border-[#E5E7EB]">
                        {hasDiscount && (
                          <>
                            <tr>
                              <td
                                colSpan={3}
                                className="pt-3 pb-1 px-6 text-right text-xs font-medium text-[#4B5563]"
                              >
                                Tạm tính ({seats.length} ghế):
                              </td>
                              <td className="pt-3 pb-1 px-6 text-right text-sm font-semibold text-[#374151] whitespace-nowrap">
                                {formatVND(invoice.subTotal)}
                              </td>
                            </tr>
                            <tr>
                              <td
                                colSpan={3}
                                className="py-1 px-6 text-right text-xs font-medium text-emerald-700"
                              >
                                Giảm giá{promoCode ? ` (mã ${promoCode})` : ''}:
                              </td>
                              <td className="py-1 px-6 text-right text-sm font-semibold text-emerald-700 whitespace-nowrap">
                                -{formatVND(invoice.discountAmount)}
                              </td>
                            </tr>
                          </>
                        )}
                        <tr>
                          <td
                            colSpan={3}
                            className="py-4 px-6 text-right text-sm font-bold text-[#111827]"
                          >
                            Tổng tiền thanh toán:
                          </td>
                          <td className="py-4 px-6 text-right text-base sm:text-lg font-extrabold text-[#005198] whitespace-nowrap">
                            {formatVND(invoice.totalPrice)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Danh sách ghế dạng thẻ (Mobile < sm) */}
                  <div className="sm:hidden p-4 space-y-3 bg-white invoice-print-seats-mobile">
                    {seats.length === 0 ? (
                      <p className="text-center text-sm text-[#6B7280] py-4">
                        Không có thông tin ghế.
                      </p>
                    ) : (
                      seats.map((seat, idx) => (
                        <div
                          key={seat.ticketId || `${seat.seatLabel}-${idx}`}
                          className="rounded-xl border border-[#E5E7EB] bg-[#F8F8F8] p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-xs font-semibold text-[#6B7280] w-5">
                              #{idx + 1}
                            </span>
                            <span className="inline-flex items-center justify-center min-w-[38px] px-2.5 py-1 rounded-lg bg-[#005198] text-white font-mono text-xs font-bold shrink-0">
                              {seat.seatLabel || '--'}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[#374151] truncate">
                                Hàng {seat.row || '-'} - Cột {seat.column || '-'}
                              </div>
                            </div>
                          </div>
                          <span className="font-bold text-sm text-[#111827] whitespace-nowrap">
                            {formatVND(seat.price)}
                          </span>
                        </div>
                      ))
                    )}

                    {/* Tổng tiền trên mobile */}
                    <div className="pt-3 mt-2 border-t border-[#E5E7EB] space-y-1.5 text-sm">
                      {hasDiscount && (
                        <>
                          <div className="flex justify-between text-xs text-[#4B5563]">
                            <span>Tạm tính:</span>
                            <span className="font-medium">{formatVND(invoice.subTotal)}</span>
                          </div>
                          <div className="flex justify-between text-xs text-emerald-700">
                            <span>Giảm giá{promoCode ? ` (mã ${promoCode})` : ''}:</span>
                            <span className="font-semibold">
                              -{formatVND(invoice.discountAmount)}
                            </span>
                          </div>
                        </>
                      )}
                      <div className="flex items-baseline justify-between pt-1">
                        <span className="font-bold text-[#111827]">Tổng tiền thanh toán:</span>
                        <span className="text-base font-extrabold text-[#005198]">
                          {formatVND(invoice.totalPrice)}
                        </span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* 3. Card Mã QR vé (Mobile lên đầu: order-1, Desktop ở cuối: lg:order-3) */}
                <InvoiceQrCard
                  invoice={invoice}
                  visualState={visualState}
                  canvasWrapperRef={canvasWrapperRef}
                  className="order-1 lg:order-3 invoice-print-qr"
                />

                {/* 4. Khu vực nút hành động */}
                {(showCancelButton || visualState.canDownloadQr || visualState.canPrint) && (
                  <section className="order-4 no-print bg-white rounded-xl border border-[#E5E7EB] shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                    {/* Nút Hủy vé + đếm ngược (chỉ hiển thị khi canCancel = true và còn thời gian) */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      {showCancelButton && (
                        <>
                          <button
                            type="button"
                            disabled={isCancelling}
                            onClick={() => {
                              setCancelError('');
                              setShowCancelDialog(true);
                            }}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="size-4" />
                            <span>Hủy vé</span>
                          </button>

                          <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                            <Timer className="size-3.5 text-amber-600 shrink-0" />
                            <span>
                              Còn{' '}
                              <span className="font-mono font-bold">
                                {formatCountdownMMSS(remainingCancelSeconds)}
                              </span>{' '}
                              để hủy vé
                            </span>
                          </span>
                        </>
                      )}
                    </div>

                    {/* Nút Tải ảnh QR & In (chỉ hiển thị khi QR/vé còn hiệu lực) */}
                    <div className="flex flex-wrap items-center justify-end gap-3">
                      {visualState.canDownloadQr && (
                        <button
                          type="button"
                          onClick={handleDownloadQr}
                          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#005198] hover:bg-[#337ABF] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                        >
                          <Download className="size-4" />
                          <span>Tải ảnh QR</span>
                        </button>
                      )}

                      {visualState.canPrint && (
                        <button
                          type="button"
                          onClick={handlePrint}
                          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F9FD] text-[#111827] text-sm font-semibold transition-colors cursor-pointer"
                        >
                          <Printer className="size-4 text-[#005198]" />
                          <span>In hóa đơn</span>
                        </button>
                      )}
                    </div>
                  </section>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {/* Hộp thoại xác nhận hủy vé */}
      <InvoiceCancelDialog
        open={showCancelDialog}
        invoice={invoice}
        isSubmitting={isCancelling}
        errorMessage={cancelError}
        onClose={() => {
          if (!isCancelling) {
            setShowCancelDialog(false);
            setCancelError('');
          }
        }}
        onConfirm={handleConfirmCancel}
      />
      {/* Mẫu xem trước & in hóa đơn dùng chung với Admin */}
      <InvoicePrintPreview
        isOpen={printPreviewOpen}
        onClose={() => setPrintPreviewOpen(false)}
        bundle={printBundle}
        subtitle="Bản in hóa đơn điện tử — VIBE CINEMA"
      />
    </MainLayout>
  );
};

export default InvoiceDetail;
