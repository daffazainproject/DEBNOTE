import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Edit3,
  FileDown,
  FileSpreadsheet,
  FileText,
  Receipt,
  Share2,
  Stamp,
  Trash2,
  Wallet,
  ZoomIn,
} from 'lucide-react';
import type { Attachment, PaymentRecord, PdfDocType, Transaction } from '../../types/debt';
import {
  buildTransactionSummaryText,
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  calculateRemainingAfterPayment,
  calculateTransactionMetrics,
  formatCurrency,
  formatFileSize,
  sortPaymentsChronological,
} from '../../utils/finance';
import { formatChannelLabel } from '../../data/providers';
import {
  formatDateLocale,
  translateAttachmentCategory,
  translateDueStatus,
  useLanguage,
} from '../../i18n/LanguageContext';
import { StatusText } from '../ui/StatusText';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ImageLightbox } from '../ui/ImageLightbox';
import { ProviderLogo } from '../ui/ProviderLogo';

interface TransactionDetailViewProps {
  transaction: Transaction;
  onBack: () => void;
  onEdit: (trx: Transaction) => void;
  onRecordPayment: (trxId: string) => void;
  onSettleFull: (trxId: string) => void;
  onOpenDocument: (docType: PdfDocType, trxId: string, paymentId?: string) => void;
  onDeleteTransaction: (trxId: string) => void;
  onDeletePayment: (trxId: string, paymentId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function TransactionDetailView({
  transaction,
  onBack,
  onEdit,
  onRecordPayment,
  onSettleFull,
  onOpenDocument,
  onDeleteTransaction,
  onDeletePayment,
  onNotify,
}: TransactionDetailViewProps) {
  const { lang, pick } = useLanguage();
  const metrics = calculateTransactionMetrics(transaction);
  const [confirmDeleteTrx, setConfirmDeleteTrx] = useState(false);
  const [confirmSettle, setConfirmSettle] = useState(false);
  const [paymentToDelete, setPaymentToDelete] = useState<PaymentRecord | null>(null);
  const [zoomAttachment, setZoomAttachment] = useState<Attachment | null>(null);

  const sortedPayments = sortPaymentsChronological(transaction.payments);

  const handleCopySummary = async () => {
    const text = buildTransactionSummaryText(transaction, metrics);
    try {
      await navigator.clipboard.writeText(text);
      onNotify(
        'success',
        pick('Ringkasan transaksi berhasil disalin.', 'Transaction summary copied.')
      );
    } catch {
      onNotify('error', pick('Gagal menyalin teks.', 'Failed to copy text.'));
    }
  };

  const handleCopyBillingMessage = async () => {
    const msg = buildWhatsAppMessage(transaction, metrics);
    try {
      await navigator.clipboard.writeText(msg);
      onNotify('success', pick('Pesan tagihan berhasil disalin.', 'Billing message copied.'));
    } catch {
      onNotify('error', pick('Gagal menyalin pesan tagihan.', 'Failed to copy billing message.'));
    }
  };

  const whatsappUrl = buildWhatsAppUrl(
    transaction.type === 'PIUTANG' ? transaction.borrower.phone : transaction.lender.phone,
    buildWhatsAppMessage(transaction, metrics)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {pick('Kembali ke daftar', 'Back to list')}
          </button>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              {transaction.title}
            </h2>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="font-mono">{transaction.transactionNumber}</span>
            <span aria-hidden="true">·</span>
            <span>{transaction.type === 'UTANG' ? pick('Utang', 'Debt') : pick('Piutang', 'Receivable')}</span>
            <span aria-hidden="true">·</span>
            <StatusText metrics={metrics} />
          </div>
        </div>

        {/* Primary Action Strip */}
        <div className="flex flex-wrap items-center gap-2">
          {metrics.remaining > 0 && (
            <>
              <button
                type="button"
                onClick={() => onRecordPayment(transaction.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Wallet className="w-3.5 h-3.5" />
                {pick('Catat Pembayaran', 'Record Payment')}
              </button>
              <button
                type="button"
                onClick={() => setConfirmSettle(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#16A34A]/10 text-[#16A34A] dark:text-[#30D158] hover:bg-[#16A34A]/15 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {pick('Lunasi Transaksi', 'Mark as Paid')}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onEdit(transaction)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl liquid-glass border border-border text-foreground hover:bg-black/[0.03] dark:hover:bg-white/[0.06] text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5" />
            {pick('Edit', 'Edit')}
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteTrx(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#E5484D]/10 text-[#E5484D] dark:text-[#FF453A] hover:bg-[#E5484D]/15 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {pick('Hapus', 'Delete')}
          </button>
        </div>
      </div>

      {/* Financial summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl liquid-glass border border-border p-4">
          <p className="text-xs text-muted-foreground">{pick('Nominal Awal', 'Principal Amount')}</p>
          <p className="mt-1.5 text-lg font-bold text-foreground tabular-nums">
            {formatCurrency(transaction.principalAmount, transaction.currency)}
          </p>
          {transaction.additionalFee > 0 && (
            <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
              + {pick('Biaya', 'Fee')} {formatCurrency(transaction.additionalFee, transaction.currency)}
            </p>
          )}
        </div>
        <div className="rounded-2xl liquid-glass border border-border p-4">
          <p className="text-xs text-muted-foreground">{pick('Total Kewajiban', 'Total Obligation')}</p>
          <p className="mt-1.5 text-lg font-bold text-foreground tabular-nums">
            {formatCurrency(metrics.totalObligation, transaction.currency)}
          </p>
        </div>
        <div className="rounded-2xl liquid-glass border border-border p-4">
          <p className="text-xs text-muted-foreground">{pick('Total Dibayar', 'Total Paid')}</p>
          <p className="mt-1.5 text-lg font-bold text-[#16A34A] dark:text-[#30D158] tabular-nums">
            {formatCurrency(metrics.totalPaid, transaction.currency)}
          </p>
        </div>
        <div className="rounded-2xl liquid-glass border border-border p-4">
          <p className="text-xs text-muted-foreground">{pick('Sisa Kewajiban', 'Remaining Balance')}</p>
          <p
            className={`mt-1.5 text-lg font-bold tabular-nums ${
              metrics.remaining === 0
                ? 'text-[#16A34A] dark:text-[#30D158]'
                : metrics.isOverdue
                ? 'text-[#E5484D] dark:text-[#FF453A]'
                : 'text-primary'
            }`}
          >
            {formatCurrency(metrics.remaining, transaction.currency)}
          </p>
        </div>
      </div>

      {/* Progress & Quick Doc Actions */}
      <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-5">
        <div>
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-semibold text-foreground">
              {pick('Progres Pelunasan', 'Repayment Progress')}
            </span>
            <span className="font-bold text-primary tabular-nums">
              {metrics.progressPercent}%
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                metrics.paymentStatus === 'Lunas' ? 'bg-[#16A34A]' : 'bg-primary'
              }`}
              style={{ width: `${metrics.progressPercent}%` }}
            />
          </div>
        </div>

        <div className="pt-4 border-t border-border flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onOpenDocument('detail', transaction.id)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors"
          >
            <FileDown className="w-3.5 h-3.5" />
            {pick('Laporan Lengkap (PDF)', 'Full Report (PDF)')}
          </button>
          <button
            type="button"
            onClick={() => onOpenDocument('tagihan', transaction.id)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] text-xs font-medium text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {pick('Surat Tagihan', 'Invoice')}
          </button>
          <button
            type="button"
            disabled={sortedPayments.length === 0}
            onClick={() =>
              onOpenDocument(
                'kuitansi',
                transaction.id,
                sortedPayments[sortedPayments.length - 1]?.id
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] text-xs font-medium text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] disabled:opacity-45 transition-colors"
          >
            <Receipt className="w-3.5 h-3.5" />
            {pick('Kuitansi', 'Receipt')}
          </button>
          {metrics.remaining === 0 && (
            <button
              type="button"
              onClick={() => onOpenDocument('pelunasan', transaction.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16A34A]/10 text-xs font-semibold text-[#16A34A] dark:text-[#30D158] hover:bg-[#16A34A]/15 transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {pick('Surat Pelunasan', 'Settlement Letter')}
            </button>
          )}
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] text-xs font-medium text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            {pick('Salin Ringkasan', 'Copy Summary')}
          </button>
          <button
            type="button"
            onClick={handleCopyBillingMessage}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] text-xs font-medium text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            {pick('Salin Pesan Tagihan', 'Copy Reminder')}
          </button>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16A34A]/10 text-xs font-semibold text-[#16A34A] dark:text-[#30D158] hover:bg-[#16A34A]/15 transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
            WhatsApp
          </a>
        </div>
      </div>

      {/* Parties & Info Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-semibold text-foreground">
            {pick('Identitas Para Pihak', 'Parties Involved')}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">{pick('Pemberi Pinjaman', 'Lender')}</p>
              <p className="mt-1 font-semibold text-foreground">
                {transaction.lender.name}
              </p>
              {transaction.lender.phone && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  {transaction.lender.phone}
                </p>
              )}
              {transaction.lender.address && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {transaction.lender.address}
                </p>
              )}
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{pick('Penerima Pinjaman', 'Borrower')}</p>
              <p className="mt-1 font-semibold text-foreground">
                {transaction.borrower.name}
              </p>
              {transaction.borrower.phone && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  {transaction.borrower.phone}
                </p>
              )}
              {transaction.borrower.address && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {transaction.borrower.address}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-3 text-sm">
          <h3 className="text-base font-semibold text-foreground">
            {pick('Rincian & Kesepakatan', 'Details & Terms')}
          </h3>
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">{pick('Tanggal pinjam', 'Start date')}</span>
            <span className="font-medium text-foreground tabular-nums">
              {formatDateLocale(transaction.date, lang)}
            </span>
          </div>
          {metrics.hasDueDate && (
            <>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">{pick('Jatuh tempo', 'Due date')}</span>
                <span className="font-medium text-foreground tabular-nums">
                  {formatDateLocale(transaction.dueDate, lang)}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">{pick('Status tenggat', 'Due status')}</span>
                <span className="font-medium text-foreground">
                  {translateDueStatus(metrics.dueStatus, lang, metrics.daysOverdue)}
                </span>
              </div>
            </>
          )}
          {metrics.settledDate && (
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">{pick('Tanggal pelunasan', 'Settlement date')}</span>
              <span className="font-semibold text-[#16A34A] dark:text-[#30D158] tabular-nums">
                {formatDateLocale(metrics.settledDate, lang)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-4">
            <span className="text-muted-foreground">{pick('Bank / E-Wallet', 'Bank / E-Wallet')}</span>
            <span className="inline-flex items-center gap-2 font-medium text-foreground text-right">
              <ProviderLogo providerId={transaction.paymentChannel?.providerId} size="xs" />
              <span>{formatChannelLabel(transaction.paymentChannel, transaction.paymentMethod)}</span>
            </span>
          </div>
          {transaction.paymentChannel?.accountHolder && (
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">{pick('Atas nama', 'Account holder')}</span>
              <span className="font-medium text-foreground text-right">
                {transaction.paymentChannel.accountHolder}
              </span>
            </div>
          )}
          {transaction.useMaterai && (
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Stamp className="w-3.5 h-3.5" />
                {pick('Materai', 'Duty Stamp')}
              </span>
              <span className="font-semibold text-foreground text-right tabular-nums">
                {transaction.materaiType === 'emeterai'
                  ? 'e-Meterai Rp10.000'
                  : pick('Meterai Fisik Rp10.000', 'Physical Stamp Rp10.000')}
                {transaction.materaiSerial ? ` · ${transaction.materaiSerial}` : ''}
              </span>
            </div>
          )}
          {transaction.purpose && (
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">{pick('Keperluan', 'Purpose')}</span>
              <span className="font-medium text-foreground text-right">
                {transaction.purpose}
              </span>
            </div>
          )}
          {transaction.description && (
            <div className="pt-2 border-t border-border">
              <p className="text-xs text-muted-foreground">{pick('Deskripsi', 'Description')}</p>
              <p className="mt-1 text-xs text-foreground leading-relaxed">
                {transaction.description}
              </p>
            </div>
          )}
          {transaction.agreementNotes && (
            <div className="pt-2 border-t border-border">
              <p className="text-xs text-muted-foreground">{pick('Catatan kesepakatan', 'Agreement notes')}</p>
              <p className="mt-1 text-xs text-foreground leading-relaxed">
                {transaction.agreementNotes}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Payment Timeline */}
      <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-5">
          <h3 className="text-base font-semibold text-foreground">
            {pick('Timeline Pembayaran', 'Payment Timeline')}
          </h3>
          <span className="text-xs text-muted-foreground tabular-nums">
            {sortedPayments.length} {pick('pembayaran tercatat', 'payments recorded')}
          </span>
        </div>

        <ol className="relative space-y-5 pl-6 border-l border-border">
          <li className="relative">
            <span className="absolute -left-[29px] top-1 w-2.5 h-2.5 rounded-full bg-primary" />
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatDateLocale(transaction.date, lang)}
            </p>
            <p className="text-sm font-semibold text-foreground">
              {pick('Transaksi dicatat', 'Transaction recorded')} ({transaction.transactionNumber})
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {pick('Kewajiban awal sebesar', 'Initial obligation of')}{' '}
              {formatCurrency(metrics.totalObligation, transaction.currency)}.
            </p>
          </li>

          {sortedPayments.map((pay) => {
            const remAfter = calculateRemainingAfterPayment(transaction, pay.id);
            return (
              <li key={pay.id} className="relative">
                <span className="absolute -left-[29px] top-1 w-2.5 h-2.5 rounded-full bg-[#16A34A]" />
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
                      <span>{formatDateLocale(pay.date, lang)} · {pay.paymentNumber}</span>
                      <span className="inline-flex items-center gap-1 font-medium text-foreground">
                        <ProviderLogo providerId={pay.paymentChannel?.providerId} size="xs" />
                        <span>{formatChannelLabel(pay.paymentChannel, pay.method)}</span>
                      </span>
                    </p>
                    <p className="text-sm font-semibold text-[#16A34A] dark:text-[#30D158] tabular-nums">
                      {pick('Pembayaran', 'Payment')} {formatCurrency(pay.amount, transaction.currency)}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {pick('Oleh', 'By')} {pay.payerName}
                      {pay.referenceNumber ? ` · Ref: ${pay.referenceNumber}` : ''}
                      {` · ${pick('Sisa', 'Balance')}: `}
                      {remAfter === 0 ? pick('LUNAS', 'PAID') : formatCurrency(remAfter, transaction.currency)}
                    </p>
                    {pay.notes && (
                      <p className="mt-0.5 text-xs text-muted-foreground">{pay.notes}</p>
                    )}
                    {pay.attachment && (
                      <div className="mt-1.5">
                        {pay.attachment.type.startsWith('image/') && pay.attachment.dataUrl ? (
                          <button
                            type="button"
                            onClick={() => setZoomAttachment(pay.attachment!)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                            {pick('Lihat bukti:', 'View proof:')} {pay.attachment.name}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                            <FileText className="w-3.5 h-3.5" />
                            {pay.attachment.name}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenDocument('kuitansi', transaction.id, pay.id)}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-black/[0.04] dark:bg-white/[0.08] text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors"
                    >
                      {pick('Kuitansi', 'Receipt')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentToDelete(pay)}
                      aria-label={pick(`Hapus pembayaran ${pay.paymentNumber}`, `Delete payment ${pay.paymentNumber}`)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-[#E5484D] hover:bg-[#E5484D]/10 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}

          {metrics.paymentStatus === 'Lunas' && (
            <li className="relative">
              <span className="absolute -left-[29px] top-1 w-2.5 h-2.5 rounded-full bg-[#16A34A]" />
              <p className="text-sm font-semibold text-[#16A34A] dark:text-[#30D158]">
                {pick('Lunas', 'Paid in full')}
                {metrics.settledDate
                  ? ` ${pick('pada', 'on')} ${formatDateLocale(metrics.settledDate, lang)}`
                  : ''}{' '}
                — {pick('seluruh kewajiban telah dibayar penuh', 'all obligations have been settled')}
              </p>
            </li>
          )}
        </ol>
      </div>

      {/* Attachments Gallery (object-contain, click to zoom) */}
      {(transaction.attachments.length > 0 ||
        sortedPayments.some((p) => Boolean(p.attachment))) && (
        <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-semibold text-foreground">
            {pick('Bukti & Lampiran', 'Proof & Attachments')}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {transaction.attachments.map((att) => (
              <div
                key={att.id}
                className="rounded-2xl border border-border overflow-hidden bg-[#F5F5F7] dark:bg-white/[0.04]"
              >
                {att.type.startsWith('image/') && att.dataUrl ? (
                  <button
                    type="button"
                    onClick={() => setZoomAttachment(att)}
                    aria-label={pick(`Perbesar bukti ${att.name}`, `Zoom ${att.name}`)}
                    className="group relative flex h-48 w-full items-center justify-center bg-white p-2"
                  >
                    <img
                      src={att.dataUrl}
                      alt={att.caption || att.name}
                      className="max-h-full max-w-full object-contain"
                    />
                    <span className="absolute right-2 bottom-2 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-black/65 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                      <ZoomIn className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ) : (
                  <div className="w-full h-48 flex flex-col items-center justify-center text-muted-foreground bg-background/60">
                    <FileText className="w-8 h-8" />
                    <span className="mt-1 text-xs">{pick('Dokumen PDF', 'PDF Document')}</span>
                  </div>
                )}
                <div className="p-3">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {att.name}
                  </p>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {translateAttachmentCategory(att.category, lang)} · {formatFileSize(att.size)}
                  </p>
                  {att.caption && (
                    <p className="mt-1 text-[11px] text-foreground/80 line-clamp-2">{att.caption}</p>
                  )}
                </div>
              </div>
            ))}
            {sortedPayments
              .filter((p) => Boolean(p.attachment))
              .map((p) => {
                const att = p.attachment!;
                return (
                  <div
                    key={att.id}
                    className="rounded-2xl border border-border overflow-hidden bg-[#F5F5F7] dark:bg-white/[0.04]"
                  >
                    {att.type.startsWith('image/') && att.dataUrl ? (
                      <button
                        type="button"
                        onClick={() => setZoomAttachment(att)}
                        aria-label={pick(`Perbesar bukti ${att.name}`, `Zoom ${att.name}`)}
                        className="group relative flex h-48 w-full items-center justify-center bg-white p-2"
                      >
                        <img
                          src={att.dataUrl}
                          alt={att.caption || att.name}
                          className="max-h-full max-w-full object-contain"
                        />
                        <span className="absolute right-2 bottom-2 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-black/65 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    ) : (
                      <div className="w-full h-48 flex flex-col items-center justify-center text-muted-foreground bg-background/60">
                        <FileText className="w-8 h-8" />
                        <span className="mt-1 text-xs">{pick('Dokumen PDF', 'PDF Document')}</span>
                      </div>
                    )}
                    <div className="p-3">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {att.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {pick('Bukti', 'Proof')} {p.paymentNumber} · {formatFileSize(att.size)}
                      </p>
                      {att.caption && (
                        <p className="mt-1 text-[11px] text-foreground/80 line-clamp-2">{att.caption}</p>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={confirmSettle}
        title={pick('Lunasi seluruh sisa kewajiban?', 'Settle full remaining balance?')}
        description={pick(
          `Akan mencatat pelunasan sebesar ${formatCurrency(metrics.remaining, transaction.currency)} dan mengubah status transaksi menjadi Lunas.`,
          `This records a settlement of ${formatCurrency(metrics.remaining, transaction.currency)} and marks the transaction as Paid.`
        )}
        confirmLabel={pick('Lunasi Sekarang', 'Settle Now')}
        onConfirm={() => {
          setConfirmSettle(false);
          onSettleFull(transaction.id);
        }}
        onCancel={() => setConfirmSettle(false)}
      />

      <ConfirmDialog
        open={confirmDeleteTrx}
        title={pick('Hapus transaksi ini?', 'Delete this transaction?')}
        description={pick(
          `Transaksi ${transaction.transactionNumber} beserta seluruh riwayat pembayaran dan lampirannya akan dihapus.`,
          `Transaction ${transaction.transactionNumber} and all related payments and attachments will be removed.`
        )}
        confirmLabel={pick('Hapus Transaksi', 'Delete Transaction')}
        destructive
        onConfirm={() => {
          setConfirmDeleteTrx(false);
          onDeleteTransaction(transaction.id);
        }}
        onCancel={() => setConfirmDeleteTrx(false)}
      />

      <ConfirmDialog
        open={Boolean(paymentToDelete)}
        title={pick('Hapus catatan pembayaran?', 'Delete payment record?')}
        description={
          paymentToDelete
            ? pick(
                `Pembayaran ${paymentToDelete.paymentNumber} sebesar ${formatCurrency(paymentToDelete.amount, transaction.currency)} akan dihapus dan sisa kewajiban akan dihitung ulang.`,
                `Payment ${paymentToDelete.paymentNumber} of ${formatCurrency(paymentToDelete.amount, transaction.currency)} will be deleted and the remaining balance recalculated.`
              )
            : ''
        }
        confirmLabel={pick('Hapus Pembayaran', 'Delete Payment')}
        destructive
        onConfirm={() => {
          if (paymentToDelete) {
            onDeletePayment(transaction.id, paymentToDelete.id);
          }
          setPaymentToDelete(null);
        }}
        onCancel={() => setPaymentToDelete(null)}
      />

      <ImageLightbox
        attachment={zoomAttachment}
        onClose={() => setZoomAttachment(null)}
      />
    </div>
  );
}
