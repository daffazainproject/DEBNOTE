import type {
  CurrencyCode,
  DashboardSummary,
  DueStatus,
  PaymentRecord,
  PaymentStatus,
  PdfDocType,
  Transaction,
  TransactionMetrics,
  TransactionStatus,
} from '../types/debt';

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const date = parseIsoDateLocal(isoDate);
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDateLocal(isoDate: string): Date {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'IDR'): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  const formattedAbs = Math.abs(safeAmount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = safeAmount < 0 ? '-' : '';

  switch (currency) {
    case 'IDR':
      return `${sign}Rp${formattedAbs}`;
    case 'USD':
      return `${sign}$${formattedAbs}`;
    case 'SGD':
      return `${sign}S$${formattedAbs}`;
    case 'MYR':
      return `${sign}RM${formattedAbs}`;
    case 'EUR':
      return `${sign}€${formattedAbs}`;
    default:
      return `${sign}Rp${formattedAbs}`;
  }
}

export function parseCurrencyDigits(raw: string): number {
  const cleaned = raw.replace(/[^0-9]/g, '');
  if (!cleaned) return 0;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : 0;
}

export function formatDigitsWithDots(value: number | string): string {
  const num =
    typeof value === 'string' ? parseCurrencyDigits(value) : Math.max(0, Math.round(value));
  if (num === 0 && value === '') return '';
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTHS_ID_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatDateId(isoDate: string | null | undefined, short = false): string {
  if (!isoDate) return 'Tanpa tenggat';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const [y, m, d] = parts;
  const monthName = (short ? MONTHS_ID_SHORT : MONTHS_ID)[m - 1] ?? '';
  return `${d} ${monthName} ${y}`;
}

export function diffDaysLocal(fromIso: string, toIso: string): number {
  const from = parseIsoDateLocal(fromIso);
  const to = parseIsoDateLocal(toIso);
  const msPerDay = 86_400_000;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function generateTransactionNumber(existing: Array<{ transactionNumber: string }>): string {
  let maxNum = 0;
  for (const item of existing) {
    const match = item.transactionNumber.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `TRX-${String(maxNum + 1).padStart(4, '0')}`;
}

export function generatePaymentNumber(payments: Array<{ paymentNumber: string }>): string {
  let maxNum = 0;
  for (const item of payments) {
    const match = item.paymentNumber.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `PAY-${String(maxNum + 1).padStart(3, '0')}`;
}

export function sortPaymentsChronological(payments: PaymentRecord[]): PaymentRecord[] {
  return [...(payments || [])].sort((a, b) => {
    const d = (a.date || '').localeCompare(b.date || '');
    return d !== 0 ? d : (a.createdAt || '').localeCompare(b.createdAt || '');
  });
}

export function calculateTransactionMetrics(
  transaction: Pick<Transaction, 'principalAmount' | 'additionalFee' | 'payments' | 'dueDate'>,
  referenceDateIso: string = todayIso()
): TransactionMetrics {
  const principal = Math.max(0, Number.isFinite(Number(transaction.principalAmount)) ? Number(transaction.principalAmount) : 0);
  const fee = Math.max(0, Number.isFinite(Number(transaction.additionalFee)) ? Number(transaction.additionalFee) : 0);
  const totalObligation = principal + fee;

  const sortedPayments = sortPaymentsChronological(transaction.payments || []);
  let totalPaidRaw = 0;
  let settledDate: string | null = null;

  for (const p of sortedPayments) {
    const amt = Number.isFinite(Number(p.amount)) ? Math.max(0, Number(p.amount)) : 0;
    if (amt <= 0) continue;
    totalPaidRaw += amt;
    if (totalObligation > 0 && totalPaidRaw >= totalObligation && !settledDate) {
      settledDate = p.date || referenceDateIso;
    }
  }

  const totalPaid = Math.min(totalObligation, totalPaidRaw);
  const remaining = Math.max(0, totalObligation - totalPaid);
  const progressPercent =
    totalObligation > 0 ? Math.min(100, Math.round((totalPaid / totalObligation) * 1000) / 10) : 0;

  // Separated payment status
  let paymentStatus: PaymentStatus;
  if (totalObligation > 0 && remaining === 0) {
    paymentStatus = 'Lunas';
  } else if (totalPaid > 0 && remaining > 0) {
    paymentStatus = 'Dibayar Sebagian';
  } else {
    paymentStatus = 'Belum Dibayar';
  }

  // Separated due date status
  const hasDueDate = Boolean(transaction.dueDate && transaction.dueDate.trim().length > 0);
  let daysUntilDue: number | null = null;
  let isOverdue = false;
  let daysOverdue = 0;
  let dueStatus: DueStatus = 'Tidak Memiliki Tenggat';

  if (hasDueDate) {
    daysUntilDue = diffDaysLocal(referenceDateIso, transaction.dueDate);
    if (remaining > 0) {
      if (daysUntilDue < 0) {
        dueStatus = 'Terlambat';
        isOverdue = true;
        daysOverdue = Math.abs(daysUntilDue);
      } else if (daysUntilDue === 0) {
        dueStatus = 'Jatuh Tempo Hari Ini';
      } else {
        dueStatus = 'Belum Jatuh Tempo';
      }
    } else {
      dueStatus = 'Belum Jatuh Tempo';
    }
  }

  // Primary status for concise badges & filters (keeps backward compatibility)
  let status: TransactionStatus;
  if (paymentStatus === 'Lunas') {
    status = 'Lunas';
  } else if (paymentStatus === 'Dibayar Sebagian') {
    status = 'Dibayar Sebagian';
  } else if (isOverdue) {
    status = 'Jatuh Tempo';
  } else {
    status = 'Belum Dibayar';
  }

  return {
    totalObligation,
    totalPaid,
    remaining,
    progressPercent,
    status,
    paymentStatus,
    dueStatus,
    hasDueDate,
    isOverdue,
    daysOverdue,
    daysUntilDue,
    settledDate: paymentStatus === 'Lunas' ? settledDate : null,
  };
}

export function calculateDashboardSummary(
  transactions: Transaction[],
  referenceDateIso: string = todayIso()
): DashboardSummary {
  let totalDebt = 0;
  let totalReceivable = 0;
  let totalPayments = 0;
  let remainingDebt = 0;
  let remainingReceivable = 0;
  let activeCount = 0;
  let paidCount = 0;
  let overdueCount = 0;

  const enriched = transactions.map((transaction) => ({
    transaction,
    metrics: calculateTransactionMetrics(transaction, referenceDateIso),
  }));

  for (const { transaction, metrics } of enriched) {
    if (transaction.type === 'UTANG') {
      totalDebt += metrics.totalObligation;
      remainingDebt += metrics.remaining;
    } else {
      totalReceivable += metrics.totalObligation;
      remainingReceivable += metrics.remaining;
    }
    totalPayments += metrics.totalPaid;

    if (metrics.paymentStatus === 'Lunas') {
      paidCount += 1;
    } else {
      activeCount += 1;
      if (metrics.isOverdue) {
        overdueCount += 1;
      }
    }
  }

  const totalObligationAll = totalDebt + totalReceivable;
  const overallProgressPercent =
    totalObligationAll > 0
      ? Math.min(100, Math.round((totalPayments / totalObligationAll) * 1000) / 10)
      : 0;

  const upcomingDue = enriched
    .filter(
      ({ metrics }) =>
        metrics.remaining > 0 &&
        metrics.hasDueDate &&
        metrics.daysUntilDue !== null &&
        metrics.daysUntilDue <= 14
    )
    .sort((a, b) => (a.metrics.daysUntilDue ?? 9999) - (b.metrics.daysUntilDue ?? 9999))
    .slice(0, 6);

  const recentTransactions = [...enriched]
    .sort((a, b) => b.transaction.createdAt.localeCompare(a.transaction.createdAt))
    .slice(0, 5);

  return {
    totalDebt,
    totalReceivable,
    totalPayments,
    remainingDebt,
    remainingReceivable,
    activeCount,
    paidCount,
    overdueCount,
    totalObligationAll,
    overallProgressPercent,
    upcomingDue,
    recentTransactions,
  };
}

export function validatePaymentAmount(
  amount: number,
  remaining: number,
  currency: CurrencyCode = 'IDR'
): { valid: boolean; error?: string } {
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      valid: false,
      error: `Nominal pembayaran harus lebih dari ${formatCurrency(0, currency)}.`,
    };
  }
  if (remaining <= 0) {
    return {
      valid: false,
      error: 'Transaksi ini sudah Lunas. Sesuaikan nominal transaksi terlebih dahulu apabila ingin menambah pembayaran.',
    };
  }
  if (amount > remaining) {
    return {
      valid: false,
      error: `Nominal pembayaran melebihi sisa kewajiban (${formatCurrency(remaining, currency)}).`,
    };
  }
  return { valid: true };
}

const SATUAN = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
];

function terbilangCore(n: number): string {
  const num = Math.floor(Math.abs(n));
  if (num < 12) return SATUAN[num];
  if (num < 20) return `${terbilangCore(num - 10)} Belas`;
  if (num < 100) {
    const tens = Math.floor(num / 10);
    const rem = num % 10;
    return `${terbilangCore(tens)} Puluh${rem > 0 ? ' ' + terbilangCore(rem) : ''}`;
  }
  if (num < 200) {
    const rem = num - 100;
    return `Seratus${rem > 0 ? ' ' + terbilangCore(rem) : ''}`;
  }
  if (num < 1000) {
    const hundreds = Math.floor(num / 100);
    const rem = num % 100;
    return `${terbilangCore(hundreds)} Ratus${rem > 0 ? ' ' + terbilangCore(rem) : ''}`;
  }
  if (num < 2000) {
    const rem = num - 1000;
    return `Seribu${rem > 0 ? ' ' + terbilangCore(rem) : ''}`;
  }
  if (num < 1_000_000) {
    const thousands = Math.floor(num / 1000);
    const rem = num % 1000;
    return `${terbilangCore(thousands)} Ribu${rem > 0 ? ' ' + terbilangCore(rem) : ''}`;
  }
  if (num < 1_000_000_000) {
    const millions = Math.floor(num / 1_000_000);
    const rem = num % 1_000_000;
    return `${terbilangCore(millions)} Juta${rem > 0 ? ' ' + terbilangCore(rem) : ''}`;
  }
  if (num < 1_000_000_000_000) {
    const billions = Math.floor(num / 1_000_000_000);
    const rem = num % 1_000_000_000;
    return `${terbilangCore(billions)} Miliar${rem > 0 ? ' ' + terbilangCore(rem) : ''}`;
  }
  const trillions = Math.floor(num / 1_000_000_000_000);
  const rem = num % 1_000_000_000_000;
  return `${terbilangCore(trillions)} Triliun${rem > 0 ? ' ' + terbilangCore(rem) : ''}`;
}

export function terbilang(amount: number, currency: CurrencyCode = 'IDR'): string {
  if (!Number.isFinite(amount) || amount === 0) {
    return currency === 'IDR' ? 'Nol Rupiah' : 'Nol';
  }
  const unitMap: Record<CurrencyCode, string> = {
    IDR: 'Rupiah',
    USD: 'Dolar AS',
    SGD: 'Dolar Singapura',
    MYR: 'Ringgit Malaysia',
    EUR: 'Euro',
  };
  const prefix = amount < 0 ? 'Minus ' : '';
  return `${prefix}${terbilangCore(amount).replace(/\s+/g, ' ').trim()} ${unitMap[currency]}`;
}

export function buildWhatsAppMessage(
  transaction: Transaction,
  metrics: TransactionMetrics
): string {
  const recipientName =
    transaction.type === 'PIUTANG' ? transaction.borrower.name : transaction.lender.name;

  const channelLine = transaction.paymentChannel?.providerName
    ? [
        `Rekening / E-Wallet: ${transaction.paymentChannel.providerName}${
          transaction.paymentChannel.category === 'ewallet'
            ? transaction.paymentChannel.phoneNumber
              ? ` (${transaction.paymentChannel.phoneNumber})`
              : ''
            : transaction.paymentChannel.accountNumber
            ? ` (${transaction.paymentChannel.accountNumber})`
            : ''
        }${
          transaction.paymentChannel.accountHolder
            ? ` a.n. ${transaction.paymentChannel.accountHolder}`
            : ''
        }`,
      ]
    : [];

  return [
    `Halo ${recipientName},`,
    '',
    `Berikut informasi tagihan atas transaksi ${transaction.transactionNumber} (${transaction.title}).`,
    '',
    `Tanggal Pinjam: ${formatDateId(transaction.date)}`,
    `Total Kewajiban: ${formatCurrency(metrics.totalObligation, transaction.currency)}`,
    `Total Dibayar: ${formatCurrency(metrics.totalPaid, transaction.currency)}`,
    `Sisa Tagihan: ${formatCurrency(metrics.remaining, transaction.currency)}`,
    ...(metrics.hasDueDate ? [`Jatuh Tempo: ${formatDateId(transaction.dueDate)}`] : []),
    ...channelLine,
    '',
    'Terima kasih.',
  ].join('\n');
}

export function buildWhatsAppUrl(phone: string | undefined, message: string): string {
  const encoded = encodeURIComponent(message);
  if (!phone) {
    return `https://wa.me/?text=${encoded}`;
  }
  let digits = phone.replace(/[^0-9]/g, '');
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  }
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildTransactionSummaryText(
  transaction: Transaction,
  metrics: TransactionMetrics
): string {
  const channelSummary = transaction.paymentChannel?.providerName
    ? `${transaction.paymentChannel.providerName}${
        transaction.paymentChannel.category === 'ewallet'
          ? transaction.paymentChannel.phoneNumber
            ? ` · ${transaction.paymentChannel.phoneNumber}`
            : ''
          : transaction.paymentChannel.accountNumber
          ? ` · ${transaction.paymentChannel.accountNumber}`
          : ''
      }`
    : '';

  return [
    `Ringkasan Transaksi ${transaction.transactionNumber} (${transaction.type})`,
    `Judul: ${transaction.title}`,
    ...(transaction.purpose ? [`Keperluan: ${transaction.purpose}`] : []),
    `Tanggal Pinjam: ${formatDateId(transaction.date)}`,
    `Pemberi Pinjaman: ${transaction.lender.name}`,
    `Penerima Pinjaman: ${transaction.borrower.name}`,
    ...(channelSummary ? [`Bank / E-Wallet: ${channelSummary}`] : []),
    `Total Kewajiban: ${formatCurrency(metrics.totalObligation, transaction.currency)}`,
    `Total Dibayar: ${formatCurrency(metrics.totalPaid, transaction.currency)}`,
    `Sisa Kewajiban: ${formatCurrency(metrics.remaining, transaction.currency)}`,
    `Status: ${getStatusLabel(metrics)}`,
    ...(metrics.hasDueDate ? [`Jatuh Tempo: ${formatDateId(transaction.dueDate)}`] : []),
    ...(metrics.settledDate ? [`Tanggal Pelunasan: ${formatDateId(metrics.settledDate)}`] : []),
  ].join('\n');
}

export function calculateRemainingAfterPayment(
  transaction: Transaction,
  targetPaymentId: string
): number {
  const sorted = sortPaymentsChronological(transaction.payments);
  const totalObligation =
    Math.max(0, Number(transaction.principalAmount) || 0) +
    Math.max(0, Number(transaction.additionalFee) || 0);
  let cumulative = 0;
  for (const p of sorted) {
    cumulative += Math.max(0, Number(p.amount) || 0);
    if (p.id === targetPaymentId) {
      break;
    }
  }
  return Math.max(0, totalObligation - cumulative);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes || 0))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getPdfFilename(
  docType: PdfDocType,
  transaction?: Transaction,
  payment?: PaymentRecord
): string {
  const safeTrx = transaction?.transactionNumber ?? 'TRX';
  const safePay = payment?.paymentNumber ?? 'PAY';
  switch (docType) {
    case 'laporan':
      return 'Rekap-Utang-Piutang.pdf';
    case 'detail':
      return `Laporan-Transaksi-${safeTrx}.pdf`;
    case 'tagihan':
      return `Tagihan-${safeTrx}.pdf`;
    case 'kuitansi':
      return `Kuitansi-${safeTrx}-${safePay}.pdf`;
    case 'riwayat':
      return `Riwayat-Cicilan-${safeTrx}.pdf`;
    case 'pelunasan':
      return `Pelunasan-${safeTrx}.pdf`;
    case 'lengkap':
      return 'Rekap-Lengkap-Beserta-Bukti.pdf';
    default:
      return 'DebtNote-Dokumen.pdf';
  }
}

