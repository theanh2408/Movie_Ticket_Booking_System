import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GenreFilterDropdown } from './GenreFilterDropdown';

const SAMPLE_GENRES = [
  { genreId: 10, genreName: 'Hành động' },
  { genreId: 12, genreName: 'Hài' },
  { genreId: 17, genreName: 'Kinh dị' },
];

describe('GenreFilterDropdown', () => {
  it('renders label with selected count and opens/closes without applying on Escape or Cancel', () => {
    const onApply = vi.fn();
    render(
      <GenreFilterDropdown
        genres={SAMPLE_GENRES}
        selectedGenreIds={[10, 12]}
        onApply={onApply}
      />
    );

    const trigger = screen.getByRole('button', { name: /Thể loại \(2\)/i });
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog', { name: /Lọc theo thể loại phim/i })).toBeInTheDocument();

    // Uncheck one in draft, then press Escape -> should NOT call onApply
    const horrorCheckbox = screen.getByLabelText('Kinh dị');
    fireEvent.click(horrorCheckbox);
    expect(horrorCheckbox).toBeChecked();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Re-open -> draft resets back to [10, 12]
    fireEvent.click(trigger);
    expect(screen.getByLabelText('Kinh dị')).not.toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(onApply).not.toHaveBeenCalled();
  });

  it('filters genres inside dropdown, supports Select All, Clear, and Apply', () => {
    const onApply = vi.fn();
    render(
      <GenreFilterDropdown
        genres={SAMPLE_GENRES}
        selectedGenreIds={[]}
        onApply={onApply}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /^.*Thể loại$/i }));

    // Search inside dropdown
    fireEvent.change(screen.getByLabelText('Tìm thể loại'), { target: { value: 'Kinh' } });
    expect(screen.getByLabelText('Kinh dị')).toBeInTheDocument();
    expect(screen.queryByLabelText('Hài')).not.toBeInTheDocument();

    // Select all visible
    fireEvent.click(screen.getByRole('button', { name: 'Chọn tất cả' }));
    expect(screen.getByLabelText('Kinh dị')).toBeChecked();

    // Apply
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(onApply).toHaveBeenCalledWith([17]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows loading and empty states appropriately', () => {
    const { rerender } = render(
      <GenreFilterDropdown genres={[]} selectedGenreIds={[]} loading />
    );
    fireEvent.click(screen.getByRole('button', { name: /Thể loại/i }));
    expect(screen.getByText('Đang tải thể loại...')).toBeInTheDocument();

    rerender(<GenreFilterDropdown genres={[]} selectedGenreIds={[]} loading={false} />);
    expect(screen.getByText('Chưa có dữ liệu thể loại.')).toBeInTheDocument();
  });
});
