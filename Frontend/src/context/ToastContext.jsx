import { useCallback, useMemo, useRef, useState } from 'react';
import { ToastContext } from './toastContextValue';

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ type = 'info', title = '', message = '', duration = 4000 }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const effectiveDuration = type === 'error' ? Math.max(duration, 5000) : duration;

      setToasts((prev) => [...prev.slice(-4), { id, type, title, message }]);

      if (effectiveDuration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, effectiveDuration);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismissToast]
  );

  const api = useMemo(
    () => ({
      toasts,
      dismissToast,
      showToast,
      success: (message, title = 'Thành công') =>
        showToast({ type: 'success', title, message, duration: 3500 }),
      error: (message, title = 'Thao tác thất bại') =>
        showToast({ type: 'error', title, message, duration: 5500 }),
      warning: (message, title = 'Cảnh báo') =>
        showToast({ type: 'warning', title, message, duration: 4800 }),
      info: (message, title = 'Thông báo') =>
        showToast({ type: 'info', title, message, duration: 3800 }),
    }),
    [toasts, dismissToast, showToast]
  );

  return <ToastContext.Provider value={api}>{children}</ToastContext.Provider>;
};
