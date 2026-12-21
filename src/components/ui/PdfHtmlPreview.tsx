import type {
  PaymentRecord,
  PdfDocType,
  PdfExportToggles,
  SessionSettings,
  Transaction,
} from '../../types/debt';
import {
  calculateDashboardSummary,
  calculateRemainingAfterPayment,
  calculateTransactionMetrics,
  formatCurrency,
  formatDateId,
  terbilang,
  todayIso,
} from '../../utils/finance';
import { ProviderLogo } from './ProviderLogo';

interface PdfHtmlPreviewProps {
  docType: PdfDocType;
  transactions: Transaction[];
  transaction?: Transaction;
  payment?: PaymentRecord;
  settings: SessionSettings;
  extraNotes?: string;
  toggles: PdfExportToggles;
}

const DOC_TITLE_MAP: Record<PdfDocType, string> = {
  laporan: 'REKAPITULASI UTANG & PIUTANG',
  detail: 'LAPORAN RINCIAN TRANSAKSI',
  tagihan: 'SURAT TAGIHAN PEMBAYARAN',
  kuitansi: 'KUITANSI PEMBAYARAN',
  riwayat: 'LAPORAN RIWAYAT CICILAN',
  pelunasan: 'SURAT KETERANGAN PELUNASAN',
  lengkap: 'REKAP LENGKAP BESERTA BUKTI',
};

/**
 * Crisp inline A4 document preview that renders reliably in every browser
 * and embedded iframe (avoids blank Chromium blob PDF viewers or auto-downloads).
 */
