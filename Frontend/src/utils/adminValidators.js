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

const POSTER_ALLOWED_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];
const TRAILER_ALLOWED_EXTS = ['.mp4', '.webm', '.mov'];
const MAX_POSTER_BYTES = 5 * 1024 * 1024;
const MAX_TRAILER_BYTES = 100 * 1024 * 1024;

function getFileExt(fileName) {
  const name = String(fileName || '').trim().toLowerCase();
  const dotIdx = name.lastIndexOf('.');
  return dotIdx >= 0 ? name.slice(dotIdx) : '';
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

  if (!values.ReleaseDate) {
    errors.ReleaseDate = 'Vui lòng chọn ngày khởi chiếu.';
  }

  if (values.posterMode === 'file') {
    const file = values.PosterFile;
    if (!file) {
      errors.PosterURL = 'Vui lòng chọn file ảnh Poster từ thiết bị.';
    } else if (!POSTER_ALLOWED_EXTS.includes(getFileExt(file.name))) {
      errors.PosterURL = 'Ảnh Poster chỉ hỗ trợ định dạng .jpg, .jpeg, .png, .webp.';
    } else if (file.size > MAX_POSTER_BYTES) {
      errors.PosterURL = 'Dung lượng ảnh Poster không được vượt quá 5MB.';
    }
  } else if (!isValidUrlOrUploadPath(values.PosterURL)) {
    errors.PosterURL = 'PosterURL phải là đường dẫn http(s):// hợp lệ hoặc /uploads/...';
  }

  if (values.trailerMode === 'file') {
    const file = values.TrailerFile;
    if (!file) {
      errors.TrailerURL = 'Vui lòng chọn file video Trailer từ thiết bị.';
    } else if (!TRAILER_ALLOWED_EXTS.includes(getFileExt(file.name))) {
      errors.TrailerURL = 'Video Trailer chỉ hỗ trợ định dạng .mp4, .webm, .mov.';
    } else if (file.size > MAX_TRAILER_BYTES) {
      errors.TrailerURL = 'Dung lượng video Trailer không được vượt quá 100MB.';
    }
  } else if (!isValidUrlOrUploadPath(values.TrailerURL)) {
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
    errors.CinemaName = 'Tên rạp không được để trống.';
  } else if (name.length > 150) {
    errors.CinemaName = 'Tên rạp tối đa 150 ký tự.';
  } else {
    const duplicate = existingCinemas.some(
      (c) => c.CinemaID !== editingId && c.CinemaName.trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      errors.CinemaName = 'Tên rạp đã tồn tại.';
    }
  }

  const address = String(values.Address || '').trim();
  if (!address) {
    errors.Address = 'Địa chỉ rạp không được để trống.';
  } else if (address.length > 255) {
    errors.Address = 'Địa chỉ tối đa 255 ký tự.';
  }

  return errors;
}

