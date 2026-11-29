import { useEffect, useState } from 'react';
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
      className="admin-no-print fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 animate-fade-in"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-surface-low p-6 shadow-2xl animate-modal-scale space-y-4">
        <div className="flex items-start gap-3.5">
          <div
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-2xl border',
              isDanger
                ? 'bg-red-500/15 border-red-500/35 text-red-400'
                : 'bg-amber-500/15 border-amber-500/35 text-amber-400'
            )}
          >
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
              {isDanger ? 'dangerous' : 'warning'}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="confirm-dialog-title" className="font-headline text-base font-bold text-white">
              {title}
            </h3>
            <p id="confirm-dialog-desc" className="mt-1.5 text-xs leading-relaxed text-slate-300">
              {message}
            </p>
          </div>
        </div>

        {requireReason && (
          <div className="space-y-1.5">
            <label
              htmlFor="confirm-reason-input"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              {reasonLabel} <span className="text-primary">*</span>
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
          <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-surface-container p-3 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={ackChecked}
              onChange={(e) => setAckChecked(e.target.checked)}
              className="mt-0.5 size-4 accent-primary rounded cursor-pointer"
            />
            <span>{ackLabel}</span>
          </label>
        )}

        {errorMsg && (
          <p className="text-xs text-red-400 flex items-center gap-1.5" role="alert">
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              error
            </span>
            <span>{errorMsg}</span>
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-high transition-colors cursor-pointer admin-focus-ring"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirmClick}
            className={cn(
              'rounded-xl px-4 py-2 text-xs font-bold text-white transition-all cursor-pointer admin-focus-ring',
              isDanger
                ? 'bg-primary hover:bg-primary-hover shadow-glow-primary'
                : 'bg-amber-600 hover:bg-amber-500'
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
