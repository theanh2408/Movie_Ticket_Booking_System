import { cn } from '../../lib/cn';
import { resolveInvoiceVisualState } from '../../utils/invoiceStatus';

export const InvoiceStatusBadge = ({ invoice, className = '' }) => {
  const state = resolveInvoiceVisualState(invoice);
  const Icon = state.icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap',
        state.badgeClass,
        className
      )}
    >
      <Icon className="size-3.5 shrink-0" />
      <span>{state.label}</span>
    </span>
  );
};

export default InvoiceStatusBadge;
