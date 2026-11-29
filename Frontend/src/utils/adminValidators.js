import { computeEndHour, formatDateVN, timeToMinutes } from './adminFormatters';

export const ALLOWED_AGE_RATINGS = ['P', 'K', 'C13', 'C16', 'C18', 'T13', 'T16', 'T18'];
export const ALLOWED_MOVIE_STATUSES = ['NOW_SHOWING', 'COMING_SOON', 'UPCOMING', 'ENDED'];

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function isValidVNPhone(phone) {
  return /^0\d{9,10}$/.test(String(phone || '').trim());
}

export function isValidUrlOrUploadPath(value) {
  const v = String(value || '').trim();
  if (!v || v.length > 500) return false;
  if (v.startsWith('/uploads/') || v.startsWith('uploads/')) return true;
  try {
    const uri = new URL(v);
    return (uri.protocol === 'http:' || uri.protocol === 'https:') && Boolean(uri.host);
  } catch {
    return false;
  }
}

export function validateMovieForm(values) {
  const errors = {};
  const title = String(values.Title || '').trim();
  if (!title) {
    errors.Title = 'Tên phim không được để trống.';
  } else if (title.length > 255) {
    errors.Title = 'Tên phim tối đa 255 ký tự.';
  }

  const duration = Number(values.Duration);
  if (!values.Duration || Number.isNaN(duration) || !Number.isInteger(duration)) {
    errors.Duration = 'Thời lượng phải là số nguyên (phút).';
  } else if (duration < 30 || duration > 360) {
    errors.Duration = 'Thời lượng phim hợp lệ từ 30 đến 360 phút.';
  }

  if (!ALLOWED_AGE_RATINGS.includes(values.AgeRating)) {
    errors.AgeRating = 'Vui lòng chọn phân loại độ tuổi hợp lệ.';
  }

  if (!ALLOWED_MOVIE_STATUSES.includes(values.Status)) {
    errors.Status = 'Vui lòng chọn trạng thái phim.';
  }

  if (!values.ReleaseDate) {
    errors.ReleaseDate = 'Vui lòng chọn ngày khởi chiếu.';
  }

  if (!isValidUrlOrUploadPath(values.PosterURL)) {
    errors.PosterURL = 'PosterURL phải là đường dẫn http(s):// hợp lệ hoặc /uploads/...';
  }

  if (!isValidUrlOrUploadPath(values.TrailerURL)) {
    errors.TrailerURL = 'TrailerURL phải là đường dẫn http(s):// hợp lệ hoặc /uploads/...';
  }

  if (!Array.isArray(values.GenreIDs) || values.GenreIDs.length === 0) {
    errors.GenreIDs = 'Vui lòng chọn ít nhất 1 thể loại phim.';
  }

  return errors;
}

export function validateCinemaForm(values, existingCinemas = [], editingId = null) {
  const errors = {};
  const name = String(values.CinemaName || '').trim();
  if (!name) {
    errors.CinemaName = 'Tên cụm rạp không được để trống.';
  } else if (name.length > 150) {
    errors.CinemaName = 'Tên cụm rạp tối đa 150 ký tự.';
  } else {
    const duplicate = existingCinemas.some(
      (c) => c.CinemaID !== editingId && c.CinemaName.trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      errors.CinemaName = 'Tên cụm rạp đã tồn tại.';
    }
  }

  const address = String(values.Address || '').trim();
  if (!address) {
    errors.Address = 'Địa chỉ cụm rạp không được để trống.';
  } else if (address.length > 255) {
    errors.Address = 'Địa chỉ tối đa 255 ký tự.';
  }

  return errors;
}

export function validateRoomForm(values, existingRooms = [], editingId = null) {
  const errors = {};
  const cinemaId = Number(values.CinemaID);
  if (!cinemaId) {
    errors.CinemaID = 'Vui lòng chọn cụm rạp trực thuộc.';
  }

  const name = String(values.RoomName || '').trim();
  if (!name) {
    errors.RoomName = 'Tên phòng chiếu không được để trống.';
  } else if (name.length > 100) {
    errors.RoomName = 'Tên phòng chiếu tối đa 100 ký tự.';
  } else if (cinemaId) {
    const duplicate = existingRooms.some(
      (r) =>
        r.RoomID !== editingId &&
        Number(r.CinemaID) === cinemaId &&
        r.RoomName.trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      errors.RoomName = 'Tên phòng đã tồn tại trong cụm rạp này. Vui lòng đặt tên khác.';
    }
  }

  const rowsCount = Number(values.rowsCount);
  const colsCount = Number(values.colsCount);
  if (!editingId || values.allowMatrixEdit) {
    if (!Number.isInteger(rowsCount) || rowsCount < 1 || rowsCount > 15) {
      errors.rowsCount = 'Số hàng ghế phải từ 1 đến 15 (A–O).';
    }
    if (!Number.isInteger(colsCount) || colsCount < 4 || colsCount > 20) {
      errors.colsCount = 'Số cột ghế phải từ 4 đến 20.';
    }
  }

  return errors;
}

