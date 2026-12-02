import { useEffect, useMemo, useState, useCallback } from 'react';
import {
  X,
  Ticket,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Sparkles,
  Lock,
} from 'lucide-react';
import bookingApi from '../../api/bookingApi';
import {
  formatDiscountHighlight,
  formatRuleConditions,
  formatVndAmount,
  pickHeadlineRule,
} from '../../utils/promotionFormatters';
import { formatDateTimeDDMMYYYY } from '../../utils/dateFormatter';
import { cn } from '../../lib/cn';

export const VoucherPickerModal = ({
  open,
  onClose,
  customerId,
  bookingId,
  appliedPromo = null,
  appliedPromos = [],
  isApplying,
  onSelectVoucher,
  onRemoveVoucher = null,
}) => {
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectingCode, setSelectingCode] = useState('');

  const selectedCodes = useMemo(() => {
    if (Array.isArray(appliedPromos) && appliedPromos.length > 0) {
      return appliedPromos.map((c) => String(c || '').trim().toUpperCase()).filter(Boolean);
    }
    return appliedPromo ? [String(appliedPromo).trim().toUpperCase()] : [];
  }, [appliedPromos, appliedPromo]);

  const loadVouchers = useCallback(async () => {
    if (!customerId || !bookingId) return;
    setLoading(true);
    setError('');
    try {
      const res = await bookingApi.getAvailableVouchers(customerId, bookingId, selectedCodes);
      const list = Array.isArray(res?.data) ? res.data : [];
      setVouchers(list);
    } catch (err) {
      console.error('Lỗi tải danh sách voucher khả dụng:', err);
      setError(err?.message || 'Không thể tải danh sách voucher. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, [customerId, bookingId, selectedCodes]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (cancelled) return;
      if (open) {
        await loadVouchers();
      } else {
        setSelectingCode('');
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [open, loadVouchers]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isApplying) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isApplying, onClose]);

  if (!open) return null;

  const eligibleVouchers = vouchers.filter((v) => v.isEligible);
  const ineligibleVouchers = vouchers.filter((v) => !v.isEligible);

  const handleChoose = async (code) => {
    if (!code || isApplying) return;
    setSelectingCode(code);
    try {
      const ok = await onSelectVoucher(code);
      if (ok) {
        onClose();
      }
    } finally {
      setSelectingCode('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voucher-picker-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isApplying) {
          onClose();
        }
      }}
    >
      <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-gray-200 flex flex-col max-h-[85vh] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between gap-3 bg-[#005198] text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <Ticket className="w-4 h-4" />
            </div>
            <div>
              <h3 id="voucher-picker-modal-title" className="text-base font-bold leading-tight">
                Chọn Voucher Khuyến Mãi
              </h3>
              <p className="text-xs text-blue-100">
                Chọn một mã phù hợp — hệ thống tự động tính mức giảm ngay
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isApplying}
            onClick={onClose}
            aria-label="Đóng hộp thoại chọn voucher"
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5 bg-[#F8FAFC]">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-xl border border-gray-200 p-4 animate-pulse space-y-2.5"
                >
                  <div className="flex justify-between">
                    <div className="h-5 bg-slate-200 rounded w-32" />
                    <div className="h-5 bg-slate-200 rounded w-20" />
                  </div>
                  <div className="h-4 bg-slate-100 rounded w-3/4" />
                  <div className="h-3.5 bg-slate-100 rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
              <AlertCircle className="w-8 h-8 text-amber-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-gray-800">Không thể tải danh sách voucher</p>
              <p className="mt-1 text-xs text-gray-600">{error}</p>
              <button
                type="button"
                onClick={loadVouchers}
                className="mt-4 px-4 py-2 rounded-lg bg-[#005198] hover:bg-[#337ABF] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          ) : vouchers.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
              <Ticket className="w-8 h-8 text-gray-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-gray-800">
                Hiện chưa có voucher công khai nào khả dụng
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Nếu bạn có mã voucher riêng, hãy nhập trực tiếp vào ô mã khuyến mãi.
              </p>
            </div>
          ) : (
            <>
              {/* Nhóm 1: Voucher khả dụng */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Khả dụng cho đơn này ({eligibleVouchers.length})</span>
                  </h4>
                </div>

                {eligibleVouchers.length === 0 ? (
                  <p className="text-xs text-gray-500 bg-white border border-gray-200 rounded-xl p-3.5">
                    Hiện chưa có voucher nào đáp ứng điều kiện của đơn đặt vé này.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {eligibleVouchers.map((voucher) => {
                      const upperCode = String(voucher.code || '').toUpperCase();
                      const isCurrent = selectedCodes.includes(upperCode);
                      const isBusy = selectingCode === voucher.code && isApplying;
                      const headlineRule = pickHeadlineRule(voucher.rules);
                      const conditions = formatRuleConditions(headlineRule);

                      return (
                        <div
                          key={voucher.voucherId}
                          className={cn(
                            'bg-white rounded-xl border p-4 transition-all',
                            isCurrent
                              ? 'border-emerald-500 ring-1 ring-emerald-500/30 bg-emerald-50/20'
                              : 'border-gray-200 hover:border-[#005198]/50 hover:shadow-xs'
                          )}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-extrabold text-[#005198] bg-[#005198]/10 px-2.5 py-0.5 rounded-md">
                                  {voucher.code}
                                </span>
                                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                  {formatDiscountHighlight(headlineRule)}
                                </span>
                                {voucher.isStackable && (
                                  <span className="text-[11px] font-semibold text-[#005198] bg-blue-50 border border-[#005198]/25 px-2 py-0.5 rounded-md">
                                    Cộng dồn
                                  </span>
                                )}
                              </div>
                              <p className="text-sm font-bold text-gray-900 leading-snug">
                                {voucher.promotionName}
                              </p>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-[11px] text-gray-500">Tiết kiệm</div>
                              <div className="text-sm font-extrabold text-emerald-700 whitespace-nowrap">
                                -{formatVndAmount(voucher.estimatedDiscount)}
                              </div>
                            </div>
                          </div>

                          {conditions.length > 0 && (
                            <p className="mt-2 text-xs text-gray-600 leading-relaxed">
                              {conditions.join(' ')}
                            </p>
                          )}

                          <div className="mt-3 pt-2.5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                              <Calendar className="w-3.5 h-3.5 text-gray-400" />
                              <span>HSD: {formatDateTimeDDMMYYYY(voucher.expiresAt)}</span>
                            </span>

                            {isCurrent ? (
                              <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Đang áp dụng</span>
                                </span>
                                {onRemoveVoucher && (
                                  <button
                                    type="button"
                                    disabled={isApplying}
                                    onClick={() => onRemoveVoucher(voucher.code)}
                                    className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    Bỏ chọn
                                  </button>
                                )}
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isApplying}
                                onClick={() => handleChoose(voucher.code)}
                                className="px-4 py-1.5 rounded-lg bg-[#005198] hover:bg-[#337ABF] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {isBusy ? 'Đang áp dụng...' : 'Chọn voucher'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Nhóm 2: Voucher chưa đủ điều kiện */}
              {ineligibleVouchers.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-gray-200">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Chưa đủ điều kiện ({ineligibleVouchers.length})</span>
                  </h4>

                  <div className="space-y-2.5">
                    {ineligibleVouchers.map((voucher) => {
                      const headlineRule = pickHeadlineRule(voucher.rules);
                      return (
                        <div
                          key={voucher.voucherId}
                          aria-disabled="true"
                          className="bg-gray-50 rounded-xl border border-gray-200 p-4 opacity-80"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-bold text-gray-600 bg-gray-200/80 px-2.5 py-0.5 rounded-md">
                                  {voucher.code}
                                </span>
                                <span className="text-xs font-semibold text-gray-600 bg-white border border-gray-200 px-2 py-0.5 rounded-md">
                                  {formatDiscountHighlight(headlineRule)}
                                </span>
                              </div>
                              <p className="text-sm font-semibold text-gray-700 leading-snug">
                                {voucher.promotionName}
                              </p>
                            </div>

                            <span className="px-2.5 py-1 rounded-lg bg-gray-200 text-gray-500 text-[11px] font-semibold shrink-0">
                              Chưa khả dụng
                            </span>
                          </div>

                          {voucher.ineligibleReason && (
                            <p className="mt-2 text-xs font-medium text-amber-700 bg-amber-50/90 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                              {voucher.ineligibleReason}
                            </p>
                          )}

                          <div className="mt-2 flex items-center gap-1 text-[11px] text-gray-500">
                            <Calendar className="w-3.5 h-3.5 text-gray-400" />
                            <span>HSD: {formatDateTimeDDMMYYYY(voucher.expiresAt)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-gray-200 bg-white flex justify-end">
          <button
            type="button"
            disabled={isApplying}
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};

export default VoucherPickerModal;
