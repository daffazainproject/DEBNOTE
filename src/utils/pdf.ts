import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PDFDocument } from 'pdf-lib';
import type {
  Attachment,
  PaymentRecord,
  PdfDocType,
  PdfExportToggles,
  SessionSettings,
  SignatureData,
  Transaction,
} from '../types/debt';
import {
  calculateDashboardSummary,
  calculateRemainingAfterPayment,
  calculateTransactionMetrics,
  formatCurrency,
  formatDateId,
  getAttachmentCategoryLabel,
  getPdfFilename,
  getStatusLabel,
  sortPaymentsChronological,
  terbilang,
  todayIso,
} from './finance';
import {
  findProviderByName,
  formatChannelLabel,
  formatChannelShort,
  getProviderById,
  hexToRgbTuple,
} from '../data/providers';

export const DEFAULT_PDF_TOGGLES: PdfExportToggles = {
  includeCharts: true,
  includePayments: true,
  includeAttachments: true,
  includeSignatures: true,
  includeNotes: true,
  includeContactInfo: true,
};

export interface GeneratePdfOptions {
  docType: PdfDocType;
  transactions: Transaction[];
  transaction?: Transaction;
  payment?: PaymentRecord;
  settings: SessionSettings;
  extraNotes?: string;
  toggles?: Partial<PdfExportToggles>;
  lang?: 'id' | 'en';
}

export interface GeneratedPdfResult {
  blob: Blob;
  url: string;
  filename: string;
  pageCount: number;
  warnings: string[];
}

// Vercel Monochrome Print-Friendly Palette aligned strictly with website design tokens
const PRIMARY_INK: [number, number, number] = [9, 9, 11]; // #09090B
const INK_SECONDARY: [number, number, number] = [102, 102, 102]; // #666666
const INK_MUTED: [number, number, number] = [142, 142, 147];
const HAIRLINE: [number, number, number] = [228, 228, 231]; // #E4E4E7
const SURFACE_SOFT: [number, number, number] = [245, 245, 247]; // #F5F5F7
const SURFACE_ALT: [number, number, number] = [250, 250, 250]; // #FAFAFA
const COLOR_SUCCESS: [number, number, number] = [22, 163, 74]; // #16A34A
const COLOR_SUCCESS_BG: [number, number, number] = [240, 253, 244];
const COLOR_WARNING: [number, number, number] = [217, 119, 6]; // #D97706
const COLOR_WARNING_BG: [number, number, number] = [255, 251, 235];
const COLOR_DANGER: [number, number, number] = [229, 72, 77]; // #E5484D
const COLOR_DANGER_BG: [number, number, number] = [254, 242, 242];
const WHITE: [number, number, number] = [255, 255, 255];

const PAGE_MARGIN = 16;

interface AttachmentEntry {
  proofIndex: number;
  label: string;
  transactionNumber: string;
  transactionDate: string;
  paymentNumber?: string;
  paymentAmountText?: string;
  attachment: Attachment;
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const maybe = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  return maybe?.finalY ?? fallback;
}

function getStatusColor(status: string): [number, number, number] {
  if (status === 'Lunas') return COLOR_SUCCESS;
  if (status === 'Jatuh Tempo' || status === 'Terlambat') return COLOR_DANGER;
  if (status === 'Dibayar Sebagian' || status === 'Jatuh Tempo Hari Ini') return COLOR_WARNING;
  return PRIMARY_INK;
}

function ensureSpace(doc: jsPDF, y: number, requiredHeight: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (y + requiredHeight > pageHeight - 20) {
    doc.addPage();
    return 18;
  }
  return y;
}

/**
 * Vector DN rounded-square logo matching the DebtNote web sidebar/header mark.
 */
function drawLogoMark(doc: jsPDF, x: number, y: number, size = 10): void {
  doc.setFillColor(...PRIMARY_INK);
  doc.roundedRect(x, y, size, size, 2.2, 2.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(size * 0.85);
  doc.setTextColor(...WHITE);
  doc.text('DN', x + size / 2, y + size * 0.67, { align: 'center' });
}

function drawHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  docNumber: string,
  issuedDate: string,
  statusBadge?: { label: string; color: [number, number, number]; bg: [number, number, number] }
): number {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Crisp top brand bar
  doc.setFillColor(...PRIMARY_INK);
  doc.rect(0, 0, pageWidth, 2.2, 'F');

  // Vector logo + brand title
  drawLogoMark(doc, PAGE_MARGIN, 11.5, 10.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...PRIMARY_INK);
  doc.text('DebtNote', PAGE_MARGIN + 13.5, 16.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...INK_SECONDARY);
  const subtitleBrand =
    (doc as unknown as { __debtNoteLang?: 'id' | 'en' }).__debtNoteLang === 'en'
      ? 'Debt & Receivable Record Document'
      : 'Dokumen Pencatatan & Penagihan Utang-Piutang';
  doc.text(subtitleBrand, PAGE_MARGIN + 13.5, 20.8);

  // Right document metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...PRIMARY_INK);
  doc.text(docNumber, pageWidth - PAGE_MARGIN, 16.2, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...INK_SECONDARY);
  const printLabel =
    (doc as unknown as { __debtNoteLang?: 'id' | 'en' }).__debtNoteLang === 'en'
      ? `Printed: ${formatDateId(issuedDate)}`
      : `Tanggal cetak: ${formatDateId(issuedDate)}`;
  doc.text(printLabel, pageWidth - PAGE_MARGIN, 20.8, {
    align: 'right',
  });

  // Divider
  doc.setDrawColor(...HAIRLINE);
  doc.setLineWidth(0.35);
  doc.line(PAGE_MARGIN, 25.5, pageWidth - PAGE_MARGIN, 25.5);

  // Document title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16.5);
  doc.setTextColor(...PRIMARY_INK);
  const maxTitleW = statusBadge ? pageWidth - PAGE_MARGIN * 2 - 48 : pageWidth - PAGE_MARGIN * 2;
  const titleLines = doc.splitTextToSize(title, maxTitleW);
  doc.text(titleLines, PAGE_MARGIN, 35);

  if (statusBadge) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    const labelW = doc.getTextWidth(statusBadge.label);
    const pillW = Math.max(24, labelW + 7);
    const pillX = pageWidth - PAGE_MARGIN - pillW;
    doc.setFillColor(...statusBadge.bg);
    doc.setDrawColor(...statusBadge.color);
    doc.setLineWidth(0.25);
    doc.roundedRect(pillX, 29.8, pillW, 7, 1.8, 1.8, 'FD');
    doc.setTextColor(...statusBadge.color);
    doc.text(statusBadge.label, pillX + pillW / 2, 34.5, { align: 'center' });
  }

  let nextY = 35 + (titleLines.length - 1) * 6.5 + 4.5;
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...INK_SECONDARY);
    const subLines = doc.splitTextToSize(subtitle, pageWidth - PAGE_MARGIN * 2);
    doc.text(subLines, PAGE_MARGIN, nextY);
    nextY += subLines.length * 4.2 + 3.5;
  } else {
    nextY += 2;
  }

  return nextY;
}

function drawSummaryBox(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  label: string,
  value: string,
  accentColor: [number, number, number] = PRIMARY_INK,
  hint?: string
): void {
  doc.setFillColor(...SURFACE_ALT);
  doc.setDrawColor(...HAIRLINE);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, width, hint ? 21 : 18, 2.2, 2.2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...INK_SECONDARY);
  doc.text(label.toUpperCase(), x + 3.5, y + 5.8);

  doc.setFont('helvetica', 'bold');
  const fitFontSize = value.length > 18 ? 8.6 : value.length > 14 ? 9.5 : 10.5;
  doc.setFontSize(fitFontSize);
  doc.setTextColor(...accentColor);
  doc.text(value, x + 3.5, y + 12.6, { maxWidth: width - 7 });

  if (hint) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...INK_MUTED);
    doc.text(hint, x + 3.5, y + 17.5, { maxWidth: width - 7 });
  }
}

function drawSectionHeading(doc: jsPDF, title: string, y: number, letter?: string): number {
  const safeY = ensureSpace(doc, y, 22);
  const full = letter ? `${letter}. ${title}` : title;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...PRIMARY_INK);
  doc.text(full.toUpperCase(), PAGE_MARGIN, safeY);
  doc.setDrawColor(...PRIMARY_INK);
  doc.setLineWidth(0.4);
  doc.line(PAGE_MARGIN, safeY + 1.8, PAGE_MARGIN + 18, safeY + 1.8);
  doc.setDrawColor(...HAIRLINE);
  doc.setLineWidth(0.2);
  doc.line(PAGE_MARGIN + 18, safeY + 1.8, doc.internal.pageSize.getWidth() - PAGE_MARGIN, safeY + 1.8);
  return safeY + 6.5;
}

function drawKeyValueRow(
  doc: jsPDF,
  x: number,
  y: number,
  label: string,
  value: string,
  labelWidth = 42,
  maxWidth = 130,
  boldValue = false
): number {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(...INK_SECONDARY);
  doc.text(label, x, y);

  doc.setFont('helvetica', boldValue ? 'bold' : 'normal');
  doc.setTextColor(...PRIMARY_INK);
  const lines = doc.splitTextToSize(value || '-', Math.max(20, maxWidth - labelWidth));
  doc.text(lines, x + labelWidth, y);
  return y + Math.max(5.0, lines.length * 4.2);
}

/**
 * Vector horizontal progress bar matching DebtNote monochrome + green Lunas cue.
 */
function drawProgressBar(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  percent: number,
  label: string
): number {
  const clamped = Math.max(0, Math.min(100, percent));
  const fillColor = clamped >= 100 ? COLOR_SUCCESS : PRIMARY_INK;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...PRIMARY_INK);
  doc.text(label, x, y);
  doc.setTextColor(...fillColor);
  doc.text(`${clamped}%`, x + width, y, { align: 'right' });

  doc.setFillColor(...HAIRLINE);
  doc.roundedRect(x, y + 2, width, 3.8, 1.8, 1.8, 'F');
  if (clamped > 0) {
    const fillW = Math.max(3.8, (width * clamped) / 100);
    doc.setFillColor(...fillColor);
    doc.roundedRect(x, y + 2, fillW, 3.8, 1.8, 1.8, 'F');
  }
  return y + 9.5;
}

