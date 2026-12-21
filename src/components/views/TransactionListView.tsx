import { useMemo, useState } from 'react';
import {
  ChevronRight,
  Plus,
  Search,
  Wallet,
} from 'lucide-react';
import type { Transaction, TransactionStatus, TransactionType } from '../../types/debt';
import {
  calculateTransactionMetrics,
  formatCurrency,
} from '../../utils/finance';
import { formatChannelShort } from '../../data/providers';
import { formatDateLocale, useLanguage } from '../../i18n/LanguageContext';
import { StatusText } from '../ui/StatusText';
import { ProviderLogo } from '../ui/ProviderLogo';

interface TransactionListViewProps {
  transactions: Transaction[];
  onAddTransaction: () => void;
  onOpenTransaction: (id: string) => void;
  onQuickPay: (transactionId: string) => void;
}

type SortKey = 'newest' | 'due_asc' | 'total_desc' | 'remaining_desc';

export function TransactionListView({
  transactions,
  onAddTransaction,
  onOpenTransaction,
  onQuickPay,
}: TransactionListViewProps) {
  const { lang, pick } = useLanguage();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | TransactionType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TransactionStatus>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('newest');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = transactions
      .map((transaction) => ({
        transaction,
        metrics: calculateTransactionMetrics(transaction),
      }))
      .filter(({ transaction, metrics }) => {
        if (typeFilter !== 'ALL' && transaction.type !== typeFilter) return false;
        if (statusFilter !== 'ALL' && metrics.status !== statusFilter) return false;
        if (!q) return true;
        return (
          transaction.transactionNumber.toLowerCase().includes(q) ||
          transaction.title.toLowerCase().includes(q) ||
          transaction.lender.name.toLowerCase().includes(q) ||
          transaction.borrower.name.toLowerCase().includes(q)
        );
      });

    list.sort((a, b) => {
      switch (sortBy) {
        case 'due_asc': {
          const da = a.transaction.dueDate || '9999-12-31';
          const db = b.transaction.dueDate || '9999-12-31';
          return da.localeCompare(db);
        }
        case 'total_desc':
          return b.metrics.totalObligation - a.metrics.totalObligation;
        case 'remaining_desc':
          return b.metrics.remaining - a.metrics.remaining;
        case 'newest':
        default:
          return b.transaction.createdAt.localeCompare(a.transaction.createdAt);
      }
    });
    return list;
  }, [transactions, search, typeFilter, statusFilter, sortBy]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            {pick('Daftar Transaksi', 'Transactions')}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            {pick(
              `Menampilkan ${filtered.length} dari ${transactions.length} transaksi.`,
              `Showing ${filtered.length} of ${transactions.length} records.`
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onAddTransaction}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {pick('Catat Transaksi', 'New Record')}
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-3xl liquid-glass border border-border p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={pick('Cari nomor, judul, atau nama...', 'Search number, title, or name...')}
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-border bg-[#F5F5F7]/70 dark:bg-[#2C2C2E] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented type filter */}
            <div className="inline-flex items-center p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.08]">
              {(['ALL', 'UTANG', 'PIUTANG'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                    typeFilter === t
                      ? 'bg-white dark:bg-[#3A3A3C] text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  {t === 'ALL'
                    ? pick('Semua', 'All')
                    : t === 'UTANG'
                      ? pick('Utang', 'Debt')
                      : pick('Piutang', 'Receivable')}
                </button>
              ))}
            </div>

            <select
              aria-label={pick('Filter status', 'Filter status')}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TransactionStatus)}
              className="px-3 py-2 text-xs font-medium rounded-xl border border-border bg-background text-foreground"
            >
              <option value="ALL">{pick('Semua Status', 'All Status')}</option>
              <option value="Belum Dibayar">{pick('Belum Dibayar', 'Unpaid')}</option>
              <option value="Dibayar Sebagian">{pick('Dibayar Sebagian', 'Partial')}</option>
              <option value="Jatuh Tempo">{pick('Jatuh Tempo', 'Overdue')}</option>
              <option value="Lunas">{pick('Lunas', 'Paid')}</option>
            </select>

            <select
              aria-label={pick('Urutkan transaksi', 'Sort records')}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="px-3 py-2 text-xs font-medium rounded-xl border border-border bg-background text-foreground"
            >
              <option value="newest">{pick('Terbaru', 'Newest')}</option>
              <option value="due_asc">{pick('Jatuh Tempo Terdekat', 'Soonest Due')}</option>
              <option value="total_desc">{pick('Nominal Terbesar', 'Highest Total')}</option>
              <option value="remaining_desc">{pick('Sisa Terbesar', 'Highest Balance')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table / List */}
      <div className="rounded-3xl liquid-glass border border-border overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <p className="text-sm font-semibold text-foreground">
              {transactions.length === 0
                ? pick('Belum ada transaksi tercatat', 'No transactions recorded yet')
                : pick('Tidak ada transaksi yang cocok', 'No matching records found')}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {transactions.length === 0
                ? pick(
                    'Klik tombol Catat Transaksi untuk menambahkan pencatatan pertama.',
                    'Click New Record to add your first entry.'
                  )
                : pick(
                    'Coba ubah kata kunci pencarian atau filter status.',
                    'Try adjusting your search query or status filter.'
                  )}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-[#F5F5F7]/60 dark:bg-white/[0.03] text-xs font-semibold text-muted-foreground">
                    <th className="py-3 px-4">{pick('Transaksi', 'Transaction')}</th>
                    <th className="py-3 px-4">{pick('Pihak Terkait', 'Counterparty')}</th>
                    <th className="py-3 px-4">{pick('Tgl Pinjam', 'Start Date')}</th>
                    <th className="py-3 px-4">{pick('Jatuh Tempo', 'Due Date')}</th>
                    <th className="py-3 px-4 text-right">{pick('Total', 'Total')}</th>
                    <th className="py-3 px-4 text-right">{pick('Sisa', 'Balance')}</th>
                    <th className="py-3 px-4">{pick('Status', 'Status')}</th>
                    <th className="py-3 px-4 text-right">{pick('Aksi', 'Action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08] text-sm">
                  {filtered.map(({ transaction, metrics }) => {
                    const counterparty =
                      transaction.type === 'UTANG'
                        ? transaction.lender.name
                        : transaction.borrower.name;
                    return (
                      <tr
                        key={transaction.id}
                        className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => onOpenTransaction(transaction.id)}
                            className="text-left group"
                          >
                            <p className="font-semibold text-foreground group-hover:text-primary transition-colors">
                              {transaction.title}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground font-mono">
                              <span>
                                {transaction.transactionNumber} ·{' '}
                                {transaction.type === 'UTANG' ? pick('UTANG', 'DEBT') : pick('PIUTANG', 'RECEIVABLE')}
                              </span>
                              {transaction.paymentChannel?.providerId && (
                                <span className="inline-flex items-center gap-1 font-sans text-[11px] font-medium text-foreground/80">
                                  <ProviderLogo providerId={transaction.paymentChannel.providerId} size="xs" />
                                  <span>{formatChannelShort(transaction.paymentChannel)}</span>
                                </span>
                              )}
                              {transaction.useMaterai && (
                                <span className="font-sans text-[11px] text-muted-foreground">
                                  · {transaction.materaiType === 'emeterai' ? 'e-Meterai' : 'Materai 10K'}
                                </span>
                              )}
                            </div>
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-foreground">
                          {counterparty}
                        </td>
                        <td className="py-3.5 px-4 text-muted-foreground tabular-nums whitespace-nowrap">
                          {formatDateLocale(transaction.date, lang, true)}
                        </td>
                        <td className="py-3.5 px-4 text-muted-foreground tabular-nums whitespace-nowrap">
                          {metrics.hasDueDate ? formatDateLocale(transaction.dueDate, lang, true) : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right font-medium text-foreground tabular-nums whitespace-nowrap">
                          {formatCurrency(metrics.totalObligation, transaction.currency)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-semibold text-foreground tabular-nums whitespace-nowrap">
                          {formatCurrency(metrics.remaining, transaction.currency)}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusText metrics={metrics} />
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {metrics.remaining > 0 && (
                              <button
                                type="button"
                                onClick={() => onQuickPay(transaction.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/15 transition-colors"
                              >
                                <Wallet className="w-3.5 h-3.5" />
                                {pick('Bayar', 'Pay')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenTransaction(transaction.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-foreground hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
                            >
                              {pick('Detail', 'View')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile list rows */}
            <div className="md:hidden divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {filtered.map(({ transaction, metrics }) => {
                const counterparty =
                  transaction.type === 'UTANG'
                    ? transaction.lender.name
                    : transaction.borrower.name;
                return (
                  <button
                    key={transaction.id}
                    type="button"
                    onClick={() => onOpenTransaction(transaction.id)}
                    className="w-full p-4 flex items-center justify-between gap-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.04]"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {transaction.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {transaction.transactionNumber} ·{' '}
                        {transaction.type === 'UTANG' ? pick('UTANG', 'DEBT') : pick('PIUTANG', 'RECEIVABLE')} ·{' '}
                        {counterparty}
                        {transaction.useMaterai ? ' · Materai 10K' : ''}
                      </p>
                      <StatusText metrics={metrics} />
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <p className="text-sm font-bold text-foreground tabular-nums">
                        {formatCurrency(metrics.remaining, transaction.currency)}
                      </p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {metrics.hasDueDate
                          ? `${pick('Tempo', 'Due')} ${formatDateLocale(transaction.dueDate, lang, true)}`
                          : formatDateLocale(transaction.date, lang, true)}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
