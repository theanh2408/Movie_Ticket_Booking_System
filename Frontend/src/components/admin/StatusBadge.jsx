import { cn } from '../../lib/cn';

const TONE = {
  positive: {
    dot: 'bg-emerald-500',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  },
  info: {
    dot: 'bg-[#005198]',
    classes: 'bg-sky-50 text-[#005198] border-sky-200/70',
  },
  warning: {
    dot: 'bg-amber-500',
    classes: 'bg-amber-50 text-amber-700 border-amber-200/70',
  },
  danger: {
    dot: 'bg-rose-500',
    classes: 'bg-rose-50 text-rose-700 border-rose-200/70',
  },
  neutral: {
    dot: 'bg-gray-400',
    classes: 'bg-gray-100 text-gray-600 border-gray-200/70',
  },
};

const STATUS_STYLE_MAP = {
  // General & Account
  ACTIVE: { label: 'Hoạt động', ...TONE.positive },
  INACTIVE: { label: 'Tạm dừng', ...TONE.neutral },
  LOCKED: { label: 'Đã khóa', ...TONE.danger },
  MAINTENANCE: { label: 'Bảo trì', ...TONE.warning },

  // Movie Status
  NOW_SHOWING: { label: 'Đang chiếu', ...TONE.positive },
  COMING_SOON: { label: 'Sắp chiếu', ...TONE.info },
  UPCOMING: { label: 'Sắp chiếu', ...TONE.info },
  ENDED: { label: 'Ngừng chiếu', ...TONE.neutral },

  // Showtime Status
  OPEN: { label: 'Đang mở bán', ...TONE.positive },
  CLOSED: { label: 'Đã đóng', ...TONE.neutral },
  CANCELLED: { label: 'Đã hủy', ...TONE.danger },

  // Booking / Payment / Invoice / Ticket / QR
  PAID: { label: 'Đã thanh toán', ...TONE.positive },
  SUCCESS: { label: 'Thành công', ...TONE.positive },
  PENDING: { label: 'Chờ thanh toán', ...TONE.warning },
  FAILED: { label: 'Giao dịch lỗi', ...TONE.danger },
  EXPIRED: { label: 'Hết hạn dùng', ...TONE.neutral },
  REFUNDED: { label: 'Đã hoàn tiền', ...TONE.info },
  REFUNDPENDING: { label: 'Chờ hoàn tiền', ...TONE.warning },
  REFUND_PENDING: { label: 'Chờ hoàn tiền', ...TONE.warning },
  ISSUED: { label: 'Đã phát hành', ...TONE.positive },
  UNUSED: { label: 'Chưa sử dụng', ...TONE.positive },
  USED: { label: 'Đã sử dụng', ...TONE.neutral },
  EXPIRED_PROMO: { label: 'Đã hết hạn', ...TONE.danger },
  VALID: { label: 'Vé hợp lệ', ...TONE.positive },
  PRINTED: { label: 'Đã in vé', ...TONE.info },
  HELD: { label: 'Đang giữ chỗ', ...TONE.warning },
  Active: { label: 'QR khả dụng', ...TONE.positive },
  Revoked: { label: 'QR đã thu hồi', ...TONE.danger },

  // Roles
  ADMIN: { label: 'Admin', kind: 'pill', classes: 'bg-rose-50 text-rose-700 border-rose-200/70' },
  MANAGER: { label: 'Quản lý rạp', kind: 'pill', classes: 'bg-amber-50 text-amber-700 border-amber-200/70' },
  STAFF: { label: 'Nhân viên', kind: 'pill', classes: 'bg-sky-50 text-[#005198] border-sky-200/70' },
  CUSTOMER: { label: 'Khách hàng', kind: 'pill', classes: 'bg-gray-100 text-gray-600 border-gray-200/70' },

  // Age Rating — pastel light-mode pill, ultra-fine border, no redundant icon
  P: {
    label: 'P · Mọi lứa tuổi',
    title: 'Phổ biến với mọi độ tuổi',
    kind: 'pill',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  },
  K: {
    label: 'K · Dưới 13t',
    title: 'Dưới 13 tuổi cần có phụ huynh đi kèm',
    kind: 'pill',
    classes: 'bg-sky-50 text-sky-700 border-sky-200/70',
  },
  C13: {
    label: 'C13 · 13+',
    title: 'Phim dành cho khán giả từ đủ 13 tuổi trở lên',
    kind: 'pill',
    classes: 'bg-amber-50 text-amber-700 border-amber-200/70',
  },
  T13: {
    label: 'T13 · 13+',
    title: 'Phim dành cho khán giả từ đủ 13 tuổi trở lên',
    kind: 'pill',
    classes: 'bg-amber-50 text-amber-700 border-amber-200/70',
  },
  C16: {
    label: 'C16 · 16+',
    title: 'Phim dành cho khán giả từ đủ 16 tuổi trở lên',
    kind: 'pill',
    classes: 'bg-orange-50 text-orange-700 border-orange-200/70',
  },
  T16: {
    label: 'T16 · 16+',
    title: 'Phim dành cho khán giả từ đủ 16 tuổi trở lên',
    kind: 'pill',
    classes: 'bg-orange-50 text-orange-700 border-orange-200/70',
  },
  C18: {
    label: 'C18 · 18+',
    title: 'Phim dành cho khán giả từ đủ 18 tuổi trở lên',
    kind: 'pill',
    classes: 'bg-rose-50 text-rose-700 border-rose-200/70',
  },
  T18: {
    label: 'T18 · 18+',
    title: 'Phim dành cho khán giả từ đủ 18 tuổi trở lên',
    kind: 'pill',
    classes: 'bg-rose-50 text-rose-700 border-rose-200/70',
  },
};

export const StatusBadge = ({ status, label, className = '', size = 'sm' }) => {
  const cfg =
    STATUS_STYLE_MAP[status] ||
    STATUS_STYLE_MAP[String(status || '').toUpperCase()] || {
      label: status || '—',
      ...TONE.neutral,
    };

  const finalLabel = label || cfg.label;
  const showDot = cfg.kind !== 'pill';

  return (
    <span
      title={cfg.title}
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-medium leading-none shrink-0',
        size === 'xs' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs',
        cfg.classes,
        className
      )}
    >
      {showDot && (
        <span
          className={cn('size-1.5 rounded-full shrink-0', cfg.dot || 'bg-gray-400')}
          aria-hidden="true"
        />
      )}
      <span>{finalLabel}</span>
    </span>
  );
};
