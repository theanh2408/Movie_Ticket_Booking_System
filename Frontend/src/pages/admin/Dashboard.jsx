import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { KpiCard } from '../../components/admin/KpiCard';
import { ChartCard } from '../../components/admin/ChartCard';
import { QuarterlyGroupedBarChart } from '../../components/admin/QuarterlyGroupedBarChart';
import { DateInput } from '../../components/DateInput';
import adminApi from '../../api/adminApi';
import { getApiErrorMessage } from '../../services/adminAxiosClient';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useToast } from '../../context/toastContextValue';
import {
  addDaysISO,
  formatCurrencyVND,
  formatDateVN,
  getTodayISO,
} from '../../utils/adminFormatters';
import { adminInputClasses } from '../../utils/adminUiHelpers';

export const Dashboard = () => {
  const { role, assignedCinemaId } = useAdminAuth();
  const { success, warning, error: toastError } = useToast();
  const isStaff = role === 'STAFF';

  const today = getTodayISO();
  const [selectedCinemaId, setSelectedCinemaId] = useState(
    role === 'MANAGER' && assignedCinemaId ? String(assignedCinemaId) : 'ALL'
  );
  const [presetRange, setPresetRange] = useState('7D');
  const [fromDate, setFromDate] = useState(() => addDaysISO(today, -6));
  const [toDate, setToDate] = useState(today);
  const [dateError, setDateError] = useState('');

  const [cinemas, setCinemas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [revenueData, setRevenueData] = useState(null);
  const [ticketsData, setTicketsData] = useState(null);
  const [occupancyData, setOccupancyData] = useState(null);
  const [showtimePerf, setShowtimePerf] = useState([]);

  // New report tables state
  const currentYear = Number(today.slice(0, 4)) || new Date().getFullYear();
  const [reportYear, setReportYear] = useState(currentYear);
  const [quarterlyGroupBy, setQuarterlyGroupBy] = useState('movie');
  const [staffMetric, setStaffMetric] = useState('revenue');
  const [quarterlyData, setQuarterlyData] = useState(null);
  const [topMoviesData, setTopMoviesData] = useState(null);
  const [reportsLoading, setReportsLoading] = useState(true);

  const isManager = role === 'MANAGER';
  const effectiveQuarterlyGroupBy = isManager ? 'movie' : quarterlyGroupBy;

  const effectiveCinemaId =
    isManager && assignedCinemaId
      ? Number(assignedCinemaId)
      : selectedCinemaId === 'ALL'
        ? null
        : Number(selectedCinemaId);

  useEffect(() => {
    if (isStaff) return;
    adminApi
      .getCinemas()
      .then((list) => setCinemas(Array.isArray(list) ? list : []))
      .catch(() => setCinemas([]));
  }, [isStaff]);

  const loadDashboard = useCallback(async () => {
    if (isStaff || dateError || !fromDate || !toDate) return;
    setLoading(true);
    const params = {
      from: fromDate,
      to: toDate,
      ...(effectiveCinemaId ? { cinemaId: effectiveCinemaId } : {}),
    };
    try {
      const [rev, tkt, occ, perf, topMov] = await Promise.all([
        adminApi.getRevenueStats(params),
        adminApi.getTicketsSoldStats(params),
        adminApi.getOccupancyStats(params),
        adminApi.getShowtimePerformanceStats(params).catch(() => []),
        adminApi.getTopMoviesStats({ ...params, limit: 10 }).catch(() => null),
      ]);

      setRevenueData(rev);
      setTicketsData(tkt);
      setOccupancyData(occ);
      setShowtimePerf(Array.isArray(perf) ? perf : []);
      setTopMoviesData(topMov);
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải dữ liệu thống kê.'));
    } finally {
      setLoading(false);
    }
  }, [isStaff, dateError, effectiveCinemaId, fromDate, toDate, toastError]);

  useEffect(() => {
    if (isStaff) return undefined;
    const id = setTimeout(() => {
      loadDashboard();
    }, 0);
  return () => clearTimeout(id);
  }, [isStaff, loadDashboard]);

  const loadPeriodicReports = useCallback(async () => {
    setReportsLoading(true);
    const cinemaParam = effectiveCinemaId ? { cinemaId: effectiveCinemaId } : {};
    try {
      const qRes = isStaff
        ? await adminApi.getStaffQuarterlyStats({ year: reportYear })
        : await adminApi.getQuarterlyRevenueStats({
            year: reportYear,
            groupBy: effectiveQuarterlyGroupBy,
            ...cinemaParam,
          });
      setQuarterlyData(qRes);
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải báo cáo theo quý.'));
    } finally {
      setReportsLoading(false);
    }
  }, [effectiveCinemaId, effectiveQuarterlyGroupBy, isStaff, reportYear, toastError]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadPeriodicReports();
    }, 0);
  return () => clearTimeout(id);
  }, [loadPeriodicReports]);

  const availableYears = useMemo(
    () => [currentYear, currentYear - 1, currentYear - 2],
    [currentYear]
  );

  const handlePresetChange = (preset) => {
    setPresetRange(preset);
    setDateError('');
    if (preset === 'TODAY') {
      setFromDate(today);
      setToDate(today);
    } else if (preset === '7D') {
      setFromDate(addDaysISO(today, -6));
      setToDate(today);
    } else if (preset === '30D') {
      setFromDate(addDaysISO(today, -29));
      setToDate(today);
    }
  };

  const handleCustomDate = (nextFrom, nextTo) => {
    setPresetRange('CUSTOM');
    setFromDate(nextFrom);
    setToDate(nextTo);
    if (nextFrom && nextTo && nextFrom > nextTo) {
      setDateError('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
    } else {
      setDateError('');
    }
  };

  const stats = useMemo(() => {
    return {
      revenue: Number(revenueData?.totalRevenue || 0),
      soldTickets: Number(ticketsData?.totalTickets || 0),
      openShowtimesCount: Number(occupancyData?.showtimeCount || 0),
      occupancyRate:
        occupancyData?.occupancyRate != null ? Math.round(occupancyData.occupancyRate) : 0,
      bookedSeatsCount: Number(occupancyData?.soldSeats || 0),
      totalOpenSeats: Number(occupancyData?.totalSeats || 0),
    };
  }, [occupancyData, revenueData, ticketsData]);

  const revenueSeries = useMemo(() => {
    const revDaily = revenueData?.daily || [];
    const tktMap = new Map(
      (ticketsData?.daily || []).map((d) => [String(d.date).slice(0, 10), Number(d.count || 0)])
    );
    return revDaily.map((d) => {
      const dIso = String(d.date).slice(0, 10);
      return {
        fullDate: dIso,
        label: dIso.slice(5).split('-').reverse().join('-'),
        value: Number(d.amount || 0),
        ticketsCount: tktMap.get(dIso) ?? Number(d.count || 0),
      };
    });
  }, [revenueData, ticketsData]);

  const roomOccupancyList = useMemo(() => {
    const byRoom = new Map();
    for (const s of showtimePerf) {
      const key = `${s.cinemaName || ''}::${s.roomName || 'Phòng'}`;
      if (!byRoom.has(key)) {
        byRoom.set(key, {
          RoomID: key,
          RoomName: s.roomName || 'Phòng',
          CinemaName: s.cinemaName || '',
          booked: 0,
          total: 0,
        });
      }
      const entry = byRoom.get(key);
      entry.booked += Number(s.ticketsSold ?? s.soldSeats ?? 0);
      entry.total += Number(s.totalSeats || 0);
    }
    return Array.from(byRoom.values())
      .map((r) => ({
        ...r,
        pct: r.total > 0 ? Math.round((r.booked / r.total) * 100) : 0,
      }))
      .slice(0, 6);
  }, [showtimePerf]);

  const handleExportReport = async () => {
    if (dateError) {
      warning('Vui lòng sửa lỗi khoảng ngày trước khi xuất báo cáo.');
      return;
    }
    try {
      const blob = await adminApi.exportRevenueTrendExcel({
        from: fromDate,
        to: toDate,
        ...(effectiveCinemaId ? { cinemaId: effectiveCinemaId } : {}),
      });
      const toFileDate = (iso) => iso.split('-').reverse().join('_');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Revenue_Trend_${toFileDate(fromDate)}_den_${toFileDate(toDate)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      success('Đã xuất báo cáo Excel thành công.');
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể xuất báo cáo Excel.'));
    }
  };

  const staffQuarterlyRows = useMemo(() => {
    const raw = quarterlyData?.rows || [];
    if (staffMetric === 'tickets') {
      return raw
        .map((r) => ({
          itemId: r.itemId,
          name: r.name,
          q1: Number(r.q1Tickets || 0),
          q2: Number(r.q2Tickets || 0),
          q3: Number(r.q3Tickets || 0),
          q4: Number(r.q4Tickets || 0),
          total: Number(r.totalTickets || 0),
        }))
        .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'vi'));
    }
    return raw.map((r) => ({
      itemId: r.itemId,
      name: r.name,
      q1: Number(r.q1 || 0),
      q2: Number(r.q2 || 0),
      q3: Number(r.q3 || 0),
      q4: Number(r.q4 || 0),
      total: Number(r.total || 0),
    }));
  }, [quarterlyData, staffMetric]);

  const staffGrandTotal = useMemo(() => {
    const gt = quarterlyData?.grandTotal;
    if (!gt) return null;
    if (staffMetric === 'tickets') {
      return {
        name: gt.name || 'Tổng cộng',
        q1: Number(gt.q1Tickets || 0),
        q2: Number(gt.q2Tickets || 0),
        q3: Number(gt.q3Tickets || 0),
        q4: Number(gt.q4Tickets || 0),
        total: Number(gt.totalTickets || 0),
      };
    }
    return {
      name: gt.name || 'Tổng cộng',
      q1: Number(gt.q1 || 0),
      q2: Number(gt.q2 || 0),
      q3: Number(gt.q3 || 0),
      q4: Number(gt.q4 || 0),
      total: Number(gt.total || 0),
    };
  }, [quarterlyData, staffMetric]);

  const formatStaffCell = (val) =>
    staffMetric === 'tickets'
      ? `${Number(val || 0).toLocaleString('vi-VN')} vé`
      : formatCurrencyVND(val);

  if (isStaff) {
    return (
      <AdminLayout
        title="Báo cáo Doanh thu theo Quý"
        subtitle="Thống kê kết quả bán vé theo từng quý của bạn (theo Phim)"
      >
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          <section className="xl:col-span-7 rounded-2xl border border-white/10 bg-surface-low p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-headline text-base font-bold text-white">
                  {staffMetric === 'tickets'
                    ? `Báo cáo Số vé bán theo Quý (${reportYear})`
                    : `Báo cáo Doanh thu theo Quý (${reportYear})`}
                </h3>
                <p className="text-xs text-slate-400">
                  {staffMetric === 'tickets'
                    ? 'Tổng hợp số vé bán được của bạn theo Q1 – Q4, phân theo Phim'
                    : 'Tổng hợp doanh thu bán vé của bạn theo Q1 – Q4, phân theo Phim'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-white/10 bg-surface p-1">
                  <button
                    type="button"
                    onClick={() => setStaffMetric('revenue')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      staffMetric === 'revenue'
                        ? 'bg-active text-on-active shadow-glow-nav'
                        : 'text-slate-300 hover:bg-surface-high'
                    }`}
                  >
                    Theo tiền
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffMetric('tickets')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      staffMetric === 'tickets'
                        ? 'bg-active text-on-active shadow-glow-nav'
                        : 'text-slate-300 hover:bg-surface-high'
                    }`}
                  >
                    Theo vé
                  </button>
                </div>

                <select
                  aria-label="Chọn năm báo cáo"
                  value={reportYear}
                  onChange={(e) => setReportYear(Number(e.target.value))}
                  className={`${adminInputClasses()} w-auto py-1.5 text-xs`}
                >
                  {[currentYear, currentYear - 1, currentYear - 2].map((y) => (
                    <option key={y} value={y}>
                      Năm {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead className="bg-white/[0.03] text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="px-3.5 py-3">Phim</th>
                    <th className="px-3 py-3 text-right">Q1</th>
                    <th className="px-3 py-3 text-right">Q2</th>
                    <th className="px-3 py-3 text-right">Q3</th>
                    <th className="px-3 py-3 text-right">Q4</th>
                    <th className="px-3.5 py-3 text-right">Tổng cộng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {reportsLoading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                        Đang tải dữ liệu báo cáo theo quý...
                      </td>
                    </tr>
                  ) : staffQuarterlyRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                        Bạn chưa có giao dịch thanh toán thành công nào trong năm {reportYear}.
                      </td>
                    </tr>
                  ) : (
                    staffQuarterlyRows.map((row, idx) => (
                      <tr key={`${row.itemId ?? 'x'}-${idx}`} className="hover:bg-white/[0.02]">
                        <td className="px-3.5 py-2.5 font-semibold text-white">{row.name}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">{formatStaffCell(row.q1)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">{formatStaffCell(row.q2)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">{formatStaffCell(row.q3)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">{formatStaffCell(row.q4)}</td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums font-bold text-secondary">
                          {formatStaffCell(row.total)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {staffGrandTotal && (
                  <tfoot className="border-t-2 border-white/15 bg-white/[0.04] font-bold text-white">
                    <tr>
                      <td className="px-3.5 py-3">{staffGrandTotal.name}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatStaffCell(staffGrandTotal.q1)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatStaffCell(staffGrandTotal.q2)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatStaffCell(staffGrandTotal.q3)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatStaffCell(staffGrandTotal.q4)}</td>
                      <td className="px-3.5 py-3 text-right tabular-nums text-emerald-300">
                        {formatStaffCell(staffGrandTotal.total)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </section>

          <div className="xl:col-span-5">
            <QuarterlyGroupedBarChart
              rows={staffQuarterlyRows}
              year={reportYear}
              groupBy="movie"
              metric={staffMetric}
              loading={reportsLoading}
            />
          </div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout
      title="Tổng quan & Thống kê Báo cáo"
      subtitle="Theo dõi doanh thu vé, tỷ lệ lấp đầy phòng chiếu và các giao dịch cần đối soát"
    >
      {/* Filter Toolbar */}
      <div className="rounded-2xl border border-white/10 bg-surface-low p-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label
              htmlFor="dash-cinema-filter"
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-400"
            >
              Phạm vi Rạp {role === 'MANAGER' && '(Cố định theo quyền)'}
            </label>
            <select
              id="dash-cinema-filter"
              disabled={role === 'MANAGER'}
              value={effectiveCinemaId ? String(effectiveCinemaId) : 'ALL'}
              onChange={(e) => setSelectedCinemaId(e.target.value)}
              className={adminInputClasses(false, role === 'MANAGER')}
            >
              {role === 'ADMIN' && <option value="ALL">Tất cả rạp</option>}
              {cinemas.map((c) => (
                <option key={c.cinemaId} value={String(c.cinemaId)}>
                  {c.cinemaName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface p-1">
            {[
              { id: 'TODAY', label: 'Hôm nay' },
              { id: '7D', label: '7 ngày' },
              { id: '30D', label: '30 ngày' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePresetChange(p.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer admin-focus-ring ${
                  presetRange === p.id
                    ? 'bg-active text-on-active shadow-glow-active hover:bg-active-hover'
                    : 'text-slate-300 hover:bg-surface-high'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div>
              <label htmlFor="dash-from" className="sr-only">
                Từ ngày
              </label>
              <DateInput
                id="dash-from"
                value={fromDate}
                onChange={(e) => handleCustomDate(e.target.value, toDate)}
                wrapperClassName="w-[144px]"
                className={`${adminInputClasses(Boolean(dateError))} py-1.5 text-xs ${
                  presetRange === 'CUSTOM' && !dateError
                    ? 'border-primary hover:border-primary focus:border-primary ring-1 ring-primary/35'
                    : ''
                }`}
              />
            </div>
            <span className="text-slate-400 text-xs">→</span>
            <div>
              <label htmlFor="dash-to" className="sr-only">
                Đến ngày
              </label>
              <DateInput
                id="dash-to"
                value={toDate}
                onChange={(e) => handleCustomDate(fromDate, e.target.value)}
                wrapperClassName="w-[144px]"
                className={`${adminInputClasses(Boolean(dateError))} py-1.5 text-xs ${
                  presetRange === 'CUSTOM' && !dateError
                    ? 'border-primary hover:border-primary focus:border-primary ring-1 ring-primary/35'
                    : ''
                }`}
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportReport}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-surface-container px-4 py-2.5 text-xs font-bold text-white hover:bg-surface-high transition-colors cursor-pointer shrink-0 admin-focus-ring"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            download
          </span>
          <span>Xuất báo cáo Excel</span>
        </button>
      </div>

      {dateError && (
        <p className="text-xs text-red-400 flex items-center gap-1.5" role="alert">
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            error
          </span>
          <span>{dateError}</span>
        </p>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <KpiCard
          title="Doanh thu thực thu"
          value={loading ? '...' : formatCurrencyVND(stats.revenue)}
          subtitle="Từ các đơn đã thanh toán thành công"
          icon="payments"
          tone="success"
        />
        <KpiCard
          title="Số vé đã bán"
          value={loading ? '...' : `${stats.soldTickets} vé`}
          subtitle="Vé đã thanh toán (theo ngày tạo đơn)"
          icon="confirmation_number"
          tone="info"
        />
        <KpiCard
          title="Tỷ lệ lấp đầy ghế"
          value={loading ? '...' : `${stats.occupancyRate}%`}
          subtitle={`${stats.bookedSeatsCount}/${stats.totalOpenSeats} ghế ở ${stats.openShowtimesCount} suất (theo ngày chiếu)`}
          icon="event_seat"
          tone="secondary"
        />
      </div>

      {/* Chart + Room Occupancy */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2">
          <ChartCard
            title="Xu hướng Doanh thu theo ngày"
            subtitle={`Khoảng thời gian ${formatDateVN(fromDate)} – ${formatDateVN(toDate)}`}
            series={revenueSeries}
          />
        </div>

        <div className="rounded-2xl border border-white/10 bg-surface-low p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-headline text-base font-bold text-white">Công suất Phòng chiếu</h3>
              <p className="text-xs text-slate-400">Tỷ lệ ghế đã bán trên các suất trong kỳ</p>
            </div>
            <Link
              to="/admin/rooms"
              className="text-xs font-semibold text-secondary hover:underline"
            >
              Chi tiết
            </Link>
          </div>

          <div className="space-y-3.5">
            {roomOccupancyList.length === 0 ? (
              <p className="text-xs text-slate-400">Chưa có dữ liệu suất chiếu trong khoảng thời gian này.</p>
            ) : (
              roomOccupancyList.map((r) => (
                <div key={r.RoomID} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{r.RoomName}</p>
                      <p className="text-[11px] text-slate-400 truncate">{r.CinemaName}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-headline font-bold text-secondary">{r.pct}%</span>
                      <p className="text-[10px] text-slate-400">
                        {r.booked}/{r.total} ghế
                      </p>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-all"
                      style={{ width: `${Math.min(100, Math.max(2, r.pct))}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 1. Báo cáo doanh thu theo quý + Biểu đồ cột nhóm */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <section className="xl:col-span-7 rounded-2xl border border-white/10 bg-surface-low p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-headline text-base font-bold text-white">
                Báo cáo Doanh thu theo Quý ({reportYear})
              </h3>
              <p className="text-xs text-slate-400">
                Tổng hợp doanh thu thực thu theo Q1 – Q4, phân theo {effectiveQuarterlyGroupBy === 'cinema' ? 'Rạp' : 'Phim'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isManager && (
                <div className="inline-flex rounded-xl border border-white/10 bg-surface p-1">
                  <button
                    type="button"
                    onClick={() => setQuarterlyGroupBy('movie')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      effectiveQuarterlyGroupBy === 'movie'
                        ? 'bg-active text-on-active shadow-glow-nav'
                        : 'text-slate-300 hover:bg-surface-high'
                    }`}
                  >
                    Theo Phim
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuarterlyGroupBy('cinema')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      effectiveQuarterlyGroupBy === 'cinema'
                        ? 'bg-active text-on-active shadow-glow-nav'
                        : 'text-slate-300 hover:bg-surface-high'
                    }`}
                  >
                    Theo Rạp
                  </button>
                </div>
              )}

              <select
                aria-label="Chọn năm báo cáo"
                value={reportYear}
                onChange={(e) => setReportYear(Number(e.target.value))}
                className={`${adminInputClasses()} w-auto py-1.5 text-xs`}
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    Năm {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="bg-white/[0.03] text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-white/10">
                <tr>
                  <th className="px-3.5 py-3">{effectiveQuarterlyGroupBy === 'cinema' ? 'Rạp chiếu' : 'Phim'}</th>
                  <th className="px-3 py-3 text-right">Q1</th>
                  <th className="px-3 py-3 text-right">Q2</th>
                  <th className="px-3 py-3 text-right">Q3</th>
                  <th className="px-3 py-3 text-right">Q4</th>
                  <th className="px-3.5 py-3 text-right">Tổng cộng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {reportsLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                      Đang tải dữ liệu báo cáo theo quý...
                    </td>
                  </tr>
                ) : (quarterlyData?.rows || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                      Chưa có giao dịch thanh toán thành công trong năm {reportYear}.
                    </td>
                  </tr>
                ) : (
                  quarterlyData.rows.map((row, idx) => (
                    <tr key={`${row.itemId ?? 'x'}-${idx}`} className="hover:bg-white/[0.02]">
                      <td className="px-3.5 py-2.5 font-semibold text-white">{row.name}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">{formatCurrencyVND(row.q1)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">{formatCurrencyVND(row.q2)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">{formatCurrencyVND(row.q3)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-200">{formatCurrencyVND(row.q4)}</td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums font-bold text-secondary">
                        {formatCurrencyVND(row.total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {quarterlyData?.grandTotal && (
                <tfoot className="border-t-2 border-white/15 bg-white/[0.04] font-bold text-white">
                  <tr>
                    <td className="px-3.5 py-3">{quarterlyData.grandTotal.name || 'Tổng cộng'}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatCurrencyVND(quarterlyData.grandTotal.q1)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatCurrencyVND(quarterlyData.grandTotal.q2)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatCurrencyVND(quarterlyData.grandTotal.q3)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatCurrencyVND(quarterlyData.grandTotal.q4)}</td>
                    <td className="px-3.5 py-3 text-right tabular-nums text-emerald-300">
                      {formatCurrencyVND(quarterlyData.grandTotal.total)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>

        <div className="xl:col-span-5">
          <QuarterlyGroupedBarChart
            rows={quarterlyData?.rows || []}
            year={reportYear}
            groupBy={effectiveQuarterlyGroupBy}
            loading={reportsLoading}
          />
        </div>
      </div>

      {/* TOP 10 Phim doanh thu cao nhất */}
      <section className="rounded-2xl border border-white/10 bg-surface-low p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-headline text-base font-bold text-white">
              TOP 10 Phim Doanh thu cao nhất
            </h3>
            <p className="text-xs text-slate-400">
              Xếp hạng trong khoảng thời gian {formatDateVN(fromDate)} – {formatDateVN(toDate)}
            </p>
          </div>
          <span className="text-xs text-slate-400">
            Tổng doanh thu toàn kỳ:{' '}
            <strong className="text-emerald-300 tabular-nums">
              {formatCurrencyVND(topMoviesData?.totalRevenue || 0)}
            </strong>
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-white/[0.03] text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-white/10">
              <tr>
                <th className="px-4 py-3 w-16 text-center">Hạng</th>
                <th className="px-4 py-3">Tên phim</th>
                <th className="px-4 py-3 text-right">Vé bán</th>
                <th className="px-4 py-3 text-right">Giao dịch</th>
                <th className="px-4 py-3 text-right">Tỷ trọng</th>
                <th className="px-4 py-3 text-right">Doanh thu thực thu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    Đang tải xếp hạng phim...
                  </td>
                </tr>
              ) : (topMoviesData?.movies || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    Chưa có dữ liệu doanh thu phim trong khoảng thời gian này.
                  </td>
                </tr>
              ) : (
                topMoviesData.movies.map((m) => (
                  <tr key={`${m.movieId ?? m.movieTitle}-${m.rank}`} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-2.5 text-center">
                      <span
                        className={`inline-flex size-6 items-center justify-center rounded-full text-[11px] font-bold ${
                          m.rank === 1
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                            : m.rank === 2
                              ? 'bg-slate-300/20 text-slate-200 border border-slate-300/40'
                              : m.rank === 3
                                ? 'bg-orange-500/20 text-orange-300 border border-orange-400/40'
                                : 'bg-surface-container text-slate-400'
                        }`}
                      >
                        {m.rank}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-white">{m.movieTitle}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-300">{m.ticketsSold}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-300">{m.paymentCount}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-sky-300">{m.sharePercent}%</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-bold text-secondary">
                      {formatCurrencyVND(m.revenue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

    </AdminLayout>
  );
};

export default Dashboard;