export function validateShowtimeForm({
  values,
  movies,
  rooms,
  existingShowtimes,
  editingId = null,
}) {
  const errors = {};
  const movie = movies.find((m) => Number(m.MovieID) === Number(values.MovieID));
  const room = rooms.find((r) => Number(r.RoomID) === Number(values.RoomID));

  if (!movie) {
    errors.MovieID = 'Vui lòng chọn phim.';
  } else if (movie.Status === 'ENDED') {
    errors.MovieID = 'Không thể tạo suất chiếu cho phim đã ngừng chiếu (ENDED).';
  }

  if (!room) {
    errors.RoomID = 'Vui lòng chọn phòng chiếu.';
  } else if (room.Status !== 'ACTIVE') {
    errors.RoomID = 'Phòng chiếu đang bảo trì, không thể xếp lịch mới.';
  }

  if (!values.Date) {
    errors.Date = 'Vui lòng chọn ngày chiếu.';
  } else if (movie?.ReleaseDate && values.Date < movie.ReleaseDate) {
    errors.Date = `Không thể xếp lịch trước ngày khởi chiếu (${formatDateVN(movie.ReleaseDate)}).`;
  }

  if (!values.Start_hour) {
    errors.Start_hour = 'Vui lòng chọn giờ bắt đầu.';
  }

  const basePrice = Number(values.BasePrice);
  if (!values.BasePrice || Number.isNaN(basePrice) || basePrice < 20000) {
    errors.BasePrice = 'Giá vé cơ bản phải từ 20.000 đ trở lên.';
  }

  if (values.Date && values.Start_hour && !errors.Date && !errors.Start_hour) {
    const candidateStart = new Date(`${values.Date}T${values.Start_hour}:00`);
    const minAllowed = new Date(Date.now() + 30 * 60 * 1000);
    if (!Number.isNaN(candidateStart.getTime()) && candidateStart < minAllowed) {
      errors.Start_hour = 'Giờ chiếu phải cách thời điểm hiện tại ít nhất 30 phút.';
    }
  }

  if (movie && room && values.Date && values.Start_hour && !errors.Start_hour) {
    const newStartMins = timeToMinutes(values.Start_hour);
    const newEndMins = newStartMins + (Number(movie.Duration) || 120) + 15;

    const sameRoomDay = existingShowtimes.filter(
      (s) =>
        s.ShowtimeID !== editingId &&
        Number(s.RoomID) === Number(room.RoomID) &&
        s.Date === values.Date &&
        s.Status !== 'CANCELLED'
    );

    for (const existing of sameRoomDay) {
      const existingMovie = movies.find((m) => Number(m.MovieID) === Number(existing.MovieID));
      const exStart = timeToMinutes(existing.Start_hour);
      const exEnd = exStart + (Number(existingMovie?.Duration) || 120) + 15;
      if (newStartMins < exEnd && newEndMins > exStart) {
        const endStr = computeEndHour(existing.Start_hour, existingMovie?.Duration || 120);
        errors.Start_hour = `Trùng lịch với "${existingMovie?.Title || 'Suất chiếu khác'}" (${existing.Start_hour.slice(0, 5)} – ${endStr}, đã gồm 15 phút dọn phòng).`;
        break;
      }
    }
  }

  return errors;
}

