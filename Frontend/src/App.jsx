import { Suspense, lazy, useEffect } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  AUTH_UNAUTHORIZED_EVENT,
  SESSION_EXPIRED_MESSAGE,
  isTokenValid,
  resolveCurrentBookingData,
  saveAuthRedirectState,
  resetUnauthorizedRedirectGuard,
} from './utils/auth';

// Auth Pages
import { ScrollToTop } from './components/ScrollToTop';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';

// Customer Pages & Context
import { CinemaProvider } from './context/CinemaContext';
import Home from './pages/customer/Home';
import MovieDetail from './pages/customer/MovieDetail';
import Showtime from './pages/customer/Showtime';
import SeatSelection from './pages/customer/SeatSelection';
import Checkout from './pages/customer/Checkout';
import AccountProfile from './pages/customer/AccountProfile';
import TransactionHistory from './pages/customer/TransactionHistory';
import InvoiceDetail from './pages/customer/InvoiceDetail';
import Promotions from './pages/customer/Promotions';
import PromotionDetail from './pages/customer/PromotionDetail';

// Admin Providers & Guard
import { ToastProvider } from './context/ToastContext';
import { ToastContainer } from './components/admin/ToastContainer';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { RoleGuard } from './components/admin/RoleGuard';

// Lazy-loaded Admin Pages (code splitting)
const AdminLogin = lazy(() => import('./pages/auth/AdminLogin'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const ManageMovies = lazy(() => import('./pages/admin/ManageMovies'));
const ManageRooms = lazy(() => import('./pages/admin/ManageRooms'));
const ManageShowtimes = lazy(() => import('./pages/admin/ManageShowtimes'));
const ManageBookings = lazy(() => import('./pages/admin/ManageBookings'));
const ManagePromotions = lazy(() => import('./pages/admin/ManagePromotions'));
const ManageAccounts = lazy(() => import('./pages/admin/ManageAccounts'));
const AdminProfile = lazy(() => import('./pages/admin/AdminProfile'));

const AdminFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-surface text-outline text-sm">
    Đang tải phân hệ quản trị...
  </div>
);

const CustomerProvidersLayout = () => (
  <ToastProvider>
    <CinemaProvider>
      <ToastContainer />
      <Outlet />
    </CinemaProvider>
  </ToastProvider>
);

const AdminProvidersLayout = () => (
  <ToastProvider>
    <AdminAuthProvider>
      <Suspense fallback={<AdminFallback />}>
        <Outlet />
      </Suspense>
    </AdminAuthProvider>
  </ToastProvider>
);

const AuthRedirectListener = () => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (location.pathname !== '/login' && isTokenValid()) {
      resetUnauthorizedRedirectGuard();
    }
  }, [location.pathname]);

  useEffect(() => {
    const handleUnauthorized = (event) => {
      if (
        location.pathname === '/login' ||
        location.pathname === '/register' ||
        location.pathname.startsWith('/admin')
      ) {
        return;
      }

      const detail = event?.detail || {};
      const returnUrl =
        detail.returnUrl || `${location.pathname}${location.search || ''}`;
      const isBookingRoute =
        location.pathname.startsWith('/checkout') ||
        /^\/showtime\/\d+\/seats/i.test(location.pathname);

      const bookingData =
        (isBookingRoute && location.state && typeof location.state === 'object'
          ? location.state
          : null) ||
        detail.bookingData ||
        resolveCurrentBookingData(location.pathname);

      const message = detail.message || SESSION_EXPIRED_MESSAGE;

      saveAuthRedirectState({ returnUrl, bookingData, message });
      navigate('/login', {
        state: { returnUrl, bookingData, message },
        replace: true,
      });
    };

    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => {
      window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    };
  }, [location.pathname, location.search, location.state, navigate]);

  return null;
};

function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthRedirectListener />
      <Routes>
        {/* Customer & Public Routes */}
        <Route element={<CustomerProvidersLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/movie/:id" element={<MovieDetail />} />
          <Route path="/movies/:id" element={<MovieDetail />} />
          <Route path="/showtimes" element={<Showtime />} />
          <Route path="/movie/:id/showtime" element={<Showtime />} />
          <Route path="/showtime/:id/seats" element={<SeatSelection />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/promotions" element={<Promotions />} />
          <Route path="/promotions/:id" element={<PromotionDetail />} />

          {/* Customer Ticket & Profile Management */}
          <Route path="/profile" element={<AccountProfile />} />
          <Route path="/account" element={<AccountProfile />} />
          <Route path="/transactions" element={<TransactionHistory />} />
          <Route path="/transaction-history" element={<TransactionHistory />} />
          <Route path="/invoices/:invoiceId" element={<InvoiceDetail />} />
        </Route>

        {/* Admin & Staff Subsystem */}
        <Route path="/admin" element={<AdminProvidersLayout />}>
          <Route index element={<Navigate to="/admin/login" replace />} />
          <Route path="login" element={<AdminLogin />} />
          <Route
            path="dashboard"
            element={
              <RoleGuard allowedRoles={['ADMIN', 'MANAGER', 'STAFF']}>
                <Dashboard />
              </RoleGuard>
            }
          />
          <Route
            path="movies"
            element={
              <RoleGuard allowedRoles={['ADMIN', 'MANAGER', 'STAFF']}>
                <ManageMovies />
              </RoleGuard>
            }
          />
          <Route
            path="rooms"
            element={
              <RoleGuard allowedRoles={['ADMIN', 'MANAGER']}>
                <ManageRooms />
              </RoleGuard>
            }
          />
          <Route
            path="showtimes"
            element={
              <RoleGuard allowedRoles={['ADMIN', 'MANAGER']}>
                <ManageShowtimes />
              </RoleGuard>
            }
          />
          <Route
            path="bookings"
            element={
              <RoleGuard allowedRoles={['ADMIN', 'MANAGER', 'STAFF']}>
                <ManageBookings />
              </RoleGuard>
            }
          />
          <Route
            path="promotions"
            element={
              <RoleGuard allowedRoles={['ADMIN', 'MANAGER']}>
                <ManagePromotions />
              </RoleGuard>
            }
          />
          <Route
            path="accounts"
            element={
              <RoleGuard allowedRoles={['ADMIN', 'MANAGER']}>
                <ManageAccounts />
              </RoleGuard>
            }
          />
          <Route
            path="profile"
            element={
              <RoleGuard allowedRoles={['ADMIN', 'MANAGER', 'STAFF']}>
                <AdminProfile />
              </RoleGuard>
            }
          />
          <Route path="*" element={<Navigate to="/admin/login" replace />} />
        </Route>

        {/* Fallback route */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
