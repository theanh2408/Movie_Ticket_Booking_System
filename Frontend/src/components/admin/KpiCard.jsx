import { cn } from '../../lib/cn';

export const KpiCard = ({
  title,
  value,
  subtitle = '',
  icon = 'analytics',
  tone = 'primary', // 'primary' | 'secondary' | 'success' | 'info'
  className = '',
}) => {
  const toneMap = {
    primary: 'bg-primary/15 text-primary-light border-primary/30',
    secondary: 'bg-amber-500/15 text-secondary border-amber-500/30',
    success: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    info: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  };

  return (
    <div
      className={cn(
        'rounded-2xl border border-white/10 bg-surface-low p-4 sm:p-5 flex items-start justify-between gap-3 transition-colors hover:border-white/20',
        className
      )}
    >
      <div className="min-w-0 space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</p>
        <p className="font-headline text-xl sm:text-2xl font-bold text-white truncate">{value}</p>
        {subtitle && <p className="text-xs text-slate-400 leading-relaxed">{subtitle}</p>}
      </div>
      <div
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-2xl border',
          toneMap[tone] || toneMap.primary
        )}
      >
        <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
          {icon}
        </span>
      </div>
    </div>
  );
};
