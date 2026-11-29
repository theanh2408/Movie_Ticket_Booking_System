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
      <div className="flex flex-1 flex-wrap items-center gap-2.5">
        {onSearchChange && (
          <div className="relative w-full sm:w-64 lg:w-72">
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
              className="w-full rounded-xl border border-white/10 bg-surface pl-9 pr-3 py-2 text-xs sm:text-sm text-on-surface placeholder:text-slate-500 hover:border-white/20 focus:border-secondary focus:outline-none admin-focus-ring"
            />
          </div>
        )}
        {children}
      </div>

      {onReset && activeCount > 0 && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center justify-center gap-1.5 self-start lg:self-auto rounded-xl border border-white/15 bg-surface-container px-3 py-2 text-xs font-semibold text-secondary hover:bg-surface-high transition-colors cursor-pointer shrink-0 admin-focus-ring"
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
