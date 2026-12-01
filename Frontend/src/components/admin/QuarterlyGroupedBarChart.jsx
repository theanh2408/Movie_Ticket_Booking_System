import { useState } from 'react';
import { formatCurrencyVND } from '../../utils/adminFormatters';

const QUARTER_SERIES = [
  { key: 'q1', label: 'Q1', color: '#38bdf8' },
  { key: 'q2', label: 'Q2', color: '#34d399' },
  { key: 'q3', label: 'Q3', color: '#fbbf24' },
  { key: 'q4', label: 'Q4', color: '#3b82f6' },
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

function truncateLabel(text, maxLen = 14) {
  const s = String(text || '');
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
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
  const height = 250;
  const padLeft = 44;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const groupCount = Math.max(visibleRows.length, 1);
  const groupStep = plotW / groupCount;
  const groupWidth = Math.min(84, groupStep * 0.72);
  const barGap = 3;
  const barWidth = Math.max(8, (groupWidth - barGap * 3) / 4);

  return (
    <div className="rounded-2xl border border-white/10 bg-surface-low p-4 sm:p-5 flex flex-col justify-between gap-4 h-full">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-headline text-base font-bold text-white">
            {isTickets
              ? `Biểu đồ Số vé bán theo Quý (${year})`
              : `Biểu đồ Doanh thu theo Quý (${year})`}
          </h3>
          <p className="text-xs text-slate-400">
            So sánh Q1 – Q4 theo {groupBy === 'cinema' ? 'Rạp' : 'Phim'}
            {isTickets ? ' (số vé)' : ''}
            {rows.length > 6 ? ` (Top 6/${rows.length})` : ''}
          </p>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold text-slate-300">
          {QUARTER_SERIES.map((q) => (
            <span key={q.key} className="inline-flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: q.color }}
                aria-hidden="true"
              />
              <span>{q.label}</span>
            </span>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex-1 min-h-[220px] rounded-xl border border-dashed border-white/10 flex items-center justify-center text-xs text-slate-400">
          Đang tải biểu đồ...
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="flex-1 min-h-[220px] rounded-xl border border-dashed border-white/10 flex items-center justify-center text-xs text-slate-400 text-center px-4">
          Chưa có dữ liệu doanh thu theo quý trong năm {year}.
        </div>
      ) : (
        <div className="space-y-2">
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`Biểu đồ cột nhóm doanh thu theo quý năm ${year}`}
              className="w-full min-w-[380px] h-60"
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
                      stroke="rgba(255,255,255,0.08)"
                      strokeDasharray="4 4"
                    />
                    <text x={4} y={y + 3.5} fill="#94a3b8" fontSize="10">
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
                stroke="rgba(255,255,255,0.16)"
              />

              {visibleRows.map((row, idx) => {
                const groupCenter = padLeft + groupStep * idx + groupStep / 2;
                const startX = groupCenter - groupWidth / 2;

                return (
                  <g key={`${row.itemId ?? 'row'}-${idx}`}>
                    {QUARTER_SERIES.map((q, qIdx) => {
                      const val = Number(row[q.key] || 0);
                      const barH = val > 0 ? Math.max(3, (val / maxVal) * plotH) : 2;
                      const x = startX + qIdx * (barWidth + barGap);
                      const y = padTop + plotH - barH;
                      const isActive =
                        hovered?.rowIdx === idx && hovered?.quarter === q.label;

                      return (
                        <rect
                          key={q.key}
                          x={x}
                          y={y}
                          width={barWidth}
                          height={barH}
                          rx={3}
                          fill={q.color}
                          fillOpacity={val > 0 ? (isActive ? 1 : 0.85) : 0.18}
                          className="transition-opacity cursor-pointer"
                          onMouseEnter={() =>
                            setHovered({
                              rowIdx: idx,
                              name: row.name,
                              quarter: q.label,
                              value: val,
                            })
                          }
                          onMouseLeave={() => setHovered(null)}
                        >
                          <title>
                            {row.name} · {q.label}: {formatValue(val)}
                          </title>
                        </rect>
                      );
                    })}

                    <text
                      x={groupCenter}
                      y={padTop + plotH + 16}
                      textAnchor="middle"
                      fill="#cbd5e1"
                      fontSize="10"
                      fontWeight="600"
                    >
                      <title>{row.name}</title>
                      {truncateLabel(row.name, visibleRows.length <= 3 ? 18 : 11)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="min-h-[20px] flex items-center justify-between text-[11px] text-slate-400">
            {hovered ? (
              <span>
                <strong className="text-white">{hovered.name}</strong> · {hovered.quarter}:{' '}
                <strong className="text-secondary">{formatValue(hovered.value)}</strong>
              </span>
            ) : (
              <span>
                {isTickets
                  ? 'Di chuột lên từng cột để xem số vé bán chi tiết của từng quý.'
                  : 'Di chuột lên từng cột để xem doanh thu chi tiết của từng quý.'}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default QuarterlyGroupedBarChart;
