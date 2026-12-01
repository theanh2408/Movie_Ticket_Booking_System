import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Tự động đưa trang về đầu (top: 0, left: 0) mỗi khi điều hướng sang route mới (pathname thay đổi).
 * Không reset scroll khi chỉ thay đổi state nội bộ trên cùng một route (tìm kiếm, lọc, sắp xếp, đổi tab).
 * Sử dụng useLayoutEffect để cuộn trước khi trình duyệt paint, tránh nhấp nháy giao diện.
 */
export const ScrollToTop = () => {
  const { pathname, hash } = useLocation();

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;

    if (hash) {
      const targetId = decodeURIComponent(hash.slice(1));
      const targetEl = targetId ? document.getElementById(targetId) : null;
      if (targetEl && typeof targetEl.scrollIntoView === 'function') {
        targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
        return;
      }
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, hash]);

  return null;
};

export default ScrollToTop;
