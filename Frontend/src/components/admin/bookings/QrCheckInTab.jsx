import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserQRCodeReader } from '@zxing/browser';
import {
  AlertCircle,
  Calendar,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Film,
  Keyboard,
  Loader2,
  Printer,
  QrCode,
  RotateCcw,
  ScanLine,
  Ticket,
  User,
  X,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { ConfirmDialog } from '../ConfirmDialog';
import { cn } from '../../../lib/cn';
import {
  formatBookingCode,
  formatCurrencyVND,
  formatDateVN,
  formatTimeShort,
} from '../../../utils/adminFormatters';

const CAMERA_STATUS_META = {
  initializing: {
    label: 'Đang khởi tạo...',
    dotClass: 'bg-amber-400 animate-pulse',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
  },
  ready: {
    label: 'Sẵn sàng',
    dotClass: 'bg-slate-400',
    badgeClass: 'border-slate-700 bg-slate-800/80 text-slate-200',
  },
  scanning: {
    label: 'Đang quét...',
    dotClass: 'bg-emerald-400 animate-pulse',
    badgeClass: 'border-emerald-500/40 bg-emerald-600/15 text-emerald-300',
  },
  error: {
    label: 'Lỗi camera',
    dotClass: 'bg-[#DC2626]',
    badgeClass: 'border-[#DC2626]/50 bg-[#DC2626]/15 text-red-200',
  },
};

function mapCameraErrorMessage(err) {
  const errName = err?.name || '';
  if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
    return 'Quyền truy cập camera bị từ chối. Vui lòng cấp quyền camera trên trình duyệt hoặc chuyển sang nhập thủ công.';
  }
  if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
    return 'Không tìm thấy thiết bị camera nào trên máy. Vui lòng kiểm tra kết nối hoặc nhập QR Token thủ công.';
  }
  if (errName === 'NotReadableError' || errName === 'TrackStartError') {
    return 'Camera đang được ứng dụng khác sử dụng hoặc không thể đọc luồng video. Vui lòng đóng ứng dụng khác và thử lại.';
  }
  if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
    return 'Thiết bị camera đã chọn không đáp ứng yêu cầu hoặc vừa bị ngắt kết nối. Vui lòng chọn camera khác.';
  }
  return err?.message || 'Không thể khởi tạo camera. Vui lòng thử lại hoặc nhập thủ công.';
}

