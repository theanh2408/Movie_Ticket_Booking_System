import { Link } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { ROLE_LABELS } from '../../data/adminNavConfig';

export const AdminHeader = ({ title, subtitle = '', onOpenMobileMenu }) => {
  const { currentUser, role } = useAdminAuth();

  return (
    <header className="admin-no-print sticky top-0 z-40 border-b border-gray-200/70 bg-white">
      <div className="flex h-16 w-full max-w-[1480px] mx-auto items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Mở menu quản trị"
            className="inline-flex lg:hidden size-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-colors duration-150 cursor-pointer admin-focus-ring shrink-0"
          >
            <Menu size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>

          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-semibold text-gray-900 leading-6 truncate">
              {title}
            </h1>
            {subtitle && (
              <p className="hidden sm:block text-xs text-gray-500 leading-4 truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/admin/profile"
            className="flex h-10 items-center gap-2.5 rounded-xl border border-gray-100 bg-gray-50/70 px-2.5 hover:bg-gray-100/80 hover:border-gray-200 transition-colors duration-150 admin-focus-ring"
          >
            <div className="flex size-7 items-center justify-center rounded-lg bg-[#005198]/10 text-xs font-semibold text-[#005198]">
              {currentUser?.FullName?.charAt(0)?.toUpperCase() || 'A'}
            </div>
            <div className="hidden sm:block text-left leading-4">
              <p className="text-xs font-medium text-gray-900 max-w-[140px] truncate">
                {currentUser?.FullName || 'Tài khoản'}
              </p>
              <p className="text-[11px] text-gray-500">
                {ROLE_LABELS[role] || role}
              </p>
            </div>
          </Link>
        </div>
      </div>
    </header>
  );
};
