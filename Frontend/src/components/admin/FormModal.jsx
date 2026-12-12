import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';

const SIZE_MAP = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
};

export const FormModal = ({
  isOpen,
  onClose,
  title,
  subtitle = '',
  size = 'lg',
  zIndexClass = 'z-[70]',
  children,
  footer = null,
}) => {
  const panelRef = useRef(null);
  const bodyRef = useRef(null);
  const previousFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;
    previousFocusRef.current = document.activeElement;
    const focusTimer = setTimeout(() => {
      const container = bodyRef.current || panelRef.current;
      if (container) {
        const firstFocusable = container.querySelector(
          'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])'
        );
        if (firstFocusable) {
          firstFocusable.focus();
        } else if (panelRef.current) {
          panelRef.current.focus();
        }
      }
    }, 30);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className={cn(
        'admin-no-print fixed inset-0 flex items-end sm:items-center justify-center bg-gray-900/40 backdrop-blur-[2px] p-0 sm:p-4 animate-fade-in',
        zIndexClass
      )}
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={cn(
          'flex max-h-[92vh] w-full flex-col rounded-t-2xl sm:rounded-2xl border border-gray-100 bg-white text-gray-900 shadow-xl outline-none animate-modal-scale',
          SIZE_MAP[size] || SIZE_MAP.lg
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="admin-modal-title" className="text-base sm:text-lg font-semibold text-gray-900">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-gray-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors duration-150 cursor-pointer shrink-0 admin-focus-ring"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div ref={bodyRef} className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-gray-100 bg-gray-50/70 px-5 py-3.5 sm:px-6 rounded-b-2xl">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
