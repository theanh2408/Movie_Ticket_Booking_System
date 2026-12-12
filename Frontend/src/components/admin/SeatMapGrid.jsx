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
        cls: 'bg-[#005198] border-[#005198] text-white font-bold shadow-sm scale-105',
        label: 'Đang chọn',
      };
    }

    if (status === 'MAINTENANCE' || seat.isMaintenance) {
      return {
        disabled: mode === 'pos' || mode === 'readonly',
        cls: 'bg-gray-200 border-gray-300 text-gray-500 border-dashed',
        label: 'Bảo trì / Hỏng',
      };
    }

    if (status === 'BOOKED') {
      return {
        disabled: mode !== 'editor',
        cls: 'bg-rose-200/75 border-rose-300 text-rose-700 cursor-not-allowed',
        label: 'Đã bán',
      };
    }

    if (status === 'HELD') {
      return {
        disabled: mode !== 'editor',
        cls: 'bg-amber-50 border-amber-300 text-amber-800 cursor-not-allowed',
        label: 'Đang giữ chỗ',
      };
    }

    return {
      disabled: false,
      cls: 'bg-gray-100 border-gray-300 text-gray-700 hover:border-[#005198] hover:bg-[#005198]/10 hover:text-[#005198]',
      label: 'Ghế trống',
    };
  };

  if (seats.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50/70 p-8 text-center text-xs text-gray-500">
        Phòng chiếu chưa có dữ liệu ghế ngồi.
      </div>
    );
  }

  return (
    <div className={cn('space-y-5', className)}>
      {/* Cinema Screen Bar */}
      <div className="mx-auto max-w-lg text-center space-y-2 pt-1">
        <div className="relative mx-auto w-full">
          <div className="h-2 w-full rounded-full bg-gradient-to-r from-transparent via-[#005198]/45 to-transparent" />
          <div className="mx-auto h-3.5 w-4/5 rounded-b-full bg-gradient-to-b from-[#005198]/12 to-transparent blur-sm" />
        </div>
        <p className="text-[11px] font-headline font-semibold uppercase tracking-[0.28em] text-gray-500">
          Màn hình chiếu
        </p>
      </div>

      {/* Scrollable Matrix */}
      <p className="sm:hidden text-[11px] text-center text-gray-500">
        Vuốt ngang để xem đầy đủ sơ đồ ghế nếu phòng có nhiều cột
      </p>
      <div className="overflow-x-auto pb-2">
        <div className="inline-flex min-w-full flex-col items-center gap-2.5 sm:gap-3 px-2">
          {groupedRows.map(([rowLabel, rowSeats]) => (
            <div key={rowLabel} className="flex items-center gap-2.5 sm:gap-3.5">
              <span className="w-6 text-center font-headline text-xs font-bold text-gray-500 shrink-0">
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
              <span className="w-6 text-center font-headline text-xs font-bold text-gray-500 shrink-0">
                {rowLabel}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Accessible Legend (Icon/Border + Text, not color alone) */}
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-xl border border-gray-200 bg-gray-50/70 px-4 py-3 text-xs text-gray-600">
        <span className="inline-flex items-center gap-2">
          <span className="size-4 rounded border border-gray-300 bg-gray-100" />
          <span>{mode === 'editor' && !showBookingLegend ? 'Ghế trống / Hoạt động' : 'Ghế trống'}</span>
        </span>
        {mode === 'pos' && (
          <span className="inline-flex items-center gap-2">
            <span className="size-4 rounded border border-[#005198] bg-[#005198]" />
            <span>Đang chọn</span>
          </span>
        )}
        {showBookingLegend && (
          <>
            <span className="inline-flex items-center gap-2">
              <span className="size-4 rounded border border-amber-300 bg-amber-50" />
              <span>Đang giữ chỗ</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="size-4 rounded border border-rose-300 bg-rose-200/75" />
              <span>Đã bán</span>
            </span>
          </>
        )}
        <span className="inline-flex items-center gap-2">
          <span className="size-4 rounded border border-dashed border-gray-300 bg-gray-200 inline-flex items-center justify-center text-gray-500">
            <Wrench className="size-2.5" aria-hidden="true" />
          </span>
          <span>Bảo trì / Hỏng</span>
        </span>
      </div>
    </div>
  );
};
