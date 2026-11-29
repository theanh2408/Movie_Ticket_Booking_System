import { useEffect } from 'react';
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
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import AdminLogin from './pages/auth/AdminLogin';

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

// Admin Providers, Guard & Pages
import { ToastProvider } from './context/ToastContext';
import { ToastContainer } from './components/admin/ToastContainer';
import { AdminMockProvider } from './context/AdminMockContext';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { RoleGuard } from './components/admin/RoleGuard';
import Dashboard from './pages/admin/Dashboard';
import ManageMovies from './pages/admin/ManageMovies';
import ManageRooms from './pages/admin/ManageRooms';
import ManageShowtimes from './pages/admin/ManageShowtimes';
import ManageBookings from './pages/admin/ManageBookings';
import ManagePromotions from './pages/admin/ManagePromotions';
import ManageAccounts from './pages/admin/ManageAccounts';
import AdminProfile from './pages/admin/AdminProfile';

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
    <AdminMockProvider>
      <AdminAuthProvider>
        <Outlet />
      </AdminAuthProvider>
    </AdminMockProvider>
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

          {/* Customer Ticket & Profile Management */}
          <Route path="/profile" element={<AccountProfile />} />
          <Route path="/account" element={<AccountProfile />} />
          <Route path="/transactions" element={<TransactionHistory />} />
          <Route path="/transaction-history" element={<TransactionHistory />} />
          <Route path="/invoices/:invoiceId" element={<InvoiceDetail />} />
        </Route>

        {/* Admin & Staff Subsystem (Isolated Mock State MVP) */}
        <Route path="/admin" element={<AdminProvidersLayout />}>
          <Route index element={<Navigate to="/admin/login" replace />} />
          <Route path="login" element={<AdminLogin />} />
          <Route
            path="dashboard"
            element={
              <RoleGuard allowedRoles={['ADMIN', 'MANAGER']}>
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
              <RoleGuard allowedRoles={['ADMIN', 'MANAGER', 'STAFF']}>
                <ManageRooms />
              </RoleGuard>
            }
          />
          <Route
            path="showtimes"
            element={
              <RoleGuard allowedRoles={['ADMIN', 'MANAGER', 'STAFF']}>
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
              <RoleGuard allowedRoles={['ADMIN', 'MANAGER', 'STAFF']}>
                <ManagePromotions />
              </RoleGuard>
            }
          />
          <Route
            path="accounts"
            element={
              <RoleGuard allowedRoles={['ADMIN', 'MANAGER', 'STAFF']}>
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
