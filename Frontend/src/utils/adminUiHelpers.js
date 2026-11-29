import { cn } from '../lib/cn';

export function adminInputClasses(hasError = false, disabled = false) {
  return cn(
    'w-full rounded-xl border px-3.5 py-2.5 text-sm text-on-surface placeholder:text-slate-500 transition-colors admin-focus-ring',
    disabled
      ? 'bg-surface-lowest/70 border-white/5 text-slate-400 cursor-not-allowed'
      : 'bg-surface border-white/10 hover:border-white/20 focus:border-secondary focus:bg-surface-high',
    hasError && !disabled && 'border-red-500/80 bg-red-950/20 focus:border-red-400'
  );
}
