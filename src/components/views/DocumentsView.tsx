import { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Eye,
  FileDown,
  Printer,
  Share2,
} from 'lucide-react';
import type {
  PdfDocType,
  PdfExportToggles,
  SessionSettings,
  Transaction,
} from '../../types/debt';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  calculateTransactionMetrics,
  formatCurrency,
  formatDateId,
  getPdfFilename,
} from '../../utils/finance';
import {
  DEFAULT_PDF_TOGGLES,
  generateDebtNotePdfAsync,
  type GeneratedPdfResult,
} from '../../utils/pdf';
import { SignaturePad } from '../SignaturePad';
import { PdfHtmlPreview } from '../ui/PdfHtmlPreview';

interface DocumentsViewProps {
  transactions: Transaction[];
  settings: SessionSettings;
  initialDocType?: PdfDocType;
  initialTransactionId?: string | null;
  initialPaymentId?: string | null;
  onUpdateSettings: (next: SessionSettings) => void;
  onExported: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const DOC_OPTIONS: Array<{ id: PdfDocType; label: string; desc: string }> = [
  { id: 'laporan', label: 'Rekap Seluruh Utang dan Piutang', desc: 'Ringkasan seluruh transaksi & grafik perbandingan' },
  { id: 'detail', label: 'Laporan Transaksi Lengkap', desc: 'Rincian lengkap satu transaksi, grafik & lampiran' },
  { id: 'tagihan', label: 'Surat Tagihan', desc: 'SURAT TAGIHAN PEMBAYARAN resmi & instruksi transfer' },
  { id: 'kuitansi', label: 'Kuitansi Pembayaran', desc: 'Bukti penerimaan pembayaran dengan terbilang' },
  { id: 'riwayat', label: 'Laporan Riwayat Cicilan', desc: 'Progres cicilan, kurva pembayaran & sisa saldo' },
  { id: 'pelunasan', label: 'Surat Keterangan Pelunasan', desc: 'Khusus transaksi yang sudah 100% LUNAS' },
  { id: 'lengkap', label: 'Rekap Lengkap Beserta Bukti', desc: 'Semua transaksi, pembayaran, foto & lampiran PDF' },
];

const TOGGLE_ITEMS: Array<{ key: keyof PdfExportToggles; label: string }> = [
  { key: 'includeCharts', label: 'Grafik' },
  { key: 'includePayments', label: 'Riwayat Pembayaran' },
  { key: 'includeAttachments', label: 'Bukti Foto/PDF' },
  { key: 'includeSignatures', label: 'Tanda Tangan' },
  { key: 'includeNotes', label: 'Catatan' },
  { key: 'includeContactInfo', label: 'Info Kontak' },
];

export function DocumentsView({
  transactions,
  settings,
  initialDocType = 'laporan',
  initialTransactionId,
  initialPaymentId,
  onUpdateSettings,
  onExported,
  onNotify,
}: DocumentsViewProps) {
  const [docType, setDocType] = useState<PdfDocType>(initialDocType);
  const [trxId, setTrxId] = useState<string>(initialTransactionId || transactions[0]?.id || '');
  const [payId, setPayId] = useState<string>(initialPaymentId || '');
  const [extraNotes, setExtraNotes] = useState<string>(settings.paymentInstructions || '');
  const [toggles, setToggles] = useState<PdfExportToggles>(DEFAULT_PDF_TOGGLES);
  const [preview, setPreview] = useState<GeneratedPdfResult | null>(null);
  const [previewMode, setPreviewMode] = useState<'html' | 'pdf'>('html');
  const [genError, setGenError] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    setDocType(initialDocType);
    if (initialTransactionId) setTrxId(initialTransactionId);
    if (initialPaymentId) setPayId(initialPaymentId);
  }, [initialDocType, initialTransactionId, initialPaymentId]);

  useEffect(() => {
    if (!trxId && transactions[0]?.id) {
      setTrxId(transactions[0].id);
    }
  }, [transactions, trxId]);

  const selectedTrx = useMemo(
    () => transactions.find((t) => t.id === trxId) || null,
    [transactions, trxId]
  );

  const selectedMetrics = selectedTrx ? calculateTransactionMetrics(selectedTrx) : null;

  useEffect(() => {
    if (!selectedTrx) {
      setPayId('');
      return;
    }
    if (!selectedTrx.payments.some((p) => p.id === payId)) {
      setPayId(selectedTrx.payments[selectedTrx.payments.length - 1]?.id || '');
    }
  }, [selectedTrx, payId]);

  const selectedPayment = useMemo(
    () => selectedTrx?.payments.find((p) => p.id === payId) || undefined,
    [selectedTrx, payId]
  );

  useEffect(() => {
    return () => {
      if (preview?.url) {
        URL.revokeObjectURL(preview.url);
      }
    };
  }, [preview?.url]);

  const needsTransaction = ['detail', 'tagihan', 'kuitansi', 'riwayat', 'pelunasan'].includes(docType);
  const needsPayment = docType === 'kuitansi';
  const isPaidRequiredAndUnpaid =
    docType === 'pelunasan' && (!selectedMetrics || selectedMetrics.remaining > 0);
  const isMissingPayment = needsPayment && !selectedPayment;
  const isMissingTransaction = needsTransaction && !selectedTrx;

  const expectedFilename = getPdfFilename(
    docType,
    selectedTrx || undefined,
    selectedPayment
  );

  const buildPdf = async (): Promise<GeneratedPdfResult | null> => {
    setGenError('');
    if (isMissingTransaction) {
      setGenError('Pilih transaksi terlebih dahulu.');
      return null;
    }
    if (isMissingPayment) {
      setGenError('Transaksi ini belum memiliki pembayaran untuk dibuatkan kuitansi.');
      return null;
    }
    if (isPaidRequiredAndUnpaid) {
      setGenError(
        'Surat Keterangan Pelunasan hanya aktif apabila seluruh kewajiban telah dibayar penuh (sisa Rp0).'
      );
      return null;
    }

    setIsGenerating(true);
    try {
      const result = await generateDebtNotePdfAsync({
        docType,
        transactions,
        transaction: selectedTrx || undefined,
        payment: selectedPayment,
        settings,
        extraNotes,
        toggles,
      });
      setPreview((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return result;
      });
      if (result.warnings.length > 0) {
        onNotify('info', result.warnings[0]);
      }
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat dokumen PDF.';
      setGenError(msg);
      onNotify('error', msg);
      return null;
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGeneratePreview = async () => {
    const result = await buildPdf();
    if (result) {
      setPreviewMode('html');
      onNotify('success', `Pratinjau ${result.filename} (${result.pageCount} halaman) siap.`);
    }
  };

  const handleDownloadPdf = async () => {
    const target = preview || (await buildPdf());
    if (!target) return;

    const link = document.createElement('a');
    link.href = target.url;
    link.download = target.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onExported();
    onNotify('success', `Dokumen ${target.filename} berhasil diunduh.`);
  };

  const handleSharePdf = async () => {
    const target = preview || (await buildPdf());
    if (!target) return;

    try {
      const file = new File([target.blob], target.filename, { type: 'application/pdf' });
      if (
        typeof navigator !== 'undefined' &&
        'canShare' in navigator &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] }) &&
        typeof navigator.share === 'function'
      ) {
        await navigator.share({
          files: [file],
          title: target.filename,
          text: `Dokumen ${target.filename} dari DebtNote`,
        });
        onExported();
        return;
      }
      onNotify(
        'info',
        'Perangkat ini belum mendukung berbagi file PDF langsung. Gunakan tombol Unduh PDF lalu bagikan secara manual.'
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      onNotify('error', 'Gagal membuka dialog berbagi file.');
    }
  };

  const handlePrint = async () => {
    const target = preview || (await buildPdf());
    if (!target) return;
    window.setTimeout(() => {
      if (previewMode === 'pdf') {
        const iframe = document.getElementById('debtnote-pdf-frame') as HTMLIFrameElement | null;
        if (iframe?.contentWindow) {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
          return;
        }
      }
      window.print();
    }, 120);
  };

  const handleCopyTagihanMessage = async () => {
    if (!selectedTrx || !selectedMetrics) return;
    const msg = buildWhatsAppMessage(selectedTrx, selectedMetrics);
    try {
      await navigator.clipboard.writeText(msg);
      onNotify('success', 'Pesan tagihan berhasil disalin ke clipboard.');
    } catch {
      onNotify('error', 'Gagal menyalin pesan.');
    }
  };

  const toggleOption = (key: keyof PdfExportToggles) => {
    setToggles((prev) => ({ ...prev, [key]: !prev[key] }));
    setPreview(null);
  };

  const whatsAppUrl =
    selectedTrx && selectedMetrics
      ? buildWhatsAppUrl(
          selectedTrx.type === 'PIUTANG'
            ? selectedTrx.borrower.phone
            : selectedTrx.lender.phone,
          buildWhatsAppMessage(selectedTrx, selectedMetrics)
        )
      : '#';

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring/25';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          Dokumen & Ekspor PDF
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Buat dokumen A4 profesional dengan logo vektor, grafik otomatis, penggabungan bukti PDF, serta pratinjau langsung.
        </p>
      </div>

      {/* Document Type Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {DOC_OPTIONS.map((opt) => {
          const active = docType === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setDocType(opt.id);
                setGenError('');
                setPreview(null);
              }}
              className={`p-4 rounded-2xl border text-left transition-all ${
                opt.id === 'lengkap' ? 'sm:col-span-2 lg:col-span-2' : ''
              } ${
                active
                  ? 'border-primary bg-primary/[0.06]'
                  : 'border-border liquid-glass hover:bg-black/[0.02] dark:hover:bg-white/[0.04]'
              }`}
            >
              <p
                className={`text-sm font-semibold ${
                  active ? 'text-primary' : 'text-foreground'
                }`}
              >
                {opt.label}
              </p>
              <p className="mt-1 text-xs text-muted-foreground leading-snug">
                {opt.desc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Configuration & Actions */}
      <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-foreground">
              Pengaturan Dokumen
            </h3>
            <p className="text-xs text-muted-foreground font-mono">
              Nama file otomatis: {expectedFilename}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleGeneratePreview}
              disabled={isGenerating || isPaidRequiredAndUnpaid || isMissingTransaction || isMissingPayment}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] text-xs font-semibold text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] disabled:opacity-45 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              {isGenerating ? 'Menyusun...' : 'Pratinjau PDF'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={isGenerating || isPaidRequiredAndUnpaid || isMissingTransaction || isMissingPayment}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] text-xs font-semibold text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] disabled:opacity-45 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak
            </button>
            <button
              type="button"
              onClick={handleSharePdf}
              disabled={isGenerating || isPaidRequiredAndUnpaid || isMissingTransaction || isMissingPayment}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] text-xs font-semibold text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] disabled:opacity-45 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              Bagikan PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isGenerating || isPaidRequiredAndUnpaid || isMissingTransaction || isMissingPayment}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold disabled:opacity-45 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh PDF
            </button>
          </div>
        </div>

        {/* 6 Export Content Toggles */}
        <div className="pt-3 border-t border-border">
          <p className="text-xs font-medium text-muted-foreground mb-2.5">
            Komponen yang disertakan dalam PDF
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {TOGGLE_ITEMS.map((item) => {
              const checked = toggles[item.key];
              return (
                <label
                  key={item.key}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors select-none ${
                    checked
                      ? 'border-primary/40 bg-primary/[0.06] text-foreground'
                      : 'border-border bg-background/60 text-muted-foreground hover:bg-muted/50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleOption(item.key)}
                    className="h-3.5 w-3.5 rounded border-border accent-[#09090B] dark:accent-white"
                  />
                  <span className="truncate">{item.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Selectors */}
        {needsTransaction && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-border">
            <div>
              <label htmlFor="doc-trx" className="block text-xs font-medium text-muted-foreground mb-1.5">
                Pilih transaksi
              </label>
              <select
                id="doc-trx"
                value={trxId}
                onChange={(e) => {
                  setTrxId(e.target.value);
                  setPreview(null);
                  setGenError('');
                }}
                className={inputClass}
              >
                {transactions.length === 0 ? (
                  <option value="">Belum ada transaksi</option>
                ) : (
                  transactions.map((t) => {
                    const m = calculateTransactionMetrics(t);
                    return (
                      <option key={t.id} value={t.id}>
                        {t.transactionNumber} — {t.title} ({m.paymentStatus})
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            {needsPayment && selectedTrx && (
              <div>
                <label htmlFor="doc-pay" className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Pilih pembayaran untuk kuitansi
                </label>
                <select
                  id="doc-pay"
                  value={payId}
                  onChange={(e) => {
                    setPayId(e.target.value);
                    setPreview(null);
                    setGenError('');
                  }}
                  className={inputClass}
                >
                  {selectedTrx.payments.length === 0 ? (
                    <option value="">Belum ada pembayaran</option>
                  ) : (
                    selectedTrx.payments.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.paymentNumber} — {formatDateId(p.date, true)} ({formatCurrency(p.amount, selectedTrx.currency)})
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Billing specific bank + WA options */}
        {docType === 'tagihan' && (
          <div className="space-y-4 pt-4 border-t border-border">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Nama bank (opsional)
                </label>
                <input
                  type="text"
                  value={settings.bankInfo.bankName}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      bankInfo: { ...settings.bankInfo, bankName: e.target.value },
                    })
                  }
                  placeholder="BCA / Mandiri / BRI"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Nomor rekening (opsional)
                </label>
                <input
                  type="text"
                  value={settings.bankInfo.accountNumber}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      bankInfo: { ...settings.bankInfo, accountNumber: e.target.value },
                    })
                  }
                  placeholder="1234567890"
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Atas nama rekening
                </label>
                <input
                  type="text"
                  value={settings.bankInfo.accountHolder}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      bankInfo: { ...settings.bankInfo, accountHolder: e.target.value },
                    })
                  }
                  placeholder="Nama pemilik rekening"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Instruksi pembayaran / catatan tambahan
              </label>
              <textarea
                rows={2}
                value={extraNotes}
                onChange={(e) => setExtraNotes(e.target.value)}
                className={inputClass}
              />
            </div>

            {selectedTrx && selectedMetrics && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyTagihanMessage}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] text-xs font-medium text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Salin Pesan Tagihan
                </button>
                <a
                  href={whatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16A34A]/10 text-xs font-semibold text-[#16A34A] dark:text-[#30D158] hover:bg-[#16A34A]/15 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Bagikan melalui WhatsApp
                </a>
              </div>
            )}
          </div>
        )}

        {genError && (
          <p className="text-xs font-medium text-[#E5484D] dark:text-[#FF453A]">
            {genError}
          </p>
        )}

        {isMissingTransaction && !genError && (
          <p className="text-xs text-muted-foreground">
            Tambahkan transaksi terlebih dahulu agar dokumen ini dapat dibuat.
          </p>
        )}

        {isMissingPayment && !isMissingTransaction && !genError && (
          <p className="text-xs text-[#D97706] dark:text-[#FF9F0A]">
            Transaksi yang dipilih belum memiliki catatan pembayaran untuk dijadikan Kuitansi.
          </p>
        )}

        {isPaidRequiredAndUnpaid && !isMissingTransaction && !genError && (
          <p className="text-xs text-[#D97706] dark:text-[#FF9F0A]">
            Surat Keterangan Pelunasan hanya dapat dibuat setelah transaksi berstatus Lunas (sisa kewajiban Rp0).
          </p>
        )}
      </div>

      {/* Live PDF Preview Frame */}
      <div className="rounded-3xl liquid-glass border border-border p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Pratinjau Dokumen A4
            </h3>
            {preview && (
              <p className="text-xs text-muted-foreground tabular-nums">
                {preview.pageCount} halaman · {preview.filename}
              </p>
            )}
          </div>
          {preview && (
            <div className="inline-flex items-center rounded-xl border border-border bg-black/[0.03] dark:bg-white/[0.06] p-1">
              <button
                type="button"
                onClick={() => setPreviewMode('html')}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  previewMode === 'html'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Tampilan A4
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('pdf')}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  previewMode === 'pdf'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                PDF Asli
              </button>
            </div>
          )}
        </div>

        {preview?.warnings && preview.warnings.length > 0 && (
          <div className="mb-3 rounded-xl border border-[#D97706]/30 bg-[#D97706]/10 px-3.5 py-2.5 text-xs text-[#D97706] dark:text-[#FF9F0A]">
            {preview.warnings.map((w, idx) => (
              <p key={idx}>{w}</p>
            ))}
          </div>
        )}

        {preview ? (
          previewMode === 'html' ? (
            <div className="rounded-2xl border border-border bg-[#F4F4F5] dark:bg-white/[0.04] p-4 sm:p-6 overflow-auto max-h-[780px]">
              <PdfHtmlPreview
                docType={docType}
                transactions={transactions}
                transaction={selectedTrx || undefined}
                payment={selectedPayment}
                settings={settings}
                extraNotes={extraNotes}
                toggles={toggles}
              />
            </div>
          ) : (
            <div className="space-y-2">
              <div className="rounded-2xl overflow-hidden border border-border bg-[#F5F5F7]">
                <iframe
                  id="debtnote-pdf-frame"
                  src={preview.url}
                  title="Pratinjau PDF DebtNote"
                  className="w-full h-[680px] border-0"
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                Jika browser tidak menampilkan pratinjau PDF tertanam secara langsung, gunakan Tampilan A4 atau klik Unduh PDF.
              </p>
            </div>
          )
        ) : (
          <div className="py-16 px-6 rounded-2xl bg-[#F5F5F7] dark:bg-white/[0.03] text-center space-y-3">
            <FileDown className="mx-auto w-8 h-8 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">
              Klik "Pratinjau PDF" untuk menampilkan dokumen A4
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Dokumen PDF A4 lengkap dengan logo, rincian bank/e-wallet, grafik otomatis, dan lampiran bukti siap diunduh atau dibagikan.
            </p>
          </div>
        )}
      </div>

      {/* Local Signature Pads */}
      <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-6">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            Tanda Tangan Dokumen (Opsional)
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Gambar atau unggah tanda tangan untuk disematkan ke Laporan Transaksi, Surat Tagihan, Kuitansi, dan Surat Keterangan Pelunasan.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SignaturePad
            label="Pemberi Pinjaman"
            defaultName={selectedTrx?.lender.name || ''}
            value={settings.lenderSignature}
            onChange={(sig) =>
              onUpdateSettings({ ...settings, lenderSignature: sig })
            }
            onError={(msg) => onNotify('error', msg)}
          />
          <SignaturePad
            label="Penerima Pinjaman"
            defaultName={selectedTrx?.borrower.name || ''}
            value={settings.borrowerSignature}
            onChange={(sig) =>
              onUpdateSettings({ ...settings, borrowerSignature: sig })
            }
            onError={(msg) => onNotify('error', msg)}
          />
        </div>
      </div>
    </div>
  );
}
