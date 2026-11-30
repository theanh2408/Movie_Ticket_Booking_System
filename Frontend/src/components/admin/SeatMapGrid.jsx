import { useMemo } from 'react';
import { Wrench } from 'lucide-react';
import { cn } from '../../lib/cn';
import { formatCurrencyVND } from '../../utils/adminFormatters';

/**
 * Reusable SeatMapGrid
 * mode: 'readonly' | 'editor' | 'pos'
 */
export const SeatMapGrid = ({
  seats = [],
  mode = 'readonly',
  selectedIds = [],
  onSeatClick,
  showPriceInTooltip = true,
  showBookingLegend = true,
  className = '',
}) => {
  const groupedRows = useMemo(() => {
    const map = new Map();
    for (const seat of seats) {
      const rowKey = seat.Row || 'A';
      if (!map.has(rowKey)) map.set(rowKey, []);
      map.get(rowKey).push(seat);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([rowLabel, rowSeats]) => [
        rowLabel,
        [...rowSeats].sort((a, b) => Number(a.Column) - Number(b.Column)),
      ]);
  }, [seats]);

  const getVisualConfig = (seat) => {
    const keyId = seat.Showtime_SeatID ?? seat.SeatID;
    const isSelected = selectedIds.includes(keyId);
    const status = seat.Status || (seat.isMaintenance ? 'MAINTENANCE' : 'AVAILABLE');

    if (isSelected) {
      return {
        disabled: false,
        cls: 'bg-emerald-600 border-emerald-400 text-white font-bold shadow-[0_0_14px_rgba(5,150,105,0.55)] scale-105',
        label: 'Đang chọn',
      };
    }

    if (status === 'MAINTENANCE' || seat.isMaintenance) {
      return {
        disabled: mode === 'pos' || mode === 'readonly',
        cls: 'bg-slate-800/80 border-slate-500/80 text-slate-300 border-dashed',
        label: 'Bảo trì / Hỏng',
      };
    }

    if (status === 'BOOKED') {
      return {
        disabled: mode !== 'editor',
        cls: 'bg-[#DC2626]/25 border-[#DC2626]/85 text-red-200 cursor-not-allowed',
        label: 'Đã bán',
      };
    }

    if (status === 'HELD') {
      return {
        disabled: mode !== 'editor',
        cls: 'bg-amber-500/15 border-amber-400/75 text-amber-300 cursor-not-allowed',
        label: 'Đang giữ chỗ',
      };
    }

    return {
      disabled: false,
      cls: 'bg-[#0B0E17] border-slate-700 text-slate-200 hover:border-slate-300 hover:bg-slate-800/90 hover:text-white',
      label: 'Ghế trống',
    };
  };

  if (seats.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0B0E17] p-8 text-center text-xs text-slate-400">
        Phòng chiếu chưa có dữ liệu ghế ngồi.
      </div>
    );
  }

  return (
    <div className={cn('space-y-5', className)}>
      {/* Glowing Cinema Screen Bar */}
      <div className="mx-auto max-w-lg text-center space-y-2 pt-1">
        <div className="relative mx-auto w-full">
          <div className="h-2 w-full rounded-full bg-gradient-to-r from-transparent via-amber-400/90 to-transparent shadow-[0_0_24px_rgba(251,191,36,0.55)]" />
          <div className="mx-auto h-4 w-4/5 rounded-b-full bg-gradient-to-b from-amber-400/15 to-transparent blur-sm" />
        </div>
        <p className="text-[11px] font-headline font-semibold uppercase tracking-[0.28em] text-slate-400">
          Màn hình chiếu
        </p>
      </div>

      {/* Scrollable Matrix */}
      <p className="sm:hidden text-[11px] text-center text-slate-400">
        Vuốt ngang để xem đầy đủ sơ đồ ghế nếu phòng có nhiều cột
      </p>
      <div className="overflow-x-auto pb-2">
        <div className="inline-flex min-w-full flex-col items-center gap-2.5 sm:gap-3 px-2">
          {groupedRows.map(([rowLabel, rowSeats]) => (
            <div key={rowLabel} className="flex items-center gap-2.5 sm:gap-3.5">
              <span className="w-6 text-center font-headline text-xs font-bold text-slate-400 shrink-0">
                {rowLabel}
              </span>
              <div className="flex items-center gap-2.5 sm:gap-3">
                {rowSeats.map((seat) => {
                  const visual = getVisualConfig(seat);
                  const seatCode = `${seat.Row}${seat.Column}`;
                  const keyId = seat.Showtime_SeatID ?? seat.SeatID;
                  const isMaintenance = seat.isMaintenance || seat.Status === 'MAINTENANCE';
                  const priceText =
                    showPriceInTooltip && seat.Price ? ` · ${formatCurrencyVND(seat.Price)}` : '';

                  return (
                    <button
                      key={keyId}
                      type="button"
                      disabled={mode === 'readonly' ? false : visual.disabled}
                      onClick={() => onSeatClick && onSeatClick(seat)}
                      aria-label={`Ghế ${seatCode} (${visual.label}${priceText})`}
                      title={`Ghế ${seatCode} · ${visual.label}${priceText}`}
                      className={cn(
                        'relative size-10 sm:size-11 rounded-t-lg rounded-b-sm border text-xs font-headline flex flex-col items-center justify-center gap-0.5 transition-all select-none touch-manipulation admin-focus-ring',
                        mode === 'readonly'
                          ? 'cursor-default'
                          : visual.disabled
                          ? 'cursor-not-allowed'
                          : 'cursor-pointer',
                        visual.cls
                      )}
                    >
                      <span className="leading-none">{seatCode}</span>
                      {isMaintenance && (
                        <Wrench className="size-2.5 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
              <span className="w-6 text-center font-headline text-xs font-bold text-slate-400 shrink-0">
                {rowLabel}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Accessible Legend (Icon/Border + Text, not color alone) */}
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-xl border border-slate-800 bg-[#0B0E17] px-4 py-3 text-xs text-slate-300">
        <span className="inline-flex items-center gap-2">
          <span className="size-4 rounded border border-slate-700 bg-[#0B0E17]" />
          <span>{mode === 'editor' && !showBookingLegend ? 'Ghế trống / Hoạt động' : 'Ghế trống'}</span>
        </span>
        {mode === 'pos' && (
          <span className="inline-flex items-center gap-2">
            <span className="size-4 rounded border border-emerald-400 bg-emerald-600" />
            <span>Đang chọn</span>
          </span>
        )}
        {showBookingLegend && (
          <>
            <span className="inline-flex items-center gap-2">
              <span className="size-4 rounded border border-amber-400/75 bg-amber-500/15" />
              <span>Đang giữ chỗ</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="size-4 rounded border border-[#DC2626]/85 bg-[#DC2626]/25" />
              <span>Đã bán</span>
            </span>
          </>
        )}
        <span className="inline-flex items-center gap-2">
          <span className="size-4 rounded border border-dashed border-slate-500/80 bg-slate-800/80 inline-flex items-center justify-center text-slate-300">
            <Wrench className="size-2.5" aria-hidden="true" />
          </span>
          <span>Bảo trì / Hỏng</span>
        </span>
      </div>
    </div>
  );
};
