import { describe, expect, it } from 'vitest';
import {
  BOOKING_CUTOFF_MINUTES,
  extractShowtimeDateKey,
  generateScheduleDates,
  getVietnamTodayDate,
  getWeekScheduleWindow,
  isShowtimeOpenForBookingClient,
  parseShowtimeStartVnMs,
  toLocalDateKey,
} from './showtimeSchedule';

describe('showtimeSchedule', () => {
  it('formats local date keys and generates N consecutive Vietnam dates', () => {
    expect(toLocalDateKey(new Date(2026, 11, 1))).toBe('2026-12-01');

    // 2026-12-01 18:00 UTC = 2026-12-02 01:00 Vietnam time (UTC+7)
    const utcEvening = Date.UTC(2026, 11, 1, 18, 0, 0);
    const vnToday = getVietnamTodayDate(utcEvening);
    expect(toLocalDateKey(vnToday)).toBe('2026-12-02');

    const days = generateScheduleDates(3, utcEvening);
    expect(days.map((d) => d.id)).toEqual(['2026-12-02', '2026-12-03', '2026-12-04']);
  });

  it('getWeekScheduleWindow returns remaining week and spans 8 days when today is Sunday', () => {
    // 2026-12-06 is Sunday in Vietnam time
    const sundayVn = Date.UTC(2026, 11, 6, 3, 0, 0); // 10:00 VN
    const win = getWeekScheduleWindow(sundayVn);
    expect(win.startKey).toBe('2026-12-06');
    expect(win.endKey).toBe('2026-12-13');
    expect(win.list).toHaveLength(8);
  });

  it('extracts date key and parses showtime start in Vietnam epoch ms', () => {
    expect(extractShowtimeDateKey({ date: '2026-12-05' })).toBe('2026-12-05');
    expect(extractShowtimeDateKey({ startTime: '2026-12-05T19:30:00' })).toBe('2026-12-05');
    expect(extractShowtimeDateKey({})).toBeNull();

    const ms = parseShowtimeStartVnMs({ date: '2026-12-05', startHour: '19:30:00' });
    expect(ms).toBe(Date.UTC(2026, 11, 5, 19, 30, 0));
    expect(parseShowtimeStartVnMs({ date: '2026-12-05' })).toBeNull();
  });

  it('enforces 10-minute booking cutoff including midnight boundary', () => {
    expect(BOOKING_CUTOFF_MINUTES).toBe(10);

    // Now in VN: 2026-12-01 23:55:00 (= 2026-12-01 16:55:00 UTC)
    const nowUtc = Date.UTC(2026, 11, 1, 16, 55, 0);

    // Showtime at 00:05 next day (exactly 10 min away) -> closed (must be strictly > cutoff)
    expect(
      isShowtimeOpenForBookingClient({ date: '2026-12-02', startHour: '00:05:00' }, nowUtc)
    ).toBe(false);

    // Showtime at 00:06 next day (11 min away) -> open
    expect(
      isShowtimeOpenForBookingClient({ date: '2026-12-02', startHour: '00:06:00' }, nowUtc)
    ).toBe(true);

    // Invalid showtime object -> false
    expect(isShowtimeOpenForBookingClient(null, nowUtc)).toBe(false);
  });
});