/**
 * Vector donut chart rendered via jsPDF polygon wedges (paid vs remaining).
 */
function drawDonutChart(
  doc: jsPDF,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  segments: Array<{ label: string; value: number; color: [number, number, number] }>,
  centerTop: string,
  centerBottom: string
): void {
  const total = segments.reduce((s, seg) => s + Math.max(0, seg.value), 0);

  if (total <= 0) {
    doc.setDrawColor(...HAIRLINE);
    doc.setLineWidth(outerR - innerR);
    doc.circle(cx, cy, (outerR + innerR) / 2, 'S');
  } else {
    const steps = 64;
    let startAngle = -Math.PI / 2;
    for (const seg of segments) {
      const val = Math.max(0, seg.value);
      if (val <= 0) continue;
      const sweep = (val / total) * Math.PI * 2;
      const segSteps = Math.max(3, Math.round((sweep / (Math.PI * 2)) * steps));
      const dTheta = sweep / segSteps;

      doc.setFillColor(...seg.color);
      for (let i = 0; i < segSteps; i++) {
        const a0 = startAngle + i * dTheta;
        const a1 = startAngle + (i + 1) * dTheta + 0.008;
        const ox0 = cx + Math.cos(a0) * outerR;
        const oy0 = cy + Math.sin(a0) * outerR;
        const ox1 = cx + Math.cos(a1) * outerR;
        const oy1 = cy + Math.sin(a1) * outerR;
        const ix1 = cx + Math.cos(a1) * innerR;
        const iy1 = cy + Math.sin(a1) * innerR;
        const ix0 = cx + Math.cos(a0) * innerR;
        const iy0 = cy + Math.sin(a0) * innerR;
        doc.triangle(ox0, oy0, ox1, oy1, ix1, iy1, 'F');
        doc.triangle(ox0, oy0, ix1, iy1, ix0, iy0, 'F');
      }
      startAngle += sweep;
    }
  }

  // White inner cutout keeps crisp edges
  doc.setFillColor(...WHITE);
  doc.circle(cx, cy, innerR, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...PRIMARY_INK);
  doc.text(centerTop, cx, cy + 0.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(...INK_SECONDARY);
  doc.text(centerBottom, cx, cy + 4.3, { align: 'center' });
}

/**
 * Vector cumulative payment line chart vs dashed obligation target line.
 */
function drawCumulativeChart(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  height: number,
  transaction: Transaction
): void {
  const m = calculateTransactionMetrics(transaction);
  const sorted = sortPaymentsChronological(transaction.payments);
  const padL = 6;
  const padR = 4;
  const padT = 8;
  const padB = 9;

  doc.setFillColor(...SURFACE_ALT);
  doc.setDrawColor(...HAIRLINE);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, width, height, 2.2, 2.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...PRIMARY_INK);
  doc.text('KURVA KUMULATIF PEMBAYARAN', x + 4, y + 5.2);

  const plotX = x + padL;
  const plotY = y + padT + 2;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB - 2;
  const maxVal = Math.max(1, m.totalObligation);

  // Subtle dashed horizontal grid lines
  doc.setDrawColor(...HAIRLINE);
  doc.setLineWidth(0.18);
  doc.setLineDashPattern([1, 1], 0);
  for (let i = 0; i <= 2; i++) {
    const gy = plotY + (plotH * i) / 2;
    doc.line(plotX, gy, plotX + plotW, gy);
  }

  // Target obligation line at top
  doc.setDrawColor(...INK_MUTED);
  doc.setLineWidth(0.3);
  doc.setLineDashPattern([1.6, 1.2], 0);
  doc.line(plotX, plotY, plotX + plotW, plotY);
  doc.setLineDashPattern([], 0);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(...INK_SECONDARY);
  doc.text(`Target: ${formatCurrency(m.totalObligation, transaction.currency)}`, plotX + plotW, plotY - 1.2, {
    align: 'right',
  });

  // Build points: start at 0, then cumulative after each payment
  const points: Array<{ label: string; value: number }> = [{ label: 'Awal', value: 0 }];
  let cum = 0;
  for (const p of sorted) {
    cum += Math.max(0, Number(p.amount) || 0);
    points.push({ label: p.paymentNumber, value: Math.min(maxVal, cum) });
  }

  const coords = points.map((pt, idx) => ({
    px: plotX + (plotW * idx) / Math.max(1, points.length - 1),
    py: plotY + plotH - (pt.value / maxVal) * plotH,
    label: pt.label,
  }));

  // Draw line segments
  doc.setDrawColor(...(m.remaining === 0 ? COLOR_SUCCESS : PRIMARY_INK));
  doc.setLineWidth(0.65);
  for (let i = 0; i < coords.length - 1; i++) {
    doc.line(coords[i].px, coords[i].py, coords[i + 1].px, coords[i + 1].py);
  }

  // Draw dots & x labels (limit clutter)
  const labelStride = coords.length > 7 ? 2 : 1;
  coords.forEach((c, idx) => {
    doc.setFillColor(...(idx === coords.length - 1 && m.remaining === 0 ? COLOR_SUCCESS : PRIMARY_INK));
    doc.circle(c.px, c.py, 1.05, 'F');
    if (idx === 0 || idx === coords.length - 1 || idx % labelStride === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.8);
      doc.setTextColor(...INK_SECONDARY);
      doc.text(c.label, c.px, plotY + plotH + 4.3, { align: 'center' });
    }
  });
}

/**
 * Vector comparison bar chart (Utang vs Piutang) for Rekap reports.
 */
function drawComparisonBars(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  height: number,
  totalDebt: number,
  paidDebt: number,
  totalReceivable: number,
  paidReceivable: number
): void {
  doc.setFillColor(...SURFACE_ALT);
  doc.setDrawColor(...HAIRLINE);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, width, height, 2.2, 2.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...PRIMARY_INK);
  doc.text('PERBANDINGAN UTANG VS PIUTANG', x + 4, y + 5.5);

  const maxVal = Math.max(1, totalDebt, totalReceivable);
  const barAreaW = width - 48;
  const barX = x + 28;

  const drawRow = (ry: number, label: string, total: number, paid: number, color: [number, number, number]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...PRIMARY_INK);
    doc.text(label, x + 4, ry + 3.4);

    // Track
    doc.setFillColor(...HAIRLINE);
    doc.roundedRect(barX, ry, barAreaW, 4.5, 1.2, 1.2, 'F');
    // Total bar
    if (total > 0) {
      doc.setFillColor(...color);
      doc.roundedRect(barX, ry, Math.max(2, (total / maxVal) * barAreaW), 4.5, 1.2, 1.2, 'F');
    }
    // Paid overlay bar (green)
    if (paid > 0) {
      doc.setFillColor(...COLOR_SUCCESS);
      doc.roundedRect(barX, ry, Math.max(2, (Math.min(paid, total) / maxVal) * barAreaW), 4.5, 1.2, 1.2, 'F');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...INK_SECONDARY);
    doc.text(formatCurrency(total), x + width - 4, ry + 3.4, { align: 'right' });

    doc.setFontSize(6.2);
    doc.setTextColor(...INK_MUTED);
    doc.text(
      `Terbayar: ${formatCurrency(paid)}  ·  Sisa: ${formatCurrency(Math.max(0, total - paid))}`,
      barX,
      ry + 8.2
    );
  };

  drawRow(y + 11.5, 'PIUTANG', totalReceivable, paidReceivable, PRIMARY_INK);
  drawRow(y + 24.5, 'UTANG', totalDebt, paidDebt, COLOR_WARNING);

  // Legend
  const ly = y + height - 4;
  doc.setFillColor(...COLOR_SUCCESS);
  doc.rect(x + 4, ly - 2, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(...INK_SECONDARY);
  doc.text('Sudah Dibayar', x + 8, ly);

  doc.setFillColor(...PRIMARY_INK);
  doc.rect(x + 28, ly - 2, 2.5, 2.5, 'F');
  doc.text('Sisa Piutang', x + 32, ly);

  doc.setFillColor(...COLOR_WARNING);
  doc.rect(x + 51, ly - 2, 2.5, 2.5, 'F');
  doc.text('Sisa Utang', x + 55, ly);
}

interface MateraiBoxConfig {
  enabled: boolean;
  type?: 'fisik' | 'emeterai';
  serial?: string;
}

