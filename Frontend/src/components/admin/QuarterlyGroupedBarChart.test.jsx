import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { QuarterlyGroupedBarChart } from './QuarterlyGroupedBarChart';

const sampleRows = [
  { itemId: 1, name: 'Trại Giam Hạnh Phúc', q1: 0, q2: 0, q3: 0, q4: 513000 },
  { itemId: 2, name: 'Kumanthong', q1: 100000, q2: 0, q3: 0, q4: 270000 },
];

describe('QuarterlyGroupedBarChart', () => {
  it('renders loading and empty states cleanly', () => {
    const { rerender } = render(
      <QuarterlyGroupedBarChart rows={[]} year={2026} loading={true} />
    );
    expect(screen.getByText('Đang tải biểu đồ...')).toBeInTheDocument();

    rerender(<QuarterlyGroupedBarChart rows={[]} year={2026} loading={false} />);
    expect(screen.getByText(/Chưa có dữ liệu doanh thu theo quý trong năm 2026/i)).toBeInTheDocument();
  });

  it('renders revenue chart and shows formatted VND on bar hover', () => {
    const { container } = render(
      <QuarterlyGroupedBarChart rows={sampleRows} year={2026} groupBy="movie" metric="revenue" />
    );

    expect(screen.getByText('Biểu đồ Doanh thu theo Quý (2026)')).toBeInTheDocument();
    const rects = container.querySelectorAll('rect');
    expect(rects.length).toBe(8); // 2 movies * 4 quarters

    // Hover Q4 bar of first movie (index 3)
    fireEvent.mouseEnter(rects[3]);
    expect(screen.getByText(/513\.000/, { selector: 'strong' })).toBeInTheDocument();
  });

  it('renders ticket chart mode and shows ticket count on bar hover', () => {
    const ticketRows = [
      { itemId: 1, name: 'Phim A', q1: 2, q2: 5, q3: 0, q4: 8 },
    ];
    const { container } = render(
      <QuarterlyGroupedBarChart rows={ticketRows} year={2026} groupBy="movie" metric="tickets" />
    );

    expect(screen.getByText('Biểu đồ Số vé bán theo Quý (2026)')).toBeInTheDocument();
    const rects = container.querySelectorAll('rect');
    fireEvent.mouseEnter(rects[3]);
    expect(screen.getByText(/8 vé/, { selector: 'strong' })).toBeInTheDocument();
  });
});
