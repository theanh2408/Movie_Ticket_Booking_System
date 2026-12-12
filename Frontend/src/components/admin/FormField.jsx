import { AlertCircle } from 'lucide-react';
import { cn } from '../../lib/cn';

export const FormFieldError = ({ id, error }) => {
  if (!error) return null;
  return (
    <p id={id} className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600" role="alert">
      <AlertCircle size={14} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />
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
          className="block text-xs font-medium text-gray-700"
        >
          {label}
          {required && <span className="ml-1 text-red-500">*</span>}
        </label>
      )}
      {children}
      {hint && !error && (
        <p id={hintId} className="text-[11px] text-gray-500">
          {hint}
        </p>
      )}
      <FormFieldError id={errorId} error={error} />
    </div>
  );
};