function drawSignatureBlock(
  doc: jsPDF,
  y: number,
  leftTitle: string,
  leftSig: SignatureData | null | undefined,
  leftFallbackName: string,
  rightTitle?: string,
  rightSig?: SignatureData | null | undefined,
  rightFallbackName?: string,
  materai?: MateraiBoxConfig
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const safeY = ensureSpace(doc, y, 50);
  const colWidth = 68;
  const isEn = (doc as unknown as { __debtNoteLang?: 'id' | 'en' }).__debtNoteLang === 'en';

  const drawMateraiBox = (mx: number, my: number) => {
    const bw = 28;
    const bh = 20;
    const isElectronic = materai?.type === 'emeterai';
    doc.saveGraphicsState();
    doc.setFillColor(...(isElectronic ? ([244, 244, 245] as [number, number, number]) : WHITE));
    doc.setDrawColor(...(isElectronic ? PRIMARY_INK : INK_SECONDARY));
    doc.setLineWidth(0.3);
    if (typeof doc.setLineDashPattern === 'function') {
      doc.setLineDashPattern([1.2, 1.0], 0);
    }
    doc.roundedRect(mx, my, bw, bh, 1.2, 1.2, 'FD');
    if (typeof doc.setLineDashPattern === 'function') {
      doc.setLineDashPattern([], 0);
    }
    doc.restoreGraphicsState();

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...(isElectronic ? PRIMARY_INK : INK_SECONDARY));
    doc.text(
      isElectronic ? 'e-METERAI' : isEn ? 'STAMP DUTY' : 'TEMPEL MATERAI',
      mx + bw / 2,
      my + 6.6,
      { align: 'center' }
    );
    doc.setFontSize(7.4);
    doc.setTextColor(...PRIMARY_INK);
    doc.text('Rp10.000', mx + bw / 2, my + 11.4, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.2);
    doc.setTextColor(...INK_MUTED);
    const serialText = materai?.serial?.trim();
    if (serialText) {
      const clipped = serialText.length > 16 ? `${serialText.slice(0, 15)}..` : serialText;
      doc.text(clipped, mx + bw / 2, my + 16.0, { align: 'center' });
    } else {
      doc.text(
        isElectronic ? 'Stamp / QR ID' : isEn ? 'Duty Stamp Box' : 'Materai Tempel',
        mx + bw / 2,
        my + 16.0,
        { align: 'center' }
      );
    }
  };

  const drawOne = (
    x: number,
    title: string,
    sig: SignatureData | null | undefined,
    fallbackName: string,
    withMaterai = false
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...INK_SECONDARY);
    doc.text(title, x + colWidth / 2, safeY, { align: 'center' });

    if (withMaterai) {
      drawMateraiBox(x - 1, safeY + 3.5);
      if (sig?.imageDataUrl && sig.imageDataUrl.startsWith('data:image/')) {
        try {
          doc.addImage(sig.imageDataUrl, 'PNG', x + 28, safeY + 3, 38, 19, undefined, 'FAST');
        } catch {
          // Ignore invalid signature image safely
        }
      }
    } else if (sig?.imageDataUrl && sig.imageDataUrl.startsWith('data:image/')) {
      try {
        doc.addImage(sig.imageDataUrl, 'PNG', x + 12, safeY + 2.5, 44, 19, undefined, 'FAST');
      } catch {
        // Ignore invalid signature image safely
      }
    }

    doc.setDrawColor(...INK_SECONDARY);
    doc.setLineWidth(0.3);
    doc.line(x + 6, safeY + 25.5, x + colWidth - 6, safeY + 25.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...PRIMARY_INK);
    doc.text(
      sig?.signerName || fallbackName || '(................................)',
      x + colWidth / 2,
      safeY + 30.2,
      { align: 'center' }
    );

    if (sig?.signedAt) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...INK_MUTED);
      doc.text(
        `${isEn ? 'Signed' : 'Ditandatangani'}: ${formatDateId(sig.signedAt.slice(0, 10))}`,
        x + colWidth / 2,
        safeY + 34.2,
        { align: 'center' }
      );
    }
  };

  if (rightTitle) {
    drawOne(PAGE_MARGIN, leftTitle, leftSig, leftFallbackName, Boolean(materai?.enabled));
    drawOne(pageWidth - PAGE_MARGIN - colWidth, rightTitle, rightSig, rightFallbackName || '', false);
  } else {
    drawOne(pageWidth - PAGE_MARGIN - colWidth, leftTitle, leftSig, leftFallbackName, Boolean(materai?.enabled));
  }

  return safeY + 40;
}

/**
 * Renders image attachments neatly at 2 per A4 page (with thin frame & uncropped aspect ratio).
 * PDF attachments are collected separately for real page merging via pdf-lib.
 */
function appendImageAttachmentPages(
  doc: jsPDF,
  entries: AttachmentEntry[],
  issuedDate: string,
  warnings: string[]
): void {
  const imageEntries = entries.filter((e) => e.attachment.type.startsWith('image/'));
  if (imageEntries.length === 0) return;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PAGE_MARGIN * 2;
  const perPage = 2;

  for (let i = 0; i < imageEntries.length; i += perPage) {
    doc.addPage();
    let y = drawHeader(
      doc,
      'LAMPIRAN BUKTI TRANSAKSI DAN PEMBAYARAN',
      `Halaman bukti ${Math.floor(i / perPage) + 1} — foto ditampilkan utuh tanpa pemotongan`,
      `LAMP-${String(Math.floor(i / perPage) + 1).padStart(2, '0')}`,
      issuedDate
    );

    const chunk = imageEntries.slice(i, i + perPage);
    const availableH = pageHeight - y - 20;
    const slotGap = 7;
    const slotH = chunk.length === 1 ? availableH : (availableH - slotGap) / 2;

    chunk.forEach((entry, idx) => {
      const slotY = y + idx * (slotH + slotGap);
      doc.setFillColor(...SURFACE_ALT);
      doc.setDrawColor(...HAIRLINE);
      doc.setLineWidth(0.3);
      doc.roundedRect(PAGE_MARGIN, slotY, contentWidth, slotH, 2.2, 2.2, 'FD');

      // Metadata header strip inside card
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...PRIMARY_INK);
      const proofTitle = `Bukti #${entry.proofIndex} — ${getAttachmentCategoryLabel(entry.attachment.category)}`;
      doc.text(proofTitle, PAGE_MARGIN + 4, slotY + 5.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...INK_SECONDARY);
      doc.text(
        `${entry.transactionNumber} · Tgl: ${formatDateId(entry.attachment.proofDate || entry.transactionDate, true)}`,
        PAGE_MARGIN + contentWidth - 4,
        slotY + 5.8,
        { align: 'right' }
      );

      const metaParts = [entry.label];
      if (entry.paymentNumber) {
        metaParts.push(`Pembayaran: ${entry.paymentNumber}`);
      }
      if (entry.paymentAmountText) {
        metaParts.push(`Nominal: ${entry.paymentAmountText}`);
      }
      doc.setFontSize(7.2);
      doc.setTextColor(...INK_SECONDARY);
      doc.text(metaParts.join('  ·  '), PAGE_MARGIN + 4, slotY + 10.2, {
        maxWidth: contentWidth - 8,
      });

      const captionHeight = entry.attachment.caption ? 6.5 : 0;
      const imgAreaY = slotY + 12.8;
      const imgAreaW = contentWidth - 10;
      const imgAreaH = slotH - 16 - captionHeight;

      if (!entry.attachment.dataUrl) {
        warnings.push(`Lampiran "${entry.attachment.name}" tidak tersedia saat dokumen dibuat.`);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...COLOR_DANGER);
        doc.text('Data gambar lampiran tidak ditemukan.', PAGE_MARGIN + contentWidth / 2, imgAreaY + imgAreaH / 2, {
          align: 'center',
        });
      } else {
        try {
          const format = entry.attachment.type.includes('png') ? 'PNG' : 'JPEG';
          const props = doc.getImageProperties(entry.attachment.dataUrl);
          const scale = Math.min(imgAreaW / props.width, imgAreaH / props.height);
          const drawW = props.width * scale;
          const drawH = props.height * scale;
          const offsetX = PAGE_MARGIN + 5 + (imgAreaW - drawW) / 2;
          const offsetY = imgAreaY + (imgAreaH - drawH) / 2;

          doc.setFillColor(...WHITE);
          doc.setDrawColor(...HAIRLINE);
          doc.setLineWidth(0.25);
          doc.rect(offsetX - 0.8, offsetY - 0.8, drawW + 1.6, drawH + 1.6, 'FD');
          doc.addImage(entry.attachment.dataUrl, format, offsetX, offsetY, drawW, drawH, undefined, 'FAST');
        } catch {
          warnings.push(`Gambar "${entry.attachment.name}" gagal dirender ke dalam PDF.`);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(...COLOR_DANGER);
          doc.text('Gagal memuat gambar lampiran.', PAGE_MARGIN + contentWidth / 2, imgAreaY + imgAreaH / 2, {
            align: 'center',
          });
        }
      }

      if (entry.attachment.caption) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.2);
        doc.setTextColor(...INK_SECONDARY);
        doc.text(`Keterangan: ${entry.attachment.caption}`, PAGE_MARGIN + 4, slotY + slotH - 3.5, {
          maxWidth: contentWidth - 8,
        });
      }
    });
  }
}

function addFooters(doc: jsPDF): number {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...HAIRLINE);
    doc.setLineWidth(0.25);
    doc.line(PAGE_MARGIN, pageHeight - 13.5, pageWidth - PAGE_MARGIN, pageHeight - 13.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...INK_MUTED);
    doc.text(
      'DebtNote · Dokumen pencatatan utang-piutang (bukan tanda tangan elektronik tersertifikasi)',
      PAGE_MARGIN,
      pageHeight - 9
    );
    doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - PAGE_MARGIN, pageHeight - 9, {
      align: 'right',
    });
  }
  return totalPages;
}

