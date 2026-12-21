import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, X } from 'lucide-react';
import type { Attachment } from '../../types/debt';
import { formatDateId, formatFileSize, getAttachmentCategoryLabel } from '../../utils/finance';

interface ImageLightboxProps {
  attachment: Attachment | null;
  subtitle?: string;
  onClose: () => void;
}

/**
 * Full-screen Liquid Glass lightbox for inspecting receipt/transfer proof photos
 * at full aspect ratio without cropping.
 */
export function ImageLightbox({ attachment, subtitle, onClose }: ImageLightboxProps) {
  useEffect(() => {
    if (!attachment) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [attachment, onClose]);

  const handleDownload = () => {
    if (!attachment?.dataUrl) return;
    const link = document.createElement('a');
    link.href = attachment.dataUrl;
    link.download = attachment.name || 'bukti-transaksi.jpg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <AnimatePresence>
      {attachment && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau bukti ${attachment.name}`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-card shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">
                  {attachment.name}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {subtitle || getAttachmentCategoryLabel(attachment.category)}
                  {' · '}
                  {formatFileSize(attachment.size)}
                  {attachment.proofDate ? ` · ${formatDateId(attachment.proofDate, true)}` : ''}
                </p>
                {attachment.caption && (
                  <p className="mt-1 text-xs text-foreground/85">{attachment.caption}</p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {attachment.dataUrl && (
                  <button
                    type="button"
                    onClick={handleDownload}
                    aria-label="Unduh bukti"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Unduh</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup pratinjau"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-background text-foreground transition-colors hover:bg-muted"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Image viewport preserving aspect ratio */}
            <div className="flex flex-1 items-center justify-center overflow-auto bg-[#F5F5F7] dark:bg-[#09090B] p-4 sm:p-6">
              {attachment.type.startsWith('image/') && attachment.dataUrl ? (
                <img
                  src={attachment.dataUrl}
                  alt={attachment.caption || attachment.name}
                  className="max-h-[70vh] w-auto max-w-full rounded-xl bg-white object-contain shadow-sm"
                />
              ) : (
                <div className="rounded-2xl border border-border bg-card p-8 text-center">
                  <p className="text-sm font-medium text-foreground">
                    File tidak dapat ditampilkan sebagai gambar.
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Gunakan tombol Unduh untuk membuka dokumen secara terpisah.
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
