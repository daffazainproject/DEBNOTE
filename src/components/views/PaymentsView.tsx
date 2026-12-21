import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  FileText,
  Receipt,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  Wallet,
  ZoomIn,
} from 'lucide-react';
import type {
  Attachment,
  PaymentChannelInfo,
  PaymentMethod,
  PaymentRecord,
  Transaction,
} from '../../types/debt';
import {
  calculateRemainingAfterPayment,
  calculateTransactionMetrics,
  formatCurrency,
  formatDateId,
  generateId,
  generatePaymentNumber,
  todayIso,
  validatePaymentAmount,
} from '../../utils/finance';
import { processAttachmentFile } from '../../utils/file';
import { channelToPaymentMethod, formatChannelLabel } from '../../data/providers';
import { CurrencyInput } from '../ui/CurrencyInput';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ImageLightbox } from '../ui/ImageLightbox';
import { PaymentChannelSelect } from '../ui/PaymentChannelSelect';
import { ProviderLogo } from '../ui/ProviderLogo';

const DEFAULT_PAY_CHANNEL: PaymentChannelInfo = {
  providerId: 'bca',
  providerName: 'BCA',
  category: 'bank_nasional',
  accountNumber: '',
  phoneNumber: '',
  accountHolder: '',
};

interface PaymentsViewProps {
  transactions: Transaction[];
  preselectedTransactionId?: string | null;
  onAddPayment: (transactionId: string, payment: PaymentRecord) => void;
  onUpdatePaymentNotes: (
    transactionId: string,
    paymentId: string,
    updates: Partial<
      Pick<PaymentRecord, 'notes' | 'referenceNumber' | 'method' | 'paymentChannel' | 'payerName' | 'date'>
    >
  ) => void;
  onDeletePayment: (transactionId: string, paymentId: string) => void;
  onOpenReceipt: (transactionId: string, paymentId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function PaymentsView({
  transactions,
  preselectedTransactionId,
  onAddPayment,
  onUpdatePaymentNotes,
  onDeletePayment,
  onOpenReceipt,
  onNotify,
}: PaymentsViewProps) {
  const unpaidTransactions = useMemo(
    () => transactions.filter((t) => calculateTransactionMetrics(t).remaining > 0),
    [transactions]
  );

  const [selectedTrxId, setSelectedTrxId] = useState<string>(
    preselectedTransactionId && unpaidTransactions.some((t) => t.id === preselectedTransactionId)
      ? preselectedTransactionId
      : unpaidTransactions[0]?.id || ''
  );

  React.useEffect(() => {
    if (
      preselectedTransactionId &&
      unpaidTransactions.some((t) => t.id === preselectedTransactionId)
    ) {
      setSelectedTrxId(preselectedTransactionId);
    } else if (
      (!selectedTrxId || !unpaidTransactions.some((t) => t.id === selectedTrxId)) &&
      unpaidTransactions[0]?.id
    ) {
      setSelectedTrxId(unpaidTransactions[0].id);
    }
  }, [preselectedTransactionId, unpaidTransactions, selectedTrxId]);

  const activeTransaction = useMemo(
    () => unpaidTransactions.find((t) => t.id === selectedTrxId) || unpaidTransactions[0] || null,
    [unpaidTransactions, selectedTrxId]
  );
  const activeMetrics = activeTransaction
    ? calculateTransactionMetrics(activeTransaction)
    : null;

  const [date, setDate] = useState(todayIso());
  const [amount, setAmount] = useState(0);
  const [channel, setChannel] = useState<PaymentChannelInfo>(DEFAULT_PAY_CHANNEL);
  const [payerName, setPayerName] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [proofCaption, setProofCaption] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [zoomAttachment, setZoomAttachment] = useState<Attachment | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [editingPayment, setEditingPayment] = useState<{
    trxId: string;
    payment: PaymentRecord;
    notes: string;
    ref: string;
    date: string;
    method: PaymentMethod;
    channel?: PaymentChannelInfo;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    trxId: string;
    payment: PaymentRecord;
    currency: Transaction['currency'];
  } | null>(null);

  React.useEffect(() => {
    if (!activeTransaction) return;
    setPayerName(
      activeTransaction.type === 'PIUTANG'
        ? activeTransaction.borrower.name
        : activeTransaction.lender.name
    );
    if (activeTransaction.paymentChannel) {
      setChannel(activeTransaction.paymentChannel);
    }
    setAmount(0);
    setError('');
  }, [activeTransaction?.id]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setIsUploading(true);
    try {
      const category =
        activeMetrics && amount >= activeMetrics.remaining ? 'pelunasan' : 'cicilan';
      const res = await processAttachmentFile(file, category, {
        caption: proofCaption.trim() || undefined,
        proofDate: date,
      });
      if (res.ok) {
        setAttachment(res.attachment);
        onNotify('success', `Bukti pembayaran "${file.name}" dilampirkan.`);
      } else {
        onNotify('error', res.error);
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await handleFile(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTransaction || !activeMetrics) {
      setError('Pilih transaksi terlebih dahulu.');
      return;
    }
    const validation = validatePaymentAmount(
      amount,
      activeMetrics.remaining,
      activeTransaction.currency
    );
    if (!validation.valid) {
      setError(validation.error || 'Nominal tidak valid.');
      return;
    }
    if (!payerName.trim()) {
      setError('Nama pihak pembayar wajib diisi.');
      return;
    }
    if (!date) {
      setError('Tanggal pembayaran wajib diisi.');
      return;
    }

    setError('');
    const finalAttachment: Attachment | null = attachment
      ? {
          ...attachment,
          caption: proofCaption.trim() || attachment.caption,
          proofDate: date,
          category: amount >= activeMetrics.remaining ? 'pelunasan' : attachment.category || 'cicilan',
        }
      : null;

    const normalizedChannel: PaymentChannelInfo = {
      ...channel,
      accountNumber: channel.accountNumber?.trim() || undefined,
      phoneNumber: channel.phoneNumber?.trim() || undefined,
      accountHolder: channel.accountHolder?.trim() || undefined,
    };

    const newPayment: PaymentRecord = {
      id: generateId('pay'),
      paymentNumber: generatePaymentNumber(activeTransaction.payments),
      transactionId: activeTransaction.id,
      date,
      amount,
      method: channelToPaymentMethod(normalizedChannel),
      paymentChannel: normalizedChannel,
      payerName: payerName.trim(),
      referenceNumber: referenceNumber.trim() || undefined,
      notes: notes.trim() || undefined,
      attachment: finalAttachment,
      createdAt: new Date().toISOString(),
    };

    onAddPayment(activeTransaction.id, newPayment);
    setAmount(0);
    setReferenceNumber('');
    setNotes('');
    setAttachment(null);
    setProofCaption('');
  };

  const allHistory = useMemo(() => {
    return transactions
      .flatMap((trx) =>
        trx.payments.map((payment) => ({
          trx,
          payment,
          remainingAfter: calculateRemainingAfterPayment(trx, payment.id),
        }))
      )
      .sort((a, b) => {
        const d = b.payment.date.localeCompare(a.payment.date);
        return d !== 0 ? d : b.payment.createdAt.localeCompare(a.payment.createdAt);
      });
  }, [transactions]);

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25';
  const labelClass = 'block text-xs font-medium text-muted-foreground mb-1.5';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          Pembayaran & Cicilan
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Catat pembayaran sebagian, cicilan berkala, atau pelunasan penuh lengkap dengan bukti dan kuitansi resmi.
        </p>
      </div>

      {/* Payment Form */}
      <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6">
        {unpaidTransactions.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[#16A34A]/10 flex items-center justify-center text-[#16A34A]">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-foreground">
              {transactions.length === 0
                ? 'Belum ada transaksi untuk dibayar'
                : 'Seluruh transaksi telah lunas'}
            </p>
            <p className="text-xs text-muted-foreground">
              {transactions.length === 0
                ? 'Tambahkan transaksi baru terlebih dahulu pada menu Catat Transaksi.'
                : 'Anda dapat mencetak kuitansi atau Surat Keterangan Pelunasan pada riwayat di bawah.'}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-foreground">
                Form Pencatatan Pembayaran
              </h3>
              {activeMetrics && activeTransaction && (
                <button
                  type="button"
                  onClick={() => {
                    setAmount(activeMetrics.remaining);
                    setError('');
                  }}
                  className="text-xs font-semibold text-primary hover:underline tabular-nums"
                >
                  Isi pelunasan penuh ({formatCurrency(activeMetrics.remaining, activeTransaction.currency)})
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="md:col-span-2 lg:col-span-1">
                <label htmlFor="pay-trx" className={labelClass}>
                  Pilih transaksi *
                </label>
                <select
                  id="pay-trx"
                  value={activeTransaction?.id || ''}
                  onChange={(e) => setSelectedTrxId(e.target.value)}
                  className={inputClass}
                >
                  {unpaidTransactions.map((t) => {
                    const m = calculateTransactionMetrics(t);
                    return (
                      <option key={t.id} value={t.id}>
                        {t.transactionNumber} — {t.title} (Sisa {formatCurrency(m.remaining, t.currency)})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label htmlFor="pay-date" className={labelClass}>
                  Tanggal pembayaran *
                </label>
                <input
                  id="pay-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              <div>
                <label htmlFor="pay-amount" className={labelClass}>
                  Nominal pembayaran *
                </label>
                <CurrencyInput
                  id="pay-amount"
                  currency={activeTransaction?.currency || 'IDR'}
                  value={amount}
                  onChange={(val) => {
                    setAmount(val);
                    setError('');
                  }}
                />
              </div>

              <div>
                <label htmlFor="pay-payer" className={labelClass}>
                  Nama pihak yang membayar *
                </label>
                <input
                  id="pay-payer"
                  type="text"
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  placeholder="Nama lengkap pembayar"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="pay-ref" className={labelClass}>
                  Nomor referensi transfer (opsional)
                </label>
                <input
                  id="pay-ref"
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="Contoh: TRF-20261220-001"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="pt-1">
              <PaymentChannelSelect
                label="Bank / E-Wallet yang digunakan"
                value={channel}
                onChange={setChannel}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <div>
                  <label htmlFor="pay-notes" className={labelClass}>
                    Catatan pembayaran (opsional)
                  </label>
                  <input
                    id="pay-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Contoh: Cicilan ke-1"
                    className={inputClass}
                  />
                </div>
                {attachment && (
                  <div>
                    <label htmlFor="pay-proof-caption" className={labelClass}>
                      Keterangan bukti pembayaran (opsional)
                    </label>
                    <input
                      id="pay-proof-caption"
                      type="text"
                      value={proofCaption}
                      onChange={(e) => setProofCaption(e.target.value)}
                      placeholder="Contoh: Screenshot transfer BCA"
                      className={inputClass}
                    />
                  </div>
                )}
              </div>

              <div>
                <span className={labelClass}>Bukti pembayaran (opsional, maks. 5 MB)</span>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                  onChange={handleUploadProof}
                />
                {!attachment ? (
                  <button
                    type="button"
                    disabled={isUploading}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={async (e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      await handleFile(e.dataTransfer.files?.[0]);
                    }}
                    onClick={() => fileRef.current?.click()}
                    className={`w-full py-5 px-4 rounded-2xl border border-dashed flex flex-col items-center justify-center gap-1.5 text-xs transition-colors ${
                      isDragging
                        ? 'border-primary bg-primary/[0.06] text-primary'
                        : 'border-border text-muted-foreground hover:bg-muted/40'
                    }`}
                  >
                    <Upload className="w-4 h-4" />
                    <span>{isUploading ? 'Memproses...' : 'Seret & lepas atau klik untuk unggah foto/PDF'}</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-3 p-2.5 rounded-2xl border border-border bg-muted/30">
                    {attachment.type.startsWith('image/') && attachment.dataUrl ? (
                      <button
                        type="button"
                        onClick={() => setZoomAttachment(attachment)}
                        className="relative h-14 w-16 shrink-0 rounded-lg bg-white border border-border overflow-hidden flex items-center justify-center"
                      >
                        <img src={attachment.dataUrl} alt={attachment.name} className="max-h-full max-w-full object-contain" />
                      </button>
                    ) : (
                      <div className="h-14 w-16 shrink-0 rounded-lg bg-background border border-border flex items-center justify-center text-muted-foreground">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-foreground truncate">{attachment.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {attachment.type === 'application/pdf' ? 'Dokumen PDF' : 'Klik foto untuk perbesar'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        title="Ganti file"
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachment(null);
                          setProofCaption('');
                        }}
                        title="Hapus bukti"
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-[#E5484D] hover:bg-[#E5484D]/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {error && (
              <p className="text-xs font-medium text-[#E5484D] dark:text-[#FF453A]">
                {error}
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold transition-colors"
              >
                <Wallet className="w-4 h-4" />
                Simpan Pembayaran
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Payment History Table */}
      <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6">
        <h3 className="text-base font-semibold text-foreground mb-4">
          Riwayat Seluruh Pembayaran ({allHistory.length})
        </h3>

        {allHistory.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Belum ada riwayat pembayaran tercatat.
          </p>
        ) : (
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
            {allHistory.map(({ trx, payment, remainingAfter }) => {
              const isEditing =
                editingPayment?.trxId === trx.id &&
                editingPayment?.payment.id === payment.id;
              return (
                <div key={payment.id} className="py-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">
                        {trx.title}{' '}
                        <span className="font-mono text-xs font-normal text-muted-foreground">
                          ({trx.transactionNumber} · {payment.paymentNumber})
                        </span>
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums">
                        <span>{formatDateId(payment.date, true)} · {payment.payerName}</span>
                        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                          <ProviderLogo providerId={payment.paymentChannel?.providerId} size="xs" />
                          <span>{formatChannelLabel(payment.paymentChannel, payment.method)}</span>
                        </span>
                        {payment.referenceNumber ? <span>· Ref: {payment.referenceNumber}</span> : null}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        Sisa kewajiban setelah pembayaran:{' '}
                        <strong className={remainingAfter === 0 ? 'text-[#16A34A] dark:text-[#30D158]' : 'text-foreground'}>
                          {remainingAfter === 0
                            ? `${formatCurrency(0, trx.currency)} (LUNAS)`
                            : formatCurrency(remainingAfter, trx.currency)}
                        </strong>
                      </p>
                      {payment.notes && !isEditing && (
                        <p className="mt-0.5 text-xs text-muted-foreground">{payment.notes}</p>
                      )}
                      {payment.attachment && (
                        <div className="mt-1.5 flex items-center gap-2">
                          {payment.attachment.type.startsWith('image/') && payment.attachment.dataUrl ? (
                            <button
                              type="button"
                              onClick={() => setZoomAttachment(payment.attachment!)}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                              Lihat bukti: {payment.attachment.name}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                              <FileText className="w-3.5 h-3.5" />
                              {payment.attachment.name} (PDF)
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-bold text-[#16A34A] dark:text-[#30D158] tabular-nums">
                        {formatCurrency(payment.amount, trx.currency)}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(trx.id, payment.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-black/[0.04] dark:bg-white/[0.08] text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          Kuitansi
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit pembayaran ${payment.paymentNumber}`}
                          onClick={() =>
                            setEditingPayment({
                              trxId: trx.id,
                              payment,
                              notes: payment.notes || '',
                              ref: payment.referenceNumber || '',
                              date: payment.date,
                              method: payment.method,
                              channel: payment.paymentChannel || DEFAULT_PAY_CHANNEL,
                            })
                          }
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus pembayaran ${payment.paymentNumber}`}
                          onClick={() =>
                            setDeleteTarget({
                              trxId: trx.id,
                              payment,
                              currency: trx.currency,
                            })
                          }
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-[#E5484D] hover:bg-[#E5484D]/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {isEditing && editingPayment && (
                    <div className="mt-2 p-3 rounded-2xl bg-[#F5F5F7] dark:bg-white/[0.04] space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <input
                          type="date"
                          value={editingPayment.date}
                          onChange={(e) =>
                            setEditingPayment({ ...editingPayment, date: e.target.value })
                          }
                          className={`${inputClass} py-2 text-xs tabular-nums`}
                        />
                        <div className="min-w-0">
                          <PaymentChannelSelect
                            label=""
                            variant="compact"
                            showDetailFields={false}
                            value={editingPayment.channel}
                            onChange={(next) =>
                              setEditingPayment({
                                ...editingPayment,
                                channel: next,
                                method: channelToPaymentMethod(next),
                              })
                            }
                          />
                        </div>
                        <input
                          type="text"
                          value={editingPayment.ref}
                          onChange={(e) =>
                            setEditingPayment({ ...editingPayment, ref: e.target.value })
                          }
                          placeholder="Nomor referensi"
                          className={`${inputClass} py-2 text-xs`}
                        />
                        <input
                          type="text"
                          value={editingPayment.notes}
                          onChange={(e) =>
                            setEditingPayment({ ...editingPayment, notes: e.target.value })
                          }
                          placeholder="Catatan pembayaran"
                          className={`${inputClass} py-2 text-xs`}
                        />
                      </div>
                      <div className="flex items-center gap-1.5 justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdatePaymentNotes(editingPayment.trxId, editingPayment.payment.id, {
                              date: editingPayment.date,
                              method: editingPayment.method,
                              paymentChannel: editingPayment.channel,
                              notes: editingPayment.notes.trim() || undefined,
                              referenceNumber: editingPayment.ref.trim() || undefined,
                            });
                            setEditingPayment(null);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
                        >
                          <Save className="w-3.5 h-3.5" />
                          Simpan
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPayment(null)}
                          className="px-3 py-2 rounded-xl bg-black/[0.06] dark:bg-white/[0.08] text-xs font-medium text-foreground"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus catatan pembayaran?"
        description={
          deleteTarget
            ? `Pembayaran ${deleteTarget.payment.paymentNumber} sebesar ${formatCurrency(
                deleteTarget.payment.amount,
                deleteTarget.currency
              )} akan dihapus dan sisa kewajiban diperbarui otomatis.`
            : ''
        }
        confirmLabel="Hapus Pembayaran"
        destructive
        onConfirm={() => {
          if (deleteTarget) {
            onDeletePayment(deleteTarget.trxId, deleteTarget.payment.id);
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <ImageLightbox
        attachment={zoomAttachment}
        onClose={() => setZoomAttachment(null)}
      />
    </div>
  );
}
