import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppMessage,
  calculateDashboardSummary,
  calculateRemainingAfterPayment,
  calculateTransactionMetrics,
  formatCurrency,
  formatDateId,
  generatePaymentNumber,
  generateTransactionNumber,
  getPdfFilename,
  getStatusLabel,
  terbilang,
  validatePaymentAmount,
} from './finance';
import {
  channelToPaymentMethod,
  formatChannelLabel,
  getProviderById,
} from '../data/providers';
import type { Transaction } from '../types/debt';

function makeTrx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'trx-1',
    transactionNumber: 'TRX-0001',
    type: 'PIUTANG',
    date: '2026-12-01',
    dueDate: '2026-12-25',
    title: 'Pinjaman Modal Usaha',
    purpose: 'Modal stok barang',
    description: 'Modal stok barang',
    currency: 'IDR',
    lender: { name: 'Andi Wijaya', phone: '08123456789' },
    borrower: { name: 'Budi Santoso', phone: '08198765432' },
    principalAmount: 1_500_000,
    additionalFee: 50_000,
    paymentMethod: 'Transfer Bank',
    agreementNotes: 'Dicicil 3x',
    attachments: [],
    payments: [],
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

test('formatCurrency formats currencies cleanly', () => {
  assert.equal(formatCurrency(1_500_000), 'Rp1.500.000');
  assert.equal(formatCurrency(0), 'Rp0');
  assert.equal(formatCurrency(25_000, 'IDR'), 'Rp25.000');
  assert.equal(formatCurrency(250, 'USD'), '$250');
  assert.equal(formatCurrency(NaN), 'Rp0');
});

test('generateTransactionNumber and generatePaymentNumber increment sequentially', () => {
  assert.equal(generateTransactionNumber([]), 'TRX-0001');
  assert.equal(
    generateTransactionNumber([{ transactionNumber: 'TRX-0001' }, { transactionNumber: 'TRX-0009' }]),
    'TRX-0010'
  );
  assert.equal(generatePaymentNumber([]), 'PAY-001');
  assert.equal(
    generatePaymentNumber([{ paymentNumber: 'PAY-001' }, { paymentNumber: 'PAY-004' }]),
    'PAY-005'
  );
});

test('Scenario 1-2 & 8: separated paymentStatus and dueStatus including due today, overdue, and no due date', () => {
  // Unpaid future due date
  const unpaid = calculateTransactionMetrics(makeTrx({ dueDate: '2026-12-25' }), '2026-12-20');
  assert.equal(unpaid.totalObligation, 1_550_000);
  assert.equal(unpaid.totalPaid, 0);
  assert.equal(unpaid.remaining, 1_550_000);
  assert.equal(unpaid.paymentStatus, 'Belum Dibayar');
  assert.equal(unpaid.dueStatus, 'Belum Jatuh Tempo');
  assert.equal(unpaid.hasDueDate, true);
  assert.equal(unpaid.daysUntilDue, 5);
  assert.equal(unpaid.settledDate, null);

  // Due today
  const dueToday = calculateTransactionMetrics(makeTrx({ dueDate: '2026-12-20' }), '2026-12-20');
  assert.equal(dueToday.paymentStatus, 'Belum Dibayar');
  assert.equal(dueToday.dueStatus, 'Jatuh Tempo Hari Ini');
  assert.equal(dueToday.isOverdue, false);
  assert.equal(dueToday.daysUntilDue, 0);

  // Optional empty due date
  const noDue = calculateTransactionMetrics(makeTrx({ dueDate: '' }), '2026-12-20');
  assert.equal(noDue.hasDueDate, false);
  assert.equal(noDue.dueStatus, 'Tidak Memiliki Tenggat');
  assert.equal(noDue.daysUntilDue, null);
  assert.equal(noDue.isOverdue, false);
  assert.equal(formatDateId(noDue.hasDueDate ? '2026-12-20' : ''), 'Tanpa tenggat');

  // Overdue unpaid
  const overdue = calculateTransactionMetrics(makeTrx({ dueDate: '2026-12-10' }), '2026-12-20');
  assert.equal(overdue.status, 'Jatuh Tempo');
  assert.equal(overdue.dueStatus, 'Terlambat');
  assert.equal(overdue.isOverdue, true);
  assert.equal(overdue.daysOverdue, 10);

  // Partial + overdue
  const partialOverdue = calculateTransactionMetrics(
    makeTrx({
      dueDate: '2026-12-15',
      payments: [
        {
          id: 'p1',
          paymentNumber: 'PAY-001',
          transactionId: 'trx-1',
          date: '2026-12-05',
          amount: 550_000,
          method: 'Transfer Bank',
          payerName: 'Budi',
          createdAt: '2026-12-05T10:00:00.000Z',
        },
      ],
    }),
    '2026-12-20'
  );
  assert.equal(partialOverdue.paymentStatus, 'Dibayar Sebagian');
  assert.equal(partialOverdue.dueStatus, 'Terlambat');
  assert.equal(partialOverdue.totalPaid, 550_000);
  assert.equal(partialOverdue.remaining, 1_000_000);
  assert.equal(partialOverdue.daysOverdue, 5);
  assert.match(getStatusLabel(partialOverdue), /Dibayar Sebagian — Terlambat 5 hr/);
});

