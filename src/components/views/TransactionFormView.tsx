import React, { useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowLeft,
  FileText,
  Paperclip,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  ZoomIn,
} from 'lucide-react';
import type {
  Attachment,
  AttachmentCategory,
  CurrencyCode,
  PaymentChannelInfo,
  Transaction,
  TransactionType,
} from '../../types/debt';
import {
  addDaysIso,
  formatCurrency,
  formatFileSize,
  generateId,
  generatePaymentNumber,
  generateTransactionNumber,
  getAttachmentCategoryLabel,
  todayIso,
} from '../../utils/finance';
import { processAttachmentFile } from '../../utils/file';
import { channelToPaymentMethod } from '../../data/providers';
import { CurrencyInput } from '../ui/CurrencyInput';
import { ImageLightbox } from '../ui/ImageLightbox';
import { PaymentChannelSelect } from '../ui/PaymentChannelSelect';

const DEFAULT_CHANNEL: PaymentChannelInfo = {
  providerId: 'bca',
  providerName: 'BCA',
  category: 'bank_nasional',
  accountNumber: '',
  phoneNumber: '',
  accountHolder: '',
};

const CURRENCIES: CurrencyCode[] = ['IDR', 'USD', 'SGD', 'MYR', 'EUR'];

const ATTACHMENT_CATEGORIES: Array<{ id: AttachmentCategory; label: string }> = [
  { id: 'pemberian', label: 'Bukti Pemberian Pinjaman' },
  { id: 'transfer', label: 'Bukti Transfer' },
  { id: 'kuitansi', label: 'Kuitansi' },
  { id: 'cicilan', label: 'Bukti Pembayaran Cicilan' },
  { id: 'pelunasan', label: 'Bukti Pelunasan' },
  { id: 'dokumen', label: 'Dokumen Pendukung (PDF/Lain)' },
];

const transactionSchema = z
  .object({
    type: z.enum(['UTANG', 'PIUTANG']),
    date: z.string().min(1, 'Tanggal transaksi wajib diisi.'),
    hasDueDate: z.boolean(),
    dueDate: z.string().optional(),
    title: z.string().trim().min(2, 'Judul transaksi minimal 2 karakter.'),
    purpose: z.string().optional(),
    description: z.string().optional(),
    currency: z.enum(['IDR', 'USD', 'SGD', 'MYR', 'EUR']),
    lenderName: z.string().trim().min(2, 'Nama lengkap pemberi pinjaman wajib diisi.'),
    lenderPhone: z.string().optional(),
    lenderAddress: z.string().optional(),
    borrowerName: z.string().trim().min(2, 'Nama lengkap penerima pinjaman wajib diisi.'),
    borrowerPhone: z.string().optional(),
    borrowerAddress: z.string().optional(),
    principalAmount: z.number().min(1, 'Nominal pokok harus lebih dari 0.'),
    additionalFee: z.number().min(0, 'Biaya tambahan tidak boleh negatif.'),
    initialPayment: z.number().min(0, 'Pembayaran awal tidak boleh negatif.'),
    paymentMethod: z.enum(['Tunai', 'Transfer Bank', 'QRIS', 'E-Wallet', 'Lainnya']),
    agreementNotes: z.string().optional(),
  })
  .refine(
    (data) => !data.hasDueDate || (Boolean(data.dueDate) && (data.dueDate || '') >= data.date),
    {
      path: ['dueDate'],
      message: 'Tanggal jatuh tempo tidak boleh lebih awal dari tanggal transaksi.',
    }
  )
  .refine((data) => data.initialPayment <= data.principalAmount + data.additionalFee, {
    path: ['initialPayment'],
    message: 'Pembayaran awal tidak boleh melebihi total kewajiban.',
  });

type TransactionFormValues = z.infer<typeof transactionSchema>;

