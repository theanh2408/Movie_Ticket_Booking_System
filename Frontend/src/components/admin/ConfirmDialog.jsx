import { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, OctagonAlert } from 'lucide-react';
import { cn } from '../../lib/cn';
import { adminInputClasses } from '../../utils/adminUiHelpers';

const ConfirmDialogContent = ({
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy bỏ',
  variant = 'warning',
  requireReason = false,
  reasonLabel = 'Lý do thực hiện',
  reasonMinLength = 10,
  reasonPlaceholder = 'Nhập lý do chi tiết...',
  requireAck = false,
  ackLabel = 'Tôi xác nhận đã kiểm tra và chịu trách nhiệm với thao tác này.',
}) => {
  const [reason, setReason] = useState('');
  const [ackChecked, setAckChecked] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isDanger = variant === 'danger';
  const handleConfirmClick = () => {
    if (requireReason && reason.trim().length < reasonMinLength) {
      setErrorMsg(`Vui lòng nhập lý do tối thiểu ${reasonMinLength} ký tự.`);
      return;
    }
    if (requireAck && !ackChecked) {
      setErrorMsg('Vui lòng tích chọn cam kết xác nhận trước khi tiếp tục.');
      return;
    }
    setErrorMsg('');
    onConfirm(reason.trim());
  };

  return (
    <div
      className="admin-no-print fixed inset-0 z-[80] flex items-center justify-center bg-gray-900/40 backdrop-blur-[2px] p-4 animate-fade-in"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-gray-100 bg-white text-gray-900 p-6 shadow-xl animate-modal-scale space-y-4">
        <div className="flex items-start gap-3.5">
          <div
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl border',
              isDanger
                ? 'bg-rose-50 border-rose-200/70 text-rose-600'
                : 'bg-amber-50 border-amber-200/70 text-amber-600'
            )}
          >
            {isDanger ? (
              <OctagonAlert size={20} strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <AlertTriangle size={20} strokeWidth={1.5} aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="confirm-dialog-title" className="text-base font-semibold text-gray-900">
              {title}
            </h3>
            <p id="confirm-dialog-desc" className="mt-1.5 text-xs leading-relaxed text-gray-600">
              {message}
            </p>
          </div>
        </div>

        {requireReason && (
          <div className="space-y-1.5">
            <label
              htmlFor="confirm-reason-input"
              className="block text-xs font-medium text-gray-700"
            >
              {reasonLabel} <span className="text-red-500">*</span>
            </label>
            <textarea
              id="confirm-reason-input"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              className={adminInputClasses(Boolean(errorMsg && reason.trim().length < reasonMinLength))}
            />
          </div>
        )}

        {requireAck && (
          <label className="flex items-start gap-2.5 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={ackChecked}
              onChange={(e) => setAckChecked(e.target.checked)}
              className="mt-0.5 size-4 accent-[#005198] rounded cursor-pointer"
            />
            <span>{ackLabel}</span>
          </label>
        )}

        {errorMsg && (
          <p className="text-xs text-red-600 flex items-center gap-1.5" role="alert">
            <AlertCircle size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>{errorMsg}</span>
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors duration-150 cursor-pointer admin-focus-ring"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirmClick}
            className={cn(
              'rounded-xl px-4 py-2 text-xs font-medium text-white transition-colors duration-150 cursor-pointer admin-focus-ring',
              isDanger
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-amber-600 hover:bg-amber-700'
            )}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export const ConfirmDialog = (props) => {
  if (!props.isOpen) return null;
  return <ConfirmDialogContent key={`${props.title}-${props.message}`} {...props} />;
};
