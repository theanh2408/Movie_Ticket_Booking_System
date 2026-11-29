import { Link } from 'react-router-dom';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useAdminMock } from '../../context/adminMockContextValue';
import { useToast } from '../../context/toastContextValue';
import { ROLE_LABELS } from '../../data/adminNavConfig';
import { StatusBadge } from './StatusBadge';

export const AdminHeader = ({ title, subtitle = '', onOpenMobileMenu }) => {
  const { currentUser, role } = useAdminAuth();
  const { resetMockData } = useAdminMock();
  const { info } = useToast();

  const handleResetDemo = () => {
    resetMockData();
    info('Đã khôi phục toàn bộ dữ liệu mô phỏng (Mock State) về trạng thái gốc.', 'Dữ liệu Demo');
  };

  return (
    <header className="admin-no-print sticky top-0 z-40 border-b border-white/10 admin-glass">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Mở menu quản trị"
            className="inline-flex md:hidden items-center justify-center rounded-xl border border-white/10 bg-surface-container p-2 text-on-surface hover:bg-surface-high cursor-pointer admin-focus-ring"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              menu
            </span>
          </button>

          <div className="min-w-0">
            <h1 className="font-headline text-base sm:text-lg font-bold text-white truncate">
              {title}
            </h1>
            {subtitle && (
              <p className="hidden sm:block text-xs text-slate-400 truncate">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleResetDemo}
            title="Khôi phục dữ liệu giả lập ban đầu"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-container px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:border-white/25 transition-colors cursor-pointer admin-focus-ring"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              restart_alt
            </span>
            <span className="hidden lg:inline">Reset Mock Data</span>
          </button>

          <Link
            to="/admin/profile"
            className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-surface-low px-2.5 py-1.5 hover:border-white/25 transition-colors admin-focus-ring"
          >
            <div className="flex size-8 items-center justify-center rounded-xl bg-primary/20 font-headline text-xs font-bold text-primary-light">
              {currentUser?.FullName?.charAt(0)?.toUpperCase() || 'A'}
            </div>
            <div className="hidden sm:block text-left leading-tight">
              <p className="text-xs font-semibold text-white max-w-[140px] truncate">
                {currentUser?.FullName}
              </p>
              <p className="text-[10px] text-slate-400">
                {ROLE_LABELS[role] || role}
              </p>
            </div>
            <div className="hidden md:block">
              <StatusBadge status={role} size="xs" />
            </div>
          </Link>
        </div>
      </div>
    </header>
  );
};