export function PdfHtmlPreview({
  docType,
  transactions,
  transaction,
  payment,
  settings,
  extraNotes,
  toggles,
}: PdfHtmlPreviewProps) {
  const summary = calculateDashboardSummary(transactions);
  const metrics = transaction ? calculateTransactionMetrics(transaction) : null;
  const isSummaryDoc = docType === 'laporan' || docType === 'lengkap';
  const showBank =
    settings.bankInfo.bankName ||
    settings.bankInfo.accountNumber ||
    settings.bankInfo.phoneNumber;

  const paymentBalanceAfter =
    transaction && payment
      ? calculateRemainingAfterPayment(transaction, payment.id)
      : null;

  return (
    <div className="mx-auto w-full max-w-[794px] rounded-xl border border-black/10 bg-white p-6 text-[#09090B] shadow-md sm:p-10">
      {/* Document Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#09090B] pb-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#09090B] text-xs font-extrabold tracking-tight text-white">
            DN
          </span>
          <div>
            <p className="text-base font-extrabold tracking-tight">DebtNote</p>
            <p className="text-[11px] text-[#666666]">
              Dokumen Pencatatan & Penagihan Resmi
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-sm font-bold tracking-wide">{DOC_TITLE_MAP[docType]}</p>
          <p className="text-[11px] text-[#666666] tabular-nums">
            Tanggal Cetak: {formatDateId(todayIso())}
            {!isSummaryDoc && transaction ? ` · ${transaction.transactionNumber}` : ''}
            {!isSummaryDoc && payment ? ` · ${payment.paymentNumber}` : ''}
          </p>
        </div>
      </div>

      {/* Summary / Complete Report View */}
      {isSummaryDoc && (
        <div className="mt-6 space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-black/10 bg-[#FAFAFA] p-3">
              <p className="text-[10px] font-medium uppercase text-[#666666]">Total Piutang</p>
              <p className="mt-1 text-sm font-bold tabular-nums">
                {formatCurrency(summary.totalReceivable)}
              </p>
            </div>
            <div className="rounded-lg border border-black/10 bg-[#FAFAFA] p-3">
              <p className="text-[10px] font-medium uppercase text-[#666666]">Total Utang</p>
              <p className="mt-1 text-sm font-bold tabular-nums">
                {formatCurrency(summary.totalDebt)}
              </p>
            </div>
            <div className="rounded-lg border border-black/10 bg-[#FAFAFA] p-3">
              <p className="text-[10px] font-medium uppercase text-[#666666]">Total Dibayar</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-[#16A34A]">
                {formatCurrency(summary.totalPayments)}
              </p>
            </div>
            <div className="rounded-lg border border-black/10 bg-[#FAFAFA] p-3">
              <p className="text-[10px] font-medium uppercase text-[#666666]">Progres</p>
              <p className="mt-1 text-sm font-bold tabular-nums">
                {summary.overallProgressPercent}%
              </p>
            </div>
          </div>

          {toggles.includeCharts && (
            <div className="rounded-lg border border-black/10 p-3.5">
              <p className="mb-2 text-[11px] font-semibold text-[#09090B]">
                Ringkasan Progres Pelunasan
              </p>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFEFF4]">
                <div
                  className="h-full rounded-full bg-[#09090B]"
                  style={{ width: `${Math.min(100, summary.overallProgressPercent)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[10px] text-[#666666] tabular-nums">
                {summary.paidCount} lunas · {summary.activeCount} aktif · {summary.overdueCount} jatuh tempo
              </p>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#09090B] bg-[#FAFAFA] text-[10px] uppercase text-[#555555]">
                  <th className="px-2.5 py-2 font-semibold">Nomor</th>
                  <th className="px-2.5 py-2 font-semibold">Judul</th>
                  <th className="px-2.5 py-2 font-semibold">Jenis</th>
                  <th className="px-2.5 py-2 text-right font-semibold">Total</th>
                  <th className="px-2.5 py-2 text-right font-semibold">Sisa</th>
                  <th className="px-2.5 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-2.5 py-6 text-center text-[#666666]">
                      Belum ada transaksi tercatat.
                    </td>
                  </tr>
                ) : (
                  transactions.map((t) => {
                    const m = calculateTransactionMetrics(t);
                    return (
                      <tr key={t.id} className="border-b border-black/8">
                        <td className="px-2.5 py-2 font-mono text-[11px]">{t.transactionNumber}</td>
                        <td className="px-2.5 py-2 font-medium">{t.title}</td>
                        <td className="px-2.5 py-2 text-[11px]">{t.type}</td>
                        <td className="px-2.5 py-2 text-right tabular-nums">
                          {formatCurrency(m.totalObligation, t.currency)}
                        </td>
                        <td className="px-2.5 py-2 text-right font-semibold tabular-nums">
                          {formatCurrency(m.remaining, t.currency)}
                        </td>
                        <td className="px-2.5 py-2 text-[11px] font-medium">{m.paymentStatus}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Single Transaction / Tagihan / Kuitansi / Riwayat / Pelunasan */}
      {!isSummaryDoc && transaction && metrics && (
        <div className="mt-6 space-y-5">
          {/* Parties */}
          <div className="grid grid-cols-1 gap-4 rounded-lg border border-black/10 bg-[#FAFAFA] p-4 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#666666]">
                Pemberi Pinjaman
              </p>
              <p className="mt-0.5 text-sm font-bold">{transaction.lender.name}</p>
              {toggles.includeContactInfo && transaction.lender.phone && (
                <p className="text-[11px] text-[#555555]">{transaction.lender.phone}</p>
              )}
              {toggles.includeContactInfo && transaction.lender.address && (
                <p className="text-[11px] text-[#555555]">{transaction.lender.address}</p>
              )}
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#666666]">
                Penerima Pinjaman
              </p>
              <p className="mt-0.5 text-sm font-bold">{transaction.borrower.name}</p>
              {toggles.includeContactInfo && transaction.borrower.phone && (
                <p className="text-[11px] text-[#555555]">{transaction.borrower.phone}</p>
              )}
              {toggles.includeContactInfo && transaction.borrower.address && (
                <p className="text-[11px] text-[#555555]">{transaction.borrower.address}</p>
              )}
            </div>
          </div>

          {/* Kuitansi Hero Amount */}
          {docType === 'kuitansi' && payment && (
            <div className="rounded-xl border border-[#09090B]/20 bg-[#FAFAFA] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-xs font-medium text-[#555555]">Telah diterima sebesar</p>
                <p className="text-2xl font-extrabold tabular-nums">
                  {formatCurrency(payment.amount, transaction.currency)}
                </p>
              </div>
              <p className="mt-1.5 text-xs italic text-[#444444]">
                Terbilang: {terbilang(payment.amount)} rupiah
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-black/10 pt-2.5 text-[11px] text-[#555555]">
                <span>Pembayar: <strong className="text-[#09090B]">{payment.payerName}</strong></span>
                <span>Tanggal: <strong className="text-[#09090B]">{formatDateId(payment.date)}</strong></span>
                <span>Metode: <strong className="text-[#09090B]">{payment.method}</strong></span>
                {paymentBalanceAfter !== null && (
                  <span>
                    Sisa setelah bayar:{' '}
                    <strong className="text-[#09090B]">
                      {formatCurrency(paymentBalanceAfter, transaction.currency)}
                    </strong>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Pelunasan Confirmation */}
          {docType === 'pelunasan' && (
            <div className="rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/5 p-4 text-xs leading-relaxed text-[#14532D]">
              <p className="text-sm font-bold text-[#16A34A]">DINYATAKAN LUNAS (100%)</p>
              <p className="mt-1">
                Kewajiban atas transaksi <strong>{transaction.title}</strong> ({transaction.transactionNumber}) sebesar{' '}
                <strong className="tabular-nums">
                  {formatCurrency(metrics.totalObligation, transaction.currency)}
                </strong>{' '}
                telah dilunasi seluruhnya dengan sisa saldo <strong>Rp0</strong>.
              </p>
            </div>
          )}

          {/* Financial Breakdown */}
          {docType !== 'kuitansi' && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-black/10 p-3">
                <p className="text-[10px] font-medium uppercase text-[#666666]">Pokok</p>
                <p className="mt-1 text-xs font-bold tabular-nums">
                  {formatCurrency(transaction.principalAmount, transaction.currency)}
                </p>
              </div>
              <div className="rounded-lg border border-black/10 p-3">
                <p className="text-[10px] font-medium uppercase text-[#666666]">Total Kewajiban</p>
                <p className="mt-1 text-xs font-bold tabular-nums">
                  {formatCurrency(metrics.totalObligation, transaction.currency)}
                </p>
              </div>
              <div className="rounded-lg border border-black/10 p-3">
                <p className="text-[10px] font-medium uppercase text-[#666666]">Total Dibayar</p>
                <p className="mt-1 text-xs font-bold tabular-nums text-[#16A34A]">
                  {formatCurrency(metrics.totalPaid, transaction.currency)}
                </p>
              </div>
              <div className="rounded-lg border border-[#09090B]/20 bg-[#FAFAFA] p-3">
                <p className="text-[10px] font-medium uppercase text-[#666666]">Sisa</p>
                <p className="mt-1 text-xs font-bold tabular-nums">
                  {formatCurrency(metrics.remaining, transaction.currency)}
                </p>
              </div>
            </div>
          )}

          {/* Bank / Payment Channel Info for Tagihan */}
          {docType === 'tagihan' && showBank && (
            <div className="rounded-lg border border-black/10 bg-[#FAFAFA] p-3.5 text-xs">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#666666]">
                Instruksi Pembayaran
              </p>
              <div className="mt-2 flex items-center gap-2.5">
                <ProviderLogo
                  providerId={settings.bankInfo.providerId}
                  size="sm"
                />
                <div>
                  <p className="font-semibold text-[#09090B]">
                    {settings.bankInfo.bankName || 'Rekening Tujuan'}
                  </p>
                  <p className="tabular-nums text-[#444444]">
                    {settings.bankInfo.accountNumber || settings.bankInfo.phoneNumber || '-'}
                    {settings.bankInfo.accountHolder ? ` a.n. ${settings.bankInfo.accountHolder}` : ''}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Payment History Table */}
          {toggles.includePayments && docType !== 'kuitansi' && transaction.payments.length > 0 && (
            <div className="overflow-x-auto">
              <p className="mb-2 text-[11px] font-semibold text-[#09090B]">Riwayat Pembayaran</p>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#09090B] bg-[#FAFAFA] text-[10px] uppercase text-[#555555]">
                    <th className="px-2 py-1.5 font-semibold">No. Bayar</th>
                    <th className="px-2 py-1.5 font-semibold">Tanggal</th>
                    <th className="px-2 py-1.5 font-semibold">Metode</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Nominal</th>
                  </tr>
                </thead>
                <tbody>
                  {transaction.payments.map((p) => (
                    <tr key={p.id} className="border-b border-black/8">
                      <td className="px-2 py-1.5 font-mono text-[11px]">{p.paymentNumber}</td>
                      <td className="px-2 py-1.5">{formatDateId(p.date, true)}</td>
                      <td className="px-2 py-1.5">{p.method}</td>
                      <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                        {formatCurrency(p.amount, transaction.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Notes */}
          {toggles.includeNotes && (extraNotes || transaction.agreementNotes) && (
            <div className="rounded-lg border border-black/10 p-3 text-[11px] text-[#444444]">
              <p className="font-semibold text-[#09090B]">Catatan</p>
              <p className="mt-0.5 leading-relaxed">
                {extraNotes || transaction.agreementNotes}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Signatures */}
      {toggles.includeSignatures && (
        <div className="mt-8 grid grid-cols-2 gap-6 border-t border-black/10 pt-6 text-center text-[11px]">
          <div>
            <p className="text-[#666666]">Pemberi Pinjaman</p>
            <div className="my-2 flex h-16 items-center justify-center">
              {settings.lenderSignature?.imageDataUrl ? (
                <img
                  src={settings.lenderSignature.imageDataUrl}
                  alt="Tanda tangan pemberi pinjaman"
                  className="max-h-14 object-contain"
                />
              ) : (
                <span className="text-[10px] text-[#999999]">(tanda tangan)</span>
              )}
            </div>
            <p className="font-semibold text-[#09090B]">
              {settings.lenderSignature?.signerName || transaction?.lender.name || '........................'}
            </p>
          </div>
          <div>
            <p className="text-[#666666]">Penerima Pinjaman</p>
            <div className="my-2 flex h-16 items-center justify-center">
              {settings.borrowerSignature?.imageDataUrl ? (
                <img
                  src={settings.borrowerSignature.imageDataUrl}
                  alt="Tanda tangan penerima pinjaman"
                  className="max-h-14 object-contain"
                />
              ) : (
                <span className="text-[10px] text-[#999999]">(tanda tangan)</span>
              )}
            </div>
            <p className="font-semibold text-[#09090B]">
              {settings.borrowerSignature?.signerName || transaction?.borrower.name || '........................'}
            </p>
          </div>
        </div>
      )}

      {/* Footer note */}
      <div className="mt-8 border-t border-black/10 pt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#777777]">
        <span>Dihasilkan secara lokal melalui DebtNote (tanpa server eksternal).</span>
        <span>Halaman 1 · Format A4</span>
      </div>
    </div>
  );
}
