import { cn } from '../lib/cn';

export function adminInputClasses(hasError = false, disabled = false) {
  return cn(
    'w-full rounded-xl border px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 transition-colors duration-150 focus:outline-none',
    disabled
      ? 'bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed'
      : 'bg-white border-gray-200 hover:border-gray-300 focus:border-[#005198] focus:ring-2 focus:ring-[#005198]/15',
    hasError && !disabled && 'border-red-400 bg-red-50/40 focus:border-red-500 focus:ring-2 focus:ring-red-500/15'
  );
}