function drawProviderBadge(
  doc: jsPDF,
  x: number,
  y: number,
  providerId?: string,
  fallbackName?: string
): { width: number } {
  const provider = getProviderById(providerId) || findProviderByName(fallbackName);
  if (!provider) return { width: 0 };
  const rgb = hexToRgbTuple(provider.bgColor);
  const txtRgb = hexToRgbTuple(provider.textColor);
  const w = 9.5;
  const h = 4.6;
  doc.setFillColor(...rgb);
  doc.roundedRect(x, y - 3.3, w, h, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(provider.monogram.length >= 3 ? 5.2 : 6);
  doc.setTextColor(...txtRgb);
  doc.text(provider.monogram, x + w / 2, y - 0.1, { align: 'center' });
  return { width: w + 2 };
}

function collectAttachmentsForTransaction(trx: Transaction, startIndex = 1): AttachmentEntry[] {
  const entries: AttachmentEntry[] = [];
  let idx = startIndex;

  for (const att of trx.attachments || []) {
    entries.push({
      proofIndex: idx++,
      label: `Bukti Transaksi — ${trx.title}`,
      transactionNumber: trx.transactionNumber,
      transactionDate: trx.date,
      attachment: att,
    });
  }

  for (const p of sortPaymentsChronological(trx.payments || [])) {
    if (p.attachment) {
      entries.push({
        proofIndex: idx++,
        label: `Bukti Pembayaran ${p.paymentNumber} (${formatDateId(p.date, true)})`,
        transactionNumber: trx.transactionNumber,
        transactionDate: p.date,
        paymentNumber: p.paymentNumber,
        paymentAmountText: formatCurrency(p.amount, trx.currency),
        attachment: p.attachment,
      });
    }
  }

  return entries;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const parts = dataUrl.split(',');
  const base64 = parts.length > 1 ? parts[1] : parts[0];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildCorePdf(options: GeneratePdfOptions): {
  doc: jsPDF;
  pdfAttachmentsToMerge: AttachmentEntry[];
  warnings: string[];
} {
  const { docType, transactions, transaction, payment, settings, extraNotes, lang = 'id' } = options;
  const toggles: PdfExportToggles = { ...DEFAULT_PDF_TOGGLES, ...(options.toggles || {}) };
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  (doc as unknown as { __debtNoteLang?: 'id' | 'en' }).__debtNoteLang = lang;
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - PAGE_MARGIN * 2;
  const issuedDate = todayIso();
  const warnings: string[] = [];
  const collectedAttachments: AttachmentEntry[] = [];

  if (docType === 'laporan' || docType === 'lengkap') {
    const summary = calculateDashboardSummary(transactions);
    let y = drawHeader(
      doc,
      lang === 'en'
        ? docType === 'lengkap'
          ? 'Complete Debt & Receivable Report with Attachments'
          : 'Debt & Receivable Summary Report'
        : docType === 'lengkap'
          ? 'Rekap Lengkap Utang-Piutang Beserta Bukti'
          : 'Rekap Seluruh Utang dan Piutang',
      lang === 'en'
        ? 'Comprehensive summary of all recorded transactions, payments, and obligations'
        : 'Ringkasan menyeluruh seluruh transaksi, pembayaran, dan status kewajiban',
      `LAP-${issuedDate.replace(/-/g, '')}`,
      issuedDate
    );

    // 4-box KPI strip
    const gap = 3;
    const boxW = (contentWidth - gap * 3) / 4;
    drawSummaryBox(
      doc,
      PAGE_MARGIN,
      y,
      boxW,
      'Total Piutang',
      formatCurrency(summary.totalReceivable),
      PRIMARY_INK,
      `Sisa: ${formatCurrency(summary.remainingReceivable)}`
    );
    drawSummaryBox(
      doc,
      PAGE_MARGIN + (boxW + gap),
      y,
      boxW,
      'Total Utang',
      formatCurrency(summary.totalDebt),
      COLOR_WARNING,
      `Sisa: ${formatCurrency(summary.remainingDebt)}`
    );
    drawSummaryBox(
      doc,
      PAGE_MARGIN + (boxW + gap) * 2,
      y,
      boxW,
      'Total Pembayaran',
      formatCurrency(summary.totalPayments),
      COLOR_SUCCESS,
      `Pelunasan ${summary.overallProgressPercent}%`
    );
    drawSummaryBox(
      doc,
      PAGE_MARGIN + (boxW + gap) * 3,
      y,
      boxW,
      lang === 'en' ? 'Summary Status' : 'Ringkasan Status',
      lang === 'en'
        ? `${summary.activeCount} Active · ${summary.paidCount} Paid`
        : `${summary.activeCount} Aktif · ${summary.paidCount} Lunas`,
      summary.overdueCount > 0 ? COLOR_DANGER : PRIMARY_INK,
      summary.overdueCount > 0
        ? lang === 'en'
          ? `${summary.overdueCount} overdue`
          : `${summary.overdueCount} terlambat`
        : lang === 'en'
          ? 'No overdue items'
          : 'Tidak ada terlambat'
    );
    y += 26;

    // Visual charts row (Comparison bars + overall donut)
    if (toggles.includeCharts && transactions.length > 0) {
      const debtPaid = Math.max(0, summary.totalDebt - summary.remainingDebt);
      const recPaid = Math.max(0, summary.totalReceivable - summary.remainingReceivable);
      const chartH = 44;
      const compW = contentWidth * 0.64;
      const donutW = contentWidth - compW - 4;

      drawComparisonBars(
        doc,
        PAGE_MARGIN,
        y,
        compW,
        chartH,
        summary.totalDebt,
        debtPaid,
        summary.totalReceivable,
        recPaid
      );

      // Donut card
      const dx = PAGE_MARGIN + compW + 4;
      doc.setFillColor(...SURFACE_ALT);
      doc.setDrawColor(...HAIRLINE);
      doc.setLineWidth(0.25);
      doc.roundedRect(dx, y, donutW, chartH, 2.2, 2.2, 'FD');
      drawDonutChart(
        doc,
        dx + donutW / 2,
        y + chartH / 2 - 2,
        14,
        9,
        [
          { label: 'Dibayar', value: summary.totalPayments, color: COLOR_SUCCESS },
          {
            label: 'Sisa',
            value: summary.remainingDebt + summary.remainingReceivable,
            color: PRIMARY_INK,
          },
        ],
        `${summary.overallProgressPercent}%`,
        'TERBAYAR'
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(...INK_SECONDARY);
      doc.text(
        `Dibayar vs Sisa Keseluruhan`,
        dx + donutW / 2,
        y + chartH - 3.2,
        { align: 'center' }
      );
      y += chartH + 7;
    }

    // Separate Piutang & Utang tables
    const renderTrxTable = (label: string, list: Transaction[], letter: string) => {
      y = drawSectionHeading(doc, label, y, letter);
      const rows = list.map((trx) => {
        const m = calculateTransactionMetrics(trx);
        const party = trx.type === 'PIUTANG' ? trx.borrower.name : trx.lender.name;
        return [
          trx.transactionNumber,
          trx.title,
          party,
          m.hasDueDate ? formatDateId(trx.dueDate, true) : '-',
          formatCurrency(m.totalObligation, trx.currency),
          formatCurrency(m.totalPaid, trx.currency),
          formatCurrency(m.remaining, trx.currency),
          getStatusLabel(m),
        ];
      });

      autoTable(doc, {
        startY: y,
        head: [['No.', 'Judul Transaksi', 'Pihak Terkait', 'Jatuh Tempo', 'Total', 'Dibayar', 'Sisa', 'Status']],
        body: rows.length > 0 ? rows : [['-', 'Tidak ada transaksi pada kategori ini.', '-', '-', '-', '-', '-', '-']],
        theme: 'plain',
        margin: { left: PAGE_MARGIN, right: PAGE_MARGIN },
        styles: {
          font: 'helvetica',
          fontSize: 7.2,
          textColor: PRIMARY_INK,
          cellPadding: { top: 2.5, bottom: 2.5, left: 1.8, right: 1.8 },
          lineColor: HAIRLINE,
          lineWidth: 0.15,
        },
        headStyles: {
          fillColor: SURFACE_SOFT,
          textColor: INK_SECONDARY,
          fontStyle: 'bold',
          fontSize: 6.7,
        },
        columnStyles: {
          4: { halign: 'right' },
          5: { halign: 'right' },
          6: { halign: 'right' },
        },
        didParseCell: (data) => {
          if (data.section === 'body' && data.column.index === 7) {
            const raw = String(data.cell.raw || '');
            if (raw.startsWith('Lunas')) data.cell.styles.textColor = COLOR_SUCCESS;
            else if (raw.includes('Terlambat')) data.cell.styles.textColor = COLOR_DANGER;
            else if (raw.startsWith('Dibayar Sebagian') || raw.includes('Hari Ini'))
              data.cell.styles.textColor = COLOR_WARNING;
          }
        },
      });
      y = getLastTableY(doc, y + 16) + 7;
    };

    const piutangList = transactions.filter((t) => t.type === 'PIUTANG');
    const utangList = transactions.filter((t) => t.type === 'UTANG');
    renderTrxTable(`Daftar Piutang (${piutangList.length})`, piutangList, 'A');
    renderTrxTable(`Daftar Utang (${utangList.length})`, utangList, 'B');

    // Optional payments recap
    if (toggles.includePayments && docType === 'lengkap') {
      const allPayments = transactions.flatMap((trx) =>
        sortPaymentsChronological(trx.payments).map((p) => ({
          trxNo: trx.transactionNumber,
          payNo: p.paymentNumber,
          date: formatDateId(p.date, true),
          payer: p.payerName,
          method: formatChannelShort(p.paymentChannel, p.method),
          ref: p.referenceNumber || '-',
          hasProof: p.attachment ? 'Ada' : '-',
          amount: formatCurrency(p.amount, trx.currency),
        }))
      );

      if (allPayments.length > 0) {
        y = drawSectionHeading(doc, 'Rekap Riwayat Pembayaran', y, 'C');
        autoTable(doc, {
          startY: y,
          head: [['Transaksi', 'Pembayaran', 'Tanggal', 'Pembayar', 'Metode', 'Ref.', 'Bukti', 'Nominal']],
          body: allPayments.map((p) => [
            p.trxNo,
            p.payNo,
            p.date,
            p.payer,
            p.method,
            p.ref,
            p.hasProof,
            p.amount,
          ]),
          theme: 'plain',
          margin: { left: PAGE_MARGIN, right: PAGE_MARGIN },
          styles: {
            font: 'helvetica',
            fontSize: 7.2,
            textColor: PRIMARY_INK,
            cellPadding: { top: 2.4, bottom: 2.4, left: 1.8, right: 1.8 },
            lineColor: HAIRLINE,
            lineWidth: 0.15,
          },
          headStyles: {
            fillColor: SURFACE_SOFT,
            textColor: INK_SECONDARY,
            fontStyle: 'bold',
            fontSize: 6.7,
          },
          columnStyles: {
            6: { halign: 'center' },
            7: { halign: 'right' },
          },
        });
        y = getLastTableY(doc, y + 16) + 7;
      }
    }

    if (toggles.includeAttachments && docType === 'lengkap') {
      let idx = 1;
      for (const trx of transactions) {
        const items = collectAttachmentsForTransaction(trx, idx);
        collectedAttachments.push(...items);
        idx += items.length;
      }
    }
  } else if (docType === 'detail' && transaction) {
    const m = calculateTransactionMetrics(transaction);
    const statusBadge = {
      label: m.paymentStatus === 'Lunas' ? 'LUNAS' : m.isOverdue ? 'TERLAMBAT' : m.paymentStatus.toUpperCase(),
      color: getStatusColor(m.paymentStatus === 'Lunas' ? 'Lunas' : m.isOverdue ? 'Terlambat' : m.paymentStatus),
      bg:
        m.paymentStatus === 'Lunas'
          ? COLOR_SUCCESS_BG
          : m.isOverdue
            ? COLOR_DANGER_BG
            : m.paymentStatus === 'Dibayar Sebagian'
              ? COLOR_WARNING_BG
              : SURFACE_SOFT,
    };

    let y = drawHeader(
      doc,
      'Laporan Transaksi Lengkap',
      `${transaction.type === 'UTANG' ? 'Kewajiban Utang' : 'Hak Piutang'} — ${transaction.title}`,
      transaction.transactionNumber,
      issuedDate,
      statusBadge
    );

    // B. 4 KPI cards
    const gap = 3;
    const boxW = (contentWidth - gap * 3) / 4;
    drawSummaryBox(
      doc,
      PAGE_MARGIN,
      y,
      boxW,
      'Total Kewajiban',
      formatCurrency(m.totalObligation, transaction.currency),
      PRIMARY_INK,
      `Pokok: ${formatCurrency(transaction.principalAmount, transaction.currency)}`
    );
    drawSummaryBox(
      doc,
      PAGE_MARGIN + (boxW + gap),
      y,
      boxW,
      'Total Dibayar',
      formatCurrency(m.totalPaid, transaction.currency),
      COLOR_SUCCESS,
      `${transaction.payments.length} kali pembayaran`
    );
    drawSummaryBox(
      doc,
      PAGE_MARGIN + (boxW + gap) * 2,
      y,
      boxW,
      'Sisa Kewajiban',
      formatCurrency(m.remaining, transaction.currency),
      m.remaining === 0 ? COLOR_SUCCESS : m.isOverdue ? COLOR_DANGER : COLOR_WARNING,
      m.remaining === 0 ? 'Kewajiban selesai' : `Progres ${m.progressPercent}%`
    );
    drawSummaryBox(
      doc,
      PAGE_MARGIN + (boxW + gap) * 3,
      y,
      boxW,
      m.hasDueDate ? 'Status Tenggat' : 'Tanggal Pinjam',
      m.hasDueDate
        ? m.dueStatus === 'Terlambat'
          ? `Terlambat ${m.daysOverdue} hr`
          : m.dueStatus
        : formatDateId(transaction.date, true),
      m.isOverdue ? COLOR_DANGER : PRIMARY_INK,
      m.hasDueDate
        ? formatDateId(transaction.dueDate, true)
        : m.settledDate
        ? `Lunas ${formatDateId(m.settledDate, true)}`
        : 'Tercatat'
    );
    y += 26;

    // C. Identitas Para Pihak (2 columns)
    const halfW = (contentWidth - 8) / 2;
    const partyStartY = drawSectionHeading(doc, 'Identitas Para Pihak', y, 'A');
    let leftY = drawKeyValueRow(doc, PAGE_MARGIN, partyStartY, 'Pemberi Pinjaman', transaction.lender.name, 31, halfW, true);
    if (toggles.includeContactInfo) {
      leftY = drawKeyValueRow(doc, PAGE_MARGIN, leftY, 'Telepon', transaction.lender.phone || '-', 31, halfW);
      leftY = drawKeyValueRow(doc, PAGE_MARGIN, leftY, 'Alamat', transaction.lender.address || '-', 31, halfW);
    }

    let rightY = drawKeyValueRow(
      doc,
      PAGE_MARGIN + halfW + 8,
      partyStartY,
      'Penerima Pinjaman',
      transaction.borrower.name,
      31,
      halfW,
      true
    );
    if (toggles.includeContactInfo) {
      rightY = drawKeyValueRow(doc, PAGE_MARGIN + halfW + 8, rightY, 'Telepon', transaction.borrower.phone || '-', 31, halfW);
      rightY = drawKeyValueRow(doc, PAGE_MARGIN + halfW + 8, rightY, 'Alamat', transaction.borrower.address || '-', 31, halfW);
    }
    y = Math.max(leftY, rightY) + 5;

    // D. Informasi Transaksi
    y = drawSectionHeading(doc, 'Informasi Transaksi', y, 'B');
    const infoLeftStart = y;
    let ilY = drawKeyValueRow(doc, PAGE_MARGIN, infoLeftStart, 'Nomor Transaksi', transaction.transactionNumber, 36, halfW, true);
    ilY = drawKeyValueRow(doc, PAGE_MARGIN, ilY, 'Tanggal Pinjam', formatDateId(transaction.date), 36, halfW);
    if (m.hasDueDate) {
      ilY = drawKeyValueRow(doc, PAGE_MARGIN, ilY, 'Jatuh Tempo', formatDateId(transaction.dueDate), 36, halfW);
    }
    const rightX = PAGE_MARGIN + halfW + 8;
    let irY = infoLeftStart;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...INK_SECONDARY);
    doc.text('Bank / E-Wallet', rightX, irY);
    const badgeOff = drawProviderBadge(
      doc,
      rightX + 34,
      irY,
      transaction.paymentChannel?.providerId,
      transaction.paymentChannel?.providerName || transaction.paymentMethod
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...PRIMARY_INK);
    const chLabel = formatChannelLabel(transaction.paymentChannel, transaction.paymentMethod);
    const chLines = doc.splitTextToSize(chLabel, Math.max(20, halfW - 34 - badgeOff.width));
    doc.text(chLines, rightX + 34 + badgeOff.width, irY);
    irY += Math.max(1, chLines.length) * 4.2 + 1.5;

    irY = drawKeyValueRow(doc, rightX, irY, lang === 'en' ? 'Purpose' : 'Keperluan', transaction.purpose || '-', 34, halfW);
    if (m.settledDate) {
      irY = drawKeyValueRow(doc, rightX, irY, lang === 'en' ? 'Settled Date' : 'Tgl Pelunasan', formatDateId(m.settledDate), 34, halfW, true);
    }
    if (transaction.useMaterai) {
      const mType = transaction.materaiType === 'emeterai' ? 'e-Meterai Rp10.000' : 'Meterai Fisik Rp10.000';
      const mVal = transaction.materaiSerial ? `${mType} (${transaction.materaiSerial})` : mType;
      irY = drawKeyValueRow(doc, rightX, irY, lang === 'en' ? 'Duty Stamp' : 'Materai', mVal, 34, halfW, true);
    }
    y = Math.max(ilY, irY) + 2;
    if (transaction.description) {
      y = drawKeyValueRow(doc, PAGE_MARGIN, y, lang === 'en' ? 'Description' : 'Deskripsi', transaction.description, 36, contentWidth);
    }
    y += 4;

    // E. Ringkasan Keuangan Table
    y = drawSectionHeading(doc, 'Ringkasan Keuangan', y, 'C');
    autoTable(doc, {
      startY: y,
      head: [['Komponen Keuangan', 'Keterangan', 'Nominal']],
      body: [
        ['Nominal Pokok', 'Nilai utama transaksi', formatCurrency(transaction.principalAmount, transaction.currency)],
        ['Biaya Tambahan', 'Biaya administrasi / bunga (opsional)', formatCurrency(transaction.additionalFee, transaction.currency)],
        ['Total Kewajiban', 'Pokok + Biaya Tambahan', formatCurrency(m.totalObligation, transaction.currency)],
        ['Total Pembayaran Masuk', `${transaction.payments.length} transaksi pembayaran`, formatCurrency(m.totalPaid, transaction.currency)],
        ['Sisa Kewajiban', m.remaining === 0 ? 'LUNAS' : getStatusLabel(m), formatCurrency(m.remaining, transaction.currency)],
      ],
      theme: 'plain',
      margin: { left: PAGE_MARGIN, right: PAGE_MARGIN },
      styles: {
        font: 'helvetica',
        fontSize: 8.2,
        textColor: PRIMARY_INK,
        cellPadding: { top: 2.5, bottom: 2.5, left: 2.5, right: 2.5 },
        lineColor: HAIRLINE,
        lineWidth: 0.15,
      },
      headStyles: { fillColor: SURFACE_SOFT, textColor: INK_SECONDARY, fontStyle: 'bold', fontSize: 7.2 },
      columnStyles: { 2: { halign: 'right' } },
      didParseCell: (data) => {
        if (data.section === 'body' && (data.row.index === 2 || data.row.index === 4)) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = SURFACE_ALT;
        }
        if (data.section === 'body' && data.row.index === 4 && data.column.index === 2) {
          data.cell.styles.textColor = m.remaining === 0 ? COLOR_SUCCESS : PRIMARY_INK;
        }
      },
    });
    y = getLastTableY(doc, y + 25) + 6;

    // F. Vector Visual Charts (Progress bar, Donut, and Cumulative Curve when >= 2 payments)
    if (toggles.includeCharts) {
      y = ensureSpace(doc, y, 52);
      y = drawProgressBar(doc, PAGE_MARGIN, y, contentWidth, m.progressPercent, 'Progres Pelunasan');

      const showCurve = transaction.payments.length >= 2;
      const chartH = 40;
      if (showCurve) {
        const donutBoxW = contentWidth * 0.36;
        const curveW = contentWidth - donutBoxW - 4;
        doc.setFillColor(...SURFACE_ALT);
        doc.setDrawColor(...HAIRLINE);
        doc.setLineWidth(0.25);
        doc.roundedRect(PAGE_MARGIN, y, donutBoxW, chartH, 2.2, 2.2, 'FD');
        drawDonutChart(
          doc,
          PAGE_MARGIN + donutBoxW / 2,
          y + chartH / 2 - 2,
          12.5,
          8,
          [
            { label: 'Dibayar', value: m.totalPaid, color: COLOR_SUCCESS },
            { label: 'Sisa', value: m.remaining, color: PRIMARY_INK },
          ],
          `${m.progressPercent}%`,
          'DIBAYAR'
        );
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.2);
        doc.setTextColor(...INK_SECONDARY);
        doc.text('Dibayar vs Sisa Kewajiban', PAGE_MARGIN + donutBoxW / 2, y + chartH - 2.8, { align: 'center' });

        drawCumulativeChart(doc, PAGE_MARGIN + donutBoxW + 4, y, curveW, chartH, transaction);
      } else {
        doc.setFillColor(...SURFACE_ALT);
        doc.setDrawColor(...HAIRLINE);
        doc.setLineWidth(0.25);
        doc.roundedRect(PAGE_MARGIN, y, contentWidth, 34, 2.2, 2.2, 'FD');
        drawDonutChart(
          doc,
          PAGE_MARGIN + 26,
          y + 17,
          11.5,
          7.2,
          [
            { label: 'Dibayar', value: m.totalPaid, color: COLOR_SUCCESS },
            { label: 'Sisa', value: m.remaining, color: PRIMARY_INK },
          ],
          `${m.progressPercent}%`,
          'PROGRES'
        );
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(...PRIMARY_INK);
        doc.text('Komposisi Pelunasan Transaksi', PAGE_MARGIN + 46, y + 11.5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(...COLOR_SUCCESS);
        doc.text(`Dibayar: ${formatCurrency(m.totalPaid, transaction.currency)}`, PAGE_MARGIN + 46, y + 18.5);
        doc.setTextColor(...PRIMARY_INK);
        doc.text(`Sisa: ${formatCurrency(m.remaining, transaction.currency)}`, PAGE_MARGIN + 46, y + 24.5);
      }
      y += (showCurve ? chartH : 34) + 7;
    }

    // G. Payment History Table
    if (toggles.includePayments) {
      y = drawSectionHeading(doc, 'Riwayat Pembayaran', y, 'D');
      const sorted = sortPaymentsChronological(transaction.payments);
      let cumulative = 0;
      const payRows = sorted.map((p) => {
        cumulative += Math.max(0, Number(p.amount) || 0);
        const remAfter = Math.max(0, m.totalObligation - cumulative);
        return [
          p.paymentNumber,
          formatDateId(p.date, true),
          p.payerName,
          formatChannelShort(p.paymentChannel, p.method),
          p.referenceNumber || '-',
          p.attachment ? 'Ada' : '-',
          formatCurrency(p.amount, transaction.currency),
          formatCurrency(remAfter, transaction.currency),
        ];
      });

      autoTable(doc, {
        startY: y,
        head: [['No.', 'Tanggal', 'Pembayar', 'Metode', 'Referensi', 'Bukti', 'Dibayar', 'Sisa']],
        body:
          payRows.length > 0
            ? payRows
            : [['-', '-', 'Belum ada pembayaran tercatat.', '-', '-', '-', '-', '-']],
        foot:
          payRows.length > 0
            ? [
                [
                  'TOTAL',
                  '',
                  `${sorted.length} pembayaran`,
                  '',
                  '',
                  '',
                  formatCurrency(m.totalPaid, transaction.currency),
                  formatCurrency(m.remaining, transaction.currency),
                ],
              ]
            : undefined,
        theme: 'plain',
        margin: { left: PAGE_MARGIN, right: PAGE_MARGIN },
        styles: {
          font: 'helvetica',
          fontSize: 7.5,
          textColor: PRIMARY_INK,
          cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
          lineColor: HAIRLINE,
          lineWidth: 0.15,
        },
        headStyles: { fillColor: SURFACE_SOFT, textColor: INK_SECONDARY, fontStyle: 'bold', fontSize: 6.9 },
        footStyles: { fillColor: SURFACE_ALT, textColor: PRIMARY_INK, fontStyle: 'bold', fontSize: 7.4 },
        columnStyles: {
          5: { halign: 'center' },
          6: { halign: 'right' },
          7: { halign: 'right' },
        },
      });
      y = getLastTableY(doc, y + 16) + 7;
    }

    // H. Status & Settlement Highlight Box
    y = ensureSpace(doc, y, 22);
    const boxBg = m.remaining === 0 ? COLOR_SUCCESS_BG : m.isOverdue ? COLOR_DANGER_BG : SURFACE_SOFT;
    const boxAccent = m.remaining === 0 ? COLOR_SUCCESS : m.isOverdue ? COLOR_DANGER : PRIMARY_INK;
    doc.setFillColor(...boxBg);
    doc.setDrawColor(...boxAccent);
    doc.setLineWidth(0.3);
    doc.roundedRect(PAGE_MARGIN, y, contentWidth, 14, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...boxAccent);
    doc.text(
      m.remaining === 0
        ? `STATUS AKHIR: LUNAS (Sisa ${formatCurrency(0, transaction.currency)})`
        : `STATUS SAAT INI: ${getStatusLabel(m).toUpperCase()}`,
      PAGE_MARGIN + 4.5,
      y + 6.2
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...INK_SECONDARY);
    doc.text(
      m.remaining === 0 && m.settledDate
        ? `Seluruh kewajiban telah dilunasi penuh pada ${formatDateId(m.settledDate)}.`
        : `Sisa kewajiban tercatat sebesar ${formatCurrency(m.remaining, transaction.currency)}.`,
      PAGE_MARGIN + 4.5,
      y + 10.8
    );
    y += 19;

    // I. Notes & agreement
    if (toggles.includeNotes && (transaction.agreementNotes || extraNotes)) {
      y = drawSectionHeading(doc, 'Catatan & Kesepakatan', y, 'E');
      const noteBody = [transaction.agreementNotes, extraNotes].filter(Boolean).join('\n\n');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.4);
      doc.setTextColor(...PRIMARY_INK);
      const lines = doc.splitTextToSize(noteBody, contentWidth);
      doc.text(lines, PAGE_MARGIN, y);
      y += lines.length * 4.4 + 6;
    }

    // J. Dual Signatures
    if (toggles.includeSignatures) {
      drawSignatureBlock(
        doc,
        y + 4,
        lang === 'en' ? 'Lender' : 'Pemberi Pinjaman',
        settings.lenderSignature,
        transaction.lender.name,
        lang === 'en' ? 'Borrower' : 'Penerima Pinjaman',
        settings.borrowerSignature,
        transaction.borrower.name,
        transaction.useMaterai
          ? { enabled: true, type: transaction.materaiType || 'fisik', serial: transaction.materaiSerial }
          : undefined
      );
    }

    // K. Attachments
    if (toggles.includeAttachments) {
      collectedAttachments.push(...collectAttachmentsForTransaction(transaction, 1));
    }
  } else if (docType === 'tagihan' && transaction) {
    const m = calculateTransactionMetrics(transaction);
    let y = drawHeader(
      doc,
      'SURAT TAGIHAN PEMBAYARAN',
      `Atas transaksi ${transaction.transactionNumber} — ${transaction.title}`,
      `INV-${transaction.transactionNumber}`,
      issuedDate,
      {
        label: m.remaining === 0 ? 'LUNAS' : m.isOverdue ? 'TERLAMBAT' : 'MENUNGGU',
        color: m.remaining === 0 ? COLOR_SUCCESS : m.isOverdue ? COLOR_DANGER : PRIMARY_INK,
        bg: m.remaining === 0 ? COLOR_SUCCESS_BG : m.isOverdue ? COLOR_DANGER_BG : SURFACE_SOFT,
      }
    );

    const halfW = (contentWidth - 8) / 2;
    let leftY = y;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...INK_SECONDARY);
    doc.text('DARI (PEMBERI PINJAMAN)', PAGE_MARGIN, leftY);
    leftY += 4.8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...PRIMARY_INK);
    doc.text(transaction.lender.name, PAGE_MARGIN, leftY);
    leftY += 4.8;
    if (toggles.includeContactInfo) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.4);
      doc.setTextColor(...INK_SECONDARY);
      if (transaction.lender.phone) {
        doc.text(transaction.lender.phone, PAGE_MARGIN, leftY);
        leftY += 4.2;
      }
      if (transaction.lender.address) {
        const addrLines = doc.splitTextToSize(transaction.lender.address, halfW);
        doc.text(addrLines, PAGE_MARGIN, leftY);
        leftY += addrLines.length * 4.2;
      }
    }

    let rightY = y;
    const rx = PAGE_MARGIN + halfW + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...INK_SECONDARY);
    doc.text('DITUJUKAN KEPADA (PENERIMA PINJAMAN)', rx, rightY);
    rightY += 4.8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...PRIMARY_INK);
    doc.text(transaction.borrower.name, rx, rightY);
    rightY += 4.8;
    if (toggles.includeContactInfo) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.4);
      doc.setTextColor(...INK_SECONDARY);
      if (transaction.borrower.phone) {
        doc.text(transaction.borrower.phone, rx, rightY);
        rightY += 4.2;
      }
      if (transaction.borrower.address) {
        const addrLines = doc.splitTextToSize(transaction.borrower.address, halfW);
        doc.text(addrLines, rx, rightY);
        rightY += addrLines.length * 4.2;
      }
    }

    y = Math.max(leftY, rightY) + 7;

    // Remaining Balance Banner
    doc.setFillColor(...(m.isOverdue ? COLOR_DANGER_BG : SURFACE_SOFT));
    doc.setDrawColor(...(m.remaining === 0 ? COLOR_SUCCESS : m.isOverdue ? COLOR_DANGER : PRIMARY_INK));
    doc.setLineWidth(0.35);
    doc.roundedRect(PAGE_MARGIN, y, contentWidth, 22, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...INK_SECONDARY);
    doc.text('SISA TAGIHAN YANG HARUS DIBAYAR', PAGE_MARGIN + 5.5, y + 7.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15.5);
    doc.setTextColor(...(m.remaining === 0 ? COLOR_SUCCESS : m.isOverdue ? COLOR_DANGER : PRIMARY_INK));
    doc.text(formatCurrency(m.remaining, transaction.currency), PAGE_MARGIN + 5.5, y + 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...INK_SECONDARY);
    doc.text(
      m.hasDueDate ? 'JATUH TEMPO PEMBAYARAN' : 'TANGGAL PINJAM',
      pageWidth - PAGE_MARGIN - 5.5,
      y + 7.5,
      { align: 'right' }
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...(m.isOverdue ? COLOR_DANGER : PRIMARY_INK));
    doc.text(
      m.hasDueDate ? formatDateId(transaction.dueDate) : formatDateId(transaction.date),
      pageWidth - PAGE_MARGIN - 5.5,
      y + 15.2,
      { align: 'right' }
    );
    y += 29;

    y = drawSectionHeading(doc, 'Rincian Kewajiban', y, 'A');
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Keperluan / Deskripsi', transaction.purpose || transaction.description || transaction.title, 48, contentWidth);
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Nominal Pokok', formatCurrency(transaction.principalAmount, transaction.currency), 48, contentWidth);
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Biaya Tambahan', formatCurrency(transaction.additionalFee, transaction.currency), 48, contentWidth);
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Total Kewajiban', formatCurrency(m.totalObligation, transaction.currency), 48, contentWidth, true);
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Total Pembayaran Tercatat', formatCurrency(m.totalPaid, transaction.currency), 48, contentWidth);
    y += 4;

    if (toggles.includePayments) {
      y = drawSectionHeading(doc, 'Riwayat Pembayaran', y, 'B');
      const payRows = sortPaymentsChronological(transaction.payments).map((p) => [
        p.paymentNumber,
        formatDateId(p.date, true),
        formatChannelShort(p.paymentChannel, p.method),
        p.referenceNumber || '-',
        formatCurrency(p.amount, transaction.currency),
      ]);
      autoTable(doc, {
        startY: y,
        head: [['No.', 'Tanggal', 'Metode', 'Referensi', 'Nominal']],
        body: payRows.length > 0 ? payRows : [['-', '-', 'Belum ada pembayaran masuk.', '-', '-']],
        theme: 'plain',
        margin: { left: PAGE_MARGIN, right: PAGE_MARGIN },
        styles: {
          font: 'helvetica',
          fontSize: 8,
          textColor: PRIMARY_INK,
          cellPadding: { top: 2.6, bottom: 2.6, left: 2.2, right: 2.2 },
          lineColor: HAIRLINE,
          lineWidth: 0.15,
        },
        headStyles: { fillColor: SURFACE_SOFT, textColor: INK_SECONDARY, fontStyle: 'bold', fontSize: 7.2 },
        columnStyles: { 4: { halign: 'right' } },
      });
      y = getLastTableY(doc, y + 16) + 8;
    }

    y = drawSectionHeading(doc, 'Instruksi Pembayaran', y, toggles.includePayments ? 'C' : 'B');
    if (settings.bankInfo.bankName || settings.bankInfo.accountNumber || settings.bankInfo.phoneNumber) {
      const labelTitle = settings.bankInfo.category === 'ewallet' ? 'E-Wallet' : 'Bank';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...INK_SECONDARY);
      doc.text(labelTitle, PAGE_MARGIN, y);
      const bOff = drawProviderBadge(
        doc,
        PAGE_MARGIN + 40,
        y,
        settings.bankInfo.providerId,
        settings.bankInfo.bankName
      );
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(...PRIMARY_INK);
      doc.text(settings.bankInfo.bankName || '-', PAGE_MARGIN + 40 + bOff.width, y);
      y += 5.5;
      if (settings.bankInfo.category === 'ewallet' && settings.bankInfo.phoneNumber) {
        y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Nomor HP / Wallet', settings.bankInfo.phoneNumber, 40, contentWidth, true);
      } else if (settings.bankInfo.accountNumber) {
        y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Nomor Rekening', settings.bankInfo.accountNumber, 40, contentWidth, true);
      }
      if (settings.bankInfo.accountHolder || transaction.lender.name) {
        y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Atas Nama', settings.bankInfo.accountHolder || transaction.lender.name, 40, contentWidth);
      }
    }
    const notesText = extraNotes || settings.paymentInstructions;
    if (toggles.includeNotes && notesText) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.4);
      doc.setTextColor(...INK_SECONDARY);
      const lines = doc.splitTextToSize(notesText, contentWidth);
      doc.text(lines, PAGE_MARGIN, y + 2);
      y += lines.length * 4.4 + 6;
    }

    if (toggles.includeSignatures) {
      drawSignatureBlock(
        doc,
        y + 4,
        lang === 'en' ? 'Sincerely, Lender' : 'Hormat kami, Pemberi Pinjaman',
        settings.lenderSignature,
        transaction.lender.name,
        undefined,
        undefined,
        undefined,
        transaction.useMaterai
          ? { enabled: true, type: transaction.materaiType || 'fisik', serial: transaction.materaiSerial }
          : undefined
      );
    }
  } else if (docType === 'kuitansi' && transaction && payment) {
    const remainingAfter = calculateRemainingAfterPayment(transaction, payment.id);
    let y = drawHeader(
      doc,
      'KUITANSI PEMBAYARAN',
      `Bukti penerimaan pembayaran atas transaksi ${transaction.transactionNumber}`,
      `KWT-${transaction.transactionNumber}-${payment.paymentNumber}`,
      payment.date,
      {
        label: remainingAfter === 0 ? 'PELUNASAN' : 'CICILAN',
        color: COLOR_SUCCESS,
        bg: COLOR_SUCCESS_BG,
      }
    );

    doc.setFillColor(...COLOR_SUCCESS_BG);
    doc.setDrawColor(...COLOR_SUCCESS);
    doc.setLineWidth(0.35);
    doc.roundedRect(PAGE_MARGIN, y, contentWidth, 24, 2.5, 2.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...INK_SECONDARY);
    doc.text('NOMINAL PEMBAYARAN DITERIMA', PAGE_MARGIN + 5.5, y + 7.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17.5);
    doc.setTextColor(...COLOR_SUCCESS);
    doc.text(formatCurrency(payment.amount, transaction.currency), PAGE_MARGIN + 5.5, y + 17.2);
    y += 31;

    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Nomor Kuitansi', `KWT-${transaction.transactionNumber}-${payment.paymentNumber}`, 52, contentWidth, true);
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Tanggal Pembayaran', formatDateId(payment.date), 52, contentWidth);
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Telah Diterima Dari', payment.payerName, 52, contentWidth, true);
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Diterima Oleh', transaction.lender.name, 52, contentWidth);
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Terbilang', terbilang(payment.amount, transaction.currency), 52, contentWidth, true);
    y = drawKeyValueRow(
      doc,
      PAGE_MARGIN,
      y,
      'Untuk Pembayaran',
      `${transaction.title} (${transaction.transactionNumber})`,
      52,
      contentWidth
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...INK_SECONDARY);
    doc.text('Bank / E-Wallet', PAGE_MARGIN, y);
    const kOff = drawProviderBadge(
      doc,
      PAGE_MARGIN + 52,
      y,
      payment.paymentChannel?.providerId,
      payment.paymentChannel?.providerName || payment.method
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...PRIMARY_INK);
    doc.text(formatChannelLabel(payment.paymentChannel, payment.method), PAGE_MARGIN + 52 + kOff.width, y);
    y += 5.5;
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Nomor Referensi', payment.referenceNumber || '-', 52, contentWidth);
    if (toggles.includeNotes && payment.notes) {
      y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Catatan Pembayaran', payment.notes, 52, contentWidth);
    }
    y += 3;

    doc.setDrawColor(...HAIRLINE);
    doc.setLineWidth(0.3);
    doc.line(PAGE_MARGIN, y, pageWidth - PAGE_MARGIN, y);
    y += 6.5;

    y = drawKeyValueRow(
      doc,
      PAGE_MARGIN,
      y,
      'Sisa Kewajiban Setelah Pembayaran',
      remainingAfter === 0
        ? `${formatCurrency(0, transaction.currency)} (LUNAS)`
        : formatCurrency(remainingAfter, transaction.currency),
      64,
      contentWidth,
      true
    );

    if (toggles.includeSignatures) {
      drawSignatureBlock(
        doc,
        y + 12,
        lang === 'en' ? 'Payment Receiver' : 'Penerima Pembayaran',
        settings.lenderSignature,
        transaction.lender.name,
        lang === 'en' ? 'Payer' : 'Yang Membayar',
        settings.borrowerSignature,
        payment.payerName,
        transaction.useMaterai
          ? { enabled: true, type: transaction.materaiType || 'fisik', serial: transaction.materaiSerial }
          : undefined
      );
    }

    if (toggles.includeAttachments && payment.attachment) {
      collectedAttachments.push({
        proofIndex: 1,
        label: `Bukti Pembayaran ${payment.paymentNumber} (${formatDateId(payment.date, true)})`,
        transactionNumber: transaction.transactionNumber,
        transactionDate: payment.date,
        paymentNumber: payment.paymentNumber,
        paymentAmountText: formatCurrency(payment.amount, transaction.currency),
        attachment: payment.attachment,
      });
    }
  } else if (docType === 'riwayat' && transaction) {
    const m = calculateTransactionMetrics(transaction);
    let y = drawHeader(
      doc,
      'Laporan Riwayat Cicilan',
      `${transaction.transactionNumber} — ${transaction.title}`,
      `RC-${transaction.transactionNumber}`,
      issuedDate,
      {
        label: m.remaining === 0 ? 'LUNAS' : m.paymentStatus.toUpperCase(),
        color: m.remaining === 0 ? COLOR_SUCCESS : m.isOverdue ? COLOR_DANGER : PRIMARY_INK,
        bg: m.remaining === 0 ? COLOR_SUCCESS_BG : m.isOverdue ? COLOR_DANGER_BG : SURFACE_SOFT,
      }
    );

    const gap = 3;
    const boxW = (contentWidth - gap * 2) / 3;
    drawSummaryBox(doc, PAGE_MARGIN, y, boxW, 'Total Kewajiban', formatCurrency(m.totalObligation, transaction.currency));
    drawSummaryBox(doc, PAGE_MARGIN + (boxW + gap), y, boxW, 'Total Dibayar', formatCurrency(m.totalPaid, transaction.currency), COLOR_SUCCESS);
    drawSummaryBox(
      doc,
      PAGE_MARGIN + (boxW + gap) * 2,
      y,
      boxW,
      'Sisa Kewajiban',
      formatCurrency(m.remaining, transaction.currency),
      m.remaining === 0 ? COLOR_SUCCESS : COLOR_WARNING
    );
    y += 24;

    if (toggles.includeCharts) {
      y = drawProgressBar(doc, PAGE_MARGIN, y, contentWidth, m.progressPercent, 'Progres Cicilan');
      if (transaction.payments.length >= 2) {
        drawCumulativeChart(doc, PAGE_MARGIN, y, contentWidth, 42, transaction);
        y += 48;
      }
    }

    const sorted = sortPaymentsChronological(transaction.payments);
    let cumulative = 0;
    const body = sorted.map((p) => {
      cumulative += Math.max(0, Number(p.amount) || 0);
      const rem = Math.max(0, m.totalObligation - cumulative);
      return [
        p.paymentNumber,
        formatDateId(p.date, true),
        p.payerName,
        formatChannelShort(p.paymentChannel, p.method),
        p.referenceNumber || '-',
        p.attachment ? 'Ada' : '-',
        formatCurrency(p.amount, transaction.currency),
        formatCurrency(rem, transaction.currency),
      ];
    });

    autoTable(doc, {
      startY: y,
      head: [['No.', 'Tanggal', 'Pembayar', 'Metode', 'Referensi', 'Bukti', 'Dibayar', 'Sisa']],
      body: body.length > 0 ? body : [['-', '-', 'Belum ada pembayaran cicilan.', '-', '-', '-', '-', '-']],
      foot:
        body.length > 0
          ? [
              [
                'TOTAL',
                '',
                `${sorted.length} cicilan`,
                '',
                '',
                '',
                formatCurrency(m.totalPaid, transaction.currency),
                formatCurrency(m.remaining, transaction.currency),
              ],
            ]
          : undefined,
      theme: 'plain',
      margin: { left: PAGE_MARGIN, right: PAGE_MARGIN },
      styles: {
        font: 'helvetica',
        fontSize: 7.8,
        textColor: PRIMARY_INK,
        cellPadding: { top: 2.8, bottom: 2.8, left: 2, right: 2 },
        lineColor: HAIRLINE,
        lineWidth: 0.15,
      },
      headStyles: { fillColor: SURFACE_SOFT, textColor: INK_SECONDARY, fontStyle: 'bold', fontSize: 7 },
      footStyles: { fillColor: SURFACE_ALT, textColor: PRIMARY_INK, fontStyle: 'bold', fontSize: 7.6 },
      columnStyles: { 5: { halign: 'center' }, 6: { halign: 'right' }, 7: { halign: 'right' } },
    });

    if (toggles.includeAttachments) {
      let idx = 1;
      for (const p of sorted) {
        if (p.attachment) {
          collectedAttachments.push({
            proofIndex: idx++,
            label: `Bukti Pembayaran ${p.paymentNumber} (${formatDateId(p.date, true)})`,
            transactionNumber: transaction.transactionNumber,
            transactionDate: p.date,
            paymentNumber: p.paymentNumber,
            paymentAmountText: formatCurrency(p.amount, transaction.currency),
            attachment: p.attachment,
          });
        }
      }
    }
  } else if (docType === 'pelunasan' && transaction) {
    const m = calculateTransactionMetrics(transaction);
    if (m.remaining > 0) {
      throw new Error('Surat Keterangan Pelunasan hanya dapat dibuat apabila seluruh kewajiban telah lunas.');
    }
    const settledDate = m.settledDate || issuedDate;

    let y = drawHeader(
      doc,
      'SURAT KETERANGAN PELUNASAN',
      `Pernyataan penyelesaian penuh atas transaksi ${transaction.transactionNumber}`,
      `LNS-${transaction.transactionNumber}`,
      issuedDate,
      { label: 'LUNAS', color: COLOR_SUCCESS, bg: COLOR_SUCCESS_BG }
    );

    doc.setFillColor(...COLOR_SUCCESS_BG);
    doc.setDrawColor(...COLOR_SUCCESS);
    doc.setLineWidth(0.35);
    doc.roundedRect(PAGE_MARGIN, y, contentWidth, 16, 2.5, 2.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...COLOR_SUCCESS);
    doc.text('STATUS AKHIR: LUNAS (SISA Rp0)', PAGE_MARGIN + 5.5, y + 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(...PRIMARY_INK);
    doc.text(`Tanggal pelunasan: ${formatDateId(settledDate)}`, pageWidth - PAGE_MARGIN - 5.5, y + 10, {
      align: 'right',
    });
    y += 24;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(...PRIMARY_INK);
    const intro = doc.splitTextToSize(
      `Dengan ini dinyatakan bahwa seluruh kewajiban atas transaksi ${transaction.transactionNumber} ("${transaction.title}") telah dibayar penuh sesuai rincian berikut:`,
      contentWidth
    );
    doc.text(intro, PAGE_MARGIN, y);
    y += intro.length * 5 + 6;

    y = drawSectionHeading(doc, 'Identitas Para Pihak', y, 'A');
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Pemberi Pinjaman', transaction.lender.name, 48, contentWidth, true);
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Penerima Pinjaman', transaction.borrower.name, 48, contentWidth, true);
    y += 5;

    y = drawSectionHeading(doc, 'Ringkasan Pelunasan', y, 'B');
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Nomor Transaksi', transaction.transactionNumber, 48, contentWidth);
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Nominal Kewajiban Awal', formatCurrency(m.totalObligation, transaction.currency), 48, contentWidth);
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Total Pembayaran', formatCurrency(m.totalPaid, transaction.currency), 48, contentWidth, true);
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, 'Sisa Kewajiban', `${formatCurrency(0, transaction.currency)} (LUNAS)`, 48, contentWidth, true);
    y = drawKeyValueRow(doc, PAGE_MARGIN, y, lang === 'en' ? 'Settlement Date' : 'Tanggal Pelunasan', formatDateId(settledDate), 48, contentWidth);
    if (transaction.useMaterai) {
      const mType = transaction.materaiType === 'emeterai' ? 'e-Meterai Rp10.000' : 'Meterai Fisik Rp10.000';
      const mVal = transaction.materaiSerial ? `${mType} (${transaction.materaiSerial})` : mType;
      y = drawKeyValueRow(doc, PAGE_MARGIN, y, lang === 'en' ? 'Duty Stamp' : 'Materai', mVal, 48, contentWidth, true);
    }
    y += 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...PRIMARY_INK);
    const statement = doc.splitTextToSize(
      lang === 'en'
        ? 'This Settlement Certificate is issued based on recorded payment entries confirming that all obligations have been fully settled with zero remaining balance.'
        : 'Demikian Surat Keterangan Pelunasan ini dibuat berdasarkan catatan pembayaran resmi sebagai bukti bahwa seluruh kewajiban yang tercatat telah diselesaikan dan tidak terdapat sisa tagihan lagi.',
      contentWidth
    );
    doc.text(statement, PAGE_MARGIN, y);
    y += statement.length * 4.8 + 10;

    if (toggles.includeSignatures) {
      drawSignatureBlock(
        doc,
        y,
        lang === 'en' ? 'Lender' : 'Pemberi Pinjaman',
        settings.lenderSignature,
        transaction.lender.name,
        lang === 'en' ? 'Borrower' : 'Penerima Pinjaman',
        settings.borrowerSignature,
        transaction.borrower.name,
        transaction.useMaterai
          ? { enabled: true, type: transaction.materaiType || 'fisik', serial: transaction.materaiSerial }
          : undefined
      );
    }

    if (toggles.includeAttachments) {
      collectedAttachments.push(...collectAttachmentsForTransaction(transaction, 1));
    }
  }

  // Append uncropped image attachments (2 per page)
  if (toggles.includeAttachments && collectedAttachments.length > 0) {
    appendImageAttachmentPages(doc, collectedAttachments, issuedDate, warnings);
  }

  const pdfAttachmentsToMerge = toggles.includeAttachments
    ? collectedAttachments.filter((e) => e.attachment.type === 'application/pdf')
    : [];

  return { doc, pdfAttachmentsToMerge, warnings };
}

