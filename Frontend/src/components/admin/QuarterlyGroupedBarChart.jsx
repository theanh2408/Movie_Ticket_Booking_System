import { useState } from 'react';
import { formatCurrencyVND } from '../../utils/adminFormatters';

const QUARTERS = [
  { key: 'q1', label: 'Q1' },
  { key: 'q2', label: 'Q2' },
  { key: 'q3', label: 'Q3' },
  { key: 'q4', label: 'Q4' },
];

// Single primary brand accent (#005198) for the #1 series, neutral slate steps for the rest
const SERIES_COLORS = [
  '#005198',
  '#64748b',
  '#94a3b8',
  '#cbd5e1',
  '#337ABF',
  '#475569',
];

function formatAxisLabel(val) {
  if (val >= 1_000_000) {
    const m = val / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}tr`;
  }
  if (val >= 1_000) {
    return `${Math.round(val / 1_000)}k`;
  }
  return String(Math.round(val));
}

export const QuarterlyGroupedBarChart = ({
  rows = [],
  year,
  groupBy = 'movie',
  metric = 'revenue',
  loading = false,
}) => {
  const [hovered, setHovered] = useState(null);
  const isTickets = metric === 'tickets';
  const formatValue = (val) =>
    isTickets ? `${Number(val || 0).toLocaleString('vi-VN')} vé` : formatCurrencyVND(val);

  const visibleRows = rows.slice(0, 6);
  const rawMax = Math.max(
    ...visibleRows.flatMap((r) => [
      Number(r.q1 || 0),
      Number(r.q2 || 0),
      Number(r.q3 || 0),
      Number(r.q4 || 0),
    ]),
    0
  );
  const maxVal = rawMax > 0 ? rawMax : isTickets ? 10 : 100000;

  const width = 520;
  const height = 256;
  const padLeft = 48;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const groupCount = QUARTERS.length;
  const seriesCount = Math.max(visibleRows.length, 1);
  const groupStep = plotW / groupCount;
  const maxGroupWidth = Math.min(92, groupStep * 0.78);
  const barGap = seriesCount > 4 ? 3 : 4;
  const barWidth = Math.min(
    24,
    Math.max(8, (maxGroupWidth - barGap * Math.max(seriesCount - 1, 0)) / seriesCount)
  );
  const actualGroupWidth =
    seriesCount * barWidth + Math.max(seriesCount - 1, 0) * barGap;

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-4 h-full">
      <div className="space-y-3">
        <div>
          <h3 className="text-base font-semibold text-gray-900 leading-6">
            {isTickets
              ? `Biểu đồ Số vé bán theo Quý (${year})`
              : `Biểu đồ Doanh thu theo Quý (${year})`}
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            So sánh theo {groupBy === 'cinema' ? 'rạp' : 'phim'} qua Q1 – Q4
            {rows.length > 6 ? ` · Top 6/${rows.length}` : ''}
          </p>
        </div>

        {/* Legend (Movies / Cinemas) */}
        {visibleRows.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-gray-600">
            {visibleRows.map((row, idx) => {
              const color = SERIES_COLORS[idx % SERIES_COLORS.length];
              const isDimmed = hovered && hovered.rowIdx !== idx;
              return (
                <span
                  key={`${row.itemId ?? 'legend'}-${idx}`}
                  title={row.name}
                  className={`inline-flex items-center gap-2 transition-opacity duration-150 ${
                    isDimmed ? 'opacity-35' : 'opacity-100'
                  }`}
                >
                  <span
                    className="size-2 rounded-[2px] shrink-0"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                  <span className="max-w-[140px] truncate">{row.name}</span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex-1 min-h-[224px] rounded-xl border border-dashed border-gray-200 bg-gray-50/50 flex items-center justify-center text-xs text-gray-500">
          Đang tải biểu đồ...
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="flex-1 min-h-[224px] rounded-xl border border-dashed border-gray-200 bg-gray-50/50 flex items-center justify-center text-xs text-gray-500 text-center px-4">
          Chưa có dữ liệu doanh thu theo quý trong năm {year}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`Biểu đồ cột nhóm doanh thu theo quý năm ${year}`}
              className="w-full min-w-[380px] h-64"
            >
              {[0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padTop + plotH - ratio * plotH;
                return (
                  <g key={ratio}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="#f3f4f6"
                      strokeDasharray="3 4"
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="#6b7280"
                      fontSize="11"
                      style={{ fontFamily: 'var(--font-admin-mono)' }}
                    >
                      {formatAxisLabel(maxVal * ratio)}
                    </text>
                  </g>
                );
              })}

              {/* Baseline */}
              <line
                x1={padLeft}
                y1={padTop + plotH}
                x2={width - padRight}
                y2={padTop + plotH}
                stroke="#e5e7eb"
              />

              {QUARTERS.map((q, qIdx) => {
                const groupCenter = padLeft + groupStep * qIdx + groupStep / 2;
                const startX = groupCenter - actualGroupWidth / 2;

                return (
                  <g key={q.key}>
                    {visibleRows.map((row, rowIdx) => {
                      const val = Number(row[q.key] || 0);
                      const barH = val > 0 ? Math.max(3, (val / maxVal) * plotH) : 2;
                      const x = startX + rowIdx * (barWidth + barGap);
                      const y = padTop + plotH - barH;
                      const color = SERIES_COLORS[rowIdx % SERIES_COLORS.length];
                      const isActive =
                        hovered?.rowIdx === rowIdx && hovered?.quarter === q.label;
                      const isMutedByHover = hovered && hovered.rowIdx !== rowIdx;

                      return (
                        <rect
                          key={`${q.key}-${row.itemId ?? 'row'}-${rowIdx}`}
                          x={x}
                          y={y}
                          width={barWidth}
                          height={barH}
                          rx={3}
                          fill={color}
                          fillOpacity={
                            val > 0
                              ? isActive
                                ? 1
                                : isMutedByHover
                                  ? 0.25
                                  : 0.9
                              : 0.2
                          }
                          className="transition-opacity duration-150 cursor-pointer"
                          onMouseEnter={() =>
                            setHovered({
                              rowIdx,
                              name: row.name,
                              quarter: q.label,
                              value: val,
                            })
                          }
                          onMouseLeave={() => setHovered(null)}
                        >
                          <title>
                            {q.label} · {row.name}: {formatValue(val)}
                          </title>
                        </rect>
                      );
                    })}

                    <text
                      x={groupCenter}
                      y={padTop + plotH + 20}
                      textAnchor="middle"
                      fill="#6b7280"
                      fontSize="11"
                      fontWeight="500"
                      style={{ fontFamily: 'var(--font-admin-mono)' }}
                    >
                      {q.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="min-h-5 flex items-center justify-between border-t border-gray-100 pt-3 text-xs text-gray-500">
            {hovered ? (
              <span className="truncate">
                <span className="admin-mono font-medium text-gray-900">{hovered.quarter}</span>
                {' · '}
                <span className="text-gray-600">{hovered.name}:</span>{' '}
                <strong className="admin-mono font-semibold text-gray-900">
                  {formatValue(hovered.value)}
                </strong>
              </span>
            ) : (
              <span className="admin-mono text-gray-500">
                {isTickets ? 'Đơn vị: vé' : 'Đơn vị: VND'}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default QuarterlyGroupedBarChart;
