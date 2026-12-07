import { useState } from 'react';
import { formatCurrencyVND, formatDateVN } from '../../utils/adminFormatters';

/**
 * Accessible SVG Revenue Line/Area Chart + Data Table Fallback
 */
export const ChartCard = ({
  title,
  subtitle = '',
  series = [], // [{ label, fullDate, value, ticketsCount }]
}) => {
  const [showTableFallback, setShowTableFallback] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const normalizedSeries = series.map((s) => ({
    ...s,
    value: Number(s.value || 0),
    ticketsCount: Number(s.ticketsCount || 0),
  }));

  const maxVal = Math.max(...normalizedSeries.map((s) => s.value), 100000);
  const width = 640;
  const height = 220;
  const padX = 44;
  const padY = 24;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const points = normalizedSeries.map((item, idx) => {
    const x =
      normalizedSeries.length <= 1
        ? padX + plotW / 2
        : padX + (idx / (normalizedSeries.length - 1)) * plotW;
    const y = padY + plotH - (item.value / maxVal) * plotH;
    return { ...item, x, y, idx };
  });

  const hoveredPoint = hoveredIdx !== null ? points[hoveredIdx] ?? null : null;

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padY + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`
      : '';

  return (
    <div className="rounded-2xl border border-white/10 bg-surface-low p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-headline text-base font-bold text-white">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={() => setShowTableFallback((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-container px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-surface-high cursor-pointer admin-focus-ring"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            {showTableFallback ? 'show_chart' : 'table_rows'}
          </span>
          <span>{showTableFallback ? 'Xem biểu đồ' : 'Xem bảng số liệu'}</span>
        </button>
      </div>

      {normalizedSeries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-xs text-slate-400">
          Không có dữ liệu doanh thu trong khoảng thời gian đã chọn.
        </div>
      ) : showTableFallback ? (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-container text-slate-300 uppercase">
              <tr>
                <th className="px-3.5 py-2.5">Ngày</th>
                <th className="px-3.5 py-2.5 text-right">Số vé</th>
                <th className="px-3.5 py-2.5 text-right">Doanh thu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {normalizedSeries.map((row) => (
                <tr key={row.fullDate}>
                  <td className="px-3.5 py-2 text-on-surface">{formatDateVN(row.fullDate)}</td>
                  <td className="px-3.5 py-2 text-right text-slate-300">{row.ticketsCount}</td>
                  <td className="px-3.5 py-2 text-right font-semibold text-secondary">
                    {formatCurrencyVND(row.value)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="w-full overflow-x-auto">
            <div
              className="relative w-full min-w-[460px]"
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <svg
                viewBox={`0 0 ${width} ${height}`}
                role="img"
                aria-label={`Biểu đồ ${title}`}
                className="w-full h-52 overflow-visible"
              >
                <defs>
                  <linearGradient id="adminRevGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22c55e" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#22c55e" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {[0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = padY + plotH - ratio * plotH;
                  return (
                    <g key={ratio}>
                      <line
                        x1={padX}
                        y1={y}
                        x2={width - padX}
                        y2={y}
                        stroke="rgba(255,255,255,0.08)"
                        strokeDasharray="4 4"
                      />
                      <text x={4} y={y + 4} fill="#94a3b8" fontSize="10">
                        {Math.round((maxVal * ratio) / 1000)}k
                      </text>
                    </g>
                  );
                })}

                {areaPath && <path d={areaPath} fill="url(#adminRevGradient)" />}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#22c55e"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {hoveredPoint && (
                  <line
                    x1={hoveredPoint.x}
                    y1={padY}
                    x2={hoveredPoint.x}
                    y2={padY + plotH}
                    stroke="rgba(34, 197, 94, 0.45)"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                )}

                {points.map((p, idx) => {
                  const isHovered = hoveredIdx === idx;
                  const showLabel =
                    points.length <= 10 ||
                    idx % 5 === 0 ||
                    idx === points.length - 1;
                  const stepW =
                    points.length <= 1 ? plotW : plotW / Math.max(points.length - 1, 1);
                  const hitX = Math.max(padX - 12, p.x - stepW / 2);
                  const hitW = Math.max(20, stepW);

                  return (
                    <g
                      key={p.fullDate}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onFocus={() => setHoveredIdx(idx)}
                      onBlur={() => setHoveredIdx(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={hitX}
                        y={padY - 8}
                        width={hitW}
                        height={plotH + 16}
                        fill="transparent"
                      />
                      {isHovered && (
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r="9"
                          fill="rgba(34, 197, 94, 0.22)"
                        />
                      )}
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={isHovered ? '5.5' : '4'}
                        fill={isHovered ? '#22c55e' : '#0f131d'}
                        stroke="#22c55e"
                        strokeWidth="2.5"
                      />
                      {showLabel && (
                        <text
                          x={p.x}
                          y={height - 4}
                          textAnchor="middle"
                          fill={isHovered ? '#ffffff' : '#94a3b8'}
                          fontSize="10"
                          fontWeight={isHovered ? '700' : '400'}
                        >
                          {p.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>

              {hoveredPoint && (() => {
                const leftPct = (hoveredPoint.x / width) * 100;
                const topPct = (hoveredPoint.y / height) * 100;
                const alignTransform =
                  leftPct < 18
                    ? 'translate(0%, -115%)'
                    : leftPct > 82
                      ? 'translate(-100%, -115%)'
                      : 'translate(-50%, -115%)';
                const verticalTransform =
                  topPct < 30
                    ? alignTransform.replace('-115%', '22%')
                    : alignTransform;

                return (
                  <div
                    role="tooltip"
                    className="pointer-events-none absolute z-20 min-w-[165px] rounded-xl border border-emerald-500/35 bg-surface-lowest/95 px-3 py-2 text-xs shadow-xl backdrop-blur-sm"
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      transform: verticalTransform,
                    }}
                  >
                    <p className="text-[11px] font-semibold text-slate-300">
                      Ngày: <span className="text-white">{formatDateVN(hoveredPoint.fullDate)}</span>
                    </p>
                    <p className="mt-1 text-[11px] text-slate-300">
                      Doanh thu:{' '}
                      <strong className="font-bold text-emerald-400 tabular-nums">
                        {formatCurrencyVND(hoveredPoint.value)}
                      </strong>
                    </p>
                    {hoveredPoint.value === 0 && (
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        Không phát sinh doanh thu
                      </p>
                    )}
                    {hoveredPoint.ticketsCount > 0 && (
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        Số vé bán: <span className="text-slate-200 font-semibold">{hoveredPoint.ticketsCount} vé</span>
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            Di chuột lên các điểm dữ liệu hoặc bấm &ldquo;Xem bảng số liệu&rdquo; để xem chi tiết doanh thu theo ngày.
          </p>
        </div>
      )}
    </div>
  );
};
