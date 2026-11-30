import { useContext } from 'react';
import { Link } from 'react-router-dom';
import { CineLogo } from './CineLogo';
import { CinemaContext } from '../context/cinemaContextValue';
import { cn } from '../lib/cn';

export const Footer = ({ className = '' }) => {
  const cinemaCtx = useContext(CinemaContext);
  const cinemas = (cinemaCtx?.cinemas ?? []).filter(
    (cinema) => Boolean(cinema?.cinemaName && cinema.cinemaName.trim())
  );
  const loadingCinemas = cinemaCtx?.loading ?? false;

  return (
    <footer className={cn('w-full bg-[#005198] text-white mt-16 pt-12 pb-8 border-t border-white/15', className)}>
      <div className="w-full px-4 sm:px-8 lg:px-12 flex flex-col md:flex-row flex-wrap justify-center items-start gap-8 lg:gap-16 pb-10">
        {/* Brand & Intro */}
        <div className="w-full md:w-72 lg:w-80 space-y-4">
          <Link to="/" className="inline-block">
            <CineLogo size="md" />
          </Link>
          <p className="text-white/85 text-xs leading-relaxed">
            Hệ thống rạp chiếu phim Vibe Cinema hiện đại với chuẩn âm thanh vòm sống động, ghế ngồi thoải mái và trải nghiệm đặt vé nhanh chóng, tiện lợi.
          </p>
          <div className="space-y-2 pt-1 text-xs text-white/90">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-sky-200 text-[18px]">call</span>
              <span>Hotline hỗ trợ: 1900 8888 (8:00 - 23:00)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-sky-200 text-[18px]">mail</span>
              <span>cskh@vibecinema.vn</span>
            </div>
          </div>
        </div>

        {/* Payment Partners & Security */}
        <div className="w-full md:w-72 lg:w-80 space-y-4">
          <h4 className="font-headline text-sm font-bold text-white tracking-wide uppercase">
            Cổng thanh toán
          </h4>
          
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="px-3 py-2 rounded-xl bg-white/95 border border-white/20 shadow-sm flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-blue-600">qr_code_scanner</span>
                <span className="text-xs font-semibold text-gray-800">VNPAY-QR</span>
              </div>
              <div className="px-3 py-2 rounded-xl bg-white/95 border border-white/20 shadow-sm flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-pink-600">account_balance_wallet</span>
                <span className="text-xs font-semibold text-gray-800">Ví MoMo</span>
              </div>
              <div className="px-3 py-2 rounded-xl bg-white/95 border border-white/20 shadow-sm flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-purple-600">credit_card</span>
                <span className="text-xs font-semibold text-gray-800">Visa / Master</span>
              </div>
              <div className="px-3 py-2 rounded-xl bg-white/95 border border-white/20 shadow-sm flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-emerald-600">account_balance</span>
                <span className="text-xs font-semibold text-gray-800">ATM Napas</span>
              </div>
            </div>
          </div>
        </div>

        {/* System & Support */}
        <div className="w-full md:w-72 lg:w-80 space-y-4">
          <h4 className="font-headline text-sm font-bold text-white tracking-wide uppercase">
            Cụm rạp Vibe Cinema
          </h4>
          {loadingCinemas ? (
            <p className="text-white/75 text-xs leading-relaxed">
              Đang tải danh sách rạp...
            </p>
          ) : cinemas.length > 0 ? (
            <ul className="space-y-2 text-xs text-white/90">
              {cinemas.map((cinema, index) => (
                <li
                  key={cinema.cinemaId ?? cinema.cinemaName ?? index}
                  className="flex items-start gap-2 leading-relaxed"
                >
                  <span className="material-symbols-outlined text-sky-200 text-[16px] mt-0.5 shrink-0">
                    location_on
                  </span>
                  <span>{cinema.cinemaName}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-white/75 text-xs leading-relaxed">
              Hiện chưa có thông tin cụm rạp.
            </p>
          )}
        </div>
      </div>
    </footer>
  );
};
