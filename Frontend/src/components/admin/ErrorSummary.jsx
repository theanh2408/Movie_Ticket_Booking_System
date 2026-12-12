import { useEffect, useRef } from 'react';
import { AlertCircle } from 'lucide-react';

export const ErrorSummary = ({
  errors = {},
  fieldLabels = {},
  submitCount = 0,
  title = 'Vui lòng kiểm tra lại thông tin đã nhập',
}) => {
  const summaryRef = useRef(null);
  const entries = Object.entries(errors).filter(([, msg]) => Boolean(msg));

  useEffect(() => {
    if (submitCount > 0 && entries.length > 0 && summaryRef.current) {
      summaryRef.current.focus();
    }
  }, [submitCount, entries.length]);

  if (submitCount <= 0 || entries.length === 0) return null;

  const handleJump = (e, fieldId) => {
    e.preventDefault();
    const target = document.getElementById(fieldId);
    if (target) {
      target.focus();
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div
      ref={summaryRef}
      role="alert"
      tabIndex={-1}
      aria-labelledby="form-error-summary-title"
      className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900 outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle size={18} strokeWidth={1.5} className="text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1.5 text-xs">
          <h3 id="form-error-summary-title" className="text-sm font-semibold text-rose-900">
            {title} ({entries.length} lỗi)
          </h3>
          <ul className="list-disc pl-4 space-y-1">
            {entries.map(([field, msg]) => (
              <li key={field}>
                <a
                  href={`#${field}`}
                  onClick={(e) => handleJump(e, field)}
                  className="underline decoration-rose-400 underline-offset-2 hover:text-rose-700 cursor-pointer"
                >
                  <span className="font-medium">{fieldLabels[field] || field}:</span> {msg}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
