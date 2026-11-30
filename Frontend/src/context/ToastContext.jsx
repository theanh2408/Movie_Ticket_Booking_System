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

      let added = false;
      setToasts((prev) => {
        const isDuplicate = prev.some(
          (t) => t.type === type && t.title === title && t.message === message
        );
        if (isDuplicate) return prev;
        added = true;
        return [...prev.slice(-4), { id, type, title, message }];
      });

      if (added && effectiveDuration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, effectiveDuration);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismissToast]
  );

  const success = useCallback(
    (message, title = 'Thành công') =>
      showToast({ type: 'success', title, message, duration: 3500 }),
    [showToast]
  );

  const error = useCallback(
    (message, title = 'Thao tác thất bại') =>
      showToast({ type: 'error', title, message, duration: 5500 }),
    [showToast]
  );

  const warning = useCallback(
    (message, title = 'Cảnh báo') =>
      showToast({ type: 'warning', title, message, duration: 4800 }),
    [showToast]
  );

  const info = useCallback(
    (message, title = 'Thông báo') =>
      showToast({ type: 'info', title, message, duration: 3800 }),
    [showToast]
  );

  const api = useMemo(
    () => ({
      toasts,
      dismissToast,
      showToast,
      success,
      error,
      warning,
      info,
    }),
    [toasts, dismissToast, showToast, success, error, warning, info]
  );

  return <ToastContext.Provider value={api}>{children}</ToastContext.Provider>;
};
