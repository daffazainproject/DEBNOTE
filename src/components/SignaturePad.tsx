import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Upload, Check } from 'lucide-react';
import type { SignatureData } from '../types/debt';
import { validateAttachmentFile, readFileAsDataUrl } from '../utils/file';
import { todayIso } from '../utils/finance';
import { useLanguage } from '../i18n/LanguageContext';

interface SignaturePadProps {
  label: string;
  defaultName?: string;
  value?: SignatureData | null;
  onChange: (sig: SignatureData | null) => void;
  onError?: (msg: string) => void;
}

export function SignaturePad({
  label,
  defaultName = '',
  value,
  onChange,
  onError,
}: SignaturePadProps) {
  const { pick } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(Boolean(value?.imageDataUrl));
  const [signerName, setSignerName] = useState(value?.signerName || defaultName);
  const [signedDate, setSignedDate] = useState(value?.signedAt?.slice(0, 10) || todayIso());

  useEffect(() => {
    setSignerName(value?.signerName || defaultName);
    setSignedDate(value?.signedAt?.slice(0, 10) || todayIso());
    setHasStroke(Boolean(value?.imageDataUrl));

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (value?.imageDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = value.imageDataUrl;
    }
  }, [value?.imageDataUrl, value?.signerName, value?.signedAt, defaultName]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.strokeStyle = '#1D1D1F';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    isDrawingRef.current = true;
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    onChange({
      imageDataUrl: canvas.toDataURL('image/png'),
      signerName: signerName.trim() || defaultName || '',
      signedAt: signedDate,
    });
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasStroke(false);
    onChange(null);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const check = validateAttachmentFile(file, true);
    if (!check.ok) {
      onError?.(check.error || pick('Format gambar tanda tangan tidak valid.', 'Invalid signature image format.'));
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onChange({
        imageDataUrl: dataUrl,
        signerName: signerName.trim() || defaultName || '',
        signedAt: signedDate,
      });
      setHasStroke(true);
    } catch {
      onError?.(pick('Gagal membaca file tanda tangan.', 'Failed to read signature file.'));
    }
  };

  const handleMetaUpdate = (newName: string, newDate: string) => {
    setSignerName(newName);
    setSignedDate(newDate);
    if (value?.imageDataUrl) {
      onChange({
        imageDataUrl: value.imageDataUrl,
        signerName: newName,
        signedAt: newDate,
      });
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-foreground">
          {label}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-black/[0.04] dark:bg-white/[0.08] text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            {pick('Unggah', 'Upload')}
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-black/[0.04] dark:bg-white/[0.08] text-muted-foreground hover:text-[#E5484D] dark:hover:text-[#FF453A] transition-colors whitespace-nowrap"
          >
            <Eraser className="w-3.5 h-3.5" />
            {pick('Hapus', 'Clear')}
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleUpload}
      />

      <div className="relative rounded-2xl border border-border bg-white overflow-hidden">
        <canvas
          ref={canvasRef}
          width={560}
          height={180}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-32 touch-none cursor-crosshair block"
          aria-label={pick(`Area tanda tangan ${label}`, `Signature area ${label}`)}
        />
        {!hasStroke && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">
            {pick('Gambar tanda tangan di sini', 'Draw signature here')}
          </div>
        )}
        {hasStroke && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#16A34A]">
            <Check className="w-3.5 h-3.5" />
            {pick('Tersimpan', 'Saved')}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">
            {pick('Nama terang', 'Full name')}
          </label>
          <input
            type="text"
            value={signerName}
            onChange={(e) => handleMetaUpdate(e.target.value, signedDate)}
            placeholder={pick('Nama lengkap', 'Full name')}
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">
            {pick('Tanggal tanda tangan', 'Signature date')}
          </label>
          <input
            type="date"
            value={signedDate}
            onChange={(e) => handleMetaUpdate(signerName, e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring/25 tabular-nums"
          />
        </div>
      </div>

      <p className="text-[11px] text-muted-foreground dark:text-muted-foreground leading-relaxed">
        {pick(
          'Tanda tangan visual untuk dokumen PDF DebtNote (bukan tanda tangan elektronik tersertifikasi).',
          'Visual signature for DebtNote PDF documents (not a certified digital signature).'
        )}
      </p>
    </div>
  );
}