/**
 * Generates the final A4 PDF asynchronously, merging attached PDF documents
 * into the final file via pdf-lib when includeAttachments is enabled.
 */
export async function generateDebtNotePdfAsync(
  options: GeneratePdfOptions
): Promise<GeneratedPdfResult> {
  const { doc, pdfAttachmentsToMerge, warnings } = buildCorePdf(options);
  const filename = getPdfFilename(options.docType, options.transaction, options.payment);

  // Add page numbers on core jsPDF pages
  let pageCount = addFooters(doc);
  let finalBytes: Uint8Array = new Uint8Array(doc.output('arraybuffer'));

  // Merge attached PDF documents directly into the exported PDF using pdf-lib
  if (pdfAttachmentsToMerge.length > 0) {
    try {
      const mergedPdf = await PDFDocument.load(finalBytes);
      for (const entry of pdfAttachmentsToMerge) {
        if (!entry.attachment.dataUrl) {
          warnings.push(`Lampiran PDF "${entry.attachment.name}" tidak memiliki data file.`);
          continue;
        }
        try {
          const attBytes = dataUrlToUint8Array(entry.attachment.dataUrl);
          const attDoc = await PDFDocument.load(attBytes, { ignoreEncryption: true });
          const copiedPages = await mergedPdf.copyPages(attDoc, attDoc.getPageIndices());
          copiedPages.forEach((p) => mergedPdf.addPage(p));
        } catch {
          warnings.push(`Lampiran PDF "${entry.attachment.name}" tidak dapat digabungkan (file mungkin rusak atau terenkripsi).`);
        }
      }
      finalBytes = await mergedPdf.save();
      pageCount = mergedPdf.getPageCount();
    } catch {
      warnings.push('Sebagian lampiran PDF gagal digabungkan ke dokumen akhir.');
    }
  }

  const copyBuffer = new ArrayBuffer(finalBytes.byteLength);
  new Uint8Array(copyBuffer).set(finalBytes);
  const blob = new Blob([copyBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  return { blob, url, filename, pageCount, warnings };
}
