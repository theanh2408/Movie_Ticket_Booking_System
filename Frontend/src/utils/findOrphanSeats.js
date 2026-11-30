const INTEGER_REGEX = /^-?\d+$/;

const compareOrdinal = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const parseStrictInteger = (value) => {
  if (typeof value === 'number') {
    return Number.isInteger(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!INTEGER_REGEX.test(trimmed)) return null;
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
};

/**
 * Tìm các ghế lẻ (orphan seats) sinh ra do lựa chọn của khách hàng.
 * Hàm thuần: không side effect, không thay đổi dữ liệu đầu vào, không ném ngoại lệ vì dữ liệu lạ.
 *
 * @param {Array<{seatId:number,row:string,column:string|number,status:'Available'|'Held'|'Booked',price:number}>} seats
 *        Toàn bộ ghế của suất chiếu (không chỉ ghế khách chọn).
 * @param {Iterable<number>} selectedSeatIds
 * @returns {{ orphans: Array<{seatId:number,row:string,column:string|number,label:string}>,
 *            skippedRows: Array<{row:string, reason:'NON_NUMERIC_COLUMN'|'DUPLICATE_POSITION'}> }}
 */
export function findOrphanSeats(seats, selectedSeatIds) {
  if (!seats || typeof seats[Symbol.iterator] !== 'function' || !selectedSeatIds) {
    return { orphans: [], skippedRows: [] };
  }

  const selectedSet = new Set();
  if (typeof selectedSeatIds[Symbol.iterator] === 'function') {
    for (const rawId of selectedSeatIds) {
      const id = Number(rawId);
      if (Number.isInteger(id)) {
        selectedSet.add(id);
      }
    }
  }

  if (selectedSet.size === 0) {
    return { orphans: [], skippedRows: [] };
  }

  // 1. Gom ghế theo row (trim), không sửa dữ liệu đầu vào
  const rowsMap = new Map();
  const selectedRows = new Set();

  for (const seat of seats) {
    if (!seat || typeof seat !== 'object') continue;
    const row = String(seat.row ?? '').trim();
    let list = rowsMap.get(row);
    if (!list) {
      list = [];
      rowsMap.set(row, list);
    }
    list.push(seat);

    const seatId = Number(seat.seatId);
    if (Number.isInteger(seatId) && selectedSet.has(seatId)) {
      selectedRows.add(row);
    }
  }

  if (selectedRows.size === 0) {
    return { orphans: [], skippedRows: [] };
  }

  const sortedSelectedRows = Array.from(selectedRows).sort(compareOrdinal);
  const orphans = [];
  const skippedRows = [];

  for (const row of sortedSelectedRows) {
    const rawRowSeats = rowsMap.get(row) || [];
    const parsedSeats = [];
    const seenColumns = new Set();
    let skipReason = null;

    // 2. Parse column thành số nguyên, phát hiện NON_NUMERIC_COLUMN / DUPLICATE_POSITION
    for (const seat of rawRowSeats) {
      const colNum = parseStrictInteger(seat.column);
      if (colNum === null) {
        skipReason = 'NON_NUMERIC_COLUMN';
        break;
      }
      if (seenColumns.has(colNum)) {
        skipReason = 'DUPLICATE_POSITION';
        break;
      }
      seenColumns.add(colNum);
      parsedSeats.push({ seat, colNum });
    }

    if (skipReason) {
      skippedRows.push({ row, reason: skipReason });
      continue;
    }

    // Sắp xếp theo số cột tăng dần (cột 10 đứng sau cột 9)
    parsedSeats.sort((a, b) => a.colNum - b.colNum);

    // 3. Phân loại từng ghế: selected / blocked / free
    const classified = parsedSeats.map(({ seat, colNum }) => {
      const seatId = Number(seat.seatId);
      const isSelected = Number.isInteger(seatId) && selectedSet.has(seatId);
      if (isSelected) {
        return { seat, colNum, kind: 'selected' };
      }

      const statusLower = String(seat.status ?? '').trim().toLowerCase();
      const priceNum = Number(seat.price);
      const isBlocked =
        statusLower === 'booked' ||
        statusLower === 'held' ||
        statusLower !== 'available' ||
        !Number.isFinite(priceNum) ||
        priceNum <= 0;

      return {
        seat,
        colNum,
        kind: isBlocked ? 'blocked' : 'free',
      };
    });

    // Áp dụng điều kiện A.2 theo thứ tự liền kề trong hàng (đầu/cuối hàng là tường)
    for (let i = 0; i < classified.length; i += 1) {
      const current = classified[i];
      if (current.kind !== 'free') continue;

      const left = i > 0 ? classified[i - 1] : null;
      const right = i < classified.length - 1 ? classified[i + 1] : null;

      const leftNotFree = left === null || left.kind !== 'free';
      const rightNotFree = right === null || right.kind !== 'free';
      const adjacentToSelected =
        (left !== null && left.kind === 'selected') ||
        (right !== null && right.kind === 'selected');

      if (leftNotFree && rightNotFree && adjacentToSelected) {
        const colText = String(current.seat.column ?? '').trim();
        orphans.push({
          seatId: Number(current.seat.seatId),
          row,
          column: current.seat.column,
          label: `${row}${colText}`,
        });
      }
    }
  }

  return { orphans, skippedRows };
}

export default findOrphanSeats;
