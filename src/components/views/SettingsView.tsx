import { useState } from 'react';
import {
  FileDown,
  Languages,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { CurrencyCode, PaymentChannelInfo, SessionSettings } from '../../types/debt';
import { findProviderByName, getProviderById } from '../../data/providers';
import { useLanguage } from '../../i18n/LanguageContext';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { PaymentChannelSelect } from '../ui/PaymentChannelSelect';

interface SettingsViewProps {
  settings: SessionSettings;
  transactionCount: number;
  hasUnexported: boolean;
  onUpdateSettings: (next: SessionSettings) => void;
  onExportReport: () => void;
  onResetSession: () => void;
}

const CURRENCIES: CurrencyCode[] = ['IDR', 'USD', 'SGD', 'MYR', 'EUR'];

export function SettingsView({
  settings,
  transactionCount,
  hasUnexported,
  onUpdateSettings,
  onExportReport,
  onResetSession,
}: SettingsViewProps) {
  const { lang, setLang, pick } = useLanguage();
  const [confirmReset, setConfirmReset] = useState(false);

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring/25';

  // Bridge existing bankInfo into PaymentChannelInfo for the unified selector
  const matchedProvider =
    getProviderById(settings.bankInfo.providerId) ||
    findProviderByName(settings.bankInfo.bankName);

  const currentChannel: PaymentChannelInfo | null =
    settings.bankInfo.providerId || settings.bankInfo.bankName
      ? {
          providerId: settings.bankInfo.providerId || matchedProvider?.id || 'lainnya',
          providerName: settings.bankInfo.bankName || matchedProvider?.shortName || '',
          category: settings.bankInfo.category || matchedProvider?.category || 'bank_nasional',
          accountNumber: settings.bankInfo.accountNumber || '',
          phoneNumber: settings.bankInfo.phoneNumber || '',
          accountHolder: settings.bankInfo.accountHolder || '',
        }
      : null;

  return (
    <div className="space-y-6 w-full">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          {pick('Pengaturan', 'Settings')}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {pick(
            'Sesuaikan bahasa, tampilan, mata uang, serta rekening bank atau e-wallet default untuk surat tagihan.',
            'Customize language, theme, currency, and default bank or e-wallet account for billing statements.'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Appearance & Language */}
      <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-5">
        <h3 className="text-base font-semibold text-foreground">
          {pick('Tampilan & Preferensi', 'Appearance & Preferences')}
        </h3>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Languages className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium text-foreground">
                {pick('Bahasa Aplikasi', 'Display Language')}
              </p>
              <p className="text-xs text-muted-foreground">
                {pick(
                  'Pilih Bahasa Indonesia atau English untuk seluruh tampilan.',
                  'Switch the entire interface between Indonesian and English.'
                )}
              </p>
            </div>
          </div>
          <div className="inline-flex items-center p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] self-start sm:self-center">
            <button
              type="button"
              onClick={() => setLang('id')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                lang === 'id'
                  ? 'bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-white shadow-sm'
                  : 'text-muted-foreground'
              }`}
            >
              Indonesia
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                lang === 'en'
                  ? 'bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-white shadow-sm'
                  : 'text-muted-foreground'
              }`}
            >
              English
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-foreground">
              {pick('Mode Tema', 'Theme Mode')}
            </p>
            <p className="text-xs text-muted-foreground">
              {pick(
                'Pilih antara tampilan terang atau gelap yang nyaman di mata.',
                'Choose between light or dark appearance.'
              )}
            </p>
          </div>
          <div className="inline-flex items-center p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] self-start sm:self-center">
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all ${
                settings.theme === 'light'
                  ? 'bg-white text-[#1D1D1F] shadow-sm'
                  : 'text-muted-foreground'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              {pick('Terang', 'Light')}
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all ${
                settings.theme === 'dark'
                  ? 'bg-[#3A3A3C] text-white shadow-sm'
                  : 'text-muted-foreground'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              {pick('Gelap', 'Dark')}
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-foreground">
              {pick('Mata Uang Default', 'Default Currency')}
            </p>
            <p className="text-xs text-muted-foreground">
              {pick(
                'Digunakan otomatis saat membuat transaksi baru.',
                'Applied automatically when creating new records.'
              )}
            </p>
          </div>
          <select
            aria-label={pick('Mata uang default', 'Default currency')}
            value={settings.defaultCurrency}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                defaultCurrency: e.target.value as CurrencyCode,
              })
            }
            className={`${inputClass} sm:w-32`}
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Default Bank / E-Wallet Info */}
      <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-4 lg:order-3 lg:col-span-2">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            {pick('Rekening Bank & E-Wallet Default', 'Default Bank & E-Wallet')}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {pick(
              'Otomatis digunakan pada transaksi baru dan disematkan pada Surat Tagihan beserta logo penyedia.',
              'Automatically pre-filled on new records and shown with provider logos on billing statements.'
            )}
          </p>
        </div>

        <PaymentChannelSelect
          label={pick('Pilih Bank / E-Wallet default', 'Default Bank / E-Wallet')}
          showQuickChips
          value={currentChannel}
          onChange={(next) =>
            onUpdateSettings({
              ...settings,
              bankInfo: {
                providerId: next.providerId,
                category: next.category,
                bankName: next.providerName,
                accountNumber: next.accountNumber || '',
                phoneNumber: next.phoneNumber || '',
                accountHolder: next.accountHolder || '',
              },
            })
          }
        />

        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">
            {pick('Instruksi pembayaran default', 'Default payment instructions')}
          </label>
          <textarea
            rows={2}
            value={settings.paymentInstructions}
            onChange={(e) =>
              onUpdateSettings({ ...settings, paymentInstructions: e.target.value })
            }
            placeholder={pick('Instruksi transfer atau konfirmasi', 'Transfer or confirmation note')}
            className={inputClass}
          />
        </div>
      </div>

      {/* Data Management & Export */}
      <div className="rounded-3xl liquid-glass border border-border p-5 sm:p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl bg-[#16A34A]/10 text-[#16A34A] dark:text-[#30D158] shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">
              {pick('Manajemen Data & Pencadangan', 'Data Management & Backup')}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              {pick(
                'Ekspor laporan PDF secara berkala untuk menyimpan arsip lengkap seluruh transaksi, riwayat pembayaran, dan lampiran bukti.',
                'Export PDF reports regularly to keep an archive of all transactions, payment histories, and attachments.'
              )}
            </p>
            <p className="mt-2 text-xs text-foreground tabular-nums">
              {pick('Total catatan saat ini:', 'Current total:')}{' '}
              <strong>
                {transactionCount} {pick('transaksi', 'records')}
              </strong>
              {hasUnexported && transactionCount > 0
                ? pick(' · Belum diekspor', ' · Not yet exported')
                : ''}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-border flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={transactionCount === 0}
            onClick={onExportReport}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] text-sm font-medium text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] disabled:opacity-45 transition-colors"
          >
            <FileDown className="w-4 h-4" />
            {pick('Ekspor Laporan PDF', 'Export PDF Report')}
          </button>

          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E5484D] hover:bg-[#B91C1C] text-white text-sm font-semibold transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            {pick('Hapus Seluruh Data', 'Clear All Data')}
          </button>
        </div>
      </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title={pick('Hapus seluruh data?', 'Clear all data?')}
        description={pick(
          'Tindakan ini akan menghapus seluruh transaksi, riwayat pembayaran, lampiran bukti, tanda tangan, dan pengaturan.',
          'This will remove all transactions, payment histories, attachments, signatures, and preferences.'
        )}
        confirmLabel={pick('Hapus Semua', 'Clear All')}
        destructive
        onConfirm={() => {
          setConfirmReset(false);
          onResetSession();
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