export function getStatusLabel(metrics: TransactionMetrics): string {
  if (metrics.paymentStatus === 'Lunas') return 'Lunas';
  if (metrics.paymentStatus === 'Dibayar Sebagian') {
    if (metrics.dueStatus === 'Terlambat') {
      return `Dibayar Sebagian — Terlambat ${metrics.daysOverdue} hr`;
    }
    if (metrics.dueStatus === 'Jatuh Tempo Hari Ini') {
      return 'Dibayar Sebagian — Jatuh Tempo Hari Ini';
    }
    return 'Dibayar Sebagian';
  }
  if (metrics.dueStatus === 'Terlambat') {
    return `Belum Dibayar — Terlambat ${metrics.daysOverdue} hr`;
  }
  if (metrics.dueStatus === 'Jatuh Tempo Hari Ini') {
    return 'Belum Dibayar — Jatuh Tempo Hari Ini';
  }
  if (metrics.dueStatus === 'Tidak Memiliki Tenggat') {
    return 'Belum Dibayar — Tanpa Tenggat';
  }
  return 'Belum Dibayar';
}

export function getAttachmentCategoryLabel(category?: string): string {
  switch (category) {
    case 'pemberian':
      return 'Bukti Pemberian Pinjaman';
    case 'transfer':
      return 'Bukti Transfer';
    case 'kuitansi':
      return 'Kuitansi';
    case 'cicilan':
      return 'Bukti Pembayaran Cicilan';
    case 'pelunasan':
      return 'Bukti Pelunasan';
    default:
      return 'Dokumen Pendukung';
  }
}
