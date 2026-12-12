import { useMemo, useState } from 'react';
import { Table2, TrendingUp } from 'lucide-react';
import { formatCurrencyVND, formatDateVN } from '../../utils/adminFormatters';

function formatAxisCurrency(val) {
  if (val >= 1_000_000) {
    const m = val / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}tr`;
  }
  if (val >= 1_000) {
    return `${Math.round(val / 1_000)}k`;
  }
  return String(Math.round(val));
}

/**
 * Smooth monotone cubic spline (Fritsch-Carlson) so revenue never overshoots below 0.
 */
function buildMonotoneCurve(points, maxY) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  if (points.length === 2) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} L ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`;
  }

  const n = points.length;
  const dx = [];
  const dy = [];
  const slopes = [];

  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1].x - points[i].x);
    dy.push(points[i + 1].y - points[i].y);
    slopes.push(dx[i] === 0 ? 0 : dy[i] / dx[i]);
  }

  const tangents = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangents[i] = (w1 + w2) / (w1 / slopes[i - 1] + w2 / slopes[i]);
    }
  }

  const clampY = (y) => Math.min(maxY, y);

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const seg = dx[i] / 3;
    const cp1x = points[i].x + seg;
    const cp1y = clampY(points[i].y + tangents[i] * seg);
    const cp2x = points[i + 1].x - seg;
    const cp2y = clampY(points[i + 1].y - tangents[i + 1] * seg);
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${points[i + 1].x.toFixed(1)} ${points[i + 1].y.toFixed(1)}`;
  }

  return d;
}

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

  const normalizedSeries = useMemo(
    () =>
      series.map((s) => ({
        ...s,
        value: Number(s.value || 0),
        ticketsCount: Number(s.ticketsCount || 0),
      })),
    [series]
  );

  const peakPointSummary = useMemo(() => {
    if (normalizedSeries.length === 0) return null;
    return normalizedSeries.reduce((best, item) => (item.value > best.value ? item : best), normalizedSeries[0]);
  }, [normalizedSeries]);

  const rawMax = Math.max(...normalizedSeries.map((s) => s.value), 0);
  const maxVal = rawMax > 0 ? rawMax * 1.12 : 100000;

  const width = 720;
  const height = 288;
  const padLeft = 52;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const baselineY = padTop + plotH;

  const points = useMemo(
    () =>
      normalizedSeries.map((item, idx) => {
        const x =
          normalizedSeries.length <= 1
            ? padLeft + plotW / 2
            : padLeft + (idx / (normalizedSeries.length - 1)) * plotW;
        const y = baselineY - (item.value / maxVal) * plotH;
        return { ...item, x, y, idx };
      }),
    [normalizedSeries, padLeft, plotW, baselineY, maxVal, plotH]
  );

  const hoveredPoint = hoveredIdx !== null ? points[hoveredIdx] ?? null : null;

  const linePath = useMemo(() => buildMonotoneCurve(points, baselineY), [points, baselineY]);
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${points[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`
      : '';

  return (
    <section className="rounded-2xl border border-gray-100 bg-white p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-5 h-full">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-gray-900 leading-6">{title}</h3>
          {subtitle && (
            <p className="admin-mono text-xs text-gray-500 mt-1">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-3">
          {peakPointSummary && peakPointSummary.value > 0 && !showTableFallback && (
            <div className="hidden sm:block text-right">
              <p className="text-xs text-gray-500">Đỉnh ngày {peakPointSummary.label}</p>
              <p className="admin-mono text-xs font-medium text-gray-900">
                {formatCurrencyVND(peakPointSummary.value)}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowTableFallback((v) => !v)}
            className="inline-flex h-8 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 hover:text-gray-900 active:scale-[0.98] transition-[background-color,color,transform] duration-150 cursor-pointer admin-focus-ring"
          >
            {showTableFallback ? (
              <TrendingUp size={15} strokeWidth={1.5} aria-hidden="true" className="text-gray-500" />
            ) : (
              <Table2 size={15} strokeWidth={1.5} aria-hidden="true" className="text-gray-500" />
            )}
            <span>{showTableFallback ? 'Biểu đồ' : 'Bảng số liệu'}</span>
          </button>
        </div>
      </div>

      {normalizedSeries.length === 0 ? (
        <div className="flex-1 min-h-[280px] rounded-xl border border-dashed border-gray-200 bg-gray-50/50 flex items-center justify-center p-8 text-center text-xs text-gray-500">
          Chưa có dữ liệu doanh thu trong khoảng thời gian đã chọn
        </div>
      ) : showTableFallback ? (
        <div className="overflow-x-auto rounded-xl border border-gray-100">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50/80 text-gray-500 border-b border-gray-100">
              <tr>
                <th className="px-4 py-3 font-medium">Ngày</th>
                <th className="px-4 py-3 text-right font-medium">Số vé</th>
                <th className="px-4 py-3 text-right font-medium">Doanh thu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {normalizedSeries.map((row) => (
                <tr key={row.fullDate} className="hover:bg-gray-50/70 transition-colors duration-150">
                  <td className="px-4 py-3 admin-mono text-gray-700">{formatDateVN(row.fullDate)}</td>
                  <td className="px-4 py-3 text-right admin-mono text-gray-600">
                    {row.ticketsCount.toLocaleString('vi-VN')}
                  </td>
                  <td className="px-4 py-3 text-right admin-mono font-medium text-gray-900">
                    {formatCurrencyVND(row.value)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <div
            className="relative w-full min-w-[460px]"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`Biểu đồ ${title}`}
              className="w-full h-[280px] sm:h-[300px] overflow-visible"
            >
              <defs>
                <linearGradient id="adminRevGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#005198" stopOpacity="0.16" />
                  <stop offset="85%" stopColor="#005198" stopOpacity="0.02" />
                  <stop offset="100%" stopColor="#005198" stopOpacity="0" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = baselineY - ratio * plotH;
                const isZero = ratio === 0;
                return (
                  <g key={ratio}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke={isZero ? '#e5e7eb' : '#f3f4f6'}
                      strokeDasharray={isZero ? undefined : '3 4'}
                    />
                    <text
                      x={padLeft - 10}
                      y={y + 4}
                      textAnchor="end"
                      fill="#6b7280"
                      fontSize="11"
                      style={{ fontFamily: 'var(--font-admin-mono)' }}
                    >
                      {formatAxisCurrency(maxVal * ratio)}
                    </text>
                  </g>
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#adminRevGradient)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#005198"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {hoveredPoint && (
                <line
                  x1={hoveredPoint.x}
                  y1={padTop}
                  x2={hoveredPoint.x}
                  y2={baselineY}
                  stroke="#d1d5db"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              )}

              {points.map((p, idx) => {
                const isHovered = hoveredIdx === idx;
                const showLabel =
                  points.length <= 10 ||
                  idx % 5 === 0 ||
                  idx === points.length - 1;
                const showRestingDot = points.length <= 12;
                const stepW =
                  points.length <= 1 ? plotW : plotW / Math.max(points.length - 1, 1);
                const hitX = Math.max(padLeft - 12, p.x - stepW / 2);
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
                      y={padTop - 8}
                      width={hitW}
                      height={plotH + 16}
                      fill="transparent"
                    />
                    {isHovered && (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r="8"
                        fill="rgba(0, 81, 152, 0.14)"
                      />
                    )}
                    {(showRestingDot || isHovered) && (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={isHovered ? '4.5' : '3'}
                        fill={isHovered ? '#005198' : '#ffffff'}
                        stroke="#005198"
                        strokeWidth="2"
                      />
                    )}
                    {showLabel && (
                      <text
                        x={p.x}
                        y={height - 6}
                        textAnchor="middle"
                        fill={isHovered ? '#111827' : '#6b7280'}
                        fontSize="11"
                        fontWeight={isHovered ? '500' : '400'}
                        style={{ fontFamily: 'var(--font-admin-mono)' }}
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
                  className="pointer-events-none absolute z-20 min-w-[168px] rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs shadow-lg"
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    transform: verticalTransform,
                  }}
                >
                  <p className="admin-mono text-[11px] text-gray-500">
                    {formatDateVN(hoveredPoint.fullDate)}
                  </p>
                  <p className="mt-1 admin-mono text-sm font-semibold text-gray-900">
                    {formatCurrencyVND(hoveredPoint.value)}
                  </p>
                  <p className="mt-1 admin-mono text-[11px] text-gray-500">
                    {hoveredPoint.ticketsCount > 0
                      ? `${hoveredPoint.ticketsCount.toLocaleString('vi-VN')} vé đã bán`
                      : 'Chưa phát sinh giao dịch'}
                  </p>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </section>
  );
};
