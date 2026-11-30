import { useMemo } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { QrCode, Sun, Ban, Clock, CheckCheck, ShieldAlert } from 'lucide-react';
import { cn } from '../../lib/cn';
import { serializeInvoiceQrPayload } from '../../utils/qrPayload';

/**
 * Card "Mã QR vé" — không bao giờ tự tạo token; chỉ render JSON nhúng từ qrPayload/qrToken nhận từ API.
 * Hỗ trợ 4 trạng thái: Active (QR thật), Used/Revoked (QR mờ phủ nhãn ĐÃ SỬ DỤNG),
 * Cancelled (ẩn QR, "Vé đã hủy"), Expired (ẩn QR, "Vé đã hết hạn").
 */
export const InvoiceQrCard = ({
  invoice,
  visualState,
  canvasWrapperRef,
  className = '',
}) => {
  const qrValue = useMemo(
    () => (visualState.key === 'active' ? serializeInvoiceQrPayload(invoice) : ''),
    [visualState.key, invoice]
  );
  const isActive = visualState.key === 'active' && Boolean(qrValue);
  const qrErrorLevel = qrValue.length > 260 ? 'L' : 'M';
  const isUsedOrRevoked = visualState.key === 'used' || visualState.key === 'revoked';
  const isCancelled = visualState.key === 'cancelled';
  const isExpired = visualState.key === 'expired';

  return (
    <section
      className={cn(
        'bg-white rounded-xl border border-[#E5E7EB] shadow-sm overflow-hidden invoice-print-card',
        className
      )}
    >
      {/* Card Header */}
      <div className="px-5 sm:px-6 py-4 border-b border-[#E5E7EB] bg-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="size-8 rounded-lg bg-[#EEF5FC] text-[#005198] flex items-center justify-center shrink-0">
            <QrCode className="size-4.5" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-[#111827]">Mã QR vé</h2>
        </div>

        {isActive && (
          <span className="no-print inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
            <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Sẵn sàng quét</span>
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="p-6 sm:p-8 bg-white flex flex-col items-center justify-center text-center">
        {isActive ? (
          <div className="flex flex-col items-center gap-4">
            <p className="text-sm font-medium text-[#374151]">
              Vui lòng trình mã QR tại rạp khi xem phim
            </p>

            {/* Khung mã QR nền trắng, quiet zone >= 4 module */}
            <div
              ref={canvasWrapperRef}
              className="p-3 bg-white rounded-2xl border-2 border-[#E5E7EB] shadow-xs inline-flex items-center justify-center"
            >
              <QRCodeCanvas
                value={qrValue}
                size={240}
                level={qrErrorLevel}
                marginSize={4}
                bgColor="#FFFFFF"
                fgColor="#000000"
                title={`Mã QR hóa đơn ${invoice.invoiceCode}`}
              />
            </div>

            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium no-print">
              <Sun className="size-4 shrink-0 text-amber-600" />
              <span>Hãy tăng độ sáng màn hình khi quét</span>
            </div>

            <p className="text-xs text-[#6B7280]">
              Mã hóa đơn: <span className="font-mono font-semibold text-[#111827]">{invoice.invoiceCode}</span>
            </p>
          </div>
        ) : isUsedOrRevoked ? (
          <div className="flex flex-col items-center gap-4 py-2">
            <p className="text-sm font-medium text-gray-600">
              Vé này đã được sử dụng tại rạp
            </p>

            {/* QR mờ giả lập phủ nhãn ĐÃ SỬ DỤNG (không lộ qrToken thật) */}
            <div className="relative p-3 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-300 inline-flex items-center justify-center overflow-hidden select-none">
              <div className="opacity-20 blur-[4px] pointer-events-none" aria-hidden="true">
                <QRCodeSVG
                  value={`USED-${invoice?.invoiceCode || 'TICKET'}`}
                  size={220}
                  level="M"
                  marginSize={4}
                  bgColor="#FFFFFF"
                  fgColor="#111827"
                />
              </div>

              <div className="absolute inset-0 flex items-center justify-center bg-white/35">
                <div className="-rotate-12 border-2 border-gray-700 bg-white/95 text-gray-800 px-5 py-2 rounded-xl shadow-md flex items-center gap-2">
                  <CheckCheck className="size-5 text-gray-700 shrink-0" />
                  <span className="text-base sm:text-lg font-extrabold tracking-wider">
                    {visualState.overlayText || 'ĐÃ SỬ DỤNG'}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-xs text-gray-500 max-w-md">
              Mã QR đã bị thu hồi sau khi check-in và không thể tải về hoặc in lại.
            </p>
          </div>
        ) : isCancelled ? (
          <div className="py-6 px-4 flex flex-col items-center gap-3 max-w-md">
            <div className="size-16 rounded-full bg-red-50 border border-red-200 text-red-600 flex items-center justify-center">
              <Ban className="size-8" />
            </div>
            <h3 className="text-lg font-bold text-red-700">Vé đã hủy</h3>
            <p className="text-sm text-gray-600">
              Đơn đặt vé và hóa đơn này đã bị hủy. Mã QR đã bị vô hiệu hóa và không còn giá trị sử dụng tại rạp.
            </p>
          </div>
        ) : isExpired ? (
          <div className="py-6 px-4 flex flex-col items-center gap-3 max-w-md">
            <div className="size-16 rounded-full bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
              <Clock className="size-8" />
            </div>
            <h3 className="text-lg font-bold text-amber-700">Vé đã hết hạn</h3>
            <p className="text-sm text-gray-600">
              Suất chiếu đã kết thúc. Mã QR không còn hiệu lực để check-in tại rạp.
            </p>
          </div>
        ) : (
          <div className="py-6 px-4 flex flex-col items-center gap-3 max-w-md">
            <div className="size-16 rounded-full bg-gray-100 border border-gray-200 text-gray-500 flex items-center justify-center">
              <ShieldAlert className="size-8" />
            </div>
            <h3 className="text-base font-bold text-gray-800">Không có mã QR khả dụng</h3>
            <p className="text-sm text-gray-500">
              Vui lòng liên hệ nhân viên quầy rạp kèm mã hóa đơn{' '}
              <span className="font-mono font-semibold text-gray-800">{invoice?.invoiceCode}</span> để được hỗ trợ.
            </p>
          </div>
        )}
      </div>
    </section>
  );
};

export default InvoiceQrCard;
