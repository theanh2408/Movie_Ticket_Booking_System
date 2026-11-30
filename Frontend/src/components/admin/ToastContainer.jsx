import { useToast } from '../../context/toastContextValue';
import { cn } from '../../lib/cn';

const VARIANT_MAP = {
  success: {
    icon: 'check_circle',
    box: 'border-emerald-500/40 bg-[#11241c]/95 text-emerald-100',
    iconColor: 'text-emerald-400',
  },
  error: {
    icon: 'error',
    box: 'border-red-500/50 bg-[#2a1215]/95 text-red-100',
    iconColor: 'text-red-400',
  },
  warning: {
    icon: 'warning',
    box: 'border-amber-500/45 bg-[#292012]/95 text-amber-100',
    iconColor: 'text-amber-400',
  },
  info: {
    icon: 'info',
    box: 'border-sky-500/40 bg-[#12202d]/95 text-sky-100',
    iconColor: 'text-sky-400',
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
        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-2xl backdrop-blur-md animate-fade-in-down',
              style.box
            )}
          >
            <span
              className={cn('material-symbols-outlined text-[20px] shrink-0 mt-0.5', style.iconColor)}
              aria-hidden="true"
            >
              {style.icon}
            </span>
            <div className="min-w-0 flex-1 space-y-0.5">
              {toast.title && (
                <p className="font-headline text-xs font-bold tracking-wide uppercase">
                  {toast.title}
                </p>
              )}
              <p className="text-xs leading-relaxed opacity-95 break-words">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Đóng thông báo"
              className="rounded-lg p-1 text-white/70 hover:bg-white/10 hover:text-white transition-colors cursor-pointer shrink-0 admin-focus-ring"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
};