interface TransactionFormViewProps {
  existingTransactions: Transaction[];
  editingTransaction?: Transaction | null;
  defaultCurrency: CurrencyCode;
  onSave: (transaction: Transaction, isEdit: boolean) => void;
  onCancel: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function TransactionFormView({
  existingTransactions,
  editingTransaction,
  defaultCurrency,
  onSave,
  onCancel,
  onNotify,
}: TransactionFormViewProps) {
  const isEdit = Boolean(editingTransaction);
  const autoNumber = useMemo(
    () =>
      editingTransaction?.transactionNumber ||
      generateTransactionNumber(existingTransactions),
    [editingTransaction, existingTransactions]
  );

  const [attachments, setAttachments] = useState<Attachment[]>(
    editingTransaction?.attachments || []
  );
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannelInfo>(
    editingTransaction?.paymentChannel || DEFAULT_CHANNEL
  );
  const [uploadCategory, setUploadCategory] = useState<AttachmentCategory>('transfer');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [zoomAttachment, setZoomAttachment] = useState<Attachment | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionSchema),
    defaultValues: editingTransaction
      ? {
          type: editingTransaction.type,
          date: editingTransaction.date,
          hasDueDate: Boolean(editingTransaction.dueDate),
          dueDate: editingTransaction.dueDate || '',
          title: editingTransaction.title,
          purpose: editingTransaction.purpose || '',
          description: editingTransaction.description || '',
          currency: editingTransaction.currency,
          lenderName: editingTransaction.lender.name,
          lenderPhone: editingTransaction.lender.phone || '',
          lenderAddress: editingTransaction.lender.address || '',
          borrowerName: editingTransaction.borrower.name,
          borrowerPhone: editingTransaction.borrower.phone || '',
          borrowerAddress: editingTransaction.borrower.address || '',
          principalAmount: editingTransaction.principalAmount,
          additionalFee: editingTransaction.additionalFee,
          initialPayment: 0,
          paymentMethod: editingTransaction.paymentMethod,
          agreementNotes: editingTransaction.agreementNotes || '',
        }
      : {
          type: 'PIUTANG',
          date: todayIso(),
          hasDueDate: false,
          dueDate: '',
          title: '',
          purpose: '',
          description: '',
          currency: defaultCurrency,
          lenderName: '',
          lenderPhone: '',
          lenderAddress: '',
          borrowerName: '',
          borrowerPhone: '',
          borrowerAddress: '',
          principalAmount: 0,
          additionalFee: 0,
          initialPayment: 0,
          paymentMethod: 'Transfer Bank',
          agreementNotes: '',
        },
  });

  const watchedType = watch('type');
  const watchedHasDueDate = watch('hasDueDate');
  const watchedPrincipal = watch('principalAmount') || 0;
  const watchedFee = watch('additionalFee') || 0;
  const watchedInitial = watch('initialPayment') || 0;
  const watchedCurrency = watch('currency') || 'IDR';

  const existingPaidOnEdit = editingTransaction
    ? editingTransaction.payments.reduce((sum, p) => sum + p.amount, 0)
    : 0;

  const totalObligation = Math.max(0, watchedPrincipal) + Math.max(0, watchedFee);
  const effectivePaid = isEdit ? existingPaidOnEdit : Math.max(0, watchedInitial);
  const remainingObligation = Math.max(0, totalObligation - effectivePaid);

  const processFiles = async (files: File[]) => {
    if (!files.length) return;
    setIsUploading(true);
    try {
      for (const file of files) {
        const result = await processAttachmentFile(file, uploadCategory);
        if (result.ok) {
          setAttachments((prev) => [...prev, result.attachment]);
          onNotify('success', `Lampiran "${file.name}" ditambahkan.`);
        } else {
          onNotify('error', result.error);
        }
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    await processFiles(files);
  };

  const handleReplaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !replacingId) return;
    const existing = attachments.find((a) => a.id === replacingId);
    setIsUploading(true);
    try {
      const result = await processAttachmentFile(file, existing?.category || uploadCategory, {
        caption: existing?.caption,
        proofDate: existing?.proofDate,
      });
      if (result.ok) {
        setAttachments((prev) =>
          prev.map((a) => (a.id === replacingId ? { ...result.attachment, id: a.id } : a))
        );
        onNotify('success', `Lampiran diganti dengan "${file.name}".`);
      } else {
        onNotify('error', result.error);
      }
    } finally {
      setReplacingId(null);
      setIsUploading(false);
    }
  };

  const updateAttachmentMeta = (
    id: string,
    patch: Partial<Pick<Attachment, 'caption' | 'proofDate' | 'category'>>
  ) => {
    setAttachments((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const onSubmit = (values: TransactionFormValues) => {
    const normalizedDueDate = values.hasDueDate ? (values.dueDate || '') : '';

    if (isEdit && editingTransaction) {
      if (values.principalAmount + values.additionalFee < existingPaidOnEdit) {
        onNotify(
          'error',
          `Total kewajiban tidak boleh lebih kecil dari pembayaran yang sudah tercatat (${formatCurrency(
            existingPaidOnEdit,
            values.currency
          )}).`
        );
        return;
      }

      const updated: Transaction = {
        ...editingTransaction,
        type: values.type,
        date: values.date,
        dueDate: normalizedDueDate,
        title: values.title,
        purpose: values.purpose?.trim() || undefined,
        description: values.description?.trim() || '',
        currency: values.currency,
        lender: {
          name: values.lenderName,
          phone: values.lenderPhone?.trim() || undefined,
          address: values.lenderAddress?.trim() || undefined,
        },
        borrower: {
          name: values.borrowerName,
          phone: values.borrowerPhone?.trim() || undefined,
          address: values.borrowerAddress?.trim() || undefined,
        },
        principalAmount: values.principalAmount,
        additionalFee: values.additionalFee,
        paymentMethod: channelToPaymentMethod(paymentChannel),
        paymentChannel: {
          ...paymentChannel,
          accountNumber: paymentChannel.accountNumber?.trim() || undefined,
          phoneNumber: paymentChannel.phoneNumber?.trim() || undefined,
          accountHolder: paymentChannel.accountHolder?.trim() || undefined,
        },
        agreementNotes: values.agreementNotes?.trim() || '',
        attachments,
        updatedAt: new Date().toISOString(),
      };
      onSave(updated, true);
      return;
    }

    const trxId = generateId('trx');
    const nowIso = new Date().toISOString();
    const normalizedChannel: PaymentChannelInfo = {
      ...paymentChannel,
      accountNumber: paymentChannel.accountNumber?.trim() || undefined,
      phoneNumber: paymentChannel.phoneNumber?.trim() || undefined,
      accountHolder: paymentChannel.accountHolder?.trim() || undefined,
    };
    const resolvedMethod = channelToPaymentMethod(normalizedChannel);

    const payments =
      values.initialPayment > 0
        ? [
            {
              id: generateId('pay'),
              paymentNumber: generatePaymentNumber([]),
              transactionId: trxId,
              date: values.date,
              amount: values.initialPayment,
              method: resolvedMethod,
              paymentChannel: normalizedChannel,
              payerName:
                values.type === 'PIUTANG' ? values.borrowerName : values.lenderName,
              notes: 'Pembayaran awal saat pencatatan transaksi',
              createdAt: nowIso,
            },
          ]
        : [];

    const newTransaction: Transaction = {
      id: trxId,
      transactionNumber: autoNumber,
      type: values.type,
      date: values.date,
      dueDate: normalizedDueDate,
      title: values.title,
      purpose: values.purpose?.trim() || undefined,
      description: values.description?.trim() || '',
      currency: values.currency,
      lender: {
        name: values.lenderName,
        phone: values.lenderPhone?.trim() || undefined,
        address: values.lenderAddress?.trim() || undefined,
      },
      borrower: {
        name: values.borrowerName,
        phone: values.borrowerPhone?.trim() || undefined,
        address: values.borrowerAddress?.trim() || undefined,
      },
      principalAmount: values.principalAmount,
      additionalFee: values.additionalFee,
      paymentMethod: resolvedMethod,
      paymentChannel: normalizedChannel,
      agreementNotes: values.agreementNotes?.trim() || '',
      attachments,
      payments,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    onSave(newTransaction, false);
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25 transition-shadow';
  const labelClass = 'block text-xs font-medium text-muted-foreground mb-1.5';
  const errorClass = 'mt-1 text-xs text-[#E5484D] dark:text-[#FF453A]';

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali
          </button>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            {isEdit ? 'Edit Transaksi' : 'Catat Transaksi Baru'}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground font-mono">
            Nomor otomatis: {autoNumber}
          </p>
        </div>
      </div>

      {/* Transaction Type Switcher */}
      <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6">
        <p className="text-sm font-semibold text-foreground mb-3">
          Pilih Jenis Transaksi
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(['UTANG', 'PIUTANG'] as TransactionType[]).map((t) => {
            const active = watchedType === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setValue('type', t)}
                className={`p-4 rounded-2xl border text-left transition-all ${
                  active
                    ? 'border-primary bg-primary/[0.06]'
                    : 'border-border hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                }`}
              >
                <p className={`text-sm font-bold ${active ? 'text-primary' : 'text-foreground'}`}>
                  {t === 'UTANG' ? 'A. UTANG' : 'B. PIUTANG'}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t === 'UTANG'
                    ? 'Anda memiliki kewajiban membayar kepada pihak lain.'
                    : 'Pihak lain memiliki kewajiban membayar kepada Anda.'}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Identitas Transaksi */}
      <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-4">
        <h3 className="text-base font-semibold text-foreground">
          Identitas Transaksi
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="trx-number" className={labelClass}>
              Nomor transaksi
            </label>
            <input
              id="trx-number"
              type="text"
              value={autoNumber}
              readOnly
              className={`${inputClass} bg-black/[0.03] dark:bg-white/[0.04] font-mono`}
            />
          </div>
          <div>
            <label htmlFor="trx-date" className={labelClass}>
              Tanggal pinjam *
            </label>
            <input id="trx-date" type="date" {...register('date')} className={`${inputClass} tabular-nums`} />
            {errors.date && <p className={errorClass}>{errors.date.message}</p>}
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="trx-due" className="text-xs font-medium text-muted-foreground">
                Jatuh tempo (opsional)
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={watchedHasDueDate}
                  onChange={(e) => {
                    const useDue = e.target.checked;
                    setValue('hasDueDate', useDue);
                    if (!useDue) {
                      setValue('dueDate', '');
                    } else if (!watch('dueDate')) {
                      setValue('dueDate', addDaysIso(watch('date') || todayIso(), 30));
                    }
                  }}
                  className="h-3.5 w-3.5 accent-[#09090B] dark:accent-white"
                />
                Atur tenggat
              </label>
            </div>
            {watchedHasDueDate ? (
              <input
                id="trx-due"
                type="date"
                {...register('dueDate')}
                className={`${inputClass} tabular-nums`}
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setValue('hasDueDate', true);
                  setValue('dueDate', addDaysIso(watch('date') || todayIso(), 30));
                }}
                className="flex h-[42px] w-full items-center rounded-xl border border-dashed border-border bg-muted/20 px-3.5 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/40"
              >
                <span className="truncate">Tanpa tenggat — klik untuk atur</span>
              </button>
            )}
            {errors.dueDate && <p className={errorClass}>{errors.dueDate.message}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="trx-title" className={labelClass}>
              Judul transaksi *
            </label>
            <input
              id="trx-title"
              type="text"
              placeholder="Contoh: Pinjaman modal usaha atau sewa alat"
              {...register('title')}
              className={inputClass}
            />
            {errors.title && <p className={errorClass}>{errors.title.message}</p>}
          </div>
          <div>
            <label htmlFor="trx-currency" className={labelClass}>
              Mata uang
            </label>
            <select id="trx-currency" {...register('currency')} className={inputClass}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="trx-purpose" className={labelClass}>
              Keperluan transaksi (opsional)
            </label>
            <input
              id="trx-purpose"
              type="text"
              placeholder="Contoh: Modal usaha, biaya pendidikan, pembelian barang"
              {...register('purpose')}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="trx-desc" className={labelClass}>
              Deskripsi tambahan (opsional)
            </label>
            <input
              id="trx-desc"
              type="text"
              placeholder="Rincian singkat transaksi..."
              {...register('description')}
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Identitas Kedua Pihak */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-semibold text-foreground">
            Identitas Pemberi Pinjaman
          </h3>
          <div>
            <label htmlFor="lender-name" className={labelClass}>
              Nama lengkap *
            </label>
            <input
              id="lender-name"
              type="text"
              placeholder="Nama pemberi pinjaman"
              {...register('lenderName')}
              className={inputClass}
            />
            {errors.lenderName && <p className={errorClass}>{errors.lenderName.message}</p>}
          </div>
          <div>
            <label htmlFor="lender-phone" className={labelClass}>
              Nomor telepon (opsional)
            </label>
            <input
              id="lender-phone"
              type="tel"
              placeholder="0812..."
              {...register('lenderPhone')}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="lender-address" className={labelClass}>
              Alamat (opsional)
            </label>
            <textarea
              id="lender-address"
              rows={2}
              placeholder="Alamat singkat"
              {...register('lenderAddress')}
              className={inputClass}
            />
          </div>
        </div>

        <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-semibold text-foreground">
            Identitas Penerima Pinjaman
          </h3>
          <div>
            <label htmlFor="borrower-name" className={labelClass}>
              Nama lengkap *
            </label>
            <input
              id="borrower-name"
              type="text"
              placeholder="Nama penerima pinjaman"
              {...register('borrowerName')}
              className={inputClass}
            />
            {errors.borrowerName && <p className={errorClass}>{errors.borrowerName.message}</p>}
          </div>
          <div>
            <label htmlFor="borrower-phone" className={labelClass}>
              Nomor telepon (opsional)
            </label>
            <input
              id="borrower-phone"
              type="tel"
              placeholder="0812..."
              {...register('borrowerPhone')}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="borrower-address" className={labelClass}>
              Alamat (opsional)
            </label>
            <textarea
              id="borrower-address"
              rows={2}
              placeholder="Alamat singkat"
              {...register('borrowerAddress')}
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Detail Keuangan */}
      <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-5">
        <h3 className="text-base font-semibold text-foreground">
          Detail Keuangan
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="principal-amount" className={labelClass}>
              Nominal pokok *
            </label>
            <Controller
              control={control}
              name="principalAmount"
              render={({ field }) => (
                <CurrencyInput
                  id="principal-amount"
                  currency={watchedCurrency}
                  value={field.value}
                  onChange={field.onChange}
                  aria-invalid={Boolean(errors.principalAmount)}
                />
              )}
            />
            {errors.principalAmount && (
              <p className={errorClass}>{errors.principalAmount.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="additional-fee" className={labelClass}>
              Biaya tambahan (opsional)
            </label>
            <Controller
              control={control}
              name="additionalFee"
              render={({ field }) => (
                <CurrencyInput
                  id="additional-fee"
                  currency={watchedCurrency}
                  value={field.value}
                  onChange={field.onChange}
                  aria-invalid={Boolean(errors.additionalFee)}
                />
              )}
            />
            {errors.additionalFee && (
              <p className={errorClass}>{errors.additionalFee.message}</p>
            )}
          </div>

          {!isEdit && (
            <div>
              <label htmlFor="initial-payment" className={labelClass}>
                Pembayaran awal / DP (opsional)
              </label>
              <Controller
                control={control}
                name="initialPayment"
                render={({ field }) => (
                  <CurrencyInput
                    id="initial-payment"
                    currency={watchedCurrency}
                    value={field.value}
                    onChange={field.onChange}
                    aria-invalid={Boolean(errors.initialPayment)}
                  />
                )}
              />
              {errors.initialPayment && (
                <p className={errorClass}>{errors.initialPayment.message}</p>
              )}
            </div>
          )}
        </div>

        {/* Auto-calculated summary strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#F5F5F7] dark:bg-white/[0.04]">
          <div>
            <p className="text-xs text-muted-foreground">Total kewajiban</p>
            <p className="mt-1 text-lg font-bold text-foreground tabular-nums">
              {formatCurrency(totalObligation, watchedCurrency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">
              {isEdit ? 'Sudah dibayar' : 'Pembayaran awal'}
            </p>
            <p className="mt-1 text-lg font-bold text-[#16A34A] dark:text-[#30D158] tabular-nums">
              {formatCurrency(effectivePaid, watchedCurrency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Sisa kewajiban</p>
            <p className="mt-1 text-lg font-bold text-primary tabular-nums">
              {formatCurrency(remainingObligation, watchedCurrency)}
            </p>
          </div>
        </div>

        <div className="space-y-4 pt-1 border-t border-border">
          <PaymentChannelSelect
            label="Bank / E-Wallet pembayaran"
            value={paymentChannel}
            onChange={(next) => {
              setPaymentChannel(next);
              setValue('paymentMethod', channelToPaymentMethod(next));
            }}
          />

          <div>
            <label htmlFor="agreement-notes" className={labelClass}>
              Catatan kesepakatan (opsional)
            </label>
            <input
              id="agreement-notes"
              type="text"
              placeholder="Contoh: Dikembalikan bertahap atau sesuai kesepakatan"
              {...register('agreementNotes')}
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Bukti Transaksi with Drag & Drop, Category, Caption, Date, Replace & Zoom */}
      <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-foreground">
              Bukti Transaksi (Opsional)
            </h3>
            <p className="text-xs text-muted-foreground">
              Seret & lepas atau pilih foto JPG, PNG, WebP, atau dokumen PDF (maks. 5 MB/file). Rasio gambar dijaga utuh tanpa terpotong.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Jenis lampiran"
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value as AttachmentCategory)}
              className="px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground"
            >
              {ATTACHMENT_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-secondary text-foreground hover:bg-accent transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {isUploading ? 'Memproses...' : 'Unggah Bukti'}
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="hidden"
          onChange={handleFileChange}
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="hidden"
          onChange={handleReplaceFile}
        />

        {/* Drag & Drop Dropzone */}
        <button
          type="button"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={async (e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = Array.from(e.dataTransfer.files || []);
            await processFiles(dropped);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`w-full py-7 px-4 rounded-2xl border border-dashed flex flex-col items-center justify-center gap-1.5 transition-colors ${
            isDragging
              ? 'border-primary bg-primary/[0.06] text-primary'
              : 'border-black/[0.15] dark:border-white/[0.18] text-muted-foreground hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
          }`}
        >
          <Paperclip className="w-5 h-5" />
          <span className="text-xs font-medium">
            {isDragging
              ? 'Lepaskan file di sini untuk melampirkan'
              : 'Seret file ke sini atau klik untuk memilih foto / PDF'}
          </span>
        </button>

        {attachments.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="rounded-2xl border border-border overflow-hidden bg-[#F5F5F7] dark:bg-white/[0.04] flex flex-col"
              >
                {att.type.startsWith('image/') && att.dataUrl ? (
                  <button
                    type="button"
                    onClick={() => setZoomAttachment(att)}
                    aria-label={`Perbesar ${att.name}`}
                    className="group relative h-44 w-full bg-white flex items-center justify-center p-2 overflow-hidden"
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
                  <div className="h-44 w-full flex flex-col items-center justify-center gap-1.5 text-muted-foreground bg-background/60">
                    <FileText className="w-8 h-8" />
                    <span className="text-xs font-medium">
                      {att.type === 'application/pdf' ? 'Dokumen PDF' : 'Lampiran'}
                    </span>
                  </div>
                )}

                <div className="p-3 space-y-2.5 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {att.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {getAttachmentCategoryLabel(att.category)} · {formatFileSize(att.size)}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setReplacingId(att.id);
                          replaceInputRef.current?.click();
                        }}
                        aria-label={`Ganti lampiran ${att.name}`}
                        title="Ganti file"
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeAttachment(att.id)}
                        aria-label={`Hapus lampiran ${att.name}`}
                        title="Hapus file"
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-[#E5484D] hover:bg-[#E5484D]/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 mt-auto">
                    <input
                      type="text"
                      value={att.caption || ''}
                      onChange={(e) => updateAttachmentMeta(att.id, { caption: e.target.value })}
                      placeholder="Keterangan bukti (opsional)"
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-border bg-background text-foreground"
                    />
                    <input
                      type="date"
                      value={att.proofDate || ''}
                      onChange={(e) => updateAttachmentMeta(att.id, { proofDate: e.target.value })}
                      aria-label={`Tanggal bukti ${att.name}`}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-border bg-background text-foreground tabular-nums"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Submit Bar */}
      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-5 py-3 rounded-2xl bg-black/[0.05] dark:bg-white/[0.08] text-sm font-medium text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors"
        >
          Batal
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold transition-colors"
        >
          <Save className="w-4 h-4" />
          {isEdit ? 'Simpan Perubahan' : 'Simpan Transaksi'}
        </button>
      </div>

      <ImageLightbox
        attachment={zoomAttachment}
        onClose={() => setZoomAttachment(null)}
      />
    </form>
  );
}
