import { useEffect } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';

export const InvoiceCancelDialog = ({
  open,
  invoice,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open || !invoice) return null;

  const seatLabels = Array.isArray(invoice.seats)
    ? invoice.seats.map((s) => s.seatLabel).filter(Boolean).join(', ')
    : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-invoice-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
      className="fixed inset-0 z-50 bg-gray-900/55 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in no-print"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden animate-modal-scale"
      >
        {/* Dialog Header */}
        <div className="px-6 py-4 bg-red-50 border-b border-red-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-red-700">
            <AlertTriangle className="size-5 shrink-0" />
            <h3 id="cancel-invoice-title" className="font-bold text-base">
              Xác nhận hủy vé
            </h3>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="size-8 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-white/80 disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Dialog Body */}
        <div className="p-6 space-y-4 text-sm text-gray-700">
          <p>
            Bạn có chắc chắn muốn hủy hóa đơn{' '}
            <span className="font-mono font-bold text-gray-900">{invoice.invoiceCode}</span>?
          </p>

          <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5 space-y-1.5 text-xs">
            {invoice.movie?.title && (
              <div className="flex justify-between gap-3">
                <span className="text-gray-500">Phim:</span>
                <span className="font-semibold text-gray-900 text-right">
                  {invoice.movie.title}
                </span>
              </div>
            )}
            {seatLabels && (
              <div className="flex justify-between gap-3">
                <span className="text-gray-500">Ghế:</span>
                <span className="font-mono font-semibold text-gray-900 text-right">
                  {seatLabels}
                </span>
              </div>
            )}
          </div>

          <p className="text-xs text-gray-500 leading-relaxed">
            Sau khi hủy, mã QR sẽ bị vô hiệu hóa ngay lập tức và các ghế đã đặt sẽ được mở lại cho khách khác. Hành động này không thể hoàn tác.
          </p>

          {errorMessage && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {errorMessage}
            </div>
          )}
        </div>

        {/* Dialog Footer */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-50 text-gray-700 text-sm font-medium transition-colors cursor-pointer"
          >
            Giữ lại vé
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onConfirm}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
          >
            {isSubmitting && <Loader2 className="size-4 animate-spin" />}
            <span>{isSubmitting ? 'Đang hủy vé...' : 'Xác nhận hủy vé'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default InvoiceCancelDialog;
