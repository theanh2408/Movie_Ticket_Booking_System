import { useState } from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { ScrollToTop } from './ScrollToTop';

const TestApp = () => {
  const [filter, setFilter] = useState('all');
  const navigate = useNavigate();

  return (
    <div>
      <ScrollToTop />
      <button type="button" onClick={() => setFilter('action')}>
        Đổi bộ lọc ({filter})
      </button>
      <button type="button" onClick={() => navigate('/movie/1')}>
        Đi tới Chi tiết phim
      </button>
      <button type="button" onClick={() => navigate('/showtime/10/seats')}>
        Đi tới Chọn ghế
      </button>
      <button type="button" onClick={() => navigate(-1)}>
        Quay lại
      </button>
      <Routes>
        <Route path="/" element={<div>Trang chủ</div>} />
        <Route path="/movie/:id" element={<div>Chi tiết phim</div>} />
        <Route path="/showtime/:id/seats" element={<div>Chọn ghế</div>} />
      </Routes>
    </div>
  );
};

describe('ScrollToTop', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
  });

  it('scrolls to top on route navigation and Back navigation, but not on same-route state updates', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <TestApp />
      </MemoryRouter>
    );

    // Initial mount calls scrollTo(0, 0)
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'auto' });

    // Changing internal state on the same route must NOT reset scroll
    fireEvent.click(screen.getByRole('button', { name: /Đổi bộ lọc/i }));
    expect(window.scrollTo).toHaveBeenCalledTimes(1);

    // Navigating to MovieDetail resets scroll
    fireEvent.click(screen.getByRole('button', { name: 'Đi tới Chi tiết phim' }));
    expect(screen.getByText('Chi tiết phim')).toBeInTheDocument();
    expect(window.scrollTo).toHaveBeenCalledTimes(2);
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'auto' });

    // Navigating to SeatSelection resets scroll
    fireEvent.click(screen.getByRole('button', { name: 'Đi tới Chọn ghế' }));
    expect(screen.getByText('Chọn ghế')).toBeInTheDocument();
    expect(window.scrollTo).toHaveBeenCalledTimes(3);

    // Browser Back (POP) to previous route resets scroll to top
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    expect(screen.getByText('Chi tiết phim')).toBeInTheDocument();
    expect(window.scrollTo).toHaveBeenCalledTimes(4);
  });
});
