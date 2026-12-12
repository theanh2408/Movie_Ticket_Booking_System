import { AlertTriangle, CheckCircle2, Info, OctagonAlert, X } from 'lucide-react';
import { useToast } from '../../context/toastContextValue';
import { cn } from '../../lib/cn';

const VARIANT_MAP = {
  success: {
    Icon: CheckCircle2,
    box: 'border-emerald-200 bg-white text-gray-800',
    iconColor: 'text-emerald-600',
  },
  error: {
    Icon: OctagonAlert,
    box: 'border-rose-200 bg-white text-gray-800',
    iconColor: 'text-rose-600',
  },
  warning: {
    Icon: AlertTriangle,
    box: 'border-amber-200 bg-white text-gray-800',
    iconColor: 'text-amber-600',
  },
  info: {
    Icon: Info,
    box: 'border-sky-200 bg-white text-gray-800',
    iconColor: 'text-[#005198]',
  },
};

export const ToastContainer = () => {
  const { toasts, dismissToast } = useToast();

  if (!toasts.length) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="admin-no-print fixed top-[72px] left-4 right-4 sm:left-auto sm:right-4 z-[90] flex sm:w-full sm:max-w-sm flex-col gap-2.5 pointer-events-none"
    >
      {toasts.map((toast) => {
        const style = VARIANT_MAP[toast.type] || VARIANT_MAP.info;
        const Icon = style.Icon;
        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-lg animate-fade-in-down',
              style.box
            )}
          >
            <Icon
              size={18}
              strokeWidth={1.5}
              className={cn('shrink-0 mt-0.5', style.iconColor)}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 space-y-0.5">
              {toast.title && (
                <p className="text-xs font-semibold text-gray-900">
                  {toast.title}
                </p>
              )}
              <p className="text-xs leading-relaxed text-gray-600 break-words">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Đóng thông báo"
              className="inline-flex size-6 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors duration-150 cursor-pointer shrink-0 admin-focus-ring"
            >
              <X size={14} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
