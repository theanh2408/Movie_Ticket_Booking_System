import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { KpiCard } from '../../components/admin/KpiCard';
import { ChartCard } from '../../components/admin/ChartCard';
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

  const effectiveCinemaId =
    role === 'MANAGER' && assignedCinemaId
      ? Number(assignedCinemaId)
      : selectedCinemaId === 'ALL'
        ? null
        : Number(selectedCinemaId);

  useEffect(() => {
    adminApi
      .getCinemas()
      .then((list) => setCinemas(Array.isArray(list) ? list : []))
      .catch(() => setCinemas([]));
  }, []);

  const loadDashboard = useCallback(async () => {
    if (dateError || !fromDate || !toDate) return;
    setLoading(true);
    const params = {
      from: fromDate,
      to: toDate,
      ...(effectiveCinemaId ? { cinemaId: effectiveCinemaId } : {}),
    };
    try {
      const [rev, tkt, occ, perf] = await Promise.all([
        adminApi.getRevenueStats(params),
        adminApi.getTicketsSoldStats(params),
        adminApi.getOccupancyStats(params),
        adminApi.getShowtimePerformanceStats(params).catch(() => []),
      ]);

      setRevenueData(rev);
      setTicketsData(tkt);
      setOccupancyData(occ);
      setShowtimePerf(Array.isArray(perf) ? perf : []);
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải dữ liệu thống kê.'));
    } finally {
      setLoading(false);
    }
  }, [dateError, effectiveCinemaId, fromDate, toDate, toastError]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadDashboard();
    }, 0);
    return () => clearTimeout(id);
  }, [loadDashboard]);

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
      const blob = await adminApi.exportStatisticsCsv({
        type: 'revenue',
        from: fromDate,
        to: toDate,
        ...(effectiveCinemaId ? { cinemaId: effectiveCinemaId } : {}),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bao-cao-doanh-thu-${formatDateVN(fromDate)}-den-${formatDateVN(toDate)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      success('Đã xuất báo cáo CSV thành công.');
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể xuất báo cáo CSV.'));
    }
  };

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
          <span>Xuất báo cáo CSV</span>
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

    </AdminLayout>
  );
};

export default Dashboard;
