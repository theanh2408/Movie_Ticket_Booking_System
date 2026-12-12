import { RotateCcw, Search } from 'lucide-react';
import { cn } from '../../lib/cn';

export const FilterBar = ({
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Tìm kiếm...',
  children,
  activeCount = 0,
  onReset,
  className = '',
}) => {
  return (
    <div
      className={cn(
        'rounded-2xl border border-gray-100 bg-white shadow-sm p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between',
        className
      )}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-1 lg:flex-wrap lg:items-center gap-2.5 [&>*]:min-w-0 [&>select]:min-h-[40px] sm:[&>select]:min-h-0 [&>input]:min-h-[40px] sm:[&>input]:min-h-0 lg:[&>*]:w-auto lg:[&>*]:min-w-[165px]">
        {onSearchChange && (
          <div className="relative w-full sm:col-span-2 lg:col-span-1 lg:w-72 lg:max-w-xs">
            <Search
              size={16}
              strokeWidth={1.5}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full min-h-[40px] sm:min-h-0 rounded-xl border border-gray-200 bg-white pl-9 pr-3 py-2 text-xs sm:text-sm text-gray-900 placeholder:text-gray-400 hover:border-gray-300 focus:border-[#005198] focus:ring-2 focus:ring-[#005198]/15 focus:outline-none transition-colors duration-150"
            />
          </div>
        )}
        {children}
      </div>

      {onReset && activeCount > 0 && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-1.5 self-start lg:self-auto rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-[#005198] hover:bg-[#005198]/5 hover:border-[#005198]/30 transition-colors duration-150 cursor-pointer shrink-0 admin-focus-ring"
        >
          <RotateCcw size={14} strokeWidth={1.5} aria-hidden="true" />
          <span>Đặt lại ({activeCount})</span>
        </button>
      )}
    </div>
  );
};
