import React, { useId, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  FileDown,
  Plus,
  Receipt,
  Send,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  DashboardSummary,
  PaymentChannelInfo,
  PaymentRecord,
  Transaction,
  TransactionStatus,
} from '../../types/debt';
import {
  calculateTransactionMetrics,
  formatCurrency,
  formatDateId,
  generateId,
  generatePaymentNumber,
  todayIso,
  validatePaymentAmount,
} from '../../utils/finance';
import { channelToPaymentMethod } from '../../data/providers';
import { cn } from '../../lib/utils';
import { CurrencyInput } from './CurrencyInput';
import { StatusText } from './StatusText';
import { PaymentChannelSelect } from './PaymentChannelSelect';

const CARD_CLASS = 'rounded-2xl liquid-glass text-card-foreground';
const FOCUS_RING =
  'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
const FOCUS_RING_INVERSE =
  'outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-primary';
const BTN_PRIMARY = `inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 ${FOCUS_RING}`;
const BTN_OUTLINE = `inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted ${FOCUS_RING}`;
const SELECT_INPUT = `min-h-10 appearance-none rounded-xl border border-input bg-background pl-3 pr-8 text-sm font-medium text-foreground transition-colors hover:bg-muted ${FOCUS_RING}`;

const DEFAULT_QUICK_CHANNEL: PaymentChannelInfo = {
  providerId: 'bca',
  providerName: 'BCA',
  category: 'bank_nasional',
};

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function buildSmoothPath(points: [number, number][]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M${points[0][0]},${points[0][1]}`;
  if (points.length === 2) {
    return `M${points[0][0]},${points[0][1]} L${points[1][0]},${points[1][1]}`;
  }
  let path = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    path += ` C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`;
  }
  return path;
}

interface KpiSparkCardProps {
  label: string;
  value: string;
  meta: string;
  series: number[];
  tone: 'primary' | 'danger' | 'success';
  animateCharts?: boolean;
}

function KpiSparkCard({
  label,
  value,
  meta,
  series,
  tone,
  animateCharts = true,
}: KpiSparkCardProps) {
  const gradId = useId();
  const points = useMemo(() => {
    const raw = series.length > 1 ? series : [0, 0, 0, 0];
    const min = Math.min(...raw);
    const max = Math.max(...raw);
    const span = max - min || 1;
    const allZero = max === 0 && min === 0;
    return raw.map((val, idx): [number, number] => [
      6 + (idx / (raw.length - 1)) * 96,
      allZero ? 36 : 40 - ((val - min) / span) * 32,
    ]);
  }, [series]);

  const strokePath = useMemo(() => buildSmoothPath(points), [points]);
  const areaPath = useMemo(() => {
    if (!points.length) return '';
    return `${strokePath} L${points[points.length - 1][0]},46 L${points[0][0]},46 Z`;
  }, [points, strokePath]);

  const last = points[points.length - 1] ?? [100, 36];
  const colorClass =
    tone === 'success'
      ? 'text-[#16A34A] dark:text-[#30D158]'
      : tone === 'danger'
        ? 'text-foreground/85'
        : 'text-primary';

  return (
    <article className={cn(CARD_CLASS, 'flex flex-col justify-between gap-3 p-4 sm:p-5')}>
      <div className="flex items-center justify-between gap-2">
        <span className="whitespace-nowrap text-xs font-medium text-muted-foreground">
          {label}
        </span>
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>

      <p className="text-2xl font-bold tabular-nums tracking-tight text-foreground truncate">
        {value}
      </p>

      <div className="flex items-end justify-between gap-2">
        <span className="text-xs text-muted-foreground leading-snug">{meta}</span>

        <svg
          viewBox="0 0 108 48"
          className={cn('h-10 w-16 shrink-0 overflow-visible', colorClass)}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity={0.22} />
              <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${gradId})`} />
          <motion.path
            d={strokePath}
            fill="none"
            stroke="currentColor"
            strokeWidth={2.4}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray="1"
            initial={animateCharts ? { strokeDashoffset: 1 } : false}
            animate={{ strokeDashoffset: 0 }}
            transition={{ duration: animateCharts ? 0.5 : 0, ease: 'easeOut' }}
          />
          <circle cx={last[0]} cy={last[1]} r={5.5} fill="currentColor" fillOpacity={0.2} />
          <circle cx={last[0]} cy={last[1]} r={2.8} fill="currentColor" />
        </svg>
      </div>
    </article>
  );
}

