import { useMemo, useState } from 'react';
import { cn } from '../../lib/cn';

export const DataTable = ({
  columns = [],
  data = [],
  rowKey,
  loading = false,
  emptyTitle = 'Không có dữ liệu phù hợp',
  emptyDescription = 'Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc.',
  emptyAction = null,
  pageSize = 8,
  mobileCardRender = null,
  onRowClick = null,
  selectedRowKey = null,
  className = '',
}) => {
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);

  const sortedData = useMemo(() => {
    if (!sortKey) return data;
    const col = columns.find((c) => c.key === sortKey);
    const getVal = col?.sortValue || ((row) => row[sortKey]);
    return [...data].sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortDir === 'asc' ? va - vb : vb - va;
      }
      return sortDir === 'asc'
        ? String(va).localeCompare(String(vb), 'vi')
        : String(vb).localeCompare(String(va), 'vi');
    });
  }, [columns, data, sortDir, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedData = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [pageSize, safePage, sortedData]);

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  const resolveKey = (row, idx) =>
    typeof rowKey === 'function' ? rowKey(row) : row[rowKey] ?? idx;

  if (loading && data.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-surface-low p-10 text-center space-y-3">
        <div className="mx-auto flex size-10 items-center justify-center rounded-full border-2 border-white/15 border-t-secondary animate-spin" />
        <p className="text-xs text-slate-400">Đang tải dữ liệu...</p>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-white/15 bg-surface-low p-10 text-center space-y-3">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-surface-container text-slate-400">
          <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
            inbox
          </span>
        </div>
        <div className="space-y-1">
          <p className="font-headline text-sm font-bold text-white">{emptyTitle}</p>
          <p className="text-xs text-slate-400">{emptyDescription}</p>
        </div>
        {emptyAction && <div className="pt-1">{emptyAction}</div>}
      </div>
    );
  }

  return (
    <div className={cn('space-y-3', className)}>
      {/* Desktop & Tablet Table View */}
      <div className="hidden md:block overflow-x-auto rounded-2xl border border-white/10 bg-surface-low shadow-lg">
        <table className="w-full border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-white/10 bg-surface-container/80 text-xs font-bold tracking-wide text-slate-300">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    'px-4 py-3.5 whitespace-nowrap',
                    col.align === 'right' && 'text-right',
                    col.align === 'center' && 'text-center',
                    col.headerClassName
                  )}
                >
                  {col.sortable ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer admin-focus-ring rounded"
                    >
                      <span>{col.label}</span>
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        {sortKey === col.key
                          ? sortDir === 'asc'
                            ? 'arrow_upward'
                            : 'arrow_downward'
                          : 'unfold_more'}
                      </span>
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {pagedData.map((row, idx) => {
              const key = resolveKey(row, idx);
              const isSelected = selectedRowKey != null && key === selectedRowKey;
              return (
              <tr
                key={key}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                aria-selected={selectedRowKey != null ? isSelected : undefined}
                className={cn(
                  'transition-colors hover:bg-surface-container/60',
                  onRowClick && 'cursor-pointer',
                  isSelected && 'bg-active/15 hover:bg-active/20 ring-1 ring-inset ring-active/40'
                )}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-4 py-3 align-middle text-on-surface',
                      col.align === 'right' && 'text-right',
                      col.align === 'center' && 'text-center',
                      col.cellClassName
                    )}
                  >
                    {col.render ? col.render(row) : row[col.key] ?? '—'}
                  </td>
                ))}
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List View (< 768px) */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {pagedData.map((row, idx) => {
          const key = resolveKey(row, idx);
          const isSelected = selectedRowKey != null && key === selectedRowKey;
          return mobileCardRender ? (
            <div key={key}>{mobileCardRender(row)}</div>
          ) : (
            <div
              key={key}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cn(
                'rounded-2xl border p-4 space-y-2.5 transition-colors',
                onRowClick && 'cursor-pointer',
                isSelected
                  ? 'border-active/60 bg-active/15 ring-1 ring-active/30'
                  : 'border-white/10 bg-surface-low'
              )}
            >
              {columns.map((col) => (
                <div key={col.key} className="flex items-start justify-between gap-3 text-xs">
                  <span className="text-slate-400 font-medium shrink-0">{col.label}</span>
                  <div className="text-right text-on-surface min-w-0">
                    {col.render ? col.render(row) : row[col.key] ?? '—'}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* Pagination Bar */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-surface-low px-4 py-2.5 text-xs text-slate-300">
          <span>
            Hiển thị{' '}
            <strong className="text-white">
              {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sortedData.length)}
            </strong>{' '}
            / <strong className="text-white">{sortedData.length}</strong> bản ghi
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-white/10 bg-surface px-2.5 py-1.5 hover:bg-surface-high disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed admin-focus-ring"
              aria-label="Trang trước"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                chevron_left
              </span>
            </button>
            <span className="px-2 font-headline font-semibold text-white">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-white/10 bg-surface px-2.5 py-1.5 hover:bg-surface-high disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed admin-focus-ring"
              aria-label="Trang sau"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                chevron_right
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
