import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MovieLookupModal } from './MovieLookupModal';
import adminApi from '../../api/adminApi';

vi.mock('../../api/adminApi', () => ({
  default: {
    getAdminMovies: vi.fn(),
    getPublicGenres: vi.fn(),
  },
}));

const SAMPLE_GENRES = {
  success: true,
  data: [
    { genreId: 1, genreName: 'Hành động' },
    { genreId: 2, genreName: 'Hài' },
  ],
};

const SAMPLE_MOVIES_PAGE_1 = {
  items: [
    {
      movieId: 10,
      title: 'Trại Giam Hạnh Phúc',
      duration: 120,
      releaseDate: '2026-11-01',
      status: 'NowShowing',
      genres: ['Hài'],
    },
    {
      movieId: 11,
      title: 'Phim Đã Ngừng Chiếu',
      duration: 105,
      releaseDate: '2026-01-10',
      status: 'Ended',
      genres: ['Hành động'],
    },
    {
      movieId: 12,
      title: 'Phim Thiếu Thời Lượng',
      duration: 0,
      releaseDate: '2026-12-01',
      status: 'ComingSoon',
      genres: ['Hành động'],
    },
  ],
  page: 1,
  pageSize: 8,
  totalItems: 10,
  totalPages: 2,
};

const SAMPLE_MOVIES_PAGE_2 = {
  items: [
    {
      movieId: 20,
      title: 'Biệt Đội Siêu Anh Hùng',
      duration: 145,
      releaseDate: '2026-12-15',
      status: 'ComingSoon',
      genres: ['Hành động'],
    },
  ],
  page: 2,
  pageSize: 8,
  totalItems: 10,
  totalPages: 2,
};

describe('MovieLookupModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminApi.getPublicGenres.mockResolvedValue(SAMPLE_GENRES);
    adminApi.getAdminMovies.mockResolvedValue(SAMPLE_MOVIES_PAGE_1);
  });

  it('opens modal, displays movie table columns, and blocks ineligible movies (Ended / Duration <= 0)', async () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();

    render(
      <MovieLookupModal isOpen={true} onClose={onClose} selectedMovieId="" onSelect={onSelect} />
    );

    expect(await screen.findByText('Trại Giam Hạnh Phúc')).toBeInTheDocument();
    expect(screen.getByText('MV-0010')).toBeInTheDocument();
    expect(screen.getByText('120 phút')).toBeInTheDocument();
    expect(screen.getByText('01-11-2026')).toBeInTheDocument();

    // Eligible movie has enabled button; Ended and Duration=0 movies are disabled
    const selectButtons = screen.getAllByRole('button', { name: 'Chọn' });
    expect(selectButtons).toHaveLength(3);
    expect(selectButtons[0]).toBeEnabled();
    expect(selectButtons[1]).toBeDisabled();
    expect(selectButtons[2]).toBeDisabled();

    // Clicking eligible movie selects it and closes modal
    const user = userEvent.setup();
    await user.click(selectButtons[0]);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        MovieID: 10,
        Title: 'Trại Giam Hạnh Phúc',
        Duration: 120,
        Status: 'NOW_SHOWING',
      })
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('searches by movie title with debounce and shows empty state when no results match', async () => {
    adminApi.getAdminMovies
      .mockResolvedValueOnce(SAMPLE_MOVIES_PAGE_1)
      .mockResolvedValueOnce({ items: [], page: 1, pageSize: 8, totalItems: 0, totalPages: 1 });

    render(
      <MovieLookupModal isOpen={true} onClose={vi.fn()} selectedMovieId="" onSelect={vi.fn()} />
    );

    await screen.findByText('Trại Giam Hạnh Phúc');

    const user = userEvent.setup();
    const searchInput = screen.getByLabelText('Tìm kiếm phim theo tên');
    await user.type(searchInput, 'KhongTonTaiXYZ');

    await waitFor(() => {
      expect(adminApi.getAdminMovies).toHaveBeenLastCalledWith(
        expect.objectContaining({ keyword: 'KhongTonTaiXYZ', page: 1, pageSize: 8 })
      );
    });

    expect(
      await screen.findByText('Không tìm thấy phim nào phù hợp với điều kiện tìm kiếm.')
    ).toBeInTheDocument();
  });

  it('preserves search and filter params when paginating between pages', async () => {
    adminApi.getAdminMovies.mockImplementation(async (params) => {
      if (params.page === 2) return SAMPLE_MOVIES_PAGE_2;
      return SAMPLE_MOVIES_PAGE_1;
    });

    render(
      <MovieLookupModal isOpen={true} onClose={vi.fn()} selectedMovieId="" onSelect={vi.fn()} />
    );

    await screen.findByText('Trại Giam Hạnh Phúc');

    const user = userEvent.setup();
    const statusSelect = screen.getByLabelText('Lọc theo trạng thái phim');
    await user.selectOptions(statusSelect, 'ComingSoon');

    await waitFor(() => {
      expect(adminApi.getAdminMovies).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'ComingSoon', page: 1 })
      );
    });

    const nextBtn = screen.getByRole('button', { name: /Sau/i });
    await user.click(nextBtn);

    await waitFor(() => {
      expect(adminApi.getAdminMovies).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'ComingSoon', page: 2, pageSize: 8 })
      );
    });
    expect(await screen.findByText('Biệt Đội Siêu Anh Hùng')).toBeInTheDocument();
  });

  it('closes modal without selecting when clicking Đóng', async () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();

    render(
      <MovieLookupModal isOpen={true} onClose={onClose} selectedMovieId="" onSelect={onSelect} />
    );

    await screen.findByText('Trại Giam Hạnh Phúc');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Đóng' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('handles API errors gracefully and allows retry', async () => {
    adminApi.getAdminMovies
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce(SAMPLE_MOVIES_PAGE_1);

    render(
      <MovieLookupModal isOpen={true} onClose={vi.fn()} selectedMovieId="" onSelect={vi.fn()} />
    );

    expect(await screen.findByRole('alert')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByText('Trại Giam Hạnh Phúc')).toBeInTheDocument();
  });
});
