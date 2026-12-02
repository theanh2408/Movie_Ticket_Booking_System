import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import promotionApi from '../../api/promotionApi';
import { PromotionCard } from './PromotionCard';

export const HomePromotionSection = () => {
  const [promotions, setPromotions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const loadFeatured = async () => {
      setLoading(true);
      try {
        const res = await promotionApi.getPublicPromotions({
          status: 'ongoing',
          page: 1,
          pageSize: 3,
        });
        if (!cancelled) {
          setPromotions(Array.isArray(res?.items) ? res.items : []);
        }
      } catch (err) {
        console.error('Lỗi tải khuyến mãi nổi bật trên trang chủ:', err);
        if (!cancelled) {
          setPromotions([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadFeatured();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!loading && promotions.length === 0) {
    return null;
  }

  return (
    <section className="w-full px-4 sm:px-8 lg:px-12 py-12 bg-white border-t border-gray-200">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#337ABF] uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ưu đãi đang diễn ra</span>
            </div>
            <h2 className="font-headline text-2xl lg:text-3xl font-bold text-gray-900">
              Khuyến Mãi Nổi Bật
            </h2>
          </div>

          <Link
            to="/promotions"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#005198] hover:text-[#337ABF] transition-colors self-start sm:self-auto"
          >
            <span>Xem tất cả khuyến mãi</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-gray-200 overflow-hidden animate-pulse"
              >
                <div className="h-40 bg-slate-200" />
                <div className="p-5 space-y-3">
                  <div className="h-5 bg-slate-200 rounded w-3/4" />
                  <div className="h-3.5 bg-slate-100 rounded w-full" />
                  <div className="h-8 bg-slate-100 rounded-xl w-28 ml-auto" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {promotions.map((promotion) => (
              <PromotionCard key={promotion.promotionId} promotion={promotion} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default HomePromotionSection;
