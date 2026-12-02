import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CineLogo } from './CineLogo';
import authApi from '../api/authApi';
import { useCinema } from '../context/cinemaContextValue';
import { cn } from '../lib/cn';
import { releaseActiveCheckoutBeforeLogout } from '../utils/checkoutHold';

const TOKEN_KEY = import.meta.env?.VITE_AUTH_TOKEN_KEY || 'vibe_cinema_access_token';
const USER_KEY = import.meta.env?.VITE_AUTH_USER_KEY || 'vibe_cinema_user';

export const Header = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { cinemas, selectedCinema, selectCinema, loading: loadingCinemas } = useCinema();
  const [showTheaters, setShowTheaters] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const theaterMenuRef = useRef(null);
  const accountMenuRef = useRef(null);

  // Click outside to close cinema dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (theaterMenuRef.current && !theaterMenuRef.current.contains(e.target)) {
        setShowTheaters(false);
      }
    };
    if (showTheaters) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showTheaters]);

  // Click outside to close account dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    if (accountMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [accountMenuOpen]);

  // Read current user from localStorage
  const getUser = useCallback(() => {
    try {
      const stored =
        localStorage.getItem(USER_KEY) ||
        localStorage.getItem('Vibe Cinema_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  }, []);

  const [currentUser, setCurrentUser] = useState(getUser);

  // Đồng bộ họ tên khách hàng mới nhất từ Database qua API /auth/me
  useEffect(() => {
    let isMounted = true;

    const fetchUserFromDb = async () => {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) return;
      try {
        const res = await authApi.getMe();
        if (isMounted && res && res.data) {
          const profile = res.data;
          setCurrentUser((prev) => {
            const merged = {
              ...(prev || {}),
              ...profile,
              fullName: profile.fullName || prev?.fullName || prev?.name || '',
              name: profile.fullName || prev?.name || prev?.fullName || '',
            };
            try {
              localStorage.setItem(USER_KEY, JSON.stringify(merged));
              localStorage.setItem('Vibe Cinema_user', JSON.stringify(merged));
            } catch {
              // no-op
            }
            return merged;
          });
        }
      } catch (err) {
        console.error('Lỗi khi đồng bộ thông tin khách hàng từ database:', err);
      }
    };

    fetchUserFromDb();

    const handleAuthChange = () => {
      const nextUser = getUser();
      setCurrentUser(nextUser);
      if (nextUser) {
        fetchUserFromDb();
      }
    };

    window.addEventListener('authChange', handleAuthChange);
    window.addEventListener('storage', handleAuthChange);
    return () => {
      isMounted = false;
      window.removeEventListener('authChange', handleAuthChange);
      window.removeEventListener('storage', handleAuthChange);
    };
  }, [getUser]);

  const handleLogout = () => {
    // Nhả ghế đang giữ (nếu đang ở bước 3) TRƯỚC khi xóa JWT token khỏi localStorage
    releaseActiveCheckoutBeforeLogout();
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem('Vibe Cinema_user');
    window.dispatchEvent(new Event('authChange'));
    navigate('/');
  };

  const customerFullName =
    currentUser?.fullName?.trim() ||
    currentUser?.name?.trim() ||
    currentUser?.email ||
    '';

  const isActive = (path) => location.pathname === path;
  const isShowtimesActive =
    location.pathname === '/showtimes' || location.pathname.endsWith('/showtime');
  const isPromotionsActive =
    location.pathname === '/promotions' || location.pathname.startsWith('/promotions/');

  const getNavLinkClass = (active) =>
    cn(
      'px-4 py-2 text-sm font-medium rounded-xl transition-all',
      active
        ? 'bg-white text-[#005198] font-semibold shadow-sm'
        : 'text-white/85 hover:text-white hover:bg-white/15'
    );

  const getMobileNavLinkClass = (active) =>
    cn(
      'px-3 py-1.5 rounded-lg transition-colors',
      active
        ? 'bg-white text-[#005198] font-bold shadow-sm'
        : 'text-white/85 hover:text-white hover:bg-white/10'
    );

  return (
    <header className="fixed top-0 left-0 w-full z-50 bg-[#005198] text-white border-b border-white/15 shadow-md">
      <div className="h-20 w-full px-4 sm:px-8 flex items-center justify-between gap-4">
        {/* Centered Group: Brand, Cinema Selector & Navigation */}
        <div className="flex-1 flex items-center justify-start md:justify-center lg:pr-28 xl:pr-48 gap-4 lg:gap-8 min-w-0">
          {/* Brand & Cinema Selector */}
          <div className="flex items-center gap-4 lg:gap-6 shrink-0">
          <Link to="/" className="flex items-center hover:opacity-90 transition-opacity">
            <CineLogo size="md" />
          </Link>

          {/* Cinema Branch Dropdown — tự giãn theo CinemaName */}
          <div ref={theaterMenuRef} className="relative">
            <button
              onClick={() => setShowTheaters((prev) => !prev)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/95 hover:bg-white text-gray-800 border border-white/20 shadow-sm transition-all text-xs font-semibold cursor-pointer whitespace-nowrap w-auto max-w-[260px] sm:max-w-none"
              type="button"
              title={selectedCinema?.cinemaName || 'Chọn rạp chiếu'}
            >
              <span className="material-symbols-outlined text-[#005198] text-[18px] shrink-0">
                location_on
              </span>
              <span className="text-gray-800 font-semibold whitespace-nowrap truncate sm:overflow-visible">
                {selectedCinema?.cinemaName || (loadingCinemas ? 'Đang tải rạp...' : 'Chọn rạp')}
              </span>
              <span
                className={cn(
                  'material-symbols-outlined text-[18px] text-gray-500 shrink-0 transition-transform duration-150',
                  showTheaters && 'rotate-180 text-[#005198]'
                )}
              >
                expand_more
              </span>
            </button>

            {showTheaters && (
              <div className="absolute left-0 mt-2 w-max min-w-[280px] max-w-[90vw] bg-white border border-gray-200 rounded-2xl p-2 shadow-xl z-50">
                <div className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  Danh sách rạp hiện có
                </div>
                <div className="space-y-1">
                  {cinemas.map((t) => {
                    const isSelected = selectedCinema?.cinemaId === t.cinemaId;
                    const isClosed = !t.isOpened;
                    return (
                      <button
                        key={t.cinemaId}
                        type="button"
                        disabled={isClosed}
                        onClick={() => {
                          if (isClosed) return;
                          selectCinema(t);
                          setShowTheaters(false);
                        }}
                        className={cn(
                          'w-full text-left px-3 py-2.5 rounded-xl text-xs transition-colors flex flex-col gap-0.5',
                          isClosed
                            ? 'text-gray-400 opacity-65 cursor-not-allowed'
                            : isSelected
                            ? 'bg-[#005198]/10 text-[#005198] font-semibold border border-[#005198]/25 cursor-pointer'
                            : 'text-gray-800 hover:bg-gray-100 cursor-pointer'
                        )}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-medium text-sm whitespace-nowrap">
                            {t.cinemaName}
                          </span>
                          {isClosed && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-50 text-red-600 border border-red-200 font-semibold whitespace-nowrap shrink-0">
                              Tạm đóng
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-gray-500 line-clamp-1 max-w-[340px]">
                          {t.address}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

          {/* Navigation Links */}
          <nav className="hidden md:flex items-center gap-1.5 shrink-0">
            <Link to="/" className={getNavLinkClass(isActive('/'))}>
              Trang chủ
            </Link>
            <Link to="/showtimes" className={getNavLinkClass(isShowtimesActive)}>
              Lịch chiếu theo rạp
            </Link>
            <Link to="/promotions" className={getNavLinkClass(isPromotionsActive)}>
              Khuyến mãi
            </Link>
          </nav>
        </div>

        {/* User Account Controls */}
        <div className="flex items-center gap-3 shrink-0">
          {currentUser ? (
            <div
              ref={accountMenuRef}
              className="relative group py-1"
              onMouseEnter={() => setAccountMenuOpen(true)}
              onMouseLeave={() => setAccountMenuOpen(false)}
            >
              {/* Trigger button */}
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/95 hover:bg-white border border-white/20 shadow-sm text-left transition-all cursor-pointer select-none group"
              >
                <span className="text-xs sm:text-sm font-semibold text-gray-800 leading-tight line-clamp-1 max-w-[160px]">
                  {customerFullName}
                </span>
                <span
                  className={cn(
                    'material-symbols-outlined text-[18px] text-gray-500 transition-transform duration-200',
                    accountMenuOpen ? 'rotate-180 text-[#005198]' : 'group-hover:text-gray-800'
                  )}
                >
                  expand_more
                </span>
              </button>

              {/* Dropdown Menu on hover/click */}
              <div
                className={cn(
                  'absolute right-0 top-full pt-1.5 w-56 z-50 transition-all duration-150',
                  accountMenuOpen ? 'block' : 'hidden group-hover:block'
                )}
              >
                <div className="bg-white border border-gray-200 rounded-2xl p-2 shadow-xl">
                  

                  {/* Menu Options */}
                  <div className="space-y-0.5">
                    <Link
                      to="/profile"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px] text-[#005198]">
                        person
                      </span>
                      <span>Hồ sơ của tôi</span>
                    </Link>

                    <Link
                      to="/transactions"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px] text-emerald-600">
                        receipt_long
                      </span>
                      <span>Lịch sử giao dịch</span>
                    </Link>

                    <div className="my-1 border-t border-gray-100" />

                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        handleLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-red-600 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer text-left"
                    >
                      <span className="material-symbols-outlined text-[18px]">logout</span>
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold text-white border border-white/25 transition-colors"
              >
                Đăng Nhập
              </Link>
              <Link
                to="/register"
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-gray-100 text-xs font-bold text-[#005198] shadow-sm transition-all hidden sm:block"
              >
                Đăng Ký
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Nav Sub-Bar */}
      <div className="flex md:hidden items-center justify-around px-2 py-2 bg-[#004480] border-t border-white/15 text-xs">
        <Link to="/" className={getMobileNavLinkClass(isActive('/'))}>
          Trang chủ
        </Link>
        <Link to="/showtimes" className={getMobileNavLinkClass(isShowtimesActive)}>
          Lịch chiếu theo rạp
        </Link>
        <Link to="/promotions" className={getMobileNavLinkClass(isPromotionsActive)}>
          Khuyến mãi
        </Link>
      </div>
    </header>
  );
};
