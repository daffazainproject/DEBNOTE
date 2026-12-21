import type { Attachment, AttachmentCategory } from '../types/debt';
import { generateId, todayIso } from './finance';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_DOC_TYPES = ['application/pdf'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB (safe with IndexedDB temp blob store)

export interface FileValidationResult {
  ok: boolean;
  error?: string;
}

export function validateAttachmentFile(
  file: File,
  imagesOnly = false
): FileValidationResult {
  const allowed = imagesOnly
    ? ALLOWED_IMAGE_TYPES
    : [...ALLOWED_IMAGE_TYPES, ...ALLOWED_DOC_TYPES];

  const isAllowedMime = allowed.includes(file.type);
  const lower = file.name.toLowerCase();
  const isAllowedExt =
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp') ||
    (!imagesOnly && lower.endsWith('.pdf'));

  if (!isAllowedMime && !isAllowedExt) {
    return {
      ok: false,
      error: imagesOnly
        ? 'Format file harus JPG, JPEG, PNG, atau WebP.'
        : 'Format file harus JPG, JPEG, PNG, WebP, atau PDF.',
    };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      ok: false,
      error: 'Ukuran file maksimal 5 MB agar tetap cepat diproses dan diekspor ke PDF.',
    };
  }

  return { ok: true };
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Optimizes large smartphone photos gently while preserving original aspect ratio
 * and sharp legibility for transfer receipts, kuitansi, and A4 PDF export.
 */
async function compressImageIfNeeded(dataUrl: string, mimeType: string): Promise<string> {
  if (!mimeType.startsWith('image/')) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let { width, height } = img;
      if (width <= maxDim && height <= maxDim && dataUrl.length < 480_000) {
        resolve(dataUrl);
        return;
      }
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function processAttachmentFile(
  file: File,
  category: AttachmentCategory = 'dokumen',
  options?: { caption?: string; proofDate?: string }
): Promise<{ ok: true; attachment: Attachment } | { ok: false; error: string }> {
  const check = validateAttachmentFile(file);
  if (!check.ok) {
    return { ok: false, error: check.error || 'File tidak valid.' };
  }
  try {
    const rawUrl = await readFileAsDataUrl(file);
    const lower = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
    const isImage = !isPdf;
    const dataUrl = isImage ? await compressImageIfNeeded(rawUrl, file.type || 'image/jpeg') : rawUrl;
    return {
      ok: true,
      attachment: {
        id: generateId('att'),
        name: file.name,
        type: isPdf ? 'application/pdf' : 'image/jpeg',
        size: file.size,
        dataUrl,
        uploadedAt: new Date().toISOString(),
        category,
        caption: options?.caption?.trim() || undefined,
        proofDate: options?.proofDate || todayIso(),
      },
    };
  } catch {
    return { ok: false, error: 'Gagal memproses file lampiran.' };
  }
}
