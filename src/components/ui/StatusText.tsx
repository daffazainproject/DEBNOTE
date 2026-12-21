import { AlertCircle, CheckCircle2, Clock, CircleDashed, CalendarClock } from 'lucide-react';
import type { TransactionMetrics } from '../../types/debt';
import { useLanguage } from '../../i18n/LanguageContext';

interface StatusTextProps {
  metrics: TransactionMetrics;
  showOverdueDetail?: boolean;
  className?: string;
}

/**
 * Unboxed semantic status indicator pairing icon + text label (zero-pill discipline).
 * Separates payment state (Lunas / Dibayar Sebagian / Belum Dibayar) from due state.
 */
export function StatusText({ metrics, showOverdueDetail = true, className = '' }: StatusTextProps) {
  const { pick } = useLanguage();

  if (metrics.paymentStatus === 'Lunas') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A] dark:text-[#30D158] whitespace-nowrap ${className}`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{pick('Lunas', 'Paid')}</span>
      </span>
    );
  }

  const dueDetail = (() => {
    if (!showOverdueDetail) return null;
    if (metrics.dueStatus === 'Terlambat' && metrics.daysOverdue > 0) {
      return (
        <span className="text-[#E5484D] dark:text-[#FF453A] font-medium whitespace-nowrap">
          · {pick(`Terlambat ${metrics.daysOverdue} hr`, `${metrics.daysOverdue}d overdue`)}
        </span>
      );
    }
    if (metrics.dueStatus === 'Jatuh Tempo Hari Ini') {
      return (
        <span className="text-[#D97706] dark:text-[#FF9F0A] font-medium whitespace-nowrap">
          · {pick('Jatuh Tempo Hari Ini', 'Due Today')}
        </span>
      );
    }
    if (metrics.dueStatus === 'Tidak Memiliki Tenggat') {
      return null;
    }
    return null;
  })();

  if (metrics.paymentStatus === 'Dibayar Sebagian') {
    return (
      <span
        className={`inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold ${className}`}
      >
        <span className="inline-flex items-center gap-1.5 text-[#D97706] dark:text-[#FF9F0A] whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{pick('Dibayar Sebagian', 'Partial')}</span>
        </span>
        {dueDetail}
      </span>
    );
  }

  if (metrics.dueStatus === 'Terlambat') {
    return (
      <span
        className={`inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold text-[#E5484D] dark:text-[#FF453A] ${className}`}
      >
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>
            {pick('Jatuh Tempo', 'Overdue')}
            {showOverdueDetail && metrics.daysOverdue > 0
              ? ` · ${pick(`${metrics.daysOverdue} hr`, `${metrics.daysOverdue}d`)}`
              : ''}
          </span>
        </span>
      </span>
    );
  }

  if (metrics.dueStatus === 'Jatuh Tempo Hari Ini') {
    return (
      <span
        className={`inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold text-[#D97706] dark:text-[#FF9F0A] ${className}`}
      >
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <CalendarClock className="w-3.5 h-3.5 shrink-0" />
          <span>{pick('Jatuh Tempo Hari Ini', 'Due Today')}</span>
        </span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-medium text-muted-foreground ${className}`}
    >
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <CircleDashed className="w-3.5 h-3.5 shrink-0" />
        <span>{pick('Belum Dibayar', 'Unpaid')}</span>
      </span>
      {dueDetail}
    </span>
  );
}
