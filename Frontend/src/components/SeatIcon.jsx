import { cn } from '../lib/cn';

export const SeatIcon = ({
  seatId,
  status = 'Available', // 'Available' | 'Selected' | 'Held' | 'Booked'
  heldByMe = false,
  price = 95000,
  disabled = false,
  isRecentlyChanged = false,
  onClick,
  className = '',
}) => {
  const normalized = String(status || 'Available').toLowerCase();
  const isSelected = normalized === 'selected';
  const isHeld = normalized === 'held';
  const isBooked = normalized === 'booked';
  const isUnavailable = isBooked || isHeld;
  const isDisabled = isUnavailable || disabled;

  const statusVariants = {
    available:
      'bg-seat-available border-white/20 text-on-surface hover:border-white hover:bg-surface-high',
    selected:
      'bg-seat-selected text-white font-bold border-seat-selected shadow-glow-seat scale-105',
    held:
      'bg-amber-500/25 text-amber-200 border-amber-400/60 cursor-not-allowed',
    booked:
      'bg-seat-booked text-white/70 border-transparent cursor-not-allowed',
  };

  // Tooltip: với ghế Held của người khác KHÔNG hiển thị thời gian hết hạn giữ hay thông tin định danh
  const tooltipText = isBooked
    ? `Ghế ${seatId} - Đã được đặt`
    : isHeld
    ? heldByMe
      ? `Ghế ${seatId} - Đang được giữ trong phiên thanh toán của bạn`
      : 'Đang được người khác giữ, có thể trống lại sau'
    : isSelected
    ? `Ghế ${seatId} (Đang chọn) - ${price.toLocaleString('vi-VN')}đ`
    : `Ghế ${seatId} - ${price.toLocaleString('vi-VN')}đ`;

  const seatColumnLabel = String(seatId || '').slice(1);

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={onClick}
      aria-label={tooltipText}
      aria-pressed={isSelected}
      className={cn(
        'size-7 sm:size-8 border rounded-t-md rounded-b-xs text-[10px] font-headline flex items-center justify-center transition-all duration-300 select-none',
        isDisabled ? 'cursor-not-allowed' : 'cursor-pointer',
        statusVariants[normalized] || statusVariants.available,
        isRecentlyChanged && 'seat-status-changed',
        className
      )}
      title={tooltipText}
    >
      {seatColumnLabel}
    </button>
  );
};