test('Scenario 3 & 5: 3-step installments settle to Lunas with settledDate, and deletion recalculates cleanly', () => {
  const basePayments = [
    {
      id: 'p1',
      paymentNumber: 'PAY-001',
      transactionId: 'trx-1',
      date: '2026-12-05',
      amount: 500_000,
      method: 'Tunai' as const,
      payerName: 'Budi',
      createdAt: '2026-12-05T09:00:00.000Z',
    },
    {
      id: 'p2',
      paymentNumber: 'PAY-002',
      transactionId: 'trx-1',
      date: '2026-12-10',
      amount: 550_000,
      method: 'Transfer Bank' as const,
      payerName: 'Budi',
      createdAt: '2026-12-10T09:00:00.000Z',
    },
    {
      id: 'p3',
      paymentNumber: 'PAY-003',
      transactionId: 'trx-1',
      date: '2026-12-18',
      amount: 500_000,
      method: 'QRIS' as const,
      payerName: 'Budi',
      createdAt: '2026-12-18T09:00:00.000Z',
    },
  ];

  const trxFull = makeTrx({ payments: basePayments });
  const mFull = calculateTransactionMetrics(trxFull, '2026-12-20');
  assert.equal(mFull.paymentStatus, 'Lunas');
  assert.equal(mFull.remaining, 0);
  assert.equal(mFull.progressPercent, 100);
  assert.equal(mFull.isOverdue, false);
  assert.equal(mFull.settledDate, '2026-12-18');
  assert.equal(calculateRemainingAfterPayment(trxFull, 'p1'), 1_050_000);
  assert.equal(calculateRemainingAfterPayment(trxFull, 'p2'), 500_000);
  assert.equal(calculateRemainingAfterPayment(trxFull, 'p3'), 0);

  // Delete final payment -> reverts cleanly to Dibayar Sebagian with remaining 500_000
  const trxReverted = makeTrx({ payments: basePayments.slice(0, 2) });
  const mReverted = calculateTransactionMetrics(trxReverted, '2026-12-20');
  assert.equal(mReverted.paymentStatus, 'Dibayar Sebagian');
  assert.equal(mReverted.remaining, 500_000);
  assert.equal(mReverted.settledDate, null);
});

test('Scenario 4: validatePaymentAmount blocks zero, negative, NaN, overpayment, and payments on settled trx', () => {
  assert.equal(validatePaymentAmount(0, 500_000).valid, false);
  assert.equal(validatePaymentAmount(-10_000, 500_000).valid, false);
  assert.equal(validatePaymentAmount(NaN, 500_000).valid, false);
  assert.equal(validatePaymentAmount(600_000, 500_000).valid, false);
  assert.equal(validatePaymentAmount(100_000, 0).valid, false);
  assert.equal(validatePaymentAmount(500_000, 500_000).valid, true);
});

test('terbilang converts Indonesian numbers accurately', () => {
  assert.equal(terbilang(0), 'Nol Rupiah');
  assert.equal(terbilang(1500), 'Seribu Lima Ratus Rupiah');
  assert.equal(terbilang(1_500_000), 'Satu Juta Lima Ratus Ribu Rupiah');
  assert.equal(terbilang(11_250), 'Sebelas Ribu Dua Ratus Lima Puluh Rupiah');
});

