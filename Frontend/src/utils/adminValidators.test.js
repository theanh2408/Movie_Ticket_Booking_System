import { describe, expect, it } from 'vitest';
import {
  isValidEmail,
  isValidVNPhone,
  isValidUrlOrUploadPath,
  validateMovieForm,
  validateShowtimeForm,
  validatePromotionForm,
  validatePromotionRuleForm,
  validateVoucherForm,
  validateAccountForm,
  validatePasswordChangeForm,
} from './adminValidators';

describe('adminValidators', () => {
  it('validates email, VN phone, and URL/upload paths accurately', () => {
    expect(isValidEmail('admin@vibecinema.vn')).toBe(true);
    expect(isValidEmail('invalid-email')).toBe(false);
    expect(isValidEmail('')).toBe(false);

    expect(isValidVNPhone('0901234567')).toBe(true);
    expect(isValidVNPhone('02812345678')).toBe(true);
    expect(isValidVNPhone('1901234567')).toBe(false);
    expect(isValidVNPhone('09012')).toBe(false);

    expect(isValidUrlOrUploadPath('/uploads/poster.jpg')).toBe(true);
    expect(isValidUrlOrUploadPath('https://cdn.example.com/p.png')).toBe(true);
    expect(isValidUrlOrUploadPath('ftp://example.com/p.png')).toBe(false);
    expect(isValidUrlOrUploadPath('')).toBe(false);
  });

  it('validateMovieForm accepts valid movie and rejects boundary/empty fields', () => {
    const valid = {
      Title: 'Inception',
      Duration: 148,
      AgeRating: 'C13',
      ReleaseDate: '2026-12-01',
      PosterURL: '/uploads/poster.jpg',
      TrailerURL: 'https://youtube.com/watch?v=abc',
      GenreIDs: [1],
    };
    expect(validateMovieForm(valid)).toEqual({});

    const invalid = validateMovieForm({
      Title: '   ',
      Duration: 20,
      AgeRating: 'INVALID',
      ReleaseDate: '',
      PosterURL: 'not-a-url',
      TrailerURL: '',
      GenreIDs: [],
    });
    expect(invalid.Title).toBeTruthy();
    expect(invalid.Duration).toBeTruthy();
    expect(invalid.AgeRating).toBeTruthy();
    expect(invalid.ReleaseDate).toBeTruthy();
    expect(invalid.PosterURL).toBeTruthy();
    expect(invalid.TrailerURL).toBeTruthy();
    expect(invalid.GenreIDs).toBeTruthy();
  });

  it('validateMovieForm validates file mode for PosterFile and TrailerFile', () => {
    const base = {
      Title: 'Inception',
      Duration: 148,
      AgeRating: 'C13',
      ReleaseDate: '2026-12-01',
      GenreIDs: [1],
      posterMode: 'file',
      trailerMode: 'file',
    };

    const missingFiles = validateMovieForm({
      ...base,
      PosterFile: null,
      TrailerFile: null,
    });
    expect(missingFiles.PosterURL).toBeTruthy();
    expect(missingFiles.TrailerURL).toBeTruthy();

    const invalidFiles = validateMovieForm({
      ...base,
      PosterFile: { name: 'poster.gif', size: 1024 },
      TrailerFile: { name: 'trailer.avi', size: 1024 },
    });
    expect(invalidFiles.PosterURL).toBeTruthy();
    expect(invalidFiles.TrailerURL).toBeTruthy();

    const validFiles = validateMovieForm({
      ...base,
      PosterFile: { name: 'poster.webp', size: 2 * 1024 * 1024 },
      TrailerFile: { name: 'trailer.mp4', size: 20 * 1024 * 1024 },
    });
    expect(validFiles).toEqual({});
  });

  it('validateShowtimeForm detects overlapping showtimes including 15-minute room cleanup buffer', () => {
    const futureDate = '2099-12-25';
    const movies = [{ MovieID: 1, Title: 'Phim A', Duration: 120, Status: 'NOW_SHOWING', ReleaseDate: '2026-01-01' }];
    const rooms = [{ RoomID: 10, RoomName: 'Phòng 1', Status: 'ACTIVE' }];
    // Existing showtime 18:00 + 120m + 15m cleanup = 20:15
    const existingShowtimes = [
      { ShowtimeID: 50, MovieID: 1, RoomID: 10, Date: futureDate, Start_hour: '18:00:00', Status: 'ACTIVE' },
    ];

    const overlapErrs = validateShowtimeForm({
      values: { MovieID: 1, RoomID: 10, Date: futureDate, Start_hour: '20:05', BasePrice: 90000 },
      movies,
      rooms,
      existingShowtimes,
    });
    expect(overlapErrs.Start_hour).toContain('Trùng lịch');

    const okErrs = validateShowtimeForm({
      values: { MovieID: 1, RoomID: 10, Date: futureDate, Start_hour: '20:15', BasePrice: 90000 },
      movies,
      rooms,
      existingShowtimes,
    });
    expect(okErrs).toEqual({});
  });

  it('validatePromotionForm and validatePromotionRuleForm enforce business constraints', () => {
    expect(validatePromotionForm({ Name: 'Sale', StartDate: '2026-12-10', EndDate: '2026-12-01' }).EndDate).toBeTruthy();
    expect(validatePromotionForm({ Name: 'Sale', StartDate: '2026-12-01', EndDate: '2026-12-10' })).toEqual({});

    expect(
      validatePromotionRuleForm({
        DiscountType: 'PERCENT',
        DiscountValue: 20,
        MaxDiscount: 50000,
        MinTickets: 2,
        MinOrderAmount: 100000,
        DayOfWeek: 6,
        StartTime: '09:00',
        EndTime: '12:00',
      })
    ).toEqual({});

    const badRule = validatePromotionRuleForm({
      DiscountType: 'PERCENT',
      DiscountValue: 150,
      MaxDiscount: -10,
      MinTickets: 0,
      MinOrderAmount: -5,
      DayOfWeek: 9,
      StartTime: '18:00',
      EndTime: '17:00',
    });
    expect(badRule.DiscountValue).toBeTruthy();
    expect(badRule.MaxDiscount).toBeTruthy();
    expect(badRule.MinTickets).toBeTruthy();
    expect(badRule.MinOrderAmount).toBeTruthy();
    expect(badRule.DayOfWeek).toBeTruthy();
    expect(badRule.EndTime).toBeTruthy();
  });

  it('validateVoucherForm checks code format, duplicates, and per-customer limits', () => {
    const existing = [{ VoucherID: 1, Code: 'WELCOME20' }];
    const errs = validateVoucherForm(
      { Code: 'welcome20', PromotionId: 1, MaxUses: 10, MaxUsesPerCustomer: 20, ExpiresAt: '2026-12-31T23:59' },
      existing
    );
    expect(errs.Code).toContain('đã tồn tại');
    expect(errs.MaxUsesPerCustomer).toBeTruthy();

    expect(
      validateVoucherForm(
        { Code: 'NEW_CODE_1', PromotionId: 1, MaxUses: 50, MaxUsesPerCustomer: 2, ExpiresAt: '2026-12-31T23:59' },
        existing
      )
    ).toEqual({});
  });

  it('validateAccountForm and validatePasswordChangeForm validate staff cinema and strong password', () => {
    const accErrs = validateAccountForm(
      { FullName: 'A', Email: 'bad', Phone: '123', Role: 'STAFF', cinemaId: '', password: 'short' },
      [],
      null,
      true
    );
    expect(accErrs.FullName).toBeTruthy();
    expect(accErrs.Email).toBeTruthy();
    expect(accErrs.Phone).toBeTruthy();
    expect(accErrs.cinemaId).toBeTruthy();
    expect(accErrs.password).toBeTruthy();

    const pwdErrs = validatePasswordChangeForm(
      { currentPassword: 'old', newPassword: 'alllowercase', confirmPassword: 'mismatch' },
      'old'
    );
    expect(pwdErrs.newPassword).toBeTruthy();
    expect(pwdErrs.confirmPassword).toBeTruthy();

    expect(
      validatePasswordChangeForm(
        { currentPassword: 'old', newPassword: 'Strong1Password', confirmPassword: 'Strong1Password' },
        'old'
      )
    ).toEqual({});
  });
});
