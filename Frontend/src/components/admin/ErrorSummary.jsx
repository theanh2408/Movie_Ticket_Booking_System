import { useEffect, useRef } from 'react';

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
      className="rounded-2xl border border-red-500/50 bg-red-950/35 p-4 text-red-100 outline-none focus-visible:ring-2 focus-visible:ring-red-400"
    >
      <div className="flex items-start gap-2.5">
        <span className="material-symbols-outlined text-[20px] text-red-400 shrink-0 mt-0.5" aria-hidden="true">
          report
        </span>
        <div className="space-y-1.5 text-xs">
          <h3 id="form-error-summary-title" className="font-headline text-sm font-bold text-red-200">
            {title} ({entries.length} lỗi)
          </h3>
          <ul className="list-disc pl-4 space-y-1">
            {entries.map(([field, msg]) => (
              <li key={field}>
                <a
                  href={`#${field}`}
                  onClick={(e) => handleJump(e, field)}
                  className="underline decoration-red-400/70 underline-offset-2 hover:text-white cursor-pointer"
                >
                  <span className="font-semibold">{fieldLabels[field] || field}:</span> {msg}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
