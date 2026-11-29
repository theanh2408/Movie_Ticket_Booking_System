export const ADMIN_NAV_ITEMS = [
  {
    path: '/admin/dashboard',
    label: 'Tổng quan & Báo cáo',
    shortLabel: 'Tổng quan',
    icon: 'dashboard',
    allowedRoles: ['ADMIN', 'MANAGER'],
  },
  {
    path: '/admin/bookings',
    label: 'Quầy vé & Đơn đặt',
    shortLabel: 'Quầy vé',
    icon: 'point_of_sale',
    allowedRoles: ['ADMIN', 'MANAGER', 'STAFF'],
  },
  {
    path: '/admin/showtimes',
    label: 'Quản lý Suất chiếu',
    shortLabel: 'Suất chiếu',
    icon: 'schedule',
    allowedRoles: ['ADMIN', 'MANAGER', 'STAFF'],
  },
  {
    path: '/admin/movies',
    label: 'Quản lý Phim',
    shortLabel: 'Phim',
    icon: 'movie',
    allowedRoles: ['ADMIN', 'MANAGER', 'STAFF'],
  },
  {
    path: '/admin/rooms',
    label: 'Rạp, Phòng & Ghế',
    shortLabel: 'Phòng & Ghế',
    icon: 'meeting_room',
    allowedRoles: ['ADMIN', 'MANAGER', 'STAFF'],
  },
  {
    path: '/admin/promotions',
    label: 'Khuyến mãi',
    shortLabel: 'Khuyến mãi',
    icon: 'local_offer',
    allowedRoles: ['ADMIN', 'MANAGER', 'STAFF'],
  },
  {
    path: '/admin/accounts',
    label: 'Tài khoản & Nhân sự',
    shortLabel: 'Tài khoản',
    icon: 'group',
    allowedRoles: ['ADMIN', 'MANAGER', 'STAFF'],
  },
  {
    path: '/admin/profile',
    label: 'Hồ sơ cá nhân',
    shortLabel: 'Hồ sơ',
    icon: 'manage_accounts',
    allowedRoles: ['ADMIN', 'MANAGER', 'STAFF'],
  },
];

export const ROLE_LABELS = {
  ADMIN: 'Quản trị viên',
  MANAGER: 'Quản lý rạp',
  STAFF: 'Nhân viên quầy',
  CUSTOMER: 'Khách hàng',
};
