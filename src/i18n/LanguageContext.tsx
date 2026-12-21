import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { cn } from '../lib/utils';

export type Language = 'id' | 'en';

const LANG_STORAGE_KEY = 'debtnote_lang_v1';

interface LanguageContextValue {
  lang: Language;
  setLang: (next: Language) => void;
  toggleLang: () => void;
  pick: <T>(idVal: T, enVal: T) => T;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readInitialLang(): Language {
  if (typeof window === 'undefined') return 'id';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'id') return saved;
  } catch {
    // ignore storage access issues
  }
  return 'id';
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => readInitialLang());

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'id' ? 'en' : 'id');
  }, [lang, setLang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === 'en'
        ? 'DebtNote — Debt & Receivable Management'
        : 'DebtNote — Pencatatan & Penagihan Utang-Piutang';
  }, [lang]);

  const pick = useCallback(
    <T,>(idVal: T, enVal: T): T => (lang === 'en' ? enVal : idVal),
    [lang]
  );

  const value = useMemo(
    () => ({ lang, setLang, toggleLang, pick }),
    [lang, setLang, toggleLang, pick]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: 'id',
      setLang: () => {},
      toggleLang: () => {},
      pick: <T,>(idVal: T) => idVal,
    };
  }
  return ctx;
}

export function LanguageToggle({
  variant = 'default',
  className,
}: {
  variant?: 'default' | 'compact' | 'hero';
  className?: string;
}) {
  const { lang, setLang } = useLanguage();

  if (variant === 'hero') {
    return (
      <div
        role="group"
        aria-label={lang === 'en' ? 'Language selection' : 'Pilihan bahasa'}
        className={cn(
          'inline-flex h-8 shrink-0 items-center rounded-full border border-current/25 p-0.5 text-[11px] font-bold tracking-wide',
          className
        )}
      >
        {(['id', 'en'] as Language[]).map((code) => {
          const active = lang === code;
          return (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              aria-pressed={active}
              className={cn(
                'h-6 rounded-full px-2.5 uppercase transition-colors cursor-pointer whitespace-nowrap',
                active
                  ? 'bg-current/90 text-[var(--pwh-face-bg,#09090B)]'
                  : 'opacity-70 hover:opacity-100'
              )}
              style={
                active
                  ? {
                      backgroundColor: 'currentColor',
                    }
                  : undefined
              }
            >
              <span
                className={active ? 'invert mix-blend-difference text-white' : undefined}
              >
                {code}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={lang === 'en' ? 'Language selection' : 'Pilihan bahasa'}
      className={cn(
        'inline-flex shrink-0 items-center rounded-xl border border-border bg-muted/60 p-0.5',
        className
      )}
    >
      {(['id', 'en'] as Language[]).map((code) => {
        const active = lang === code;
        return (
          <button
            key={code}
            type="button"
            onClick={() => setLang(code)}
            aria-pressed={active}
            className={cn(
              'rounded-lg uppercase font-semibold transition-colors whitespace-nowrap',
              variant === 'compact' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs',
              active
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {code}
          </button>
        );
      })}
    </div>
  );
}

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTHS_EN_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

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

export function formatDateLocale(
  isoDate: string | null | undefined,
  lang: Language,
  short = false
): string {
  if (!isoDate) return lang === 'en' ? 'No due date' : 'Tanpa tenggat';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const [y, m, d] = parts;
  const names = lang === 'en' ? (short ? MONTHS_EN_SHORT : MONTHS_EN) : short ? MONTHS_ID_SHORT : MONTHS_ID;
  const monthName = names[m - 1] ?? '';
  return lang === 'en' ? `${monthName} ${d}, ${y}` : `${d} ${monthName} ${y}`;
}

export function translatePaymentStatus(status: string, lang: Language): string {
  if (lang === 'id') return status;
  switch (status) {
    case 'Lunas':
      return 'Paid';
    case 'Dibayar Sebagian':
      return 'Partial';
    case 'Jatuh Tempo':
      return 'Overdue';
    case 'Belum Dibayar':
      return 'Unpaid';
    default:
      return status;
  }
}

export function translateDueStatus(status: string, lang: Language, daysOverdue = 0): string {
  if (lang === 'id') {
    if (status === 'Terlambat' && daysOverdue > 0) return `Terlambat ${daysOverdue} hari`;
    return status;
  }
  switch (status) {
    case 'Terlambat':
      return daysOverdue > 0 ? `${daysOverdue}d overdue` : 'Overdue';
    case 'Jatuh Tempo Hari Ini':
      return 'Due today';
    case 'Belum Jatuh Tempo':
      return 'On track';
    case 'Tidak Memiliki Tenggat':
      return 'No due date';
    default:
      return status;
  }
}

export function translateCategoryLabel(category: string, lang: Language): string {
  if (lang === 'id') {
    switch (category) {
      case 'bank_nasional':
        return 'Bank Nasional';
      case 'bank_syariah':
        return 'Bank Syariah & Islam';
      case 'bank_digital':
        return 'Bank Digital';
      case 'bank_daerah':
        return 'Bank Daerah (BPD)';
      case 'ewallet':
        return 'E-Wallet';
      case 'tunai':
        return 'Tunai / QRIS';
      default:
        return 'Lainnya';
    }
  }
  switch (category) {
    case 'bank_nasional':
      return 'National Banks';
    case 'bank_syariah':
      return 'Islamic Banks';
    case 'bank_digital':
      return 'Digital Banks';
    case 'bank_daerah':
      return 'Regional Banks';
    case 'ewallet':
      return 'E-Wallets';
    case 'tunai':
      return 'Cash / QRIS';
    default:
      return 'Other';
  }
}

export function translateAttachmentCategory(category: string | undefined, lang: Language): string {
  if (lang === 'id') {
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
  switch (category) {
    case 'pemberian':
      return 'Disbursement Proof';
    case 'transfer':
      return 'Transfer Receipt';
    case 'kuitansi':
      return 'Payment Receipt';
    case 'cicilan':
      return 'Installment Proof';
    case 'pelunasan':
      return 'Settlement Proof';
    default:
      return 'Supporting Document';
  }
}
