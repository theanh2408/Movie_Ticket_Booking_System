import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CreditCard, FileText, QrCode, ReceiptText, Store } from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { InvoicePrintPreview } from '../../components/admin/InvoicePrintPreview';
import { PosBookingTab } from '../../components/admin/bookings/PosBookingTab';
import { BookingsLookupTab } from '../../components/admin/bookings/BookingsLookupTab';
import { InvoicesMasterDetailTab } from '../../components/admin/bookings/InvoicesMasterDetailTab';
import { PaymentsHistoryTab } from '../../components/admin/bookings/PaymentsHistoryTab';
import { QrCheckInSection } from '../../components/admin/bookings/QrCheckInSection';
import { BookingDetailDrawer } from '../../components/admin/bookings/BookingDetailDrawer';
import { normalizeBookingStatus } from '../../components/admin/bookings/bookingMappers';
import adminApi from '../../api/adminApi';
import { getApiErrorMessage } from '../../services/adminAxiosClient';
import { useAdminAuth } from '../../context/adminAuthContextValue';
import { useToast } from '../../context/toastContextValue';

export const ManageBookings = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { role, assignedCinemaId } = useAdminAuth();
  const { error: toastError } = useToast();

  const isAdmin = role === 'ADMIN';
  const isManager = role === 'MANAGER';
  const canReconcile = isAdmin;
  const canViewManagement = isAdmin || isManager;
  const isStaff = role === 'STAFF';

  const allowedTabs = useMemo(
    () => (isStaff ? ['pos', 'qr'] : ['lookup', 'invoices', 'payments']),
    [isStaff]
  );
  const defaultTab = isStaff ? 'pos' : 'lookup';
  const urlTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    urlTab && allowedTabs.includes(urlTab) ? urlTab : defaultTab
  );
  const effectiveTab = allowedTabs.includes(activeTab) ? activeTab : defaultTab;

  const scopedCinemaId = !isAdmin && assignedCinemaId ? Number(assignedCinemaId) : null;
  const queryShowtimeId = Number(searchParams.get('showtimeId')) || null;

  // Shared catalogs & cross-tab overlays
  const [moviesList, setMoviesList] = useState([]);
  const [cinemasList, setCinemasList] = useState([]);
  const [printBundle, setPrintBundle] = useState(null);
  const [detailBookingId, setDetailBookingId] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const loadSharedCatalogs = useCallback(async () => {
    try {
      const [moviesRes, cinemasRes] = await Promise.all([
        adminApi.getPublicMovies({ page: 1, pageSize: 100 }),
        canViewManagement ? adminApi.getCinemas().catch(() => []) : Promise.resolve([]),
      ]);

      const rawMovies = Array.isArray(moviesRes?.items)
        ? moviesRes.items
        : Array.isArray(moviesRes?.data?.items)
          ? moviesRes.data.items
          : Array.isArray(moviesRes?.data)
            ? moviesRes.data
            : Array.isArray(moviesRes)
              ? moviesRes
              : [];

      setMoviesList(
        rawMovies.map((m) => ({
          MovieID: m.movieId,
          Title: m.title || '',
          Duration: Number(m.duration ?? m.Duration ?? 0),
          PosterURL: (m.posterUrl ?? m.PosterURL ?? m.posterURL ?? '').trim(),
          AgeRating: m.ageRating ?? m.AgeRating ?? 'P',
          Status: String(m.status || '').toUpperCase().includes('NOW')
            ? 'NOW_SHOWING'
            : String(m.status || '').toUpperCase(),
          genreNames: Array.isArray(m.genres)
            ? m.genres
                .map((g) => (typeof g === 'string' ? g : g?.genreName ?? g?.name ?? ''))
                .filter(Boolean)
            : [],
        }))
      );
      setCinemasList(Array.isArray(cinemasRes) ? cinemasRes : []);
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải danh mục phim và rạp.'));
    }
  }, [canViewManagement, toastError]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadSharedCatalogs();
    }, 0);
    return () => clearTimeout(id);
  }, [loadSharedCatalogs]);

  const buildPrintBundle = async (bookingId) => {
    try {
      const d = await adminApi.getBooking(bookingId);
      setPrintBundle({
        booking: {
          BookingID: d.bookingId,
          SubTotal: Number(d.subTotal || 0),
          DiscountAmount: Number(d.discountAmount || 0),
          TotalAmount: Number(d.totalAmount || 0),
          CreatedDate: d.createdDate,
          Status: normalizeBookingStatus(d.status),
        },
        invoice: d.invoiceId ? { InvoiceID: d.invoiceId, CreatedDate: d.createdDate } : null,
        payment: d.payments?.[0]
          ? {
              PaymentMethod: d.payments[0].paymentMethod || 'Cash',
              TransactionNo: d.payments[0].transactionNo || '—',
            }
          : null,
        qr: null,
        tickets: (d.tickets || []).map((t) => ({
          TicketID: t.ticketId,
          seatLabel: t.seatCode || '—',
          Price: t.price,
          Status: t.status,
          Barcode: `TK-${t.ticketId}`,
        })),
        showtime: d.showDate
          ? { Date: String(d.showDate).slice(0, 10), Start_hour: String(d.startTime || '').slice(0, 5) }
          : null,
        movie: { Title: d.movieTitle || '—' },
        room: { RoomName: d.roomName || '—' },
        cinema: { CinemaName: d.cinemaName || '—' },
        customerAccount: d.customerName
          ? {
              FullName: d.customerName,
              Phone: d.customerPhone || '',
              Email: d.customerEmail || '',
            }
          : null,
      });
    } catch (err) {
      toastError(getApiErrorMessage(err, 'Không thể tải thông tin hóa đơn để in.'));
    }
  };

  const switchTab = (nextTab) => {
    setActiveTab(nextTab);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', nextTab);
      return next;
    });
  };

  const roleTabs = useMemo(() => {
    if (isStaff) {
      return [
        { id: 'pos', label: 'Bán vé tại quầy (POS)', Icon: Store },
        { id: 'qr', label: 'Kiểm tra QR & In vé', Icon: QrCode },
      ];
    }
    return [
      { id: 'lookup', label: 'Đơn đặt vé', Icon: ReceiptText },
      { id: 'invoices', label: 'Hóa đơn', Icon: FileText },
      { id: 'payments', label: 'Lịch sử giao dịch', Icon: CreditCard },
    ];
  }, [isStaff]);

  const bumpRefresh = () => setRefreshTick((t) => t + 1);

  return (
    <AdminLayout
      title={isStaff ? 'Quầy Vé (POS) & Kiểm tra QR' : 'Đơn đặt vé, Hóa đơn & Giao dịch'}
      subtitle={
        isStaff
          ? 'Bán vé trực tiếp tại quầy (áp dụng mã khuyến mãi) và kiểm tra mã BookingQR'
          : isAdmin
            ? 'Tìm kiếm đơn đặt vé toàn hệ thống, quản lý/hủy hóa đơn, xem lịch sử giao dịch, đối soát & hoàn tiền'
            : 'Tra cứu đơn đặt vé, lọc/xuất PDF hóa đơn và xem lịch sử giao dịch của rạp'
      }
    >
      {/* Top Bar: Role Navigation Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-800 bg-[#131826] p-1 w-fit">
          {roleTabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => switchTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer admin-focus-ring ${
                effectiveTab === id
                  ? 'bg-active text-on-active shadow-glow-active hover:bg-active-hover'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: POS COUNTER BOOKING (STAFF ONLY) */}
      {isStaff && effectiveTab === 'pos' && (
        <PosBookingTab
          isAdmin={isAdmin}
          scopedCinemaId={scopedCinemaId}
          queryShowtimeId={queryShowtimeId}
          moviesList={moviesList}
          onPrintBundle={setPrintBundle}
          onBookingCreated={bumpRefresh}
        />
      )}

      {/* TAB 2: BOOKING LOOKUP & RECONCILIATION (ADMIN & MANAGER) */}
      {canViewManagement && effectiveTab === 'lookup' && (
        <BookingsLookupTab
          isAdmin={isAdmin}
          isStaff={isStaff}
          scopedCinemaId={scopedCinemaId}
          cinemasList={cinemasList}
          moviesList={moviesList}
          refreshTick={refreshTick}
          onOpenBookingDetail={setDetailBookingId}
        />
      )}

      {/* TAB 3: INVOICES MASTER-DETAIL */}
      {effectiveTab === 'invoices' && (
        <InvoicesMasterDetailTab
          isAdmin={isAdmin}
          isStaff={isStaff}
          scopedCinemaId={scopedCinemaId}
          cinemasList={cinemasList}
          refreshTick={refreshTick}
          onPrintBooking={buildPrintBundle}
          onInvoiceMutated={bumpRefresh}
        />
      )}

      {/* TAB 4: PAYMENTS / TRANSACTION HISTORY (ADMIN & MANAGER ONLY) */}
      {canViewManagement && effectiveTab === 'payments' && (
        <PaymentsHistoryTab
          isAdmin={isAdmin}
          scopedCinemaId={scopedCinemaId}
          cinemasList={cinemasList}
          refreshTick={refreshTick}
          onOpenBookingDetail={setDetailBookingId}
        />
      )}

      {/* TAB 5: QR CHECK-IN & PRINT (STAFF ONLY) */}
      {isStaff && effectiveTab === 'qr' && <QrCheckInSection />}

      {/* Shared Booking Detail & Reconciliation Drawer */}
      <BookingDetailDrawer
        bookingId={detailBookingId}
        canReconcile={canReconcile}
        onClose={() => setDetailBookingId(null)}
        onRefunded={bumpRefresh}
      />

      {/* Shared Invoice & Ticket Print Preview */}
      <InvoicePrintPreview
        isOpen={Boolean(printBundle)}
        onClose={() => setPrintBundle(null)}
        bundle={printBundle}
      />
    </AdminLayout>
  );
};

export default ManageBookings;
