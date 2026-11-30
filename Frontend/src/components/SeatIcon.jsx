import { cn } from '../lib/cn';

export const SeatIcon = ({
  seatId,
  status = 'Available', // 'Available' | 'Selected' | 'Held' | 'Booked' | 'Disabled'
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
  const isDisabledStatus = normalized === 'disabled';
  const isUnavailable = isBooked || isHeld || isDisabledStatus;
  const isDisabled = isUnavailable || disabled;

  const statusVariants = {
    available:
      'bg-white border-gray-300 text-gray-700 hover:border-[#005198] hover:bg-blue-50 cursor-pointer',
    selected:
      'bg-[#005198] border-[#005198] text-white font-semibold shadow-sm hover:bg-[#337ABF] cursor-pointer',
    held:
      'bg-amber-50 border-amber-400 text-amber-700 cursor-not-allowed',
    booked:
      'bg-[#FC2802] border-[#FC2802] text-white cursor-not-allowed',
    disabled:
      'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed line-through',
  };

  // Tooltip: với ghế Held của người khác KHÔNG hiển thị thời gian hết hạn giữ hay thông tin định danh
  const tooltipText = isBooked
    ? `Ghế ${seatId} - Đã được đặt`
    : isDisabledStatus
    ? `Ghế ${seatId} - Ghế bảo trì / tạm khóa`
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
        'w-10 h-10 sm:w-11 sm:h-11 border rounded-lg text-xs sm:text-sm font-headline flex items-center justify-center transition-all duration-200 select-none',
        statusVariants[normalized] || statusVariants.available,
        isDisabled ? 'cursor-not-allowed' : 'cursor-pointer',
        isRecentlyChanged && 'seat-status-changed',
        className
      )}
      title={tooltipText}
    >
      {seatColumnLabel}
    </button>
  );
};