export interface DebtNoteFinanceDashboardProps {
  summary: DashboardSummary;
  transactions: Transaction[];
  hasUnexported: boolean;
  animateCharts?: boolean;
  onAddTransaction: () => void;
  onRecordPaymentPage: () => void;
  onQuickAddPayment: (transactionId: string, payment: PaymentRecord) => void;
  onExportReport: () => void;
  onOpenTransaction: (id: string) => void;
  onViewAllTransactions: () => void;
}

/**
 * Adapted FinanceDashboardWorkspace Bento grid powered strictly by DebtNote's
 * live sessionStorage transactions (zero mock/fake seed data).
 */
export function DebtNoteFinanceDashboard({
  summary,
  transactions,
  hasUnexported,
  animateCharts = true,
  onAddTransaction,
  onRecordPaymentPage,
  onQuickAddPayment,
  onExportReport,
  onOpenTransaction,
  onViewAllTransactions,
}: DebtNoteFinanceDashboardProps) {
  const hasData = transactions.length > 0;

  // Quick-filter states
  const [flowMode, setFlowMode] = useState<'payments' | 'obligations'>('payments');
  const [activeBarId, setActiveBarId] = useState<string>('');
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'All' | TransactionStatus>('All');
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null);

  // Quick Payment Form (inside the signature Blue primary card!)
  const unpaidList = useMemo(
    () => transactions.filter((t) => calculateTransactionMetrics(t).remaining > 0),
    [transactions]
  );
  const [quickTrxId, setQuickTrxId] = useState<string>(unpaidList[0]?.id || '');
  const [quickAmount, setQuickAmount] = useState<number>(0);
  const [quickChannel, setQuickChannel] = useState<PaymentChannelInfo>(DEFAULT_QUICK_CHANNEL);
  const [quickFeedback, setQuickFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const selectedQuickTrx = useMemo(
    () => unpaidList.find((t) => t.id === quickTrxId) || unpaidList[0] || null,
    [unpaidList, quickTrxId]
  );
  const selectedQuickMetrics = selectedQuickTrx
    ? calculateTransactionMetrics(selectedQuickTrx)
    : null;

  const curveGradId = useId();

  // Build real sparklines from transaction dates
  const sparklines = useMemo(() => {
    if (transactions.length === 0) {
      return {
        receivable: [0, 0, 0, 0, 0],
        debt: [0, 0, 0, 0, 0],
        payments: [0, 0, 0, 0, 0],
      };
    }
    const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
    let recAcc = 0;
    let debtAcc = 0;
    let payAcc = 0;
    const recArr: number[] = [0];
    const debtArr: number[] = [0];
    const payArr: number[] = [0];
    for (const trx of sorted) {
      const m = calculateTransactionMetrics(trx);
      if (trx.type === 'PIUTANG') recAcc += m.totalObligation;
      else debtAcc += m.totalObligation;
      payAcc += m.totalPaid;
      recArr.push(recAcc);
      debtArr.push(debtAcc);
      payArr.push(payAcc);
    }
    return { receivable: recArr, debt: debtArr, payments: payArr };
  }, [transactions]);

  // Build real bar chart data grouped by month from session transactions/payments
  const monthlyBars = useMemo(() => {
    const map = new Map<string, number>();
    if (flowMode === 'payments') {
      for (const trx of transactions) {
        for (const pay of trx.payments) {
          const monthIdx = parseInt(pay.date.split('-')[1] || '1', 10) - 1;
          const key = MONTHS_SHORT[monthIdx] ?? 'Lain';
          map.set(key, (map.get(key) || 0) + pay.amount);
        }
      }
    } else {
      for (const trx of transactions) {
        const m = calculateTransactionMetrics(trx);
        const monthIdx = parseInt(trx.date.split('-')[1] || '1', 10) - 1;
        const key = MONTHS_SHORT[monthIdx] ?? 'Lain';
        map.set(key, (map.get(key) || 0) + m.totalObligation);
      }
    }

    if (map.size === 0) {
      const currentMonthIdx = new Date().getMonth();
      return Array.from({ length: 6 }, (_, i) => {
        const idx = (currentMonthIdx - 5 + i + 12) % 12;
        return {
          id: `empty-${i}`,
          label: MONTHS_SHORT[idx],
          amount: 0,
          percent: 0,
        };
      });
    }

    const entries = Array.from(map.entries()).map(([label, amount]) => ({
      id: label,
      label,
      amount,
    }));
    const maxVal = Math.max(1, ...entries.map((e) => e.amount));
    return entries.map((e) => ({
      ...e,
      percent: Math.round((e.amount / maxVal) * 100),
    }));
  }, [transactions, flowMode]);

  const activeBar =
    monthlyBars.find((b) => b.id === activeBarId) ||
    monthlyBars.reduce((best, item) => (item.amount > best.amount ? item : best), monthlyBars[0]);

  // Build real status composition donut chart
  const statusSlices = useMemo(() => {
    const totals: Record<TransactionStatus, { amount: number; count: number }> = {
      Lunas: { amount: 0, count: 0 },
      'Dibayar Sebagian': { amount: 0, count: 0 },
      'Belum Dibayar': { amount: 0, count: 0 },
      'Jatuh Tempo': { amount: 0, count: 0 },
    };
    for (const trx of transactions) {
      const m = calculateTransactionMetrics(trx);
      totals[m.status].amount += m.totalObligation;
      totals[m.status].count += 1;
    }
    const grand = Object.values(totals).reduce((s, item) => s + item.amount, 0);
    const config: Array<{
      id: TransactionStatus;
      label: string;
      colorClass: string;
      swatchClass: string;
    }> = [
      {
        id: 'Lunas',
        label: 'Lunas',
        colorClass: 'text-[#16A34A] dark:text-[#30D158]',
        swatchClass: 'bg-[#16A34A] dark:bg-[#30D158]',
      },
      {
        id: 'Dibayar Sebagian',
        label: 'Dibayar Sebagian',
        colorClass: 'text-[#EA580C] dark:text-[#FF9F0A]',
        swatchClass: 'bg-[#EA580C] dark:bg-[#FF9F0A]',
      },
      {
        id: 'Belum Dibayar',
        label: 'Belum Dibayar',
        colorClass: 'text-primary',
        swatchClass: 'bg-primary',
      },
      {
        id: 'Jatuh Tempo',
        label: 'Jatuh Tempo',
        colorClass: 'text-[#DC2626] dark:text-[#FF453A]',
        swatchClass: 'bg-[#DC2626] dark:bg-[#FF453A]',
      },
    ];
    return config.map((c) => {
      const entry = totals[c.id];
      const percent = grand > 0 ? Math.round((entry.amount / grand) * 100) : 0;
      return {
        ...c,
        amount: entry.amount,
        count: entry.count,
        percent,
      };
    });
  }, [transactions]);

  const donutSegments = useMemo(() => {
    const radius = 62;
    const circumference = 2 * Math.PI * radius;
    let runningOffset = 0;
    return statusSlices
      .filter((s) => s.amount > 0)
      .map((slice) => {
        const rawLen = (slice.percent / 100) * circumference;
        const arcLength = Math.max(4, rawLen - 3);
        const dashOffset = -runningOffset;
        runningOffset += rawLen;
        return { ...slice, radius, circumference, arcLength, dashOffset };
      });
  }, [statusSlices]);

  const selectedSlice = statusSlices.find((s) => s.id === selectedSliceId) || null;

  // Filtered recent transactions for the history card
  const recentFiltered = useMemo(() => {
    return transactions
      .map((trx) => ({ trx, metrics: calculateTransactionMetrics(trx) }))
      .filter(({ metrics }) => historyFilter === 'All' || metrics.status === historyFilter)
      .sort((a, b) => b.trx.createdAt.localeCompare(a.trx.createdAt))
      .slice(0, 5);
  }, [transactions, historyFilter]);

  // Smooth curve for right-column progress card
  const progressCurve = useMemo(() => {
    const raw = sparklines.payments.length > 1 ? sparklines.payments : [0, 0, 0, 0];
    const max = Math.max(...raw);
    const pts: [number, number][] = raw.map((val, idx) => [
      12 + (idx / Math.max(1, raw.length - 1)) * 296,
      max === 0 ? 78 : 80 - (val / max) * 60,
    ]);
    const stroke = buildSmoothPath(pts);
    const area = pts.length ? `${stroke} L${pts[pts.length - 1][0]},94 L${pts[0][0]},94 Z` : '';
    return { pts, stroke, area, last: pts[pts.length - 1] ?? [308, 78] };
  }, [sparklines.payments]);

  const handleQuickPaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuickTrx || !selectedQuickMetrics) {
      setQuickFeedback({ kind: 'error', text: 'Belum ada transaksi yang perlu dibayar.' });
      return;
    }
    const validation = validatePaymentAmount(quickAmount, selectedQuickMetrics.remaining);
    if (!validation.valid) {
      setQuickFeedback({ kind: 'error', text: validation.error || 'Nominal tidak valid.' });
      return;
    }
    const pay: PaymentRecord = {
      id: generateId('pay'),
      paymentNumber: generatePaymentNumber(selectedQuickTrx.payments),
      transactionId: selectedQuickTrx.id,
      date: todayIso(),
      amount: quickAmount,
      method: channelToPaymentMethod(quickChannel),
      paymentChannel: quickChannel,
      payerName:
        selectedQuickTrx.type === 'PIUTANG'
          ? selectedQuickTrx.borrower.name
          : selectedQuickTrx.lender.name,
      notes: 'Dicatat lewat Pembayaran Cepat Ringkasan',
      createdAt: new Date().toISOString(),
    };
    onQuickAddPayment(selectedQuickTrx.id, pay);
    setQuickAmount(0);
    setQuickFeedback({
      kind: 'success',
      text: `${pay.paymentNumber} sebesar ${formatCurrency(pay.amount, selectedQuickTrx.currency)} tersimpan.`,
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Unexported session warning banner */}
      {hasData && hasUnexported && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          <span>
            Terdapat perubahan transaksi yang{' '}
            <strong className="font-semibold text-foreground">belum diekspor</strong> ke PDF.
          </span>
          <button
            type="button"
            onClick={onExportReport}
            className="font-semibold text-primary hover:underline whitespace-nowrap"
          >
            Ekspor PDF sekarang
          </button>
        </div>
      )}

      {/* Main 12-column Bento Workspace Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left 8 Columns */}
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-8">
          {/* Top 3 Sparkline KPI Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <KpiSparkCard
              label="Total Piutang"
              value={formatCurrency(summary.totalReceivable)}
              meta={`Sisa: ${formatCurrency(summary.remainingReceivable)}`}
              series={sparklines.receivable}
              tone="primary"
              animateCharts={animateCharts}
            />
            <KpiSparkCard
              label="Total Utang"
              value={formatCurrency(summary.totalDebt)}
              meta={`Sisa: ${formatCurrency(summary.remainingDebt)}`}
              series={sparklines.debt}
              tone="danger"
              animateCharts={animateCharts}
            />
            <KpiSparkCard
              label="Total Pembayaran"
              value={formatCurrency(summary.totalPayments)}
              meta={`Pelunasan ${summary.overallProgressPercent}%`}
              series={sparklines.payments}
              tone="success"
              animateCharts={animateCharts}
            />
          </div>

          {/* Compact Secondary Metrics Strip (Remaining 5 required summary cards) */}
          <div className={cn(CARD_CLASS, 'grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 lg:grid-cols-5')}>
            <div>
              <p className="text-xs text-muted-foreground">Sisa Utang</p>
              <p className="mt-1 text-base font-bold tabular-nums text-[#EA580C] dark:text-[#FF9F0A]">
                {formatCurrency(summary.remainingDebt)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Sisa Piutang</p>
              <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                {formatCurrency(summary.remainingReceivable)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Transaksi Aktif</p>
              <p className="mt-1 text-base font-bold tabular-nums text-foreground">
                {summary.activeCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Transaksi Lunas</p>
              <p className="mt-1 text-base font-bold tabular-nums text-[#16A34A] dark:text-[#30D158]">
                {summary.paidCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Jatuh Tempo</p>
              <p
                className={cn(
                  'mt-1 text-base font-bold tabular-nums',
                  summary.overdueCount > 0 ? 'text-[#DC2626] dark:text-[#FF453A]' : 'text-foreground'
                )}
              >
                {summary.overdueCount}
              </p>
            </div>
          </div>

          {/* Utang vs Piutang Visual Comparison Bar Card */}
          <section
            aria-label="Perbandingan utang dan piutang"
            className={cn(CARD_CLASS, 'p-4 sm:p-5 space-y-3.5')}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold tracking-tight text-foreground">
                  Perbandingan Utang &amp; Piutang
                </h3>
                <p className="text-xs text-muted-foreground">
                  Proporsi kewajiban terbayar vs sisa saat ini
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                  Dibayar
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-primary" />
                  Sisa Piutang
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#D97706]" />
                  Sisa Utang
                </span>
              </div>
            </div>

            {(() => {
              const maxBar = Math.max(1, summary.totalReceivable, summary.totalDebt);
              const recPaid = Math.max(0, summary.totalReceivable - summary.remainingReceivable);
              const debtPaid = Math.max(0, summary.totalDebt - summary.remainingDebt);
              const recTotalPct = summary.totalReceivable > 0 ? (summary.totalReceivable / maxBar) * 100 : 0;
              const recPaidPct = summary.totalReceivable > 0 ? (recPaid / maxBar) * 100 : 0;
              const debtTotalPct = summary.totalDebt > 0 ? (summary.totalDebt / maxBar) * 100 : 0;
              const debtPaidPct = summary.totalDebt > 0 ? (debtPaid / maxBar) * 100 : 0;

              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground">Piutang</span>
                      <span className="font-bold tabular-nums text-foreground">
                        {formatCurrency(summary.totalReceivable)}
                      </span>
                    </div>
                    <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-primary transition-all duration-500"
                        style={{ width: `${recTotalPct}%` }}
                      />
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-[#16A34A] transition-all duration-500"
                        style={{ width: `${recPaidPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      Terbayar {formatCurrency(recPaid)} · Sisa {formatCurrency(summary.remainingReceivable)}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground">Utang</span>
                      <span className="font-bold tabular-nums text-foreground">
                        {formatCurrency(summary.totalDebt)}
                      </span>
                    </div>
                    <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-[#D97706] transition-all duration-500"
                        style={{ width: `${debtTotalPct}%` }}
                      />
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-[#16A34A] transition-all duration-500"
                        style={{ width: `${debtPaidPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      Terbayar {formatCurrency(debtPaid)} · Sisa {formatCurrency(summary.remainingDebt)}
                    </p>
                  </div>
                </div>
              );
            })()}
          </section>

          {/* Middle 2-Column Charts Split */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Bar Chart: Arus Pembayaran / Kewajiban */}
            <section
              aria-label="Grafik arus pembayaran"
              className={cn(CARD_CLASS, 'flex flex-col gap-4 p-4 sm:p-5 lg:col-span-7')}
            >
              <div className="flex flex-wrap items-start justify-between gap-2 sm:flex-nowrap">
                <div className="min-w-0">
                  <h3 className="text-base font-bold tracking-tight text-foreground">
                    Arus {flowMode === 'payments' ? 'Pembayaran' : 'Kewajiban'}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Rekap nominal per bulan
                  </p>
                </div>
                <div className="relative inline-flex shrink-0 items-center">
                  <select
                    aria-label="Pilih seri grafik"
                    value={flowMode}
                    onChange={(e) => {
                      setFlowMode(e.target.value as 'payments' | 'obligations');
                      setActiveBarId('');
                    }}
                    className={cn(SELECT_INPUT, 'text-xs')}
                  >
                    <option value="payments">Pembayaran</option>
                    <option value="obligations">Kewajiban</option>
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-2.5 h-4 w-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="relative flex h-56 items-end gap-2 pt-8">
                {/* Dashed baseline grid */}
                <div className="pointer-events-none absolute inset-x-0 bottom-8 top-8 flex flex-col justify-between">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="w-full border-t border-dashed border-border" />
                  ))}
                </div>

                {monthlyBars.map((bar) => {
                  const isActive = activeBar?.id === bar.id;
                  const heightPct = bar.amount > 0 ? Math.max(12, bar.percent) : 6;
                  return (
                    <div
                      key={bar.id}
                      className="relative z-10 flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                    >
                      <div className="relative flex h-44 w-full items-end justify-center pt-7">
                        {isActive && bar.amount > 0 && (
                          <span className="absolute top-0 whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold tabular-nums text-primary-foreground shadow-sm">
                            {formatCurrency(bar.amount)}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveBarId(bar.id)}
                          onMouseEnter={() => setActiveBarId(bar.id)}
                          aria-label={`${bar.label}: ${formatCurrency(bar.amount)}`}
                          className={cn(
                            'group flex h-full w-full items-end justify-center rounded-xl px-1 pt-2',
                            FOCUS_RING
                          )}
                        >
                          <motion.span
                            initial={animateCharts ? { height: 0 } : false}
                            animate={{ height: `${heightPct}%` }}
                            transition={{ duration: animateCharts ? 0.35 : 0, ease: 'easeOut' }}
                            className={cn(
                              'block w-full max-w-9 rounded-t-xl transition-colors',
                              bar.amount === 0
                                ? 'bg-muted/70'
                                : isActive
                                  ? 'bg-primary'
                                  : 'bg-muted group-hover:bg-primary/30'
                            )}
                          />
                        </button>
                      </div>
                      <span
                        className={cn(
                          'mt-2 text-xs',
                          isActive ? 'font-semibold text-foreground' : 'text-muted-foreground'
                        )}
                      >
                        {bar.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Donut Chart: Komposisi Status */}
            <section
              aria-label="Komposisi status transaksi"
              className={cn(CARD_CLASS, 'flex flex-col justify-between gap-4 p-4 sm:p-5 lg:col-span-5')}
            >
              <div>
                <h3 className="text-base font-bold tracking-tight text-foreground">
                  Komposisi Status
                </h3>
                <p className="text-xs text-muted-foreground">
                  Proporsi nominal berdasarkan status saat ini
                </p>
              </div>

              <div className="relative mx-auto flex h-40 w-40 items-center justify-center">
                <svg viewBox="0 0 180 180" className="h-40 w-40 -rotate-90" aria-hidden="true">
                  <circle
                    cx="90"
                    cy="90"
                    r="62"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={16}
                    className="text-muted/60"
                  />
                  {donutSegments.map((seg) => {
                    const active = selectedSliceId === seg.id;
                    return (
                      <circle
                        key={seg.id}
                        cx="90"
                        cy="90"
                        r={seg.radius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={active ? 22 : 16}
                        strokeDasharray={`${seg.arcLength} ${seg.circumference}`}
                        strokeDashoffset={seg.dashOffset}
                        onClick={() =>
                          setSelectedSliceId((p) => (p === seg.id ? null : seg.id))
                        }
                        className={cn(
                          'cursor-pointer transition-opacity',
                          seg.colorClass,
                          selectedSliceId && !active && 'opacity-35'
                        )}
                      />
                    );
                  })}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                  <span className="text-[11px] font-medium text-muted-foreground truncate max-w-full">
                    {selectedSlice ? selectedSlice.label : 'Total'}
                  </span>
                  <span className="text-sm font-bold tabular-nums text-foreground">
                    {formatCurrency(
                      selectedSlice ? selectedSlice.amount : summary.totalObligationAll
                    )}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1">
                {statusSlices.map((slice) => {
                  const active = selectedSliceId === slice.id;
                  return (
                    <button
                      key={slice.id}
                      type="button"
                      onClick={() =>
                        setSelectedSliceId((p) => (p === slice.id ? null : slice.id))
                      }
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs transition-colors',
                        active ? 'bg-muted font-semibold text-foreground' : 'hover:bg-muted/60',
                        FOCUS_RING
                      )}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', slice.swatchClass)} />
                        <span className="truncate text-foreground">{slice.label}</span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-muted-foreground">
                        {slice.count} · {slice.percent}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Transaction History Card */}
          <section
            aria-label="Transaksi terbaru"
            className={cn(CARD_CLASS, 'flex flex-col gap-4 p-4 sm:p-5')}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold tracking-tight text-foreground">
                Riwayat Transaksi Terbaru
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative inline-flex items-center">
                  <select
                    aria-label="Filter riwayat transaksi"
                    value={historyFilter}
                    onChange={(e) =>
                      setHistoryFilter(e.target.value as 'All' | TransactionStatus)
                    }
                    className={cn(SELECT_INPUT, 'text-xs')}
                  >
                    <option value="All">Semua Status</option>
                    <option value="Belum Dibayar">Belum Dibayar</option>
                    <option value="Dibayar Sebagian">Dibayar Sebagian</option>
                    <option value="Jatuh Tempo">Jatuh Tempo</option>
                    <option value="Lunas">Lunas</option>
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-2.5 h-4 w-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                </div>
                <button
                  type="button"
                  onClick={onViewAllTransactions}
                  className={cn(BTN_OUTLINE, 'px-3 text-xs')}
                >
                  <span>Lihat semua</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {!hasData ? (
              <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-8 text-center">
                <Receipt className="mx-auto h-7 w-7 text-muted-foreground" />
                <p className="mt-3 text-sm font-semibold text-foreground">
                  Belum ada catatan transaksi
                </p>
                <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto">
                  Mulai catat utang atau piutang pertama Anda untuk melihat ringkasan dan mengekspor dokumen PDF.
                </p>
                <button
                  type="button"
                  onClick={onAddTransaction}
                  className={cn(BTN_PRIMARY, 'mt-4')}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Catat Transaksi Pertama</span>
                </button>
              </div>
            ) : recentFiltered.length === 0 ? (
              <p className="rounded-xl bg-muted/30 p-6 text-center text-xs text-muted-foreground">
                Tidak ada transaksi yang cocok dengan filter status.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {recentFiltered.map(({ trx, metrics }) => {
                  const isDebt = trx.type === 'UTANG';
                  const counterparty = isDebt ? trx.lender.name : trx.borrower.name;
                  const expanded = expandedTxId === trx.id;
                  return (
                    <div
                      key={trx.id}
                      className="overflow-hidden rounded-xl border border-border bg-background/60"
                    >
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setExpandedTxId((p) => (p === trx.id ? null : trx.id))}
                        className={cn(
                          'flex w-full flex-wrap items-center justify-between gap-3 p-3 text-left transition-colors hover:bg-muted/60',
                          FOCUS_RING
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={cn(
                              'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                              isDebt
                                ? 'bg-[#EA580C]/10 text-[#EA580C] dark:text-[#FF9F0A]'
                                : 'bg-primary/10 text-primary'
                            )}
                          >
                            {isDebt ? (
                              <ArrowUpRight className="h-4 w-4" />
                            ) : (
                              <ArrowDownLeft className="h-4 w-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {trx.title}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {trx.transactionNumber} · {trx.type} · {counterparty}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <span className="text-sm font-bold tabular-nums text-foreground">
                            {formatCurrency(metrics.totalObligation, trx.currency)}
                          </span>
                          <StatusText metrics={metrics} />
                        </div>
                      </button>

                      <AnimatePresence initial={false}>
                        {expanded && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.15 }}
                            className="border-t border-border bg-muted/30 px-3.5 py-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                              <span className="tabular-nums">
                                Sisa: <strong className="text-foreground">{formatCurrency(metrics.remaining, trx.currency)}</strong> · Tgl pinjam {formatDateId(trx.date, true)}
                                {metrics.hasDueDate ? ` · Jatuh tempo ${formatDateId(trx.dueDate, true)}` : ''}
                              </span>
                              <button
                                type="button"
                                onClick={() => onOpenTransaction(trx.id)}
                                className={cn(BTN_PRIMARY, 'min-h-9 px-3 text-xs')}
                              >
                                Buka Detail
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right 4 Columns */}
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-4">
          {/* Signature Blue Quick Payment Card */}
          <section
            aria-label="Pembayaran cepat"
            className="flex flex-col gap-4 rounded-2xl bg-primary p-5 text-primary-foreground shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold tracking-tight">Pembayaran Cepat</h3>
                <p className="text-xs text-primary-foreground/80">
                  Catat cicilan atau pelunasan langsung dari ringkasan
                </p>
              </div>
              <Wallet className="h-5 w-5 shrink-0 text-primary-foreground/80" aria-hidden="true" />
            </div>

            {unpaidList.length === 0 ? (
              <div className="space-y-3 rounded-xl bg-primary-foreground/10 p-4 text-xs leading-relaxed text-primary-foreground/90">
                <p>
                  {hasData
                    ? 'Seluruh transaksi sudah mencapai status Lunas.'
                    : 'Belum ada tagihan aktif. Catat transaksi baru untuk mulai memantau utang atau piutang.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onAddTransaction}
                    className={cn(
                      'inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary-foreground px-3 text-xs font-bold text-primary transition-colors hover:bg-primary-foreground/90',
                      FOCUS_RING_INVERSE
                    )}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Transaksi
                  </button>
                  {hasData && (
                    <button
                      type="button"
                      onClick={onExportReport}
                      className={cn(
                        'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-primary-foreground/30 px-3 text-xs font-semibold text-primary-foreground hover:bg-primary-foreground/10',
                        FOCUS_RING_INVERSE
                      )}
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Ekspor
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleQuickPaySubmit} className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="quick-pay-trx" className="text-xs font-medium text-primary-foreground/85">
                    Pilih transaksi
                  </label>
                  <select
                    id="quick-pay-trx"
                    value={selectedQuickTrx?.id || ''}
                    onChange={(e) => {
                      setQuickTrxId(e.target.value);
                      setQuickAmount(0);
                      setQuickFeedback(null);
                    }}
                    className={cn(
                      'min-h-10 w-full rounded-xl border border-primary-foreground/25 bg-primary-foreground/10 px-3 text-xs font-medium text-primary-foreground',
                      FOCUS_RING_INVERSE
                    )}
                  >
                    {unpaidList.map((t) => {
                      const m = calculateTransactionMetrics(t);
                      return (
                        <option key={t.id} value={t.id} className="bg-white text-[#09090B]">
                          {t.transactionNumber} — {t.title} ({formatCurrency(m.remaining, t.currency)})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {selectedQuickMetrics && selectedQuickTrx && (
                  <div className="flex items-center justify-between text-xs text-primary-foreground/85 tabular-nums">
                    <span>Sisa: {formatCurrency(selectedQuickMetrics.remaining, selectedQuickTrx.currency)}</span>
                    <button
                      type="button"
                      onClick={() => setQuickAmount(selectedQuickMetrics.remaining)}
                      className="font-semibold underline hover:text-primary-foreground"
                    >
                      Lunasi penuh
                    </button>
                  </div>
                )}

                <div className="flex flex-col gap-1">
                  <label htmlFor="quick-pay-amt" className="text-xs font-medium text-primary-foreground/85">
                    Nominal pembayaran
                  </label>
                  <CurrencyInput
                    id="quick-pay-amt"
                    variant="inverse"
                    currency={selectedQuickTrx?.currency || 'IDR'}
                    value={quickAmount}
                    onChange={(v) => {
                      setQuickAmount(v);
                      setQuickFeedback(null);
                    }}
                  />
                </div>

                <PaymentChannelSelect
                  label="Bank / E-Wallet"
                  variant="inverse"
                  showDetailFields={false}
                  value={quickChannel}
                  onChange={setQuickChannel}
                />

                {quickFeedback && (
                  <p
                    role="status"
                    className={cn(
                      'rounded-xl px-3 py-2 text-xs font-medium',
                      quickFeedback.kind === 'error'
                        ? 'bg-destructive text-destructive-foreground'
                        : 'bg-primary-foreground/15 text-primary-foreground'
                    )}
                  >
                    {quickFeedback.text}
                  </p>
                )}

                <button
                  type="submit"
                  className={cn(
                    'mt-1 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary-foreground px-4 text-xs font-bold tracking-wide text-primary transition-colors hover:bg-primary-foreground/90',
                    FOCUS_RING_INVERSE
                  )}
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>SIMPAN PEMBAYARAN</span>
                </button>

                <button
                  type="button"
                  onClick={onRecordPaymentPage}
                  className="text-center text-[11px] font-medium text-primary-foreground/80 hover:text-primary-foreground underline"
                >
                  Buka form lengkap dengan lampiran bukti
                </button>
              </form>
            )}
          </section>

          {/* Progress Curve + Circular Completion Ring Card */}
          <section
            aria-label="Progres pelunasan"
            className={cn(CARD_CLASS, 'flex flex-col gap-4 p-5')}
          >
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total dibayar sesi ini</p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight text-foreground">
                {formatCurrency(summary.totalPayments)}
              </p>
            </div>

            <svg
              viewBox="0 0 320 96"
              className="h-24 w-full overflow-visible text-primary"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={curveGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="currentColor" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
                </linearGradient>
              </defs>
              <path d={progressCurve.area} fill={`url(#${curveGradId})`} />
              <motion.path
                d={progressCurve.stroke}
                fill="none"
                stroke="currentColor"
                strokeWidth={2.5}
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray="1"
                initial={animateCharts ? { strokeDashoffset: 1 } : false}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: animateCharts ? 0.5 : 0, ease: 'easeOut' }}
              />
              <circle cx={progressCurve.last[0]} cy={progressCurve.last[1]} r={7} fill="currentColor" fillOpacity={0.2} />
              <circle cx={progressCurve.last[0]} cy={progressCurve.last[1]} r={3.5} fill="currentColor" />
            </svg>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 p-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">Progres Pelunasan</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {summary.paidCount} lunas · {summary.activeCount} aktif
                </p>
              </div>
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
                <svg viewBox="0 0 64 64" className="h-14 w-14 -rotate-90" aria-hidden="true">
                  <circle
                    cx="32"
                    cy="32"
                    r="25"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={6}
                    className="text-muted-foreground/25"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r="25"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={6}
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 25}
                    strokeDashoffset={
                      2 * Math.PI * 25 * (1 - Math.min(100, summary.overallProgressPercent) / 100)
                    }
                    className="text-primary transition-all duration-500"
                  />
                </svg>
                <span className="absolute text-xs font-bold tabular-nums text-foreground">
                  {Math.round(summary.overallProgressPercent)}%
                </span>
              </div>
            </div>

            {/* Upcoming Due Bills inside right rail */}
            <div className="pt-2 border-t border-border space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-foreground">
                  Mendekati Jatuh Tempo
                </p>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {summary.upcomingDue.length} tagihan
                </span>
              </div>

              {summary.upcomingDue.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2">
                  Tidak ada tagihan jatuh tempo dalam 14 hari ke depan.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {summary.upcomingDue.slice(0, 3).map(({ transaction, metrics }) => (
                    <button
                      key={transaction.id}
                      type="button"
                      onClick={() => onOpenTransaction(transaction.id)}
                      className="w-full flex items-center justify-between gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-left hover:bg-muted/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">
                          {transaction.title}
                        </p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {formatDateId(transaction.dueDate, true)}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'text-xs font-bold tabular-nums shrink-0',
                          metrics.isOverdue ? 'text-[#DC2626] dark:text-[#FF453A]' : 'text-foreground'
                        )}
                      >
                        {formatCurrency(metrics.remaining, transaction.currency)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default DebtNoteFinanceDashboard;
