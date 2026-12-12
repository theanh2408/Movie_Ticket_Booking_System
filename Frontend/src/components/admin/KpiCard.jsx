import { cn } from '../../lib/cn';

export const KpiCard = ({
  title,
  value,
  subtitle = '',
  metaTag = '',
  ticketStub = null, // { left, right }
  monoSubtitle = false,
  className = '',
}) => {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border border-gray-100 bg-white p-5 shadow-sm flex flex-col justify-between transition-colors duration-150 hover:border-gray-200',
        className
      )}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-medium text-gray-500 leading-5">{title}</p>
          {metaTag && (
            <span className="admin-mono text-xs text-gray-500 shrink-0">{metaTag}</span>
          )}
        </div>

        <p className="mt-3 text-[28px] sm:text-[32px] leading-none font-semibold tracking-[-0.02em] text-gray-900 tabular-nums truncate">
          {value}
        </p>

        {subtitle && (
          <p
            className={cn(
              'mt-3 text-xs text-gray-500 leading-4',
              monoSubtitle && 'admin-mono'
            )}
          >
            {subtitle}
          </p>
        )}
      </div>

      {ticketStub && (
        <div className="admin-ticket-seam mt-4 pt-3 flex items-center justify-between gap-2 text-xs">
          <span className="text-gray-500">{ticketStub.left}</span>
          <span className="admin-mono font-medium text-[#005198] truncate">{ticketStub.right}</span>
        </div>
      )}
    </div>
  );
};
