import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { CineLogo } from '../CineLogo';
import { ADMIN_NAV_ITEMS, ROLE_LABELS } from '../../data/adminNavConfig';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { cn } from '../../lib/cn';

export const AdminSidebar = ({
  mobileOpen = false,
  onCloseMobile,
  collapsed = false,
  onToggleCollapse,
}) => {
  const { currentUser, role, logout } = useAdminAuth();

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onCloseMobile?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const visibleItems = ADMIN_NAV_ITEMS.filter(
    (item) => !item.allowedRoles || item.allowedRoles.includes(role)
  );

  const navContent = (isMobileDrawer = false) => (
    <div className="flex h-full flex-col justify-between bg-surface-lowest border-r border-white/10">
      <div className="space-y-4 p-3.5">
        {/* Brand + Collapse */}
        <div className="flex items-center justify-between gap-2 px-1 py-1">
          {!collapsed || isMobileDrawer ? (
            <CineLogo size="sm" />
          ) : (
            <div className="mx-auto flex size-9 items-center justify-center rounded-xl bg-primary/20 text-primary font-headline font-black text-sm">
              VC
            </div>
          )}

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Đóng menu"
              className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer admin-focus-ring"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                close
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              className="hidden lg:inline-flex rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer admin-focus-ring"
              title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {collapsed ? 'chevron_right' : 'chevron_left'}
              </span>
            </button>
          )}
        </div>

        {/* Role & Scope Pill */}
        {(!collapsed || isMobileDrawer) && currentUser && (
          <div className="rounded-2xl border border-white/10 bg-surface-low p-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                {ROLE_LABELS[role] || role}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                Trực tuyến
              </span>
            </div>
            <p className="text-xs font-medium text-white truncate">
              {currentUser.assignedCinemaName ||
                (role === 'ADMIN' ? 'Toàn hệ thống (Tất cả rạp)' : 'Chưa được gán rạp')}
            </p>
          </div>
        )}

        {/* Nav Items */}
        <nav aria-label="Menu quản trị" className="space-y-1">
          {visibleItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={isMobileDrawer ? onCloseMobile : undefined}
              title={collapsed && !isMobileDrawer ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-medium transition-colors admin-focus-ring',
                  collapsed && !isMobileDrawer && 'justify-center px-2',
                  isActive
                    ? 'bg-active text-on-active shadow-glow-nav hover:bg-active-hover'
                    : 'text-slate-300 hover:bg-surface-container hover:text-white'
                )
              }
            >
              <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                {item.icon}
              </span>
              {(!collapsed || isMobileDrawer) && (
                <span className="truncate">{item.label}</span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Bottom Footer Actions */}
      <div className="border-t border-white/10 p-3.5 space-y-2">
        <button
          type="button"
          onClick={logout}
          title={collapsed && !isMobileDrawer ? 'Đăng xuất' : undefined}
          className={cn(
            'flex w-full items-center gap-3 rounded-xl border border-white/10 bg-surface-low px-3 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-950/40 hover:border-red-500/40 transition-colors cursor-pointer admin-focus-ring',
            collapsed && !isMobileDrawer && 'justify-center px-2'
          )}
        >
          <span className="material-symbols-outlined text-[19px] shrink-0" aria-hidden="true">
            logout
          </span>
          {(!collapsed || isMobileDrawer) && <span>Đăng xuất hệ thống</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Rail */}
      <aside
        className={cn(
          'admin-no-print hidden lg:block shrink-0 transition-all duration-200',
          collapsed ? 'w-[76px]' : 'w-64'
        )}
      >
        <div className="sticky top-0 h-screen">{navContent(false)}</div>
      </aside>

      {/* Mobile & Tablet Drawer */}
      {mobileOpen && (
        <div
          className="admin-no-print fixed inset-0 z-[75] flex lg:hidden bg-black/75 backdrop-blur-xs animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <div className="w-72 max-w-[85vw] h-full">{navContent(true)}</div>
        </div>
      )}
    </>
  );
};
