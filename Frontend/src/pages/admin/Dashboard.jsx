import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowUpRight, Download } from 'lucide-react';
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

const PRESET_LABELS = {
  TODAY: 'Hôm nay',
  '7D': '7 ngày',
  '30D': '30 ngày',
  CUSTOM: 'Tùy chọn',
};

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

  // Periodic report state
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
      toastError(getApiErrorMessage(err, 'Không thể tải dữ liệu thống kê'));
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
      toastError(getApiErrorMessage(err, 'Không thể tải báo cáo theo quý'));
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
      setDateError('Ngày bắt đầu không được lớn hơn ngày kết thúc');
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
      .sort((a, b) => b.pct - a.pct || b.booked - a.booked)
      .slice(0, 6);
  }, [showtimePerf]);

  const handleExportReport = async () => {
    if (dateError) {
      warning('Vui lòng sửa lỗi khoảng ngày trước khi xuất báo cáo');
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
      success('Đã xuất báo cáo Excel');
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể xuất báo cáo Excel'));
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
        title="Báo cáo doanh thu theo quý"
        subtitle="Kết quả bán vé theo từng quý của bạn, phân theo phim"
      >
        <div className="admin-enter grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <section className="xl:col-span-7 rounded-2xl border border-gray-100 bg-white p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-gray-900 leading-6">
                  {staffMetric === 'tickets'
                    ? `Số vé bán theo quý (${reportYear})`
                    : `Doanh thu theo quý (${reportYear})`}
                </h3>
                <p className="text-xs text-gray-500 mt-1">
                  {staffMetric === 'tickets'
                    ? 'Tổng hợp số vé bán được qua Q1 – Q4 theo phim'
                    : 'Tổng hợp doanh thu bán vé qua Q1 – Q4 theo phim'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex h-9 items-center rounded-xl border border-gray-200 bg-gray-50 p-1">
                  <button
                    type="button"
                    onClick={() => setStaffMetric('revenue')}
                    className={`h-7 rounded-lg px-3 text-xs transition-colors duration-150 cursor-pointer admin-focus-ring ${
                      staffMetric === 'revenue'
                        ? 'bg-[#005198]/10 text-[#005198] font-medium'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Theo tiền
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffMetric('tickets')}
                    className={`h-7 rounded-lg px-3 text-xs transition-colors duration-150 cursor-pointer admin-focus-ring ${
                      staffMetric === 'tickets'
                        ? 'bg-[#005198]/10 text-[#005198] font-medium'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Theo vé
                  </button>
                </div>

                <select
                  aria-label="Chọn năm báo cáo"
                  value={reportYear}
                  onChange={(e) => setReportYear(Number(e.target.value))}
                  className={`${adminInputClasses()} w-auto h-9 py-0 text-xs admin-mono`}
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      Năm {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-gray-100">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead className="bg-gray-50/80 text-gray-500 border-b border-gray-100">
                  <tr>
                    <th className="px-4 py-3 font-medium">Phim</th>
                    <th className="px-3 py-3 text-right font-medium">Q1</th>
                    <th className="px-3 py-3 text-right font-medium">Q2</th>
                    <th className="px-3 py-3 text-right font-medium">Q3</th>
                    <th className="px-3 py-3 text-right font-medium">Q4</th>
                    <th className="px-4 py-3 text-right font-medium">Tổng cộng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {reportsLoading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                        Đang tải dữ liệu báo cáo theo quý...
                      </td>
                    </tr>
                  ) : staffQuarterlyRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                        Chưa có giao dịch thanh toán thành công trong năm {reportYear}
                      </td>
                    </tr>
                  ) : (
                    staffQuarterlyRows.map((row, idx) => (
                      <tr
                        key={`${row.itemId ?? 'x'}-${idx}`}
                        className="hover:bg-gray-50/70 transition-colors duration-150"
                      >
                        <td className="px-4 py-3 font-semibold text-gray-900">{row.name}</td>
                        <td className="px-3 py-3 text-right admin-mono text-gray-600">
                          {formatStaffCell(row.q1)}
                        </td>
                        <td className="px-3 py-3 text-right admin-mono text-gray-600">
                          {formatStaffCell(row.q2)}
                        </td>
                        <td className="px-3 py-3 text-right admin-mono text-gray-600">
                          {formatStaffCell(row.q3)}
                        </td>
                        <td className="px-3 py-3 text-right admin-mono text-gray-600">
                          {formatStaffCell(row.q4)}
                        </td>
                        <td className="px-4 py-3 text-right admin-mono font-medium text-gray-900">
                          {formatStaffCell(row.total)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {staffGrandTotal && (
                  <tfoot className="border-t border-gray-200 bg-gray-50 font-medium text-gray-900">
                    <tr>
                      <td className="px-4 py-3">{staffGrandTotal.name}</td>
                      <td className="px-3 py-3 text-right admin-mono text-gray-600">
                        {formatStaffCell(staffGrandTotal.q1)}
                      </td>
                      <td className="px-3 py-3 text-right admin-mono text-gray-600">
                        {formatStaffCell(staffGrandTotal.q2)}
                      </td>
                      <td className="px-3 py-3 text-right admin-mono text-gray-600">
                        {formatStaffCell(staffGrandTotal.q3)}
                      </td>
                      <td className="px-3 py-3 text-right admin-mono text-gray-600">
                        {formatStaffCell(staffGrandTotal.q4)}
                      </td>
                      <td className="px-4 py-3 text-right admin-mono font-semibold text-[#005198]">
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
      title="Tổng quan phòng vé"
      subtitle="Doanh thu, tỷ lệ lấp đầy ghế và hiệu suất phim theo kỳ"
    >
      {/* Filter Toolbar */}
      <div className="admin-enter rounded-2xl border border-gray-100 bg-white p-4 shadow-sm flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label
              htmlFor="dash-cinema-filter"
              className="block text-xs font-medium text-gray-500"
            >
              Phạm vi rạp{role === 'MANAGER' ? ' (theo quyền)' : ''}
            </label>
            <select
              id="dash-cinema-filter"
              disabled={role === 'MANAGER'}
              value={effectiveCinemaId ? String(effectiveCinemaId) : 'ALL'}
              onChange={(e) => setSelectedCinemaId(e.target.value)}
              className={`${adminInputClasses(false, role === 'MANAGER')} h-9 py-0 text-xs min-w-[180px]`}
            >
              {role === 'ADMIN' && <option value="ALL">Tất cả rạp</option>}
              {cinemas.map((c) => (
                <option key={c.cinemaId} value={String(c.cinemaId)}>
                  {c.cinemaName}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex h-9 items-center gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1">
            {[
              { id: 'TODAY', label: 'Hôm nay' },
              { id: '7D', label: '7 ngày' },
              { id: '30D', label: '30 ngày' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePresetChange(p.id)}
                className={`h-7 rounded-lg px-3 text-xs transition-colors duration-150 cursor-pointer admin-focus-ring ${
                  presetRange === p.id
                    ? 'bg-[#005198]/10 text-[#005198] font-medium'
                    : 'text-gray-600 font-normal hover:text-gray-900'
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
                theme="light"
                value={fromDate}
                onChange={(e) => handleCustomDate(e.target.value, toDate)}
                wrapperClassName="w-36"
                className={`${adminInputClasses(Boolean(dateError))} h-9 py-0 text-xs admin-mono ${
                  presetRange === 'CUSTOM' && !dateError ? 'border-[#005198]' : ''
                }`}
              />
            </div>
            <span className="text-gray-500 text-xs" aria-hidden="true">
              –
            </span>
            <div>
              <label htmlFor="dash-to" className="sr-only">
                Đến ngày
              </label>
              <DateInput
                id="dash-to"
                theme="light"
                value={toDate}
                onChange={(e) => handleCustomDate(fromDate, e.target.value)}
                wrapperClassName="w-36"
                className={`${adminInputClasses(Boolean(dateError))} h-9 py-0 text-xs admin-mono ${
                  presetRange === 'CUSTOM' && !dateError ? 'border-[#005198]' : ''
                }`}
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportReport}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-[#005198] px-4 text-xs font-medium text-white hover:bg-[#337ABF] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer shrink-0 admin-focus-ring"
        >
          <Download size={15} strokeWidth={1.5} aria-hidden="true" />
          <span>Xuất Excel</span>
        </button>
      </div>

      {dateError && (
        <p className="text-xs text-red-600 flex items-center gap-2" role="alert">
          <AlertCircle size={15} strokeWidth={1.5} aria-hidden="true" />
          <span>{dateError}</span>
        </p>
      )}

      {/* KPI Row — Pure figures + Box-office ticket stub signature */}
      <div className="admin-enter-1 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
        <KpiCard
          title="Doanh thu thực thu"
          metaTag={PRESET_LABELS[presetRange]}
          value={loading ? '—' : formatCurrencyVND(stats.revenue)}
          subtitle="Đơn thanh toán thành công trong kỳ"
          ticketStub={{
            left: 'Phòng vé',
            right: `${formatDateVN(fromDate)} – ${formatDateVN(toDate)}`,
          }}
        />
        <KpiCard
          title="Vé đã bán"
          value={loading ? '—' : `${stats.soldTickets.toLocaleString('vi-VN')} vé`}
          subtitle="Tính theo ngày phát hành hóa đơn"
        />
        <KpiCard
          title="Tỷ lệ lấp đầy ghế"
          value={loading ? '—' : `${stats.occupancyRate}%`}
          subtitle={`${stats.bookedSeatsCount.toLocaleString('vi-VN')}/${stats.totalOpenSeats.toLocaleString('vi-VN')} ghế · ${stats.openShowtimesCount} suất chiếu`}
          monoSubtitle
        />
      </div>

      {/* Main Chart (2/3) + Room Occupancy Ranked List (1/3) */}
      <div className="admin-enter-2 grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-8">
          <ChartCard
            title="Xu hướng doanh thu theo ngày"
            subtitle={`${formatDateVN(fromDate)} – ${formatDateVN(toDate)}`}
            series={revenueSeries}
          />
        </div>

        <section className="xl:col-span-4 rounded-2xl border border-gray-100 bg-white p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-gray-900 leading-6">
                Công suất phòng chiếu
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                Tỷ lệ ghế đã bán theo suất trong kỳ
              </p>
            </div>
            <Link
              to="/admin/rooms"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#005198] hover:text-[#337ABF] transition-colors duration-150 shrink-0 admin-focus-ring rounded"
            >
              <span>Chi tiết</span>
              <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
            </Link>
          </div>

          <div className="flex-1 space-y-4">
            {roomOccupancyList.length === 0 ? (
              <div className="h-full min-h-[200px] rounded-xl border border-dashed border-gray-200 bg-gray-50/50 flex items-center justify-center p-6 text-center text-xs text-gray-500">
                Chưa có dữ liệu suất chiếu trong kỳ
              </div>
            ) : (
              roomOccupancyList.map((r, index) => (
                <div key={r.RoomID} className="space-y-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-gray-900 truncate">
                        {r.RoomName}
                      </p>
                      <p className="text-xs text-gray-500 truncate">{r.CinemaName}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`admin-mono text-[13px] font-semibold ${
                          index === 0 ? 'text-[#005198]' : 'text-gray-900'
                        }`}
                      >
                        {r.pct}%
                      </span>
                      <p className="admin-mono text-[11px] text-gray-500">
                        {r.booked}/{r.total} ghế
                      </p>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                    <div
                      className={`h-full rounded-full ${
                        index === 0 ? 'bg-[#005198]' : 'bg-gray-400'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(r.pct > 0 ? 3 : 0, r.pct))}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Quarterly Revenue Table (7 cols) + Grouped Bar Chart (5 cols) */}
      <div className="admin-enter-3 grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <section className="xl:col-span-7 rounded-2xl border border-gray-100 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-gray-900 leading-6">
                Doanh thu theo quý ({reportYear})
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                Tổng hợp Q1 – Q4 theo {effectiveQuarterlyGroupBy === 'cinema' ? 'rạp' : 'phim'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isManager && (
                <div className="inline-flex h-9 items-center rounded-xl border border-gray-200 bg-gray-50 p-1">
                  <button
                    type="button"
                    onClick={() => setQuarterlyGroupBy('movie')}
                    className={`h-7 rounded-lg px-3 text-xs transition-colors duration-150 cursor-pointer admin-focus-ring ${
                      effectiveQuarterlyGroupBy === 'movie'
                        ? 'bg-[#005198]/10 text-[#005198] font-medium'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Theo phim
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuarterlyGroupBy('cinema')}
                    className={`h-7 rounded-lg px-3 text-xs transition-colors duration-150 cursor-pointer admin-focus-ring ${
                      effectiveQuarterlyGroupBy === 'cinema'
                        ? 'bg-[#005198]/10 text-[#005198] font-medium'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Theo rạp
                  </button>
                </div>
              )}

              <select
                aria-label="Chọn năm báo cáo"
                value={reportYear}
                onChange={(e) => setReportYear(Number(e.target.value))}
                className={`${adminInputClasses()} w-auto h-9 py-0 text-xs admin-mono`}
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    Năm {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-gray-100">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="bg-gray-50/80 text-gray-500 border-b border-gray-100">
                <tr>
                  <th className="px-4 py-3 font-medium">
                    {effectiveQuarterlyGroupBy === 'cinema' ? 'Rạp chiếu' : 'Phim'}
                  </th>
                  <th className="px-3 py-3 text-right font-medium">Q1</th>
                  <th className="px-3 py-3 text-right font-medium">Q2</th>
                  <th className="px-3 py-3 text-right font-medium">Q3</th>
                  <th className="px-3 py-3 text-right font-medium">Q4</th>
                  <th className="px-4 py-3 text-right font-medium">Tổng cộng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {reportsLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                      Đang tải dữ liệu báo cáo theo quý...
                    </td>
                  </tr>
                ) : (quarterlyData?.rows || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                      Chưa có giao dịch thanh toán thành công trong năm {reportYear}
                    </td>
                  </tr>
                ) : (
                  quarterlyData.rows.map((row, idx) => (
                    <tr
                      key={`${row.itemId ?? 'x'}-${idx}`}
                      className="hover:bg-gray-50/70 transition-colors duration-150"
                    >
                      <td className="px-4 py-3 font-semibold text-gray-900">{row.name}</td>
                      <td className="px-3 py-3 text-right admin-mono text-gray-600">
                        {formatCurrencyVND(row.q1)}
                      </td>
                      <td className="px-3 py-3 text-right admin-mono text-gray-600">
                        {formatCurrencyVND(row.q2)}
                      </td>
                      <td className="px-3 py-3 text-right admin-mono text-gray-600">
                        {formatCurrencyVND(row.q3)}
                      </td>
                      <td className="px-3 py-3 text-right admin-mono text-gray-600">
                        {formatCurrencyVND(row.q4)}
                      </td>
                      <td className="px-4 py-3 text-right admin-mono font-medium text-gray-900">
                        {formatCurrencyVND(row.total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {quarterlyData?.grandTotal && (
                <tfoot className="border-t border-gray-200 bg-gray-50 font-medium text-gray-900">
                  <tr>
                    <td className="px-4 py-3">{quarterlyData.grandTotal.name || 'Tổng cộng'}</td>
                    <td className="px-3 py-3 text-right admin-mono text-gray-600">
                      {formatCurrencyVND(quarterlyData.grandTotal.q1)}
                    </td>
                    <td className="px-3 py-3 text-right admin-mono text-gray-600">
                      {formatCurrencyVND(quarterlyData.grandTotal.q2)}
                    </td>
                    <td className="px-3 py-3 text-right admin-mono text-gray-600">
                      {formatCurrencyVND(quarterlyData.grandTotal.q3)}
                    </td>
                    <td className="px-3 py-3 text-right admin-mono text-gray-600">
                      {formatCurrencyVND(quarterlyData.grandTotal.q4)}
                    </td>
                    <td className="px-4 py-3 text-right admin-mono font-semibold text-[#005198]">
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

      {/* Top 10 Movies Revenue Table */}
      <section className="admin-enter-4 rounded-2xl border border-gray-100 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-gray-900 leading-6">
              Top 10 phim doanh thu cao nhất
            </h3>
            <p className="admin-mono text-xs text-gray-500 mt-1">
              {formatDateVN(fromDate)} – {formatDateVN(toDate)}
            </p>
          </div>
          <span className="text-xs text-gray-500">
            Tổng kỳ{' '}
            <span className="admin-mono font-semibold text-gray-900 ml-1">
              {formatCurrencyVND(topMoviesData?.totalRevenue || 0)}
            </span>
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-gray-100">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-gray-50/80 text-gray-500 border-b border-gray-100">
              <tr>
                <th className="px-4 py-3 w-14 text-right font-medium">Hạng</th>
                <th className="px-4 py-3 font-medium">Tên phim</th>
                <th className="px-4 py-3 text-right font-medium">Vé bán</th>
                <th className="px-4 py-3 text-right font-medium">Giao dịch</th>
                <th className="px-4 py-3 text-right font-medium">Tỷ trọng</th>
                <th className="px-4 py-3 text-right font-medium">Doanh thu thực thu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                    Đang tải xếp hạng phim...
                  </td>
                </tr>
              ) : (topMoviesData?.movies || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                    Chưa có dữ liệu doanh thu phim trong khoảng thời gian này
                  </td>
                </tr>
              ) : (
                topMoviesData.movies.map((m) => (
                  <tr
                    key={`${m.movieId ?? m.movieTitle}-${m.rank}`}
                    className="hover:bg-gray-50/70 transition-colors duration-150"
                  >
                    <td className="px-4 py-3 text-right admin-mono">
                      <span
                        className={
                          m.rank === 1 ? 'text-[#005198] font-semibold' : 'text-gray-500'
                        }
                      >
                        {String(m.rank).padStart(2, '0')}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-gray-900">{m.movieTitle}</td>
                    <td className="px-4 py-3 text-right admin-mono text-gray-600">
                      {Number(m.ticketsSold || 0).toLocaleString('vi-VN')}
                    </td>
                    <td className="px-4 py-3 text-right admin-mono text-gray-600">
                      {Number(m.paymentCount || 0).toLocaleString('vi-VN')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <span className="hidden sm:inline-block h-1.5 w-14 overflow-hidden rounded-full bg-gray-100">
                          <span
                            className={`block h-full rounded-full ${
                              m.rank === 1 ? 'bg-[#005198]' : 'bg-gray-400'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(2, Number(m.sharePercent || 0)))}%` }}
                          />
                        </span>
                        <span className="admin-mono text-gray-600 w-11 text-right">
                          {m.sharePercent}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right admin-mono font-medium text-gray-900">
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