export function validateRoomForm(values, existingRooms = [], editingId = null) {
  const errors = {};
  const cinemaId = Number(values.CinemaID);
  if (!cinemaId) {
    errors.CinemaID = 'Vui lòng chọn rạp trực thuộc.';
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
      errors.RoomName = 'Tên phòng đã tồn tại trong rạp này. Vui lòng đặt tên khác.';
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
  } else if (movie.Status === 'ENDED' || movie.Status === 'INACTIVE') {
    errors.MovieID = 'Không thể tạo suất chiếu cho phim đã ngừng chiếu hoặc tạm dừng.';
  } else if (!movie.Duration || Number(movie.Duration) <= 0) {
    errors.MovieID = 'Phim chưa có thời lượng hợp lệ nên không thể xếp lịch.';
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

export function validatePromotionForm(values) {
  const errors = {};
  const name = String(values.Name || '').trim();
  if (!name) {
    errors.Name = 'Tên chương trình không được để trống.';
  } else if (name.length > 200) {
    errors.Name = 'Tên chương trình tối đa 200 ký tự.';
  }

  if (!values.StartDate) {
    errors.StartDate = 'Vui lòng chọn ngày bắt đầu.';
  }
  if (!values.EndDate) {
    errors.EndDate = 'Vui lòng chọn ngày kết thúc.';
  } else if (values.StartDate && values.EndDate < values.StartDate) {
    errors.EndDate = 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.';
  }

  return errors;
}

export function validatePromotionRuleForm(values) {
  const errors = {};
  const allowedTypes = ['PERCENT', 'FIXED', 'FIXED_PRICE'];
  if (!allowedTypes.includes(values.DiscountType)) {
    errors.DiscountType = 'Loại giảm giá chỉ nhận PERCENT, FIXED hoặc FIXED_PRICE.';
  }

  const discountVal = Number(values.DiscountValue);
  if (values.DiscountValue === '' || values.DiscountValue === null || Number.isNaN(discountVal) || discountVal <= 0) {
    errors.DiscountValue = 'Giá trị giảm phải lớn hơn 0.';
  } else if (values.DiscountType === 'PERCENT' && discountVal > 100) {
    errors.DiscountValue = 'Phần trăm giảm không được vượt quá 100%.';
  }

  if (values.MaxDiscount !== '' && values.MaxDiscount !== null && values.MaxDiscount !== undefined) {
    const maxDisc = Number(values.MaxDiscount);
    if (Number.isNaN(maxDisc) || maxDisc < 0) {
      errors.MaxDiscount = 'Mức giảm tối đa không được âm.';
    }
  }

  if (values.MinTickets !== '' && values.MinTickets !== null && values.MinTickets !== undefined) {
    const minT = Number(values.MinTickets);
    if (!Number.isInteger(minT) || minT < 1) {
      errors.MinTickets = 'Số lượng vé tối thiểu phải là số nguyên >= 1.';
    }
  }

  if (values.MinOrderAmount !== '' && values.MinOrderAmount !== null && values.MinOrderAmount !== undefined) {
    const minOrd = Number(values.MinOrderAmount);
    if (Number.isNaN(minOrd) || minOrd < 0) {
      errors.MinOrderAmount = 'Giá trị đơn tối thiểu không được âm.';
    }
  }

  if (values.DayOfWeek !== '' && values.DayOfWeek !== null && values.DayOfWeek !== undefined) {
    const dow = Number(values.DayOfWeek);
    if (!Number.isInteger(dow) || dow < 1 || dow > 7) {
      errors.DayOfWeek = 'Thứ trong tuần phải từ 1 (Thứ 2) đến 7 (Chủ nhật).';
    }
  }

  const hasStart = Boolean(values.StartTime);
  const hasEnd = Boolean(values.EndTime);
  if (hasStart !== hasEnd) {
    errors.EndTime = 'Phải nhập cả giờ bắt đầu và giờ kết thúc khung giờ chiếu (hoặc bỏ trống cả hai).';
  } else if (hasStart && hasEnd && values.EndTime <= values.StartTime) {
    errors.EndTime = 'Giờ kết thúc khung giờ chiếu phải sau giờ bắt đầu.';
  }

  return errors;
}

export function validateVoucherForm(values, existingVouchers = [], editingId = null) {
  const errors = {};
  const code = String(values.Code || '').trim().toUpperCase();
  if (!code) {
    errors.Code = 'Mã voucher không được để trống.';
  } else if (!/^[A-Z0-9_-]{3,30}$/.test(code)) {
    errors.Code = 'Mã voucher chỉ gồm chữ hoa, số, gạch dưới/ngang (3–30 ký tự).';
  } else {
    const duplicate = existingVouchers.some(
      (v) => v.VoucherID !== editingId && String(v.Code).toUpperCase() === code
    );
    if (duplicate) {
      errors.Code = 'Mã voucher đã tồn tại trong hệ thống.';
    }
  }

  if (!Number(values.PromotionId)) {
    errors.PromotionId = 'Vui lòng chọn chương trình khuyến mãi.';
  }

  const maxUses = Number(values.MaxUses);
  if (!values.MaxUses || Number.isNaN(maxUses) || !Number.isInteger(maxUses) || maxUses < 1) {
    errors.MaxUses = 'Số lượt sử dụng tối đa phải là số nguyên >= 1.';
  }

  if (values.MaxUsesPerCustomer !== '' && values.MaxUsesPerCustomer !== null && values.MaxUsesPerCustomer !== undefined) {
    const perCust = Number(values.MaxUsesPerCustomer);
    if (Number.isNaN(perCust) || !Number.isInteger(perCust) || perCust < 1) {
      errors.MaxUsesPerCustomer = 'Giới hạn mỗi khách phải là số nguyên >= 1.';
    } else if (!Number.isNaN(maxUses) && maxUses >= 1 && perCust > maxUses) {
      errors.MaxUsesPerCustomer = 'Giới hạn mỗi khách không được lớn hơn tổng số lượt tối đa.';
    }
  }

  if (!values.ExpiresAt) {
    errors.ExpiresAt = 'Vui lòng chọn thời hạn sử dụng voucher.';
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
    errors.cinemaId = 'Vui lòng chọn rạp trực thuộc.';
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
