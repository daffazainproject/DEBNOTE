export type TransactionType = 'UTANG' | 'PIUTANG';

export type PaymentMethod =
  | 'Tunai'
  | 'Transfer Bank'
  | 'QRIS'
  | 'E-Wallet'
  | 'Lainnya';

export type TransactionStatus =
  | 'Belum Dibayar'
  | 'Dibayar Sebagian'
  | 'Lunas'
  | 'Jatuh Tempo';

export type PaymentStatus =
  | 'Belum Dibayar'
  | 'Dibayar Sebagian'
  | 'Lunas';

export type DueStatus =
  | 'Belum Jatuh Tempo'
  | 'Jatuh Tempo Hari Ini'
  | 'Terlambat'
  | 'Tidak Memiliki Tenggat';

export type CurrencyCode = 'IDR' | 'USD' | 'SGD' | 'MYR' | 'EUR';

export type AttachmentCategory =
  | 'pemberian'
  | 'transfer'
  | 'kuitansi'
  | 'cicilan'
  | 'pelunasan'
  | 'dokumen';

export interface PartyInfo {
  name: string;
  phone?: string;
  address?: string;
}

export interface Attachment {
  id: string;
  name: string;
  type: string;
  size: number;
  dataUrl: string;
  uploadedAt: string;
  category?: AttachmentCategory;
  caption?: string;
  proofDate?: string;
}

export interface SignatureData {
  imageDataUrl: string;
  signerName: string;
  signedAt: string;
}

export type PaymentChannelCategory =
  | 'bank_nasional'
  | 'bank_syariah'
  | 'bank_digital'
  | 'bank_daerah'
  | 'ewallet'
  | 'tunai'
  | 'lainnya';

export interface PaymentChannelInfo {
  providerId: string;
  providerName: string;
  category: PaymentChannelCategory;
  accountNumber?: string;
  phoneNumber?: string;
  accountHolder?: string;
}

export interface PaymentRecord {
  id: string;
  paymentNumber: string; // PAY-001
  transactionId: string;
  date: string; // YYYY-MM-DD
  amount: number;
  method: PaymentMethod;
  paymentChannel?: PaymentChannelInfo;
  payerName: string;
  referenceNumber?: string;
  notes?: string;
  attachment?: Attachment | null;
  createdAt: string;
}

export type MateraiType = 'fisik' | 'emeterai';

export interface Transaction {
  id: string;
  transactionNumber: string; // TRX-0001
  type: TransactionType;
  date: string; // YYYY-MM-DD (Tanggal Pinjam)
  dueDate: string; // YYYY-MM-DD or '' when omitted (opsional)
  title: string;
  purpose?: string; // Keperluan transaksi
  description?: string;
  currency: CurrencyCode;
  lender: PartyInfo;
  borrower: PartyInfo;
  principalAmount: number;
  additionalFee: number;
  paymentMethod: PaymentMethod;
  paymentChannel?: PaymentChannelInfo;
  agreementNotes?: string;
  useMaterai?: boolean;
  materaiType?: MateraiType;
  materaiSerial?: string;
  attachments: Attachment[];
  payments: PaymentRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface BankInfo {
  providerId?: string;
  category?: PaymentChannelCategory;
  bankName: string;
  accountNumber: string;
  phoneNumber?: string;
  accountHolder: string;
}

export interface SessionSettings {
  theme: 'light' | 'dark';
  defaultCurrency: CurrencyCode;
  bankInfo: BankInfo;
  paymentInstructions: string;
  lenderSignature?: SignatureData | null;
  borrowerSignature?: SignatureData | null;
}

export interface TransactionMetrics {
  totalObligation: number;
  totalPaid: number;
  remaining: number;
  progressPercent: number;
  status: TransactionStatus; // Primary status used for filters & badges
  paymentStatus: PaymentStatus; // Separated payment state
  dueStatus: DueStatus; // Separated due date state
  hasDueDate: boolean;
  isOverdue: boolean;
  daysOverdue: number;
  daysUntilDue: number | null;
  settledDate: string | null; // Date of final payment settling obligation to 0
}

export interface DashboardSummary {
  totalDebt: number; // Total Utang (total obligation)
  totalReceivable: number; // Total Piutang (total obligation)
  totalPayments: number; // Total Pembayaran
  remainingDebt: number; // Sisa Utang
  remainingReceivable: number; // Sisa Piutang
  activeCount: number; // Belum lunas
  paidCount: number; // Lunas
  overdueCount: number; // Terlambat (belum lunas & lewat tanggal)
  totalObligationAll: number;
  overallProgressPercent: number;
  upcomingDue: Array<{ transaction: Transaction; metrics: TransactionMetrics }>;
  recentTransactions: Array<{ transaction: Transaction; metrics: TransactionMetrics }>;
}

export interface PdfExportToggles {
  includeCharts: boolean;
  includePayments: boolean;
  includeAttachments: boolean;
  includeSignatures: boolean;
  includeNotes: boolean;
  includeContactInfo: boolean;
}

export type NavTab =
  | 'ringkasan'
  | 'catat'
  | 'daftar'
  | 'pembayaran'
  | 'dokumen'
  | 'pengaturan'
  | 'detail';

export type PdfDocType =
  | 'detail' // Laporan Transaksi Lengkap
  | 'tagihan' // Surat Tagihan
  | 'kuitansi' // Kuitansi Pembayaran
  | 'pelunasan' // Surat Keterangan Pelunasan
  | 'riwayat' // Laporan Riwayat Cicilan
  | 'laporan' // Rekap Seluruh Utang dan Piutang
  | 'lengkap'; // Rekap Lengkap Beserta Bukti
