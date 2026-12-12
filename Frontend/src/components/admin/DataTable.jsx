import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Inbox } from 'lucide-react';
import { cn } from '../../lib/cn';

export const DataTable = ({
  columns = [],
  data = [],
  rowKey,
  loading = false,
  emptyTitle = 'Không có dữ liệu phù hợp',
  emptyDescription = 'Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc',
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
      <div className="rounded-2xl border border-gray-100 bg-white shadow-sm p-10 text-center space-y-3">
        <div className="mx-auto flex size-8 items-center justify-center rounded-full border-2 border-gray-200 border-t-[#005198] animate-spin" />
        <p className="text-xs text-gray-500">Đang tải dữ liệu...</p>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-200 bg-white shadow-sm p-10 text-center space-y-3">
        <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-gray-100 text-gray-400">
          <Inbox size={18} strokeWidth={1.5} aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium text-gray-900">{emptyTitle}</p>
          <p className="text-xs text-gray-500">{emptyDescription}</p>
        </div>
        {emptyAction && <div className="pt-1">{emptyAction}</div>}
      </div>
    );
  }

  return (
    <div className={cn('space-y-3', className)}>
      {/* Desktop & Tablet Table View */}
      <div className="hidden md:block overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
        <table className="w-full border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50/80 text-xs font-medium text-gray-500">
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    className={cn(
                      'px-4 py-3 font-medium whitespace-nowrap',
                      col.align === 'right' && 'text-right',
                      col.align === 'center' && 'text-center',
                      col.headerClassName
                    )}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className={cn(
                          'group inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer admin-focus-ring rounded',
                          isSorted ? 'text-gray-900' : 'hover:text-gray-900'
                        )}
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <ArrowUp
                              size={14}
                              strokeWidth={1.5}
                              aria-hidden="true"
                              className="text-[#005198] shrink-0"
                            />
                          ) : (
                            <ArrowDown
                              size={14}
                              strokeWidth={1.5}
                              aria-hidden="true"
                              className="text-[#005198] shrink-0"
                            />
                          )
                        ) : (
                          <ChevronsUpDown
                            size={14}
                            strokeWidth={1.5}
                            aria-hidden="true"
                            className="text-gray-300 group-hover:text-gray-500 transition-colors duration-150 shrink-0"
                          />
                        )}
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {pagedData.map((row, idx) => {
              const key = resolveKey(row, idx);
              const isSelected = selectedRowKey != null && key === selectedRowKey;
              return (
                <tr
                  key={key}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  aria-selected={selectedRowKey != null ? isSelected : undefined}
                  className={cn(
                    'transition-colors duration-150 hover:bg-gray-50/70',
                    onRowClick && 'cursor-pointer',
                    isSelected && 'bg-[#005198]/[0.06] hover:bg-[#005198]/[0.09] ring-1 ring-inset ring-[#005198]/25'
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        'px-4 py-3 align-middle text-gray-700',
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
                'rounded-2xl border p-4 space-y-2.5 shadow-sm transition-colors duration-150',
                onRowClick && 'cursor-pointer',
                isSelected
                  ? 'border-[#005198]/35 bg-[#005198]/[0.05]'
                  : 'border-gray-100 bg-white'
              )}
            >
              {columns.map((col) => (
                <div key={col.key} className="flex items-start justify-between gap-3 text-xs">
                  <span className="text-gray-500 font-normal shrink-0">{col.label}</span>
                  <div className="text-right text-gray-800 min-w-0">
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
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gray-100 bg-white shadow-sm px-4 py-2.5 text-xs text-gray-500">
          <span>
            Hiển thị{' '}
            <span className="admin-mono font-medium text-gray-900">
              {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sortedData.length)}
            </span>{' '}
            / <span className="admin-mono font-medium text-gray-900">{sortedData.length}</span> bản ghi
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex size-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-50 hover:text-gray-900 disabled:opacity-40 transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed admin-focus-ring"
              aria-label="Trang trước"
            >
              <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <span className="px-2 admin-mono text-xs font-medium text-gray-700">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex size-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-50 hover:text-gray-900 disabled:opacity-40 transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed admin-focus-ring"
              aria-label="Trang sau"
            >
              <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
