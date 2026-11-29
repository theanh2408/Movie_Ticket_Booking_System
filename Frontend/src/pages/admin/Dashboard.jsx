import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { KpiCard } from '../../components/admin/KpiCard';
import { ChartCard } from '../../components/admin/ChartCard';
import { DataTable } from '../../components/admin/DataTable';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { DateInput } from '../../components/DateInput';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useAdminMock } from '../../context/adminMockContextValue';
import { useToast } from '../../context/toastContextValue';
import {
  addDaysISO,
  formatBookingCode,
  formatCurrencyVND,
  formatDateTimeVN,
  formatDateVN,
  getTodayISO,
} from '../../utils/adminFormatters';
import { adminInputClasses } from '../../utils/adminUiHelpers';

export const Dashboard = () => {
  const { role, assignedCinemaId } = useAdminAuth();
  const { db } = useAdminMock();
  const { success, warning } = useToast();

  const today = getTodayISO();
  const [selectedCinemaId, setSelectedCinemaId] = useState(
    role === 'MANAGER' && assignedCinemaId ? String(assignedCinemaId) : 'ALL'
  );
  const [presetRange, setPresetRange] = useState('7D');
  const [fromDate, setFromDate] = useState(() => addDaysISO(today, -6));
  const [toDate, setToDate] = useState(today);
  const [dateError, setDateError] = useState('');

  const effectiveCinemaId =
    role === 'MANAGER' && assignedCinemaId
      ? Number(assignedCinemaId)
      : selectedCinemaId === 'ALL'
        ? null
        : Number(selectedCinemaId);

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

  const scopedRooms = useMemo(
    () =>
      db.rooms.filter((r) =>
        effectiveCinemaId ? r.CinemaID === effectiveCinemaId : true
      ),
    [db.rooms, effectiveCinemaId]
  );

  const scopedRoomIds = useMemo(() => new Set(scopedRooms.map((r) => r.RoomID)), [scopedRooms]);

  const scopedShowtimes = useMemo(
    () => db.showtimes.filter((s) => scopedRoomIds.has(s.RoomID)),
    [db.showtimes, scopedRoomIds]
  );

  const scopedBookings = useMemo(() => {
    return db.bookings.filter((b) => {
      if (effectiveCinemaId && Number(b.cinemaId) !== effectiveCinemaId) return false;
      if (dateError || !fromDate || !toDate) return true;
      const bDate = String(b.CreatedDate || '').slice(0, 10);
      return bDate >= fromDate && bDate <= toDate;
    });
  }, [dateError, db.bookings, effectiveCinemaId, fromDate, toDate]);

  const stats = useMemo(() => {
    const paidBookings = scopedBookings.filter((b) => b.Status === 'PAID');
    const paidIds = new Set(paidBookings.map((b) => b.BookingID));
    const revenue = paidBookings.reduce((sum, b) => sum + Number(b.TotalAmount || 0), 0);
    const soldTickets = db.tickets.filter(
      (t) => paidIds.has(t.Booking_ID) && t.Status !== 'CANCELLED'
    ).length;

    const openShowtimes = scopedShowtimes.filter((s) => s.Status === 'OPEN');
    const openShowtimeIds = new Set(openShowtimes.map((s) => s.ShowtimeID));
    const relevantSeats = db.showtimeSeats.filter((ss) => openShowtimeIds.has(ss.ShowtimeID));
    const bookedSeatsCount = relevantSeats.filter((ss) => ss.Status === 'BOOKED').length;
    const occupancyRate =
      relevantSeats.length > 0
        ? Math.round((bookedSeatsCount / relevantSeats.length) * 100)
        : 0;

    const errorBookingsCount = scopedBookings.filter(
      (b) => b.Status === 'FAILED' || b.Status === 'PENDING'
    ).length;

    return {
      revenue,
      soldTickets,
      openShowtimesCount: openShowtimes.length,
      occupancyRate,
      bookedSeatsCount,
      totalOpenSeats: relevantSeats.length,
      errorBookingsCount,
    };
  }, [db.showtimeSeats, db.tickets, scopedBookings, scopedShowtimes]);

  const revenueSeries = useMemo(() => {
    if (dateError || !fromDate || !toDate) return [];
    const byDay = new Map();
    for (const b of scopedBookings) {
      if (b.Status !== 'PAID') continue;
      const dKey = String(b.CreatedDate || '').slice(0, 10);
      if (!byDay.has(dKey)) byDay.set(dKey, { value: 0, ticketsCount: 0 });
      const entry = byDay.get(dKey);
      entry.value += Number(b.TotalAmount || 0);
      entry.ticketsCount += db.tickets.filter((t) => t.Booking_ID === b.BookingID).length;
    }

    // Build continuous days for 7D or sorted active days
    const result = [];
    if (presetRange === '7D' || presetRange === 'TODAY') {
      const daysCount = presetRange === 'TODAY' ? 1 : 7;
      for (let i = 0; i < daysCount; i += 1) {
        const dIso = addDaysISO(fromDate, i);
        const rec = byDay.get(dIso) || { value: 0, ticketsCount: 0 };
        result.push({
          fullDate: dIso,
          label: dIso.slice(5).split('-').reverse().join('-'),
          value: rec.value,
          ticketsCount: rec.ticketsCount,
        });
      }
      return result;
    }

    return Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dIso, rec]) => ({
        fullDate: dIso,
        label: dIso.slice(5).split('-').reverse().join('-'),
        value: rec.value,
        ticketsCount: rec.ticketsCount,
      }));
  }, [dateError, db.tickets, fromDate, presetRange, scopedBookings, toDate]);

  const roomOccupancyList = useMemo(() => {
    return scopedRooms.map((room) => {
      const roomStIds = new Set(
        scopedShowtimes
          .filter((s) => s.RoomID === room.RoomID && s.Status === 'OPEN')
          .map((s) => s.ShowtimeID)
      );
      const seatsForRoom = db.showtimeSeats.filter((ss) => roomStIds.has(ss.ShowtimeID));
      const booked = seatsForRoom.filter((ss) => ss.Status === 'BOOKED').length;
      const pct = seatsForRoom.length > 0 ? Math.round((booked / seatsForRoom.length) * 100) : 0;
      const cinema = db.cinemas.find((c) => c.CinemaID === room.CinemaID);
      return {
        RoomID: room.RoomID,
        RoomName: room.RoomName,
        CinemaName: cinema?.CinemaName || '',
        Status: room.Status,
        booked,
        total: seatsForRoom.length,
        pct,
      };
    });
  }, [db.cinemas, db.showtimeSeats, scopedRooms, scopedShowtimes]);

  const attentionBookings = useMemo(() => {
    return scopedBookings
      .filter((b) => b.Status === 'FAILED' || b.Status === 'PENDING')
      .map((b) => {
        const cust = db.customers.find((c) => c.CustomerID === b.CustomerID);
        const acc = cust ? db.accounts.find((a) => a.UserID === cust.UserID) : null;
        const pay = db.payments.find((p) => p.BookingID === b.BookingID);
        return {
          ...b,
          customerName: acc?.FullName || 'Khách vãng lai',
          customerPhone: acc?.Phone || '—',
          paymentMethod: pay?.PaymentMethod || '—',
          transactionNo: pay?.TransactionNo || '—',
        };
      });
  }, [db.accounts, db.customers, db.payments, scopedBookings]);

  const upcomingShowtimes = useMemo(() => {
    return scopedShowtimes
      .filter((s) => s.Date >= today)
      .slice(0, 6)
      .map((s) => {
        const movie = db.movies.find((m) => m.MovieID === s.MovieID);
        const room = db.rooms.find((r) => r.RoomID === s.RoomID);
        const ss = db.showtimeSeats.filter((x) => x.ShowtimeID === s.ShowtimeID);
        const sold = ss.filter((x) => x.Status === 'BOOKED').length;
        return {
          ...s,
          movieTitle: movie?.Title || '—',
          roomName: room?.RoomName || '—',
          sold,
          capacity: ss.length,
        };
      });
  }, [db.movies, db.rooms, db.showtimeSeats, scopedShowtimes, today]);

  const handleExportReport = () => {
    if (dateError) {
      warning('Vui lòng sửa lỗi khoảng ngày trước khi xuất báo cáo.');
      return;
    }
    if (scopedBookings.length === 0) {
      warning('Không có dữ liệu giao dịch trong khoảng lọc để xuất báo cáo.');
      return;
    }
    const headers = ['BookingCode', 'Date', 'Channel', 'TotalAmount', 'Status'];
    const rows = scopedBookings.map((b) => [
      formatBookingCode(b.BookingID),
      formatDateTimeVN(b.CreatedDate),
      b.channel || 'ONLINE',
      b.TotalAmount,
      b.Status,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bao-cao-rap-${formatDateVN(fromDate)}-den-${formatDateVN(toDate)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    success(`Đã xuất báo cáo CSV (${scopedBookings.length} giao dịch).`);
  };

  return (
    <AdminLayout
      title="Tổng quan & Thống kê Báo cáo"
      subtitle="Theo dõi doanh thu vé, tỷ lệ lấp đầy phòng chiếu và các giao dịch cần đối soát (Dữ liệu mô phỏng Local State)"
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
              {role === 'ADMIN' && <option value="ALL">Tất cả cụm rạp</option>}
              {db.cinemas.map((c) => (
                <option key={c.CinemaID} value={String(c.CinemaID)}>
                  {c.CinemaName}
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
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  presetRange === p.id
                    ? 'bg-primary text-white'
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
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Doanh thu thực thu"
          value={formatCurrencyVND(stats.revenue)}
          subtitle="Từ các đơn đã thanh toán (PAID)"
          icon="payments"
          tone="success"
        />
        <KpiCard
          title="Số vé đã bán"
          value={`${stats.soldTickets} vé`}
          subtitle="Vé hợp lệ & đã in trong kỳ lọc"
          icon="confirmation_number"
          tone="info"
        />
        <KpiCard
          title="Tỷ lệ lấp đầy ghế"
          value={`${stats.occupancyRate}%`}
          subtitle={`${stats.bookedSeatsCount}/${stats.totalOpenSeats} ghế ở ${stats.openShowtimesCount} suất mở`}
          icon="event_seat"
          tone="secondary"
        />
        <KpiCard
          title="Đơn cần đối soát"
          value={`${stats.errorBookingsCount} đơn`}
          subtitle="Giao dịch FAILED / PENDING"
          icon="report_problem"
          tone="primary"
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

        {/* Bullet/Progress Capacity Card */}
        <div className="rounded-2xl border border-white/10 bg-surface-low p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-headline text-base font-bold text-white">Công suất Phòng chiếu</h3>
              <p className="text-xs text-slate-400">Tỷ lệ ghế đã bán trên các suất đang mở</p>
            </div>
            <Link
              to="/admin/rooms"
              className="text-xs font-semibold text-secondary hover:underline"
            >
              Chi tiết
            </Link>
          </div>

          <div className="space-y-3.5">
            {roomOccupancyList.map((r) => (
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
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Operational Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-base font-bold text-white">
              Cảnh báo Lỗi giao dịch & Đơn treo
            </h2>
            <Link
              to="/admin/bookings?tab=lookup"
              className="text-xs font-semibold text-secondary hover:underline"
            >
              Xử lý đối soát →
            </Link>
          </div>
          <DataTable
            rowKey="BookingID"
            pageSize={5}
            data={attentionBookings}
            emptyTitle="Không có giao dịch lỗi"
            emptyDescription="Tất cả các đơn đặt vé trong phạm vi lọc đang ổn định."
            columns={[
              {
                key: 'BookingID',
                label: 'Mã đơn',
                render: (row) => (
                  <span className="font-mono font-bold text-white">
                    {formatBookingCode(row.BookingID)}
                  </span>
                ),
              },
              {
                key: 'customerName',
                label: 'Khách hàng',
                render: (row) => (
                  <div>
                    <p className="text-white font-medium">{row.customerName}</p>
                    <p className="text-[11px] text-slate-400">{row.customerPhone}</p>
                  </div>
                ),
              },
              {
                key: 'TotalAmount',
                label: 'Số tiền',
                align: 'right',
                render: (row) => (
                  <span className="font-semibold text-secondary">
                    {formatCurrencyVND(row.TotalAmount)}
                  </span>
                ),
              },
              {
                key: 'Status',
                label: 'Trạng thái',
                render: (row) => <StatusBadge status={row.Status} size="xs" />,
              },
            ]}
          />
        </div>
      </div>
    </AdminLayout>
  );
};

export default Dashboard;
