import { useState, useEffect, useCallback } from 'react';
import { Search, Sparkles, AlertCircle, Tag, X } from 'lucide-react';
import { MainLayout } from '../../layouts/MainLayout';
import { PromotionCard } from '../../components/promotions/PromotionCard';
import promotionApi from '../../api/promotionApi';
import { useDebounce } from '../../hooks/useDebounce';
import { cn } from '../../lib/cn';

const STATUS_TABS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'ongoing', label: 'Đang diễn ra' },
  { key: 'upcoming', label: 'Sắp diễn ra' },
  { key: 'ended', label: 'Đã kết thúc' },
];

const PAGE_SIZE = 9;

export const Promotions = () => {
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 350);

  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const [reloadTick, setReloadTick] = useState(0);

  const loadPage = useCallback(
    async ({ targetPage = 1, append = false } = {}) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError('');

      try {
        const res = await promotionApi.getPublicPromotions({
          status: statusFilter,
          keyword: debouncedSearch,
          page: targetPage,
          pageSize: PAGE_SIZE,
        });

        const list = Array.isArray(res?.items) ? res.items : [];
        const total = Number(res?.totalItems ?? res?.totalCount ?? list.length);
        const pages = Number(res?.totalPages ?? Math.max(1, Math.ceil(total / PAGE_SIZE)));

        setItems((prev) => (append ? [...prev, ...list] : list));
        setPage(targetPage);
        setTotalCount(total);
        setTotalPages(pages);
      } catch (err) {
        console.error('Lỗi tải danh sách khuyến mãi:', err);
        setError(err?.message || 'Không thể tải danh sách chương trình khuyến mãi. Vui lòng thử lại.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [statusFilter, debouncedSearch]
  );

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      await Promise.resolve();
      if (cancelled) return;
      await loadPage({ targetPage: 1, append: false });
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [loadPage, reloadTick]);

  const hasMore = page < totalPages;

  return (
    <MainLayout className="bg-[#F8F8F8] text-gray-900" footerClassName="mt-0">
      <div className="bg-[#F8F8F8] min-h-[calc(100vh-5rem)]">
        {/* Hero Header */}
        <section className="w-full bg-gradient-to-r from-[#005198] via-[#0e5fa8] to-[#003b73] text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-10 sm:py-12">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-semibold mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ưu đãi Vibe Cinema</span>
            </div>
            <h1 className="font-headline text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight">
              Khuyến mãi
            </h1>
            <p className="mt-2 text-sm sm:text-base text-blue-100 max-w-2xl leading-relaxed">
              Khám phá các chương trình ưu đãi đặt vé đang diễn ra, xem điều kiện áp dụng và chọn
              voucher phù hợp ngay khi thanh toán.
            </p>
          </div>
        </section>

        {/* Filter & Search Bar */}
        <section className="w-full bg-white border-b border-gray-200 sticky top-20 z-30 shadow-xs">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Status Filter Pills */}
            <div
              role="tablist"
              aria-label="Lọc trạng thái khuyến mãi"
              className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-gray-100 border border-gray-200 self-start"
            >
              {STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(tab.key)}
                    className={cn(
                      'px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                      active
                        ? 'bg-[#005198] text-white shadow-sm'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-white/70'
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Search Input */}
            <div className="relative w-full lg:w-80">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên chương trình..."
                aria-label="Tìm theo tên chương trình khuyến mãi"
                className="w-full bg-white border border-gray-300 rounded-xl pl-10 pr-9 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#005198] focus:ring-2 focus:ring-[#005198]/15 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Main Content */}
        <section className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-8 sm:py-10">
          {!loading && !error && totalCount > 0 && (
            <div className="mb-5 flex items-center justify-between text-xs sm:text-sm text-gray-600">
              <span>
                Hiển thị <strong className="text-gray-900">{items.length}</strong> /{' '}
                <strong className="text-gray-900">{totalCount}</strong> chương trình khuyến mãi
              </span>
            </div>
          )}

          {/* Loading Skeleton */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs animate-pulse"
                >
                  <div className="h-40 bg-slate-200" />
                  <div className="p-5 space-y-3">
                    <div className="h-5 bg-slate-200 rounded w-3/4" />
                    <div className="h-3.5 bg-slate-100 rounded w-full" />
                    <div className="h-3.5 bg-slate-100 rounded w-5/6" />
                    <div className="pt-3 border-t border-gray-100 flex justify-between items-center">
                      <div className="h-3.5 bg-slate-100 rounded w-24" />
                      <div className="h-8 bg-slate-200 rounded-xl w-24" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            /* Error State */
            <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center shadow-xs max-w-lg mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-3">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-gray-900">Không thể tải khuyến mãi</h2>
              <p className="mt-1.5 text-sm text-gray-600">{error}</p>
              <button
                type="button"
                onClick={() => setReloadTick((prev) => prev + 1)}
                className="mt-5 px-5 py-2.5 rounded-xl bg-[#005198] hover:bg-[#337ABF] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          ) : items.length === 0 ? (
            /* Empty State */
            <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center shadow-xs max-w-lg mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-[#005198]/10 text-[#005198] flex items-center justify-center mx-auto mb-3">
                <Tag className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-gray-900">
                Chưa có chương trình khuyến mãi phù hợp
              </h2>
              <p className="mt-1.5 text-sm text-gray-600">
                {searchQuery.trim()
                  ? `Không tìm thấy chương trình nào khớp với từ khóa "${searchQuery.trim()}".`
                  : 'Hiện chưa có chương trình khuyến mãi nào trong mục này. Vui lòng kiểm tra lại sau.'}
              </p>
              {(statusFilter !== 'all' || searchQuery.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setSearchQuery('');
                  }}
                  className="mt-5 px-5 py-2.5 rounded-xl bg-[#005198] hover:bg-[#337ABF] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Xem tất cả khuyến mãi
                </button>
              )}
            </div>
          ) : (
            /* Promotion Card Grid */
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {items.map((promotion) => (
                  <PromotionCard key={promotion.promotionId} promotion={promotion} />
                ))}
              </div>

              {hasMore && (
                <div className="mt-8 text-center">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => loadPage({ targetPage: page + 1, append: true })}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white border border-[#005198] text-[#005198] hover:bg-blue-50 font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {loadingMore ? 'Đang tải thêm...' : 'Tải thêm chương trình'}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </MainLayout>
  );
};

export default Promotions;
