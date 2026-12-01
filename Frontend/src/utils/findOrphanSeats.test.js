import { describe, expect, it } from 'vitest';
import { findOrphanSeats } from './findOrphanSeats';

function makeRow(row, count, { startId = 1, status = 'Available', price = 90000, overrides = {} } = {}) {
  return Array.from({ length: count }, (_, idx) => {
    const col = idx + 1;
    const ov = overrides[col] || {};
    return {
      seatId: startId + idx,
      row,
      column: String(col),
      status: ov.status ?? status,
      price: ov.price ?? price,
    };
  });
}

describe('findOrphanSeats', () => {
  it('detects single orphan seat in the middle between two selected seats', () => {
    const seats = makeRow('A', 5);
    const { orphans, skippedRows } = findOrphanSeats(seats, [1, 3]);

    expect(skippedRows).toEqual([]);
    expect(orphans).toHaveLength(1);
    expect(orphans[0]).toMatchObject({ seatId: 2, row: 'A', label: 'A2' });
  });

  it('detects orphan seat at row start and row end', () => {
    const seats = makeRow('A', 5);

    const startRes = findOrphanSeats(seats, [2]);
    expect(startRes.orphans.map((o) => o.label)).toEqual(['A1']);

    const endRes = findOrphanSeats(seats, [4]);
    expect(endRes.orphans.map((o) => o.label)).toEqual(['A5']);
  });

  it('returns no orphans when selecting contiguous seats from edge', () => {
    const seats = makeRow('A', 5);
    const { orphans, skippedRows } = findOrphanSeats(seats, [1, 2]);

    expect(orphans).toEqual([]);
    expect(skippedRows).toEqual([]);
  });

  it('detects orphan seat trapped between Booked/Held seat and selected seat', () => {
    const bookedSeats = makeRow('A', 5, { overrides: { 1: { status: 'Booked' } } });
    expect(findOrphanSeats(bookedSeats, [3]).orphans.map((o) => o.label)).toEqual(['A2']);

    const heldSeats = makeRow('A', 5, { overrides: { 1: { status: 'Held' } } });
    expect(findOrphanSeats(heldSeats, [3]).orphans.map((o) => o.label)).toEqual(['A2']);
  });

  it('treats zero-price or unavailable seats as blocked rather than orphans', () => {
    const seats = makeRow('A', 5, {
      overrides: {
        1: { status: 'Disabled' },
        3: { status: 'Available', price: 0 },
      },
    });
    const { orphans } = findOrphanSeats(seats, [2]);
    expect(orphans).toEqual([]);
  });

  it('sorts numeric columns properly so column 10 follows column 9', () => {
    const seats = makeRow('A', 10);
    const { orphans } = findOrphanSeats(seats, [9]);
    expect(orphans.map((o) => o.label)).toEqual(['A10']);
  });

  it('skips rows with non-numeric columns or duplicate column positions without throwing', () => {
    const nonNumeric = [
      { seatId: 1, row: 'A', column: '1', status: 'Available', price: 90000 },
      { seatId: 2, row: 'A', column: '2B', status: 'Available', price: 90000 },
    ];
    const r1 = findOrphanSeats(nonNumeric, [1]);
    expect(r1.orphans).toEqual([]);
    expect(r1.skippedRows).toEqual([{ row: 'A', reason: 'NON_NUMERIC_COLUMN' }]);

    const dupCols = [
      { seatId: 1, row: 'B', column: '1', status: 'Available', price: 90000 },
      { seatId: 2, row: 'B', column: '2', status: 'Available', price: 90000 },
      { seatId: 3, row: 'B', column: '02', status: 'Available', price: 90000 },
    ];
    const r2 = findOrphanSeats(dupCols, [1]);
    expect(r2.orphans).toEqual([]);
    expect(r2.skippedRows).toEqual([{ row: 'B', reason: 'DUPLICATE_POSITION' }]);
  });

  it('handles null, empty, and non-matching inputs safely', () => {
    const seats = makeRow('A', 4);
    expect(findOrphanSeats(null, [1])).toEqual({ orphans: [], skippedRows: [] });
    expect(findOrphanSeats(seats, null)).toEqual({ orphans: [], skippedRows: [] });
    expect(findOrphanSeats(seats, [])).toEqual({ orphans: [], skippedRows: [] });
    expect(findOrphanSeats(seats, [999])).toEqual({ orphans: [], skippedRows: [] });
  });
});
