import { cn } from '../../lib/cn';

export const FormFieldError = ({ id, error }) => {
  if (!error) return null;
  return (
    <p id={id} className="mt-1.5 flex items-center gap-1.5 text-xs text-red-400" role="alert">
      <span className="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">
        error_outline
      </span>
      <span>{error}</span>
    </p>
  );
};

export const FormField = ({
  id,
  label,
  required = false,
  hint = '',
  error = '',
  children,
  className = '',
}) => {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
        >
          {label}
          {required && <span className="ml-1 text-primary">*</span>}
        </label>
      )}
      {children}
      {hint && !error && (
        <p id={hintId} className="text-[11px] text-slate-400">
          {hint}
        </p>
      )}
      <FormFieldError id={errorId} error={error} />
    </div>
  );
};
