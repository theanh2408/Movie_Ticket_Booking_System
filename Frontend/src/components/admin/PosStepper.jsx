import { Check, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/cn';

const STEPS = [
  { id: 1, label: 'Chọn phim' },
  { id: 2, label: 'Suất chiếu' },
  { id: 3, label: 'Chọn ghế' },
  { id: 4, label: 'Khuyến mãi' },
  { id: 5, label: 'Thanh toán' },
];

export const PosStepper = ({
  hasMovie = false,
  hasShowtime = false,
  hasSeats = false,
  hasPromo = false,
  canCheckout = false,
}) => {
  const getStepState = (stepId) => {
    if (stepId === 1) return hasMovie ? 'done' : 'active';
    if (stepId === 2) {
      if (hasShowtime) return 'done';
      return hasMovie ? 'active' : 'pending';
    }
    if (stepId === 3) {
      if (hasSeats) return 'done';
      return hasShowtime ? 'active' : 'pending';
    }
    if (stepId === 4) {
      if (hasPromo && hasSeats) return 'done';
      return hasSeats ? 'active' : 'pending';
    }
    if (stepId === 5) {
      return canCheckout ? 'active' : 'pending';
    }
    return 'pending';
  };

  return (
    <nav
      aria-label="Tiến trình bán vé tại quầy"
      className="flex flex-wrap items-center gap-1 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 shadow-sm"
    >
      {STEPS.map((step, idx) => {
        const state = getStepState(step.id);
        return (
          <div key={step.id} className="flex items-center gap-1">
            <div
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors',
                state === 'done' && 'bg-emerald-50 text-emerald-700',
                state === 'active' && 'bg-[#005198]/10 text-[#005198] ring-1 ring-[#005198]/25',
                state === 'pending' && 'text-gray-500'
              )}
            >
              <span
                className={cn(
                  'inline-flex size-4 items-center justify-center rounded-full text-[10px] font-bold shrink-0',
                  state === 'done' && 'bg-emerald-600 text-white',
                  state === 'active' && 'bg-[#005198] text-white',
                  state === 'pending' && 'bg-gray-100 text-gray-500'
                )}
              >
                {state === 'done' ? <Check className="size-2.5" strokeWidth={3} /> : step.id}
              </span>
              <span className="whitespace-nowrap">{step.label}</span>
            </div>
            {idx < STEPS.length - 1 && (
              <ChevronRight className="size-3.5 text-gray-400 shrink-0" aria-hidden="true" />
            )}
          </div>
        );
      })}
    </nav>
  );
};
