import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearActiveCheckout,
  clearSavedSeatSelection,
  isBookingMarkedReleased,
  markBookingReleased,
  preserveSeatSelection,
  readActiveCheckout,
  releaseCheckoutHold,
  saveActiveCheckout,
} from './checkoutHold';

describe('checkoutHold', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('saves, reads, and selectively clears active checkout by expectedBookingId', () => {
    saveActiveCheckout({ bookingId: 42, showtimeId: 7, expiresAt: '2026-12-01T12:00:00Z' });
    expect(readActiveCheckout()).toMatchObject({ bookingId: 42, showtimeId: 7 });

    // Mismatched expectedBookingId must NOT clear the active checkout
    clearActiveCheckout(99);
    expect(readActiveCheckout()).toMatchObject({ bookingId: 42 });

    // Matching expectedBookingId clears it
    clearActiveCheckout(42);
    expect(readActiveCheckout()).toBeNull();
  });

  it('preserves and clears valid seat selection in sessionStorage', () => {
    preserveSeatSelection(12, [1, '2', -3, 0, 'abc']);
    expect(JSON.parse(sessionStorage.getItem('vibe_selected_seats_12'))).toEqual([1, 2]);

    clearSavedSeatSelection(12);
    expect(sessionStorage.getItem('vibe_selected_seats_12')).toBeNull();
  });

  it('marks bookings as released and tracks them idempotently', () => {
    expect(isBookingMarkedReleased(5001)).toBe(false);
    expect(isBookingMarkedReleased(null)).toBe(false);

    markBookingReleased(5001);
    expect(isBookingMarkedReleased(5001)).toBe(true);
  });

  it('releaseCheckoutHold calls release endpoint once and skips already-released booking', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);

    await releaseCheckoutHold({
      customerId: 10,
      bookingId: 7001,
      showtimeId: 3,
      seatIds: [11, 12],
      preserveSeats: true,
      tokenOverride: 'test-jwt',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('/customers/10/bookings/7001/release');
    expect(isBookingMarkedReleased(7001)).toBe(true);
    expect(JSON.parse(sessionStorage.getItem('vibe_selected_seats_3'))).toEqual([11, 12]);

    // Second call for the same bookingId is skipped (idempotent)
    await releaseCheckoutHold({
      customerId: 10,
      bookingId: 7001,
      tokenOverride: 'test-jwt',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
