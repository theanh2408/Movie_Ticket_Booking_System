import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ManageShowtimes } from './ManageShowtimes';
import adminApi from '../../api/adminApi';

const mockSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock('../../context/adminAuthContextValue', () => ({
  useAdminAuth: () => ({
    role: 'ADMIN',
    assignedCinemaId: null,
    user: { fullName: 'Admin Test', role: 'ADMIN' },
    logout: vi.fn(),
  }),
}));

vi.mock('../../context/toastContextValue', () => ({
  useToast: () => ({
    success: mockSuccess,
    error: mockToastError,
    warning: vi.fn(),
  }),
}));

vi.mock('../../components/admin/AdminLayout', () => ({
  AdminLayout: ({ children }) => <div>{children}</div>,
}));

vi.mock('../../api/adminApi', () => ({
  default: {
    getCinemas: vi.fn(),
    getAdminMovies: vi.fn(),
    getPublicMovies: vi.fn(),
    getPublicGenres: vi.fn(),
    getRooms: vi.fn(),
    getAdminShowtimes: vi.fn(),
    createShowtime: vi.fn(),
    updateShowtime: vi.fn(),
    updateShowtimeStartTime: vi.fn(),
    cancelShowtime: vi.fn(),
    getShowtimeSeatMap: vi.fn(),
  },
}));

const FUTURE_DATE = '2027-06-15';

const MOVIES_RESPONSE = {
  items: [
    {
      movieId: 101,
      title: 'Phim Hành Động A',
      duration: 120,
      releaseDate: '2026-01-01',
      status: 'NowShowing',
      genres: ['Hành động'],
    },
    {
      movieId: 102,
      title: 'Phim Hài B',
      duration: 95,
      releaseDate: '2026-02-01',
      status: 'NowShowing',
      genres: ['Hài'],
    },
  ],
  page: 1,
  pageSize: 8,
  totalItems: 2,
  totalPages: 1,
};

describe('ManageShowtimes — 3-dot Movie Lookup Picker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminApi.getCinemas.mockResolvedValue([{ cinemaId: 1, cinemaName: 'Vibe Cinema Quận 1' }]);
    adminApi.getAdminMovies.mockResolvedValue(MOVIES_RESPONSE);
    adminApi.getPublicGenres.mockResolvedValue({ success: true, data: [] });
    adminApi.getRooms.mockResolvedValue([
      { roomId: 5, roomName: 'Phòng 1', cinemaId: 1, status: 'Active', seatCount: 60 },
    ]);
    adminApi.getAdminShowtimes.mockResolvedValue([
      {
        showtimeId: 50,
        cinemaId: 1,
        cinemaName: 'Vibe Cinema Quận 1',
        roomId: 5,
        roomName: 'Phòng 1',
        movieId: 101,
        movieTitle: 'Phim Hành Động A',
        date: FUTURE_DATE,
        startTime: '20:00:00',
        basePrice: 90000,
        status: 'Active',
        bookedTickets: 0,
      },
    ]);
    adminApi.createShowtime.mockResolvedValue({ showtimeId: 99 });
    adminApi.updateShowtime.mockResolvedValue({ showtimeId: 50 });
  });

  const renderPage = () =>
    render(
      <MemoryRouter>
        <ManageShowtimes />
      </MemoryRouter>
    );

  it('blocks submit without movie, supports select -> change -> clear -> create with MovieId', async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => expect(adminApi.getAdminShowtimes).toHaveBeenCalled());

    // Select tomorrow's date strip so new showtime Date is in the future and non-overlapping
    const dateStripButtons = screen.getAllByRole('button');
    const tomorrowBtn = dateStripButtons[1];
    await user.click(tomorrowBtn);

    // Open Create Showtime modal
    await user.click(screen.getByRole('button', { name: /Tạo suất chiếu/i }));

    const movieInput = document.getElementById('MovieID');
    expect(movieInput).toHaveAttribute('readonly');
    expect(movieInput).toHaveValue('');

    // Submit without selecting a movie -> validation error, API not called
    const submitButtons = screen.getAllByRole('button', { name: 'Tạo suất chiếu' });
    const modalSubmitBtn = submitButtons[submitButtons.length - 1];
    await user.click(modalSubmitBtn);

    const movieErrors = await screen.findAllByText('Vui lòng chọn phim.');
    expect(movieErrors.length).toBeGreaterThan(0);
    expect(adminApi.createShowtime).not.toHaveBeenCalled();

    // Open 3-dot movie lookup modal & select Movie A
    await user.click(screen.getByRole('button', { name: 'Tra cứu và chọn phim' }));
    expect(await screen.findByText('Tra cứu & Chọn phim')).toBeInTheDocument();
    const selectBtns1 = await screen.findAllByRole('button', { name: 'Chọn' });
    await user.click(selectBtns1[0]);

    expect(movieInput).toHaveValue('Phim Hành Động A (MV-0101 · 120 phút)');

    // Re-open 3-dot modal & switch to Movie B
    await user.click(screen.getByRole('button', { name: 'Tra cứu và chọn phim' }));
    const movieBRowBtn = await screen.findByRole('button', { name: 'Chọn' });
    await user.click(movieBRowBtn);
    expect(movieInput).toHaveValue('Phim Hài B (MV-0102 · 95 phút)');

    // Clear selected movie -> value becomes empty and submit is blocked again
    await user.click(screen.getByRole('button', { name: 'Xóa phim đã chọn' }));
    expect(movieInput).toHaveValue('');
    await user.click(modalSubmitBtn);
    expect(adminApi.createShowtime).not.toHaveBeenCalled();

    // Select Movie B again, pick Cinema (step 1) -> Room (step 2), & submit -> sends movieId: 102, roomId: 5
    await user.click(screen.getByRole('button', { name: 'Tra cứu và chọn phim' }));
    const selectBtns3 = await screen.findAllByRole('button', { name: 'Chọn' });
    await user.click(selectBtns3[1]);

    const cinemaSelect = document.getElementById('CinemaID');
    const roomSelect = document.getElementById('RoomID');
    expect(roomSelect).toBeDisabled();
    await user.selectOptions(cinemaSelect, '1');
    expect(roomSelect).not.toBeDisabled();
    await user.selectOptions(roomSelect, '5');

    await user.click(modalSubmitBtn);

    await waitFor(() => {
      expect(adminApi.createShowtime).toHaveBeenCalledWith(
        expect.objectContaining({
          movieId: 102,
          roomId: 5,
          basePrice: 90000,
        })
      );
    });
  });

  it('preserves edit showtime flow with movie field locked and 3-dot button disabled', async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => expect(adminApi.getAdminShowtimes).toHaveBeenCalled());

    // Switch to "Tất cả ngày" so the future showtime is visible in the table
    await user.click(screen.getByRole('button', { name: 'Tất cả ngày' }));

    const editBtns = await screen.findAllByTitle('Chỉnh sửa suất chiếu');
    await user.click(editBtns[0]);

    expect(await screen.findByText('Cập nhật Suất chiếu')).toBeInTheDocument();
    const movieInput = document.getElementById('MovieID');
    expect(movieInput).toBeDisabled();
    expect(movieInput).toHaveValue('Phim Hành Động A (MV-0101 · 120 phút)');
    expect(screen.getByRole('button', { name: 'Tra cứu và chọn phim' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Xóa phim đã chọn' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => {
      expect(adminApi.updateShowtime).toHaveBeenCalledWith(50, {
        roomId: 5,
        basePrice: 90000,
      });
    });
  });
});