export const QrCheckInTab = ({
  qrInput = '',
  onQrInputChange,
  onScanQr,
  qrResult = null,
  qrScanning = false,
  qrPrinting = false,
  qrPrintStatus = null,
  onConfirmQrPrint,
  onResetQr,
}) => {
  const [inputMode, setInputMode] = useState('camera'); // 'camera' | 'manual'
  const [cameraState, setCameraState] = useState('ready'); // 'initializing' | 'ready' | 'scanning' | 'error'
  const [cameraError, setCameraError] = useState('');
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [confirmPrintOpen, setConfirmPrintOpen] = useState(false);

  const videoRef = useRef(null);
  const controlsRef = useRef(null);
  const mountedRef = useRef(true);
  const lastScannedRef = useRef({ token: '', at: 0 });
  const scanLockedRef = useRef(false);

  const stopCamera = useCallback(() => {
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // Ignore stop errors if already stopped
      }
      controlsRef.current = null;
    }
    if (videoRef.current) {
      try {
        BrowserQRCodeReader.cleanVideoSource(videoRef.current);
      } catch {
        // Ignore cleanVideoSource errors
      }
      const srcObj = videoRef.current.srcObject;
      if (srcObj && typeof srcObj.getTracks === 'function') {
        srcObj.getTracks().forEach((track) => track.stop());
      }
      videoRef.current.srcObject = null;
    }
    try {
      BrowserQRCodeReader.releaseAllStreams();
    } catch {
      // Ignore release errors
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator?.mediaDevices?.enumerateDevices) return [];
    try {
      const videoInputs = await BrowserQRCodeReader.listVideoInputDevices();
      if (!mountedRef.current) return [];
      setDevices(videoInputs);
      if (videoInputs.length > 0) {
        setSelectedDeviceId((prev) =>
          prev && videoInputs.some((d) => d.deviceId === prev)
            ? prev
            : videoInputs[0].deviceId
        );
      }
      return videoInputs;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const initDevices = async () => {
      if (!navigator?.mediaDevices?.enumerateDevices) return;
      try {
        const videoInputs = await BrowserQRCodeReader.listVideoInputDevices();
        if (!mountedRef.current) return;
        setDevices(videoInputs);
        if (videoInputs.length > 0) {
          setSelectedDeviceId((prev) =>
            prev && videoInputs.some((d) => d.deviceId === prev)
              ? prev
              : videoInputs[0].deviceId
          );
        }
      } catch {
        // Ignore initial device enumeration errors
      }
    };
    initDevices();

    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = useCallback(
    async (deviceIdOverride) => {
      stopCamera();
      setCameraError('');
      scanLockedRef.current = false;

      if (!navigator?.mediaDevices?.getUserMedia) {
        setCameraState('error');
        setCameraError(
          'Trình duyệt hoặc kết nối hiện tại không hỗ trợ truy cập Camera. Vui lòng chuyển sang chế độ nhập QR Token thủ công.'
        );
        return;
      }

      if (!videoRef.current) {
        setCameraState('error');
        setCameraError('Không tìm thấy khung video để khởi tạo camera.');
        return;
      }

      setCameraState('initializing');

      const targetDeviceId =
        typeof deviceIdOverride === 'string' ? deviceIdOverride : selectedDeviceId;

      try {
        const codeReader = new BrowserQRCodeReader(undefined, {
          delayBetweenScanAttempts: 250,
          delayBetweenScanSuccess: 2000,
        });

        const controls = await codeReader.decodeFromVideoDevice(
          targetDeviceId || undefined,
          videoRef.current,
          (result, _err, scannerControls) => {
            if (!mountedRef.current || !result || scanLockedRef.current) return;
            const raw = String(result.getText() || '').trim();
            if (!raw) return;

            const now = Date.now();
            if (
              lastScannedRef.current.token === raw &&
              now - lastScannedRef.current.at < 2500
            ) {
              return;
            }

            // Lock and stop camera immediately after a successful read to prevent duplicate scans
            scanLockedRef.current = true;
            lastScannedRef.current = { token: raw, at: now };

            try {
              scannerControls?.stop();
            } catch {
              // Ignore
            }
            stopCamera();
            if (mountedRef.current) {
              setCameraState('ready');
              onScanQr(null, raw);
            }
          }
        );

        if (!mountedRef.current) {
          controls.stop();
          return;
        }

        controlsRef.current = controls;
        await refreshDevices();
        if (mountedRef.current) {
          setCameraState('scanning');
        }
      } catch (err) {
        stopCamera();
        if (mountedRef.current) {
          setCameraState('error');
          setCameraError(mapCameraErrorMessage(err));
        }
      }
    },
    [onScanQr, refreshDevices, selectedDeviceId, stopCamera]
  );

  const handleToggleCamera = () => {
    if (cameraState === 'scanning' || cameraState === 'initializing') {
      stopCamera();
      setCameraState('ready');
      setCameraError('');
    } else {
      startCamera();
    }
  };

  const handleDeviceChange = (nextDeviceId) => {
    setSelectedDeviceId(nextDeviceId);
    if (cameraState === 'scanning') {
      startCamera(nextDeviceId);
    }
  };

  const handleSwitchMode = (mode) => {
    setInputMode(mode);
    if (mode === 'manual' && (cameraState === 'scanning' || cameraState === 'initializing')) {
      stopCamera();
      setCameraState('ready');
    }
  };

  const statusMeta = CAMERA_STATUS_META[cameraState] || CAMERA_STATUS_META.ready;
  const isCameraBusy = cameraState === 'scanning' || cameraState === 'initializing';
  const booking = qrResult?.data?.booking;
  const qrInfo = qrResult?.data?.qr;
  const movieInfo = qrResult?.data?.movie;
  const showtimeInfo = qrResult?.data?.showtime;
  const customerInfo = qrResult?.data?.customerAccount;
  const tickets = qrResult?.data?.tickets || [];
  const isRevoked = String(qrInfo?.Status || '').toUpperCase() === 'REVOKED';
  const canPrintTickets = Boolean(qrResult?.ok && booking && !isRevoked);

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: QR SCANNER & MANUAL TOKEN */}
        <section
          aria-label="Khu vực quét mã QR"
          className="lg:col-span-6 rounded-2xl border border-slate-800 bg-[#131826] p-4 sm:p-5 space-y-4 shadow-sm"
        >
          {/* Header + Camera Status */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/90">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#3B82F6]/15 border border-[#3B82F6]/40 text-[#3B82F6]">
                <QrCode className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-headline text-sm sm:text-base font-bold text-white leading-tight">
                  Quét &amp; Xác thực BookingQR
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Quét bằng camera quầy vé hoặc nhập mã QR Token thủ công
                </p>
              </div>
            </div>

            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold shrink-0',
                statusMeta.badgeClass
              )}
            >
              <span className={cn('size-2 rounded-full', statusMeta.dotClass)} />
              <span>{statusMeta.label}</span>
            </span>
          </div>

          {/* Mode Switcher */}
          <div
            role="tablist"
            aria-label="Chế độ quét mã QR"
            className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-[#0B0E17] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === 'camera'}
              onClick={() => handleSwitchMode('camera')}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all cursor-pointer admin-focus-ring',
                inputMode === 'camera'
                  ? 'bg-[#3B82F6] text-white shadow-[0_0_14px_rgba(59,130,246,0.35)]'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              )}
            >
              <Camera className="size-3.5" aria-hidden="true" />
              <span>Quét bằng Camera</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === 'manual'}
              onClick={() => handleSwitchMode('manual')}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all cursor-pointer admin-focus-ring',
                inputMode === 'manual'
                  ? 'bg-[#3B82F6] text-white shadow-[0_0_14px_rgba(59,130,246,0.35)]'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              )}
            >
              <Keyboard className="size-3.5" aria-hidden="true" />
              <span>Nhập QR Token</span>
            </button>
          </div>

          {inputMode === 'camera' ? (
            <div className="space-y-3">
              {/* Camera Controls */}
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={handleToggleCamera}
                  className={cn(
                    'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer shrink-0 admin-focus-ring',
                    isCameraBusy
                      ? 'border border-[#DC2626]/60 bg-[#DC2626]/15 text-red-200 hover:bg-[#DC2626]/25'
                      : 'bg-[#3B82F6] text-white shadow-[0_0_14px_rgba(59,130,246,0.35)] hover:bg-blue-500'
                  )}
                >
                  {isCameraBusy ? (
                    <>
                      <CameraOff className="size-3.5" aria-hidden="true" />
                      <span>Tắt Camera</span>
                    </>
                  ) : (
                    <>
                      <Camera className="size-3.5" aria-hidden="true" />
                      <span>Bật Camera</span>
                    </>
                  )}
                </button>

                <select
                  aria-label="Chọn thiết bị camera"
                  value={selectedDeviceId}
                  onChange={(e) => handleDeviceChange(e.target.value)}
                  disabled={devices.length === 0 || cameraState === 'initializing'}
                  className="flex-1 min-w-0 rounded-xl border border-slate-800 bg-[#0B0E17] px-3 py-2 text-xs text-slate-100 focus:border-[#3B82F6] focus:outline-none focus:ring-1 focus:ring-[#3B82F6]/40 disabled:opacity-50"
                >
                  {devices.length === 0 ? (
                    <option value="">Không có thiết bị camera</option>
                  ) : (
                    devices.map((dev, idx) => (
                      <option key={dev.deviceId || idx} value={dev.deviceId}>
                        {dev.label || `Camera ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Camera Viewfinder */}
              <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#0B0E17] aspect-[4/3] flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={cn(
                    'h-full w-full object-cover',
                    cameraState === 'scanning' ? 'block' : 'hidden'
                  )}
                />

                {/* Visual Scanner Frame Overlay */}
                {cameraState === 'scanning' && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
                    <div className="relative size-48 sm:size-56">
                      <span className="absolute left-0 top-0 size-7 rounded-tl-xl border-l-4 border-t-4 border-[#3B82F6]" />
                      <span className="absolute right-0 top-0 size-7 rounded-tr-xl border-r-4 border-t-4 border-[#3B82F6]" />
                      <span className="absolute bottom-0 left-0 size-7 rounded-bl-xl border-b-4 border-l-4 border-[#3B82F6]" />
                      <span className="absolute bottom-0 right-0 size-7 rounded-br-xl border-b-4 border-r-4 border-[#3B82F6]" />
                      <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-gradient-to-r from-transparent via-[#3B82F6] to-transparent shadow-[0_0_12px_rgba(59,130,246,0.9)] animate-pulse" />
                    </div>
                    <span className="absolute bottom-3 rounded-full bg-black/70 px-3 py-1 text-[11px] font-medium text-slate-200 border border-white/10">
                      {qrScanning ? 'Đang kiểm tra mã QR...' : 'Đưa mã QR của khách vào giữa khung'}
                    </span>
                  </div>
                )}

                {/* Initializing State */}
                {cameraState === 'initializing' && (
                  <div className="px-6 text-center space-y-2.5">
                    <Loader2 className="size-8 animate-spin text-[#3B82F6] mx-auto" aria-hidden="true" />
                    <p className="text-xs font-semibold text-slate-200">
                      Đang khởi tạo camera...
                    </p>
                  </div>
                )}

                {/* Ready State */}
                {cameraState === 'ready' && (
                  <div className="px-6 text-center space-y-2.5">
                    <div className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl border border-slate-800 bg-[#131826] text-slate-300">
                      <ScanLine className="size-6 text-[#3B82F6]" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-slate-200">
                        Camera đang ở chế độ chờ
                      </p>
                      <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                        Nhấn <strong className="text-slate-200">Bật Camera</strong> ở trên để quét mã QR từ điện thoại hoặc email của khách hàng.
                      </p>
                    </div>
                  </div>
                )}

                {/* Error State */}
                {cameraState === 'error' && (
                  <div className="px-6 text-center space-y-3">
                    <div className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl border border-[#DC2626]/45 bg-[#DC2626]/15 text-red-300">
                      <AlertCircle className="size-6" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-red-200">Không thể dùng Camera</p>
                      <p className="text-[11px] text-slate-300 max-w-sm mx-auto leading-relaxed">
                        {cameraError}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSwitchMode('manual')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B82F6] px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-500 transition-colors cursor-pointer"
                    >
                      <Keyboard className="size-3.5" aria-hidden="true" />
                      <span>Chuyển sang nhập thủ công</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Manual Token Input Mode */
            <form onSubmit={(e) => onScanQr(e)} className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="qr-manual-token"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Mã QR Token
                </label>
                <div className="relative">
                  <QrCode
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="qr-manual-token"
                    type="text"
                    value={qrInput}
                    onChange={(e) => onQrInputChange(e.target.value)}
                    placeholder="Nhập mã QR Token (VD: BOOKING-QR-ACTIVE-1001)"
                    className="w-full rounded-xl border border-slate-800 bg-[#0B0E17] pl-9 pr-9 py-2.5 text-xs font-mono text-slate-100 placeholder:font-sans placeholder:text-slate-400 focus:border-[#3B82F6] focus:outline-none focus:ring-1 focus:ring-[#3B82F6]/40 transition-colors"
                  />
                  {qrInput && (
                    <button
                      type="button"
                      onClick={() => onQrInputChange('')}
                      aria-label="Xóa mã QR đã nhập"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  Dùng khi camera không khả dụng hoặc nhân viên nhập trực tiếp mã từ thiết bị đầu đọc cầm tay.
                </p>
              </div>

              <button
                type="submit"
                disabled={qrScanning}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-5 py-2.5 text-xs font-bold text-white shadow-[0_0_16px_rgba(59,130,246,0.35)] hover:bg-blue-500 transition-colors disabled:opacity-50 cursor-pointer admin-focus-ring"
              >
                {qrScanning ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    <span>Đang kiểm tra QR...</span>
                  </>
                ) : (
                  <>
                    <ScanLine className="size-4" aria-hidden="true" />
                    <span>Kiểm tra QR</span>
                  </>
                )}
              </button>
            </form>
          )}
        </section>

        {/* RIGHT COLUMN: VALIDATION RESULT & PRINT ACTIONS */}
        <section
          aria-label="Kết quả xác thực và thao tác in vé"
          className="lg:col-span-6 rounded-2xl border border-slate-800 bg-[#131826] p-4 sm:p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/90">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400">
                <Ticket className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-headline text-sm sm:text-base font-bold text-white leading-tight">
                  Kết quả xác thực &amp; In vé
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Kiểm tra thông tin đơn đặt vé trước khi xuất vé vật lý
                </p>
              </div>
            </div>

            {qrResult && onResetQr && (
              <button
                type="button"
                onClick={onResetQr}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0E17] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-slate-500 hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="size-3" aria-hidden="true" />
                <span>Quét mới</span>
              </button>
            )}
          </div>

          {!qrResult ? (
            /* Empty State */
            <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0B0E17] px-5 py-10 text-center space-y-4">
              <div className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl border border-slate-800 bg-[#131826] text-slate-300">
                <QrCode className="size-7 text-[#3B82F6]" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-white">Chưa có dữ liệu xác thực</p>
                <p className="text-xs text-slate-300 max-w-sm mx-auto">
                  Quét mã BookingQR ở khung bên trái hoặc chuyển sang nhập QR Token thủ công để kiểm tra vé.
                </p>
              </div>
              <div className="mx-auto max-w-sm rounded-xl border border-slate-800 bg-[#131826] p-3 text-left text-[11px] text-slate-300 space-y-1.5">
                <p>
                  <strong className="text-[#3B82F6]">1.</strong> Quét QR khách hàng xuất trình tại quầy
                </p>
                <p>
                  <strong className="text-[#3B82F6]">2.</strong> Đối chiếu phim, suất chiếu và danh sách ghế
                </p>
                <p>
                  <strong className="text-[#3B82F6]">3.</strong> Xác nhận in vé vật lý (hệ thống tự thu hồi QR để tránh in trùng)
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Validation Status Alert */}
              <div
                role="alert"
                className={cn(
                  'rounded-2xl border p-3.5 text-xs flex items-start gap-2.5',
                  !qrResult.ok
                    ? 'border-[#DC2626]/55 bg-[#DC2626]/15 text-red-100'
                    : isRevoked
                    ? 'border-amber-500/45 bg-amber-500/10 text-amber-100'
                    : 'border-emerald-500/45 bg-emerald-600/15 text-emerald-100'
                )}
              >
                {!qrResult.ok ? (
                  <AlertCircle className="size-5 shrink-0 text-red-400 mt-0.5" aria-hidden="true" />
                ) : (
                  <CheckCircle2
                    className={cn(
                      'size-5 shrink-0 mt-0.5',
                      isRevoked ? 'text-amber-400' : 'text-emerald-400'
                    )}
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <p className="font-bold text-sm">
                    {!qrResult.ok
                      ? 'Từ chối in vé'
                      : isRevoked
                      ? 'Vé đã được in & QR đã thu hồi'
                      : 'QR Hợp lệ · Đủ điều kiện in vé'}
                  </p>
                  <p className="mt-0.5 text-xs opacity-95">{qrResult.message}</p>
                </div>
              </div>

              {/* Booking & Ticket Details */}
              {booking && (
                <div className="rounded-2xl border border-slate-800 bg-[#0B0E17] p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800/90">
                    <div>
                      <span className="text-slate-400">Mã đơn đặt vé: </span>
                      <strong className="font-mono text-sm text-white">
                        {formatBookingCode(booking.BookingID)}
                      </strong>
                    </div>
                    <StatusBadge status={qrInfo?.Status || 'Active'} size="xs" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="flex items-start gap-2">
                      <Film className="size-3.5 text-[#3B82F6] mt-0.5 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-400">Phim</p>
                        <p className="font-semibold text-white truncate">
                          {movieInfo?.Title || '—'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <User className="size-3.5 text-[#3B82F6] mt-0.5 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-400">Khách hàng</p>
                        <p className="font-semibold text-white truncate">
                          {customerInfo?.FullName || 'Khách hàng'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <Calendar className="size-3.5 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-[11px] text-slate-400">Suất chiếu</p>
                        <p className="font-semibold text-slate-200 inline-flex items-center gap-1.5">
                          <span>{showtimeInfo?.Date ? formatDateVN(showtimeInfo.Date) : '—'}</span>
                          {showtimeInfo?.Start_hour && (
                            <>
                              <span className="text-slate-500">·</span>
                              <span className="inline-flex items-center gap-1 text-amber-400">
                                <Clock className="size-3" aria-hidden="true" />
                                {formatTimeShort(showtimeInfo.Start_hour)}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <Ticket className="size-3.5 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-[11px] text-slate-400">Tổng tiền đơn</p>
                        <p className="font-headline text-sm font-extrabold text-amber-400">
                          {formatCurrencyVND(booking.TotalAmount)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Tickets List */}
                  {tickets.length > 0 && (
                    <div className="pt-2.5 border-t border-slate-800/90 space-y-2">
                      <p className="text-[11px] font-semibold text-slate-300">
                        Danh sách vé ({tickets.length} ghế):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {tickets.map((t, idx) => (
                          <span
                            key={t.TicketID ?? idx}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#131826] px-2.5 py-1 text-xs font-bold text-white"
                          >
                            <span>{t.seatLabel || '—'}</span>
                            {t.Status && (
                              <span className="text-[10px] font-medium text-slate-300">
                                ({t.Status})
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Print Result Status */}
              {qrPrintStatus && (
                <div
                  role="status"
                  className={cn(
                    'rounded-xl border p-3 text-xs flex items-start gap-2',
                    qrPrintStatus.ok
                      ? 'border-emerald-500/45 bg-emerald-600/15 text-emerald-100'
                      : 'border-[#DC2626]/55 bg-[#DC2626]/15 text-red-100'
                  )}
                >
                  {qrPrintStatus.ok ? (
                    <CheckCircle2 className="size-4 shrink-0 text-emerald-400 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="size-4 shrink-0 text-red-400 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{qrPrintStatus.message}</span>
                </div>
              )}

              {/* Action Buttons */}
              {canPrintTickets && (
                <button
                  type="button"
                  disabled={qrPrinting}
                  onClick={() => setConfirmPrintOpen(true)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs sm:text-sm font-bold text-white shadow-[0_0_18px_rgba(5,150,105,0.3)] hover:bg-emerald-500 transition-colors disabled:opacity-50 cursor-pointer admin-focus-ring"
                >
                  {qrPrinting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      <span>Đang in vé &amp; thu hồi QR...</span>
                    </>
                  ) : (
                    <>
                      <Printer className="size-4" aria-hidden="true" />
                      <span>In vé vật lý &amp; Thu hồi QR Token</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Confirmation Step Before Printing & Revoking QR Token */}
      <ConfirmDialog
        isOpen={confirmPrintOpen}
        onClose={() => setConfirmPrintOpen(false)}
        onConfirm={() => {
          setConfirmPrintOpen(false);
          onConfirmQrPrint?.();
        }}
        title="Xác nhận in vé vật lý & thu hồi QR"
        message={
          booking
            ? `Xác nhận in ${tickets.length} vé vật lý cho đơn ${formatBookingCode(
                booking.BookingID
              )}? Sau khi xác nhận, mã QR Token sẽ bị thu hồi vĩnh viễn để tránh in trùng.`
            : 'Xác nhận in vé vật lý và thu hồi mã QR Token?'
        }
        confirmLabel="Xác nhận In & Thu hồi"
        cancelLabel="Hủy bỏ"
        variant="warning"
      />
    </>
  );
};