test('calculateDashboardSummary aggregates debt, receivable, payments, and excludes no-due transactions from upcomingDue', () => {
  const t1 = makeTrx({
    id: '1',
    type: 'PIUTANG',
    principalAmount: 1_000_000,
    additionalFee: 0,
    dueDate: '2026-12-18',
    payments: [
      {
        id: 'p1',
        paymentNumber: 'PAY-001',
        transactionId: '1',
        date: '2026-12-02',
        amount: 400_000,
        method: 'Tunai',
        payerName: 'Budi',
        createdAt: '2026-12-02T00:00:00.000Z',
      },
    ],
  });
  const t2 = makeTrx({
    id: '2',
    transactionNumber: 'TRX-0002',
    type: 'UTANG',
    principalAmount: 500_000,
    additionalFee: 0,
    dueDate: '2026-12-30',
    payments: [
      {
        id: 'p2',
        paymentNumber: 'PAY-001',
        transactionId: '2',
        date: '2026-12-03',
        amount: 500_000,
        method: 'QRIS',
        payerName: 'Andi',
        createdAt: '2026-12-03T00:00:00.000Z',
      },
    ],
  });
  const t3NoDue = makeTrx({
    id: '3',
    transactionNumber: 'TRX-0003',
    type: 'UTANG',
    principalAmount: 200_000,
    additionalFee: 0,
    dueDate: '',
  });

  const summary = calculateDashboardSummary([t1, t2, t3NoDue], '2026-12-20');
  assert.equal(summary.totalReceivable, 1_000_000);
  assert.equal(summary.totalDebt, 700_000);
  assert.equal(summary.totalPayments, 900_000);
  assert.equal(summary.remainingReceivable, 600_000);
  assert.equal(summary.remainingDebt, 200_000);
  assert.equal(summary.activeCount, 2);
  assert.equal(summary.paidCount, 1);
  assert.equal(summary.overdueCount, 1);
  assert.equal(summary.upcomingDue.length, 1);
  assert.equal(summary.upcomingDue[0].transaction.id, '1');
});

test('buildWhatsAppMessage and getPdfFilename match updated professional format', () => {
  const trx = makeTrx();
  const metrics = calculateTransactionMetrics(trx, '2026-12-20');
  const msg = buildWhatsAppMessage(trx, metrics);
  assert.match(msg, /Halo Budi Santoso,/);
  assert.match(msg, /TRX-0001/);
  assert.match(msg, /Rp1\.550\.000/);

  assert.equal(getPdfFilename('laporan'), 'Rekap-Utang-Piutang.pdf');
  assert.equal(getPdfFilename('lengkap'), 'Rekap-Lengkap-Beserta-Bukti.pdf');
  assert.equal(getPdfFilename('detail', trx), 'Laporan-Transaksi-TRX-0001.pdf');
  assert.equal(getPdfFilename('tagihan', trx), 'Tagihan-TRX-0001.pdf');
  assert.equal(getPdfFilename('riwayat', trx), 'Riwayat-Cicilan-TRX-0001.pdf');
  assert.equal(getPdfFilename('pelunasan', trx), 'Pelunasan-TRX-0001.pdf');
  assert.equal(
    getPdfFilename('kuitansi', trx, {
      id: 'p1',
      paymentNumber: 'PAY-001',
      transactionId: 'trx-1',
      date: '2026-12-05',
      amount: 100_000,
      method: 'Tunai',
      payerName: 'Budi',
      createdAt: '2026-12-05T00:00:00.000Z',
    }),
    'Kuitansi-TRX-0001-PAY-001.pdf'
  );
});

test('providers directory supports national, syariah/Muhammadiyah, digital, BPD, and e-wallets plus optional due date', () => {
  const bsi = getProviderById('bsi');
  const matahari = getProviderById('bprs_matahari');
  const gopay = getProviderById('gopay');
  const bjb = getProviderById('bjb');
  const jago = getProviderById('jago');

  assert.equal(bsi?.category, 'bank_syariah');
  assert.equal(matahari?.category, 'bank_syariah');
  assert.equal(gopay?.category, 'ewallet');
  assert.equal(bjb?.category, 'bank_daerah');
  assert.equal(jago?.category, 'bank_digital');

  const walletChannel = {
    providerId: 'gopay',
    providerName: 'GoPay',
    category: 'ewallet' as const,
    phoneNumber: '081234567890',
  };
  assert.equal(channelToPaymentMethod(walletChannel), 'E-Wallet');
  assert.equal(formatChannelLabel(walletChannel), 'GoPay · 081234567890');

  const noDueTrx = makeTrx({ dueDate: '', paymentChannel: walletChannel });
  const msg = buildWhatsAppMessage(noDueTrx, calculateTransactionMetrics(noDueTrx, '2026-12-20'));
  assert.match(msg, /Tanggal Pinjam:/);
  assert.doesNotMatch(msg, /Jatuh Tempo:/);
  assert.match(msg, /GoPay \(081234567890\)/);
});
