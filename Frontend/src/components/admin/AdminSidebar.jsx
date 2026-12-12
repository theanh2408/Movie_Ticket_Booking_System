import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  Clock,
  DoorOpen,
  Film,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Tag,
  Ticket,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import logoImg from '../../assets/logo-light.png';
import { ADMIN_NAV_ITEMS } from '../../data/adminNavConfig';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { cn } from '../../lib/cn';

const NAV_ICON_MAP = {
  dashboard: BarChart3,
  point_of_sale: Ticket,
  schedule: Clock,
  movie: Film,
  meeting_room: DoorOpen,
  local_offer: Tag,
  group: Users,
  manage_accounts: UserCog,
};

const OPERATIONS_PATHS = new Set(['/admin/dashboard', '/admin/bookings', '/admin/showtimes']);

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

  const operationsItems = visibleItems.filter((item) => OPERATIONS_PATHS.has(item.path));
  const managementItems = visibleItems.filter((item) => !OPERATIONS_PATHS.has(item.path));

  const renderNavLink = (item, isMobileDrawer) => {
    const Icon = NAV_ICON_MAP[item.icon] || BarChart3;
    const isCollapsedDesktop = collapsed && !isMobileDrawer;

    return (
      <NavLink
        key={item.path}
        to={item.path}
        onClick={isMobileDrawer ? onCloseMobile : undefined}
        title={isCollapsedDesktop ? item.label : undefined}
        className={({ isActive }) =>
          cn(
            'group relative flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm transition-colors duration-150 admin-focus-ring',
            isCollapsedDesktop && 'justify-center px-0',
            isActive
              ? 'bg-[#005198]/10 text-[#005198] font-medium'
              : 'text-gray-600 font-normal hover:bg-gray-100/80 hover:text-gray-900'
          )
        }
      >
        {({ isActive }) => (
          <>
            <span className="flex size-5 shrink-0 items-center justify-center">
              <Icon
                size={16}
                strokeWidth={1.5}
                aria-hidden="true"
                className={cn(
                  'transition-colors duration-150',
                  isActive ? 'text-[#005198]' : 'text-gray-400 group-hover:text-gray-600'
                )}
              />
            </span>
            {!isCollapsedDesktop && <span className="truncate leading-5">{item.label}</span>}
          </>
        )}
      </NavLink>
    );
  };

  const navContent = (isMobileDrawer = false) => {
    const isCollapsedDesktop = collapsed && !isMobileDrawer;

    return (
      <div className="flex h-full flex-col justify-between bg-white border-r border-gray-200/70">
        <div className="flex flex-col p-4">
          {/* Brand + Collapse */}
          <div
            className={cn(
              'flex h-10 items-center gap-2',
              isCollapsedDesktop ? 'justify-center' : 'justify-between px-1'
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0 select-none">
              <div className="size-8 shrink-0 overflow-hidden rounded-lg bg-white border border-gray-100 p-0.5 shadow-xs">
                <img
                  src={logoImg}
                  alt="Vibe Cinema"
                  className="size-full object-contain"
                />
              </div>
              {!isCollapsedDesktop && (
                <span className="text-[15px] font-semibold tracking-tight text-gray-900 truncate">
                  Vibe <span className="text-[#005198]">Cinema</span>
                </span>
              )}
            </div>

            {isMobileDrawer ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Đóng menu"
                className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors duration-150 cursor-pointer admin-focus-ring"
              >
                <X size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            ) : (
              !isCollapsedDesktop && (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label="Thu gọn thanh bên"
                  title="Thu gọn thanh bên"
                  className="hidden lg:inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors duration-150 cursor-pointer admin-focus-ring"
                >
                  <PanelLeftClose size={16} strokeWidth={1.5} aria-hidden="true" />
                </button>
              )
            )}
          </div>

          {isCollapsedDesktop && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Mở rộng thanh bên"
              title="Mở rộng thanh bên"
              className="mt-2 hidden lg:inline-flex h-8 w-full items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors duration-150 cursor-pointer admin-focus-ring"
            >
              <PanelLeftOpen size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}

          {/* Quiet Cinema Scope Row */}
          {!isCollapsedDesktop && currentUser && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-gray-100 bg-gray-50/80 px-3 py-2">
              <span
                className="size-1.5 shrink-0 rounded-full bg-emerald-500"
                aria-hidden="true"
              />
              <span className="text-xs text-gray-600 truncate">
                {currentUser.assignedCinemaName ||
                  (role === 'ADMIN' ? 'Toàn hệ thống' : 'Chưa gán rạp')}
              </span>
            </div>
          )}

          {/* Navigation Groups */}
          <nav aria-label="Menu quản trị" className="mt-6">
            {operationsItems.length > 0 && (
              <div>
                {!isCollapsedDesktop && (
                  <p className="mb-2 px-2.5 text-xs font-medium text-gray-500">Vận hành</p>
                )}
                <div className="space-y-1">
                  {operationsItems.map((item) => renderNavLink(item, isMobileDrawer))}
                </div>
              </div>
            )}

            {managementItems.length > 0 && (
              <div className={operationsItems.length > 0 ? 'mt-6' : ''}>
                {!isCollapsedDesktop && (
                  <p className="mb-2 px-2.5 text-xs font-medium text-gray-500">Quản lý</p>
                )}
                <div className="space-y-1">
                  {managementItems.map((item) => renderNavLink(item, isMobileDrawer))}
                </div>
              </div>
            )}
          </nav>
        </div>

        {/* Bottom Footer Actions */}
        <div className="border-t border-gray-100 p-4">
          <button
            type="button"
            onClick={logout}
            title={isCollapsedDesktop ? 'Đăng xuất' : undefined}
            className={cn(
              'flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-sm font-normal text-gray-500 hover:bg-red-50 hover:text-red-600 transition-colors duration-150 active:scale-[0.98] cursor-pointer admin-focus-ring',
              isCollapsedDesktop && 'justify-center px-0'
            )}
          >
            <span className="flex size-5 shrink-0 items-center justify-center">
              <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
            </span>
            {!isCollapsedDesktop && <span>Đăng xuất</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Fixed Rail */}
      <aside
        className={cn(
          'admin-no-print hidden lg:block shrink-0',
          collapsed ? 'w-16' : 'w-64'
        )}
      >
        <div className="sticky top-0 h-screen">{navContent(false)}</div>
      </aside>

      {/* Mobile & Tablet Drawer */}
      {mobileOpen && (
        <div
          className="admin-no-print fixed inset-0 z-[75] flex lg:hidden bg-gray-900/40 backdrop-blur-[2px] animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <div className="w-64 max-w-[85vw] h-full shadow-xl">{navContent(true)}</div>
        </div>
      )}
    </>
  );
};