export function validatePromotionForm(values, existingPromotions = [], editingId = null) {
  const errors = {};
  const code = String(values.Code || '').trim().toUpperCase();
  if (!code) {
    errors.Code = 'Mã khuyến mãi không được để trống.';
  } else if (!/^[A-Z0-9_-]{3,50}$/.test(code)) {
    errors.Code = 'Mã chỉ gồm chữ hoa, số, gạch dưới/ngang (3–50 ký tự).';
  } else {
    const duplicate = existingPromotions.some(
      (p) => p.PromotionID !== editingId && String(p.Code).toUpperCase() === code
    );
    if (duplicate) {
      errors.Code = 'Mã khuyến mãi đã tồn tại trong hệ thống.';
    }
  }

  if (!String(values.PromotionName || '').trim()) {
    errors.PromotionName = 'Tên chương trình không được để trống.';
  }

  const discountVal = Number(values.DiscountValue);
  if (!values.DiscountValue || Number.isNaN(discountVal) || discountVal <= 0) {
    errors.DiscountValue = 'Giá trị giảm phải lớn hơn 0.';
  } else if (values.DiscountType === 'PERCENT' && discountVal > 100) {
    errors.DiscountValue = 'Phần trăm giảm không được vượt quá 100%.';
  }

  if (values.DiscountType === 'PERCENT') {
    const maxDiscount = Number(values.MaxDiscountAmount);
    if (!values.MaxDiscountAmount || Number.isNaN(maxDiscount) || maxDiscount <= 0) {
      errors.MaxDiscountAmount = 'Vui lòng nhập mức giảm tối đa (> 0 đ) cho mã theo %.';
    }
  }

  if (values.MinOrderAmount !== '' && values.MinOrderAmount !== null && Number(values.MinOrderAmount) < 0) {
    errors.MinOrderAmount = 'Đơn tối thiểu không được âm.';
  }

  if (!values.StartDate) {
    errors.StartDate = 'Vui lòng chọn thời gian bắt đầu.';
  }
  if (!values.EndDate) {
    errors.EndDate = 'Vui lòng chọn thời gian kết thúc.';
  } else if (values.StartDate && new Date(values.EndDate) <= new Date(values.StartDate)) {
    errors.EndDate = 'Ngày kết thúc phải sau ngày bắt đầu.';
  }

  if (values.UsageLimit !== '' && values.UsageLimit !== null && Number(values.UsageLimit) < 1) {
    errors.UsageLimit = 'Tổng lượt sử dụng tối thiểu là 1.';
  }

  if (values.UsagePerCustomer !== '' && values.UsagePerCustomer !== null && Number(values.UsagePerCustomer) < 1) {
    errors.UsagePerCustomer = 'Lượt mỗi khách hàng tối thiểu là 1.';
  }

  return errors;
}

export function validateAccountForm(values, existingAccounts = [], editingId = null, requirePassword = true) {
  const errors = {};
  const fullName = String(values.FullName || '').trim();
  if (!fullName || fullName.length < 2 || fullName.length > 100) {
    errors.FullName = 'Họ tên phải từ 2 đến 100 ký tự.';
  }

  const email = String(values.Email || '').trim().toLowerCase();
  if (!isValidEmail(email)) {
    errors.Email = 'Email không đúng định dạng.';
  } else {
    const duplicate = existingAccounts.some(
      (a) => a.UserID !== editingId && String(a.Email || '').trim().toLowerCase() === email
    );
    if (duplicate) {
      errors.Email = 'Email này đã được sử dụng bởi tài khoản khác.';
    }
  }

  if (!isValidVNPhone(values.Phone)) {
    errors.Phone = 'Số điện thoại phải bắt đầu bằng 0 và gồm 10–11 chữ số.';
  }

  if (values.DOB) {
    const dobDate = new Date(values.DOB);
    if (Number.isNaN(dobDate.getTime()) || dobDate > new Date()) {
      errors.DOB = 'Ngày sinh không hợp lệ (không được ở tương lai).';
    }
  }

  if ((values.Role === 'MANAGER' || values.Role === 'STAFF') && !values.cinemaId) {
    errors.cinemaId = 'Vui lòng chọn cụm rạp trực thuộc.';
  }

  if (requirePassword || values.password) {
    const pwd = String(values.password || '');
    if (pwd.length < 8) {
      errors.password = 'Mật khẩu phải có ít nhất 8 ký tự.';
    }
  }

  return errors;
}

export function validatePasswordChangeForm(values, expectedCurrentPassword) {
  const errors = {};
  if (!values.currentPassword) {
    errors.currentPassword = 'Vui lòng nhập mật khẩu hiện tại.';
  } else if (expectedCurrentPassword && values.currentPassword !== expectedCurrentPassword) {
    errors.currentPassword = 'Mật khẩu hiện tại không chính xác.';
  }

  const nextPwd = String(values.newPassword || '');
  if (nextPwd.length < 8) {
    errors.newPassword = 'Mật khẩu mới phải từ 8 ký tự trở lên.';
  } else if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(nextPwd)) {
    errors.newPassword = 'Mật khẩu mới cần gồm chữ hoa, chữ thường và chữ số.';
  }

  if (values.confirmPassword !== values.newPassword) {
    errors.confirmPassword = 'Mật khẩu xác nhận không khớp.';
  }

  return errors;
}
