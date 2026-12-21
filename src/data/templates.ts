import type { MateraiType, TransactionType } from '../types/debt';

export interface TransactionTemplate {
  id: string;
  type: TransactionType;
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
  titleId: string;
  titleEn: string;
  purposeId: string;
  purposeEn: string;
  notesId: string;
  notesEn: string;
  suggestedDays?: number;
  suggestedMaterai?: boolean;
  materaiType?: MateraiType;
}

export const TRANSACTION_TEMPLATES: TransactionTemplate[] = [
  {
    id: 'modal_usaha',
    type: 'PIUTANG',
    labelId: 'Modal Usaha',
    labelEn: 'Business Capital',
    descId: 'Pinjaman modal dengan opsi materai',
    descEn: 'Capital lending with duty stamp option',
    titleId: 'Pinjaman Modal Usaha',
    titleEn: 'Business Capital Loan',
    purposeId: 'Modal operasional usaha',
    purposeEn: 'Business working capital',
    notesId: 'Dikembalikan sesuai kesepakatan bertahap atau sekaligus.',
    notesEn: 'Repaid in installments or lump sum as agreed.',
    suggestedDays: 90,
    suggestedMaterai: true,
    materaiType: 'fisik',
  },
  {
    id: 'pinjaman_pribadi',
    type: 'PIUTANG',
    labelId: 'Pinjaman Pribadi',
    labelEn: 'Personal Loan',
    descId: 'Pencatatan cepat antar kerabat',
    descEn: 'Fast record between individuals',
    titleId: 'Pinjaman Pribadi',
    titleEn: 'Personal Loan',
    purposeId: 'Keperluan pribadi',
    purposeEn: 'Personal needs',
    notesId: 'Pengembalian dilakukan sesuai kesepakatan kedua pihak.',
    notesEn: 'Repayment scheduled as mutually agreed.',
    suggestedMaterai: false,
  },
  {
    id: 'talangan',
    type: 'PIUTANG',
    labelId: 'Talangan / Patungan',
    labelEn: 'Shared Expense',
    descId: 'Biaya bersama atau dana talangan',
    descEn: 'Split bill or reimbursed advance',
    titleId: 'Dana Talangan Bersama',
    titleEn: 'Shared Expense Advance',
    purposeId: 'Patungan & penggantian biaya',
    purposeEn: 'Bill sharing and reimbursement',
    notesId: 'Dilunasi setelah rekap tagihan diterima.',
    notesEn: 'Settled upon receipt of expense summary.',
    suggestedMaterai: false,
  },
  {
    id: 'dp_proyek',
    type: 'PIUTANG',
    labelId: 'DP / Termin Proyek',
    labelEn: 'Project Milestone',
    descId: 'Tagihan pekerjaan atau kontrak',
    descEn: 'Service invoice or contract term',
    titleId: 'Tagihan Termin Proyek',
    titleEn: 'Project Milestone Payment',
    purposeId: 'Pembayaran pekerjaan / jasa',
    purposeEn: 'Service or deliverable payment',
    notesId: 'Pembayaran dilakukan per termin sesuai progres.',
    notesEn: 'Paid per milestone upon delivery.',
    suggestedDays: 30,
    suggestedMaterai: true,
    materaiType: 'emeterai',
  },
  {
    id: 'utang_usaha',
    type: 'UTANG',
    labelId: 'Utang Supplier',
    labelEn: 'Supplier Payable',
    descId: 'Pembelian barang tempo',
    descEn: 'Deferred goods or inventory purchase',
    titleId: 'Pembelian Barang Supplier',
    titleEn: 'Supplier Inventory Payable',
    purposeId: 'Pengadaan stok barang',
    purposeEn: 'Inventory procurement',
    notesId: 'Pembayaran melalui transfer sesuai faktur.',
    notesEn: 'Settled by transfer per invoice.',
    suggestedDays: 30,
    suggestedMaterai: false,
  },
  {
    id: 'sewa_kontrakan',
    type: 'UTANG',
    labelId: 'Sewa & Kontrakan',
    labelEn: 'Rent & Lease',
    descId: 'Kewajiban sewa properti / alat',
    descEn: 'Property or equipment rental',
    titleId: 'Pembayaran Sewa',
    titleEn: 'Lease Payment',
    purposeId: 'Sewa tempat / peralatan',
    purposeEn: 'Property or equipment lease',
    notesId: 'Berlaku sesuai periode perjanjian sewa.',
    notesEn: 'Valid for the agreed lease term.',
    suggestedDays: 30,
    suggestedMaterai: true,
    materaiType: 'fisik',
  },
  {
    id: 'pembelian_cicilan',
    type: 'UTANG',
    labelId: 'Cicilan Pembelian',
    labelEn: 'Purchase Installment',
    descId: 'Pembelian barang dibayar bertahap',
    descEn: 'Asset paid across installments',
    titleId: 'Cicilan Pembelian Barang',
    titleEn: 'Purchase Installment Plan',
    purposeId: 'Pembayaran bertahap',
    purposeEn: 'Installment repayment',
    notesId: 'Cicilan dibayarkan rutin sesuai nominal disepakati.',
    notesEn: 'Regular installments as agreed.',
    suggestedMaterai: false,
  },
  {
    id: 'pendidikan',
    type: 'UTANG',
    labelId: 'Biaya Pendidikan',
    labelEn: 'Education Fee',
    descId: 'Pencatatan dana pendidikan',
    descEn: 'Tuition or course payment record',
    titleId: 'Pinjaman Biaya Pendidikan',
    titleEn: 'Education Fee Advance',
    purposeId: 'Biaya pendidikan / pelatihan',
    purposeEn: 'Tuition or training expenses',
    notesId: 'Dikembalikan setelah dana tersedia atau bertahap.',
    notesEn: 'Repaid gradually or when funds are available.',
    suggestedMaterai: false,
  },
];

export const QUICK_AMOUNTS_IDR: Array<{ label: string; amount: number }> = [
  { label: '+50rb', amount: 50_000 },
  { label: '+100rb', amount: 100_000 },
  { label: '+500rb', amount: 500_000 },
  { label: '+1jt', amount: 1_000_000 },
  { label: '+5jt', amount: 5_000_000 },
];

export const QUICK_AMOUNTS_FX: Array<{ label: string; amount: number }> = [
  { label: '+10', amount: 10 },
  { label: '+50', amount: 50 },
  { label: '+100', amount: 100 },
  { label: '+500', amount: 500 },
  { label: '+1k', amount: 1_000 },
];
