import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  Sparkles,
  Tag,
  Ticket,
  AlertCircle,
  Info,
} from 'lucide-react';
import { MainLayout } from '../../layouts/MainLayout';
import promotionApi from '../../api/promotionApi';
import {
  buildPromotionSummary,
  formatDateRangeVi,
  formatDiscountHighlight,
  formatRuleBenefitText,
  formatRuleConditions,
  getPromotionStatusMeta,
  saveSuggestedPromoCode,
} from '../../utils/promotionFormatters';
import { formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from '../../utils/dateFormatter';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import { cn } from '../../lib/cn';

export const PromotionDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [promotion, setPromotion] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [copiedCode, setCopiedCode] = useState('');

  const fetchDetail = useCallback(async () => {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setNotFound(false);
    setError('');

    try {
      const res = await promotionApi.getPublicPromotionDetail(numericId);
      setPromotion(res || null);
    } catch (err) {
      console.error('Lỗi tải chi tiết khuyến mãi:', err);
      if (err?.status === 404) {
        setNotFound(true);
      } else {
        setError(err?.message || 'Không thể tải thông tin chương trình khuyến mãi.');
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (!cancelled) {
        await fetchDetail();
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [fetchDetail]);

  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(''), 2000);
    } catch {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(''), 2000);
    }
  };

  const handleBookWithVoucher = (code) => {
    if (code) {
      saveSuggestedPromoCode(code);
    }
    navigate('/showtimes');
  };

  const statusMeta = getPromotionStatusMeta(promotion?.lifecycleStatus);
  const isOngoing = statusMeta.key === 'ongoing';
  const isUpcoming = statusMeta.key === 'upcoming';
  const isEnded = statusMeta.key === 'ended';

  const summary = promotion ? buildPromotionSummary(promotion) : null;
  const rules = Array.isArray(promotion?.rules) ? promotion.rules : [];
  const vouchers = Array.isArray(promotion?.vouchers) ? promotion.vouchers : [];
  const availableVouchers = vouchers.filter((v) => v.isAvailable);
  const bannerSrc = promotion?.bannerUrl ? resolveMediaUrl(promotion.bannerUrl) : '';

  return (
    <MainLayout className="bg-[#F8F8F8] text-gray-900" footerClassName="mt-0">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 min-h-[calc(100vh-5rem)]">
        {/* Back link */}
        <div className="mb-6">
          <Link
            to="/promotions"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#005198] hover:text-[#337ABF] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại danh sách khuyến mãi</span>
          </Link>
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs animate-pulse">
            <div className="h-52 bg-slate-200" />
            <div className="p-6 sm:p-8 space-y-4">
              <div className="h-6 bg-slate-200 rounded w-2/3" />
              <div className="h-4 bg-slate-100 rounded w-1/2" />
              <div className="h-24 bg-slate-100 rounded-xl w-full" />
              <div className="h-28 bg-slate-100 rounded-xl w-full" />
            </div>
          </div>
        ) : notFound ? (
          /* Not Found State */
          <div className="bg-white rounded-2xl border border-gray-200 p-10 sm:p-12 text-center shadow-xs max-w-lg mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto mb-3">
              <Tag className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-gray-900">
              Không tìm thấy chương trình khuyến mãi
            </h1>
            <p className="mt-2 text-sm text-gray-600">
              Chương trình này không tồn tại hoặc hiện không còn được công khai.
            </p>
            <Link
              to="/promotions"
              className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#005198] hover:bg-[#337ABF] text-white text-sm font-semibold transition-colors"
            >
              Xem các khuyến mãi khác
            </Link>
          </div>
        ) : error ? (
          /* Error State */
          <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center shadow-xs max-w-lg mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-3">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-gray-900">Không thể tải thông tin</h1>
            <p className="mt-2 text-sm text-gray-600">{error}</p>
            <button
              type="button"
              onClick={fetchDetail}
              className="mt-5 px-5 py-2.5 rounded-xl bg-[#005198] hover:bg-[#337ABF] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        ) : (
          /* Promotion Detail Content */
          <article className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            {/* Hero Banner */}
            <div
              className={cn(
                'relative px-6 sm:px-10 py-8 sm:py-10 text-white overflow-hidden',
                isEnded
                  ? 'bg-gradient-to-br from-slate-600 via-slate-700 to-slate-800'
                  : 'bg-gradient-to-br from-[#005198] via-[#1262aa] to-[#003466]'
              )}
            >
              {bannerSrc && (
                <>
                  <img
                    src={bannerSrc}
                    alt={promotion.name}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-r from-[#00284d]/90 via-[#003b73]/75 to-[#00284d]/50"
                  />
                </>
              )}

              <div className="relative z-10 max-w-3xl space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border bg-white/95',
                      statusMeta.badgeClass
                    )}
                  >
                    <span className={cn('w-2 h-2 rounded-full', statusMeta.dotClass)} />
                    {statusMeta.label}
                  </span>

                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/15 border border-white/25 text-white">
                    <Sparkles className="w-3.5 h-3.5" />
                    {summary?.highlight}
                  </span>
                </div>

                <h1 className="font-headline text-2xl sm:text-3xl font-extrabold leading-tight">
                  {promotion.name}
                </h1>

                <p className="text-sm sm:text-base text-blue-100 leading-relaxed line-clamp-3">
                  {summary?.shortDescription}
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-4 text-xs sm:text-sm text-blue-100">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-4 h-4" />
                    <span>
                      Thời gian áp dụng:{' '}
                      <strong className="text-white">
                        {formatDateRangeVi(promotion.startDate, promotion.endDate)}
                      </strong>
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 sm:p-8 lg:p-10 space-y-8">
              {/* Status Alert Banner for Upcoming / Ended */}
              {isUpcoming && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-amber-800">
                  <Clock className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
                  <div className="text-sm">
                    <p className="font-semibold">Chương trình sắp diễn ra</p>
                    <p className="mt-0.5 text-amber-700">
                      Ưu đãi sẽ chính thức áp dụng từ ngày{' '}
                      <strong>{formatDateDDMMYYYY(promotion.startDate)}</strong> đến hết ngày{' '}
                      <strong>{formatDateDDMMYYYY(promotion.endDate)}</strong>.
                    </p>
                  </div>
                </div>
              )}

              {isEnded && (
                <div className="rounded-xl bg-slate-100 border border-slate-200 p-4 flex items-start gap-3 text-slate-700">
                  <Info className="w-5 h-5 shrink-0 mt-0.5 text-slate-500" />
                  <div className="text-sm">
                    <p className="font-semibold text-slate-800">Chương trình đã kết thúc</p>
                    <p className="mt-0.5 text-slate-600">
                      Chương trình này đã hết thời gian áp dụng vào ngày{' '}
                      <strong>{formatDateDDMMYYYY(promotion.endDate)}</strong> và không thể sử dụng
                      khi thanh toán.
                    </p>
                  </div>
                </div>
              )}

              {/* Mô tả chi tiết từ Admin (nếu có) */}
              {promotion.description && promotion.description.trim() && (
                <section className="space-y-2.5">
                  <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <Info className="w-5 h-5 text-[#005198]" />
                    <span>Mô tả chương trình</span>
                  </h2>
                  <div className="rounded-xl border border-gray-200 bg-[#F8FAFC] p-4 sm:p-5 text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                    {promotion.description.trim()}
                  </div>
                </section>
              )}

              {/* Section 1: Các mức ưu đãi & Điều kiện áp dụng */}
              <section className="space-y-4">
                <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <Tag className="w-5 h-5 text-[#005198]" />
                  <span>Mức ưu đãi & Điều kiện áp dụng</span>
                </h2>

                {rules.length === 0 ? (
                  <p className="text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded-xl p-4">
                    Chương trình hiện chưa có điều kiện giảm giá chi tiết được công bố.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-4">
                    {rules.map((rule, index) => {
                      const conditions = formatRuleConditions(rule);
                      return (
                        <div
                          key={rule.ruleId || index}
                          className="rounded-xl border border-gray-200 bg-[#F8FAFC] p-4 sm:p-5 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm sm:text-base font-bold text-[#005198]">
                              {formatRuleBenefitText(rule)}
                            </span>
                            <span className="px-2.5 py-1 rounded-lg bg-[#005198]/10 text-[#005198] text-xs font-bold">
                              {formatDiscountHighlight(rule)}
                            </span>
                          </div>

                          {conditions.length > 0 ? (
                            <ul className="space-y-1.5 pt-1">
                              {conditions.map((cond, cIdx) => (
                                <li
                                  key={cIdx}
                                  className="flex items-start gap-2 text-xs sm:text-sm text-gray-700"
                                >
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                  <span>{cond}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-xs sm:text-sm text-gray-600">
                              Áp dụng cho mọi đơn đặt vé trong thời gian diễn ra chương trình.
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <p className="text-xs text-gray-500">
                  {promotion.isStackable
                    ? 'Lưu ý: Chương trình này cho phép cộng dồn với các chương trình khuyến mãi cộng dồn khác tại bước thanh toán.'
                    : 'Lưu ý: Chương trình này không cộng dồn với các chương trình khuyến mãi khác trong cùng một đơn đặt vé.'}
                </p>
              </section>

              {/* Section 2: Mã Voucher đi kèm */}
              <section className="space-y-4">
                <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <Ticket className="w-5 h-5 text-[#005198]" />
                  <span>Mã voucher áp dụng</span>
                </h2>

                {vouchers.length === 0 ? (
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-5 text-sm text-gray-600">
                    Chương trình này hiện chưa phát hành mã voucher công khai.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {vouchers.map((voucher) => {
                      const canUseNow = isOngoing && voucher.isAvailable;
                      return (
                        <div
                          key={voucher.voucherId}
                          className={cn(
                            'rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors',
                            canUseNow
                              ? 'border-[#005198]/30 bg-blue-50/35'
                              : 'border-gray-200 bg-gray-50 opacity-80'
                          )}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                                Mã voucher
                              </div>
                              <div className="mt-0.5 font-mono text-lg font-extrabold text-[#005198] tracking-wide">
                                {voucher.code}
                              </div>
                            </div>

                            {voucher.isExpired || isEnded ? (
                              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-200 text-slate-600">
                                Hết hạn
                              </span>
                            ) : voucher.isOutOfStock ? (
                              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                                Hết lượt
                              </span>
                            ) : isUpcoming ? (
                              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                Sắp mở
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Khả dụng
                              </span>
                            )}
                          </div>

                          <div className="space-y-1 text-xs text-gray-600">
                            <div>
                              Hạn sử dụng:{' '}
                              <span className="font-medium text-gray-800">
                                {formatDateTimeDDMMYYYY(voucher.expiresAt)}
                              </span>
                            </div>
                            {voucher.maxUsesPerCustomer != null && (
                              <div>
                                Giới hạn:{' '}
                                <span className="font-medium text-gray-800">
                                  Tối đa {voucher.maxUsesPerCustomer} lượt / khách hàng
                                </span>
                              </div>
                            )}
                          </div>

                          {!isEnded && (
                            <div className="pt-2 border-t border-gray-200/70 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleCopyCode(voucher.code)}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-gray-300 hover:border-[#005198] text-gray-700 hover:text-[#005198] text-xs font-semibold transition-colors cursor-pointer"
                              >
                                {copiedCode === voucher.code ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    <span className="text-emerald-700">Đã sao chép</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Sao chép mã</span>
                                  </>
                                )}
                              </button>

                              {canUseNow && (
                                <button
                                  type="button"
                                  onClick={() => handleBookWithVoucher(voucher.code)}
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#005198] hover:bg-[#337ABF] text-white text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  <span>Đặt vé với mã này</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Section 3: Hướng dẫn & CTA */}
              {isOngoing && (
                <section className="rounded-2xl bg-[#005198]/5 border border-[#005198]/20 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-[#005198]">Cách sử dụng ưu đãi</h3>
                    <p className="text-xs sm:text-sm text-gray-700 leading-relaxed">
                      Chọn suất chiếu và ghế ngồi, sau đó tại bước <strong>Thanh toán</strong>, nhấn{' '}
                      <strong>Chọn voucher</strong> hoặc nhập mã ưu đãi để hệ thống tự động tính
                      tiền giảm trước khi thanh toán.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleBookWithVoucher(availableVouchers[0]?.code || '')}
                    className="px-6 py-3 rounded-xl bg-[#005198] hover:bg-[#337ABF] text-white text-sm font-bold shadow-sm transition-colors shrink-0 cursor-pointer"
                  >
                    Đặt vé ngay
                  </button>
                </section>
              )}
            </div>
          </article>
        )}
      </div>
    </MainLayout>
  );
};

export default PromotionDetail;
