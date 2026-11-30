import { cn } from '../lib/cn';

export const SeatIcon = ({
  seatId,
  status = 'Available', // 'Available' | 'Selected' | 'Held' | 'Booked' | 'Disabled'
  price = 95000,
  onClick,
  className = '',
}) => {
  const normalized = String(status || 'Available').toLowerCase();
  const isUnavailable =
    normalized === 'booked' || normalized === 'held' || normalized === 'disabled';

  const statusVariants = {
    available:
      'bg-seat-available border-white/20 text-on-surface hover:border-white hover:bg-surface-high',
    selected:
      'bg-seat-selected text-white font-bold border-seat-selected shadow-glow-seat scale-105',
    held:
      'bg-amber-500/25 text-amber-200 cursor-not-allowed border-amber-400/50',
    booked:
      'bg-seat-booked text-white/70 cursor-not-allowed border-transparent',
    disabled:
      'bg-white/5 text-outline/40 cursor-not-allowed border-white/10 line-through',
  };

  return (
    <button
      type="button"
      disabled={isUnavailable}
      onClick={onClick}
      className={cn(
        'size-7 sm:size-8 border rounded-t-md rounded-b-xs text-[10px] font-headline flex items-center justify-center transition-all cursor-pointer select-none',
        statusVariants[normalized] || statusVariants.available,
        className
      )}
      title={
        normalized === 'booked'
          ? `Ghế ${seatId} (Ghế đã đặt)`
          : normalized === 'held'
          ? `Ghế ${seatId} (Đang giữ ghế)`
          : normalized === 'disabled'
          ? `Ghế ${seatId} (Ghế bảo trì / tạm khóa)`
          : `Ghế ${seatId} - ${price.toLocaleString('vi-VN')}đ`
      }
    >
      {seatId.slice(1)}
    </button>
  );
};
