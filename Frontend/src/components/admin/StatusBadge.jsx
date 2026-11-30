import { cn } from '../../lib/cn';

const STATUS_STYLE_MAP = {
  // General & Account
  ACTIVE: {
    label: 'Hoạt động',
    icon: 'check_circle',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  INACTIVE: {
    label: 'Tạm dừng',
    icon: 'pause_circle',
    classes: 'bg-slate-500/20 text-slate-300 border-slate-400/30',
  },
  LOCKED: {
    label: 'Đã khóa',
    icon: 'lock',
    classes: 'bg-red-500/15 text-red-300 border-red-500/35',
  },
  MAINTENANCE: {
    label: 'Bảo trì',
    icon: 'build',
    classes: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },

  // Movie Status
  NOW_SHOWING: {
    label: 'Đang chiếu',
    icon: 'play_circle',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  COMING_SOON: {
    label: 'Sắp chiếu',
    icon: 'upcoming',
    classes: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  },
  UPCOMING: {
    label: 'Sắp chiếu',
    icon: 'upcoming',
    classes: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  },
  ENDED: {
    label: 'Ngừng chiếu',
    icon: 'stop_circle',
    classes: 'bg-slate-500/20 text-slate-300 border-slate-400/30',
  },

  // Showtime Status
  OPEN: {
    label: 'Đang mở bán',
    icon: 'event_available',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  CLOSED: {
    label: 'Đã đóng',
    icon: 'event_busy',
    classes: 'bg-slate-500/20 text-slate-300 border-slate-400/30',
  },
  CANCELLED: {
    label: 'Đã hủy',
    icon: 'cancel',
    classes: 'bg-red-500/15 text-red-300 border-red-500/35',
  },

  // Booking / Payment / Invoice / Ticket / QR
  PAID: {
    label: 'Đã thanh toán',
    icon: 'verified',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  SUCCESS: {
    label: 'Thành công',
    icon: 'check_circle',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  PENDING: {
    label: 'Chờ thanh toán',
    icon: 'hourglass_top',
    classes: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  FAILED: {
    label: 'Giao dịch lỗi',
    icon: 'error',
    classes: 'bg-red-500/15 text-red-300 border-red-500/35',
  },
  EXPIRED: {
    label: 'Hết hạn giữ ghế',
    icon: 'timer_off',
    classes: 'bg-slate-500/20 text-slate-300 border-slate-400/30',
  },
  REFUNDED: {
    label: 'Đã hoàn tiền',
    icon: 'currency_exchange',
    classes: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  },
  REFUNDPENDING: {
    label: 'Chờ hoàn tiền',
    icon: 'currency_exchange',
    classes: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  REFUND_PENDING: {
    label: 'Chờ hoàn tiền',
    icon: 'currency_exchange',
    classes: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  ISSUED: {
    label: 'Đã phát hành',
    icon: 'receipt_long',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  UNUSED: {
    label: 'Chưa sử dụng',
    icon: 'confirmation_number',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  USED: {
    label: 'Đã sử dụng',
    icon: 'check_circle',
    classes: 'bg-slate-500/20 text-slate-300 border-slate-400/30',
  },
  EXPIRED_PROMO: {
    label: 'Đã hết hạn',
    icon: 'event_busy',
    classes: 'bg-red-500/15 text-red-300 border-red-500/35',
  },
  VALID: {
    label: 'Vé hợp lệ',
    icon: 'confirmation_number',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  PRINTED: {
    label: 'Đã in vé',
    icon: 'print',
    classes: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  },
  HELD: {
    label: 'Đang giữ chỗ',
    icon: 'lock_clock',
    classes: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  Active: {
    label: 'QR Khả dụng',
    icon: 'qr_code_2',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  Revoked: {
    label: 'QR Đã thu hồi',
    icon: 'qr_code_scanner',
    classes: 'bg-red-500/15 text-red-300 border-red-500/35',
  },

  // Roles
  ADMIN: {
    label: 'Admin',
    icon: 'shield_person',
    classes: 'bg-primary/20 text-primary-light border-primary/40',
  },
  MANAGER: {
    label: 'Quản lý rạp',
    icon: 'storefront',
    classes: 'bg-amber-500/15 text-secondary border-secondary/40',
  },
  STAFF: {
    label: 'Nhân viên',
    icon: 'badge',
    classes: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  },
  CUSTOMER: {
    label: 'Khách hàng',
    icon: 'person',
    classes: 'bg-slate-500/20 text-slate-200 border-slate-400/30',
  },

  // Age Rating
  P: { label: 'P · Mọi lứa tuổi', icon: 'family_restroom', classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
  K: { label: 'K · Dưới 13t có phụ huynh', icon: 'escalator_warning', classes: 'bg-sky-500/15 text-sky-300 border-sky-500/35' },
  C13: { label: 'C13 · Từ 13+', icon: '13mp', classes: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
  T13: { label: 'T13 · Từ 13+', icon: '13mp', classes: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
  C16: { label: 'C16 · Từ 16+', icon: '16mp', classes: 'bg-orange-500/15 text-orange-300 border-orange-500/35' },
  T16: { label: 'T16 · Từ 16+', icon: '16mp', classes: 'bg-orange-500/15 text-orange-300 border-orange-500/35' },
  C18: { label: 'C18 · Từ 18+', icon: '18_up_rating', classes: 'bg-red-500/20 text-red-300 border-red-500/40' },
  T18: { label: 'T18 · Từ 18+', icon: '18_up_rating', classes: 'bg-red-500/20 text-red-300 border-red-500/40' },
};

export const StatusBadge = ({ status, label, icon, className = '', size = 'sm' }) => {
  const cfg =
    STATUS_STYLE_MAP[status] ||
    STATUS_STYLE_MAP[String(status || '').toUpperCase()] || {
      label: status || '—',
      icon: 'info',
      classes: 'bg-white/10 text-on-surface border-white/15',
    };

  const finalLabel = label || cfg.label;
  const finalIcon = icon || cfg.icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-medium leading-none shrink-0',
        size === 'xs' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs',
        cfg.classes,
        className
      )}
    >
      <span className="material-symbols-outlined text-[14px] shrink-0" aria-hidden="true">
        {finalIcon}
      </span>
      <span>{finalLabel}</span>
    </span>
  );
};
