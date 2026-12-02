import { Link } from 'react-router-dom';
import { Calendar, Tag, ArrowRight, Sparkles, Ticket } from 'lucide-react';
import {
  buildPromotionSummary,
  formatDateRangeVi,
  getPromotionStatusMeta,
} from '../../utils/promotionFormatters';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import { cn } from '../../lib/cn';

export const PromotionCard = ({ promotion }) => {
  const statusMeta = getPromotionStatusMeta(promotion?.lifecycleStatus);
  const { highlight, shortDescription, summaryCondition } = buildPromotionSummary(promotion);
  const dateRange = formatDateRangeVi(promotion?.startDate, promotion?.endDate);
  const vouchers = Array.isArray(promotion?.vouchers) ? promotion.vouchers : [];
  const availableVouchers = vouchers.filter((v) => v.isAvailable);
  const primaryVoucher = availableVouchers[0] || vouchers[0] || null;
  const bannerSrc = promotion?.bannerUrl ? resolveMediaUrl(promotion.bannerUrl) : '';
  const isEnded = statusMeta.key === 'ended';
  const isUpcoming = statusMeta.key === 'upcoming';

  return (
    <article
      className={cn(
        'group bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm hover:shadow-md hover:border-[#005198]/35 transition-all flex flex-col h-full',
        isEnded && 'opacity-85'
      )}
    >
      {/* Banner hoặc Visual Header theo phong cách Vibe Cinema */}
      <div
        className={cn(
          'relative h-40 px-5 py-4 flex flex-col justify-between overflow-hidden',
          isEnded
            ? 'bg-gradient-to-br from-slate-600 via-slate-700 to-slate-800'
            : isUpcoming
            ? 'bg-gradient-to-br from-[#1d5fa3] via-[#005198] to-[#003668]'
            : 'bg-gradient-to-br from-[#005198] via-[#1365ad] to-[#003466]'
        )}
      >
        {bannerSrc && (
          <img
            src={bannerSrc}
            alt={promotion.name}
            className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:scale-105 transition-transform duration-300"
          />
        )}

        {/* Trang trí nền nhẹ */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-6 -bottom-10 w-28 h-28 rounded-full bg-white/5"
        />

        {/* Dòng trên: Trạng thái & Voucher pill */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border bg-white/95',
              statusMeta.badgeClass
            )}
          >
            <span className={cn('w-1.5 h-1.5 rounded-full', statusMeta.dotClass)} />
            {statusMeta.label}
          </span>

          {primaryVoucher && !isEnded && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-white/15 text-white border border-white/25 backdrop-blur-xs">
              <Ticket className="w-3 h-3 shrink-0" />
              {primaryVoucher.code}
            </span>
          )}
        </div>

        {/* Dòng dưới: Mức ưu đãi nổi bật */}
        <div className="relative z-10 mt-auto">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-blue-100 uppercase tracking-wider mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Ưu đãi nổi bật</span>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-white tracking-tight leading-snug line-clamp-1">
            {highlight}
          </div>
        </div>
      </div>

      {/* Nội dung card */}
      <div className="p-5 flex-1 flex flex-col gap-3">
        <div>
          <h3 className="text-base font-bold text-gray-900 group-hover:text-[#005198] transition-colors line-clamp-2 leading-snug">
            {promotion.name}
          </h3>
          <p className="mt-1.5 text-xs text-gray-600 line-clamp-2 leading-relaxed">
            {shortDescription}
          </p>
        </div>

        {/* Thời gian & Điều kiện tóm tắt */}
        <div className="space-y-2 pt-2 border-t border-gray-100 text-xs text-gray-600">
          <div className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-[#005198] shrink-0" />
            <span className="font-medium text-gray-700">{dateRange}</span>
          </div>
          <div className="flex items-start gap-2">
            <Tag className="w-3.5 h-3.5 text-[#337ABF] shrink-0 mt-0.5" />
            <span className="line-clamp-2 text-gray-600">{summaryCondition}</span>
          </div>
        </div>

        {/* Ghi chú trạng thái sắp diễn ra / đã kết thúc */}
        {isUpcoming && (
          <p className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
            Chưa đến thời gian áp dụng — bắt đầu từ {dateRange.split(' – ')[0]}.
          </p>
        )}

        {/* Footer CTA */}
        <div className="mt-auto pt-3 flex items-center justify-between gap-2">
          <span className="text-[11px] text-gray-500">
            {availableVouchers.length > 0
              ? `${availableVouchers.length} mã voucher khả dụng`
              : vouchers.length > 0
              ? `${vouchers.length} mã voucher`
              : 'Xem điều kiện áp dụng'}
          </span>

          <Link
            to={`/promotions/${promotion.promotionId}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#005198] hover:bg-[#337ABF] text-white text-xs font-semibold transition-colors shrink-0"
          >
            <span>Xem chi tiết</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
};

export default PromotionCard;
