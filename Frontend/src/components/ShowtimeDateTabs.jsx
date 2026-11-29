import { cn } from '../lib/cn';

/**
 * Thanh chọn ngày chiếu ngang dùng chung giữa MovieDetail và Showtime.
 * Giữ nguyên thiết kế và style từ MovieDetail.jsx.
 */
export const ShowtimeDateTabs = ({
  dates = [],
  activeDateId,
  onSelectDate,
  className = '',
}) => {
  if (!Array.isArray(dates) || dates.length === 0) {
    return null;
  }

  return (
    <div
      role="tablist"
      aria-label="Chọn ngày chiếu"
      className={cn(
        'flex items-stretch gap-1 sm:gap-2 overflow-x-auto border-b border-gray-200 scrollbar-none',
        className
      )}
    >
      {dates.map((d) => {
        const isActive = activeDateId === d.id;
        return (
          <button
            key={d.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelectDate?.(d.id, d)}
            className={cn(
              'flex flex-col items-center justify-center min-w-[84px] sm:min-w-[96px] px-3 py-3 border-b-2 -mb-px shrink-0 rounded-t-lg transition-colors cursor-pointer',
              isActive
                ? 'border-[#005198] text-[#005198] bg-[#005198]/5'
                : 'border-transparent text-[#005198]/75 hover:text-[#005198] hover:border-[#005198]/40 hover:bg-gray-100/80'
            )}
          >
            <span className="text-xs font-semibold leading-tight">
              {d.weekday}
            </span>
            <span className="text-base sm:text-lg font-extrabold leading-snug mt-0.5">
              {d.dayMonth}
            </span>
          </button>
        );
      })}
    </div>
  );
};

export default ShowtimeDateTabs;
