import { cn } from '../lib/cn';

/**
 * Nút chọn suất chiếu dùng chung giữa MovieDetail và Showtime.
 * Chỉ hiển thị giờ bắt đầu (VD: 09:30, 14:00, 19:30), giữ nguyên style từ MovieDetail.jsx.
 */
export const ShowtimeSlotButton = ({
  time,
  onClick,
  className = '',
  ariaLabel,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel || `Chọn suất chiếu lúc ${time}`}
      className={cn(
        'min-w-[76px] px-4 py-2 rounded-lg bg-[#F8F8F8] border border-gray-300 text-sm sm:text-base font-bold text-gray-900 hover:border-[#005198] hover:bg-[#005198] hover:text-white active:scale-95 transition-all cursor-pointer',
        className
      )}
    >
      {time}
    </button>
  );
};

export default ShowtimeSlotButton;
