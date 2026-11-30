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
        'rounded-2xl border border-white/10 bg-surface-low p-3.5 sm:p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between',
        className
      )}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-1 lg:flex-wrap lg:items-center gap-2.5 [&>*]:min-w-0 [&>select]:min-h-[44px] sm:[&>select]:min-h-0 [&>input]:min-h-[44px] sm:[&>input]:min-h-0 lg:[&>*]:w-auto lg:[&>*]:min-w-[165px]">
        {onSearchChange && (
          <div className="relative w-full sm:col-span-2 lg:col-span-1 lg:w-72 lg:max-w-xs">
            <span
              className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full min-h-[44px] sm:min-h-0 rounded-xl border border-white/10 bg-surface pl-9 pr-3 py-2 text-xs sm:text-sm text-on-surface placeholder:text-slate-500 hover:border-white/20 focus:border-secondary focus:outline-none admin-focus-ring"
            />
          </div>
        )}
        {children}
      </div>

      {onReset && activeCount > 0 && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-[44px] sm:min-h-0 items-center justify-center gap-1.5 self-start lg:self-auto rounded-xl border border-white/15 bg-surface-container px-3 py-2 text-xs font-semibold text-secondary hover:bg-surface-high transition-colors cursor-pointer shrink-0 admin-focus-ring"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            filter_alt_off
          </span>
          <span>Đặt lại ({activeCount})</span>
        </button>
      )}
    </div>
  );
};
