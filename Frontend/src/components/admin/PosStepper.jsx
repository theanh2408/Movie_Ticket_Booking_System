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
      className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#131826] px-2.5 py-1.5"
    >
      {STEPS.map((step, idx) => {
        const state = getStepState(step.id);
        return (
          <div key={step.id} className="flex items-center gap-1">
            <div
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors',
                state === 'done' && 'bg-emerald-600/15 text-emerald-300',
                state === 'active' && 'bg-[#3B82F6]/15 text-blue-200 ring-1 ring-[#3B82F6]/45',
                state === 'pending' && 'text-slate-400'
              )}
            >
              <span
                className={cn(
                  'inline-flex size-4 items-center justify-center rounded-full text-[10px] font-bold shrink-0',
                  state === 'done' && 'bg-emerald-600/80 text-white',
                  state === 'active' && 'bg-[#3B82F6]/25 text-blue-200 border border-[#3B82F6]/50',
                  state === 'pending' && 'bg-slate-800 text-slate-300'
                )}
              >
                {state === 'done' ? <Check className="size-2.5" strokeWidth={3} /> : step.id}
              </span>
              <span className="whitespace-nowrap">{step.label}</span>
            </div>
            {idx < STEPS.length - 1 && (
              <ChevronRight className="size-3.5 text-slate-500 shrink-0" aria-hidden="true" />
            )}
          </div>
        );
      })}
    </nav>
  );
};
