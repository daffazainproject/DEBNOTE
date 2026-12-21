import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import type { PaymentChannelCategory, PaymentChannelInfo } from '../../types/debt';
import {
  FINANCIAL_PROVIDERS,
  findProviderByName,
  getProviderById,
  isBankCategory,
  isWalletCategory,
  type FinancialProvider,
} from '../../data/providers';
import { translateCategoryLabel, useLanguage } from '../../i18n/LanguageContext';
import { ProviderLogo } from './ProviderLogo';
import { cn } from '../../lib/utils';

type CategoryFilter = 'all' | PaymentChannelCategory;

const POPULAR_IDS = [
  'bca',
  'mandiri',
  'bri',
  'bsi',
  'gopay',
  'ovo',
  'dana',
  'shopeepay',
  'linkaja',
  'tunai',
];

interface PaymentChannelSelectProps {
  value?: PaymentChannelInfo | null;
  onChange: (next: PaymentChannelInfo) => void;
  label?: string;
  showDetailFields?: boolean;
  showQuickChips?: boolean;
  variant?: 'default' | 'inverse' | 'compact';
  className?: string;
}

export function PaymentChannelSelect({
  value,
  onChange,
  label,
  showDetailFields = true,
  showQuickChips = false,
  variant = 'default',
  className,
}: PaymentChannelSelectProps) {
  const { lang, pick } = useLanguage();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedLabel = label ?? pick('Bank / E-Wallet', 'Bank / E-Wallet');

  const filterTabs: Array<{ id: CategoryFilter; label: string }> = useMemo(
    () => [
      { id: 'all', label: pick('Semua', 'All') },
      { id: 'bank_nasional', label: pick('Bank Nasional', 'National') },
      { id: 'bank_syariah', label: pick('Syariah & Islam', 'Islamic') },
      { id: 'bank_digital', label: pick('Digital', 'Digital') },
      { id: 'bank_daerah', label: pick('BPD', 'Regional') },
      { id: 'ewallet', label: 'E-Wallet' },
      { id: 'tunai', label: pick('Tunai / QRIS', 'Cash / QRIS') },
    ],
    [pick]
  );

  // Auto-resolve logo when user has providerName matching a known brand
  const selectedProvider =
    getProviderById(value?.providerId) || findProviderByName(value?.providerName);

  const popularProviders = useMemo(
    () =>
      POPULAR_IDS.map((id) => getProviderById(id)).filter(Boolean) as FinancialProvider[],
    []
  );

  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => searchInputRef.current?.focus(), 40);
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const filteredProviders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FINANCIAL_PROVIDERS.filter((p) => {
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.shortName.toLowerCase().includes(q) ||
        p.monogram.toLowerCase().includes(q) ||
        (p.keywords || []).some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [search, catFilter]);

  const handleSelectProvider = (provider: FinancialProvider) => {
    const prevSameType =
      (isBankCategory(provider.category) && isBankCategory(value?.category)) ||
      (isWalletCategory(provider.category) && isWalletCategory(value?.category));

    onChange({
      providerId: provider.id,
      providerName:
        provider.id === 'lainnya'
          ? value?.providerId === 'lainnya'
            ? value.providerName
            : ''
          : provider.shortName,
      category: provider.category,
      accountNumber:
        isBankCategory(provider.category) || provider.category === 'lainnya'
          ? prevSameType
            ? value?.accountNumber || ''
            : ''
          : '',
      phoneNumber: isWalletCategory(provider.category)
        ? prevSameType
          ? value?.phoneNumber || ''
          : ''
        : '',
      accountHolder: provider.category === 'tunai' ? '' : value?.accountHolder || '',
    });
    setOpen(false);
    setSearch('');
  };

  const isInverse = variant === 'inverse';
  const isCompact = variant === 'compact';

  const triggerClass = isInverse
    ? 'border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/15'
    : 'border-border bg-background text-foreground hover:bg-muted/40';

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25';

  const effectiveCat = value?.category || selectedProvider?.category;
  const isWallet = isWalletCategory(effectiveCat);
  const isBank = isBankCategory(effectiveCat);
  const isCustom = value?.providerId === 'lainnya';

  return (
    <div ref={containerRef} className={cn('relative space-y-3', className)}>
      <div>
        {resolvedLabel && (
          <label
            className={cn(
              'block text-xs font-medium mb-1.5',
              isInverse ? 'text-primary-foreground/85' : 'text-muted-foreground'
            )}
          >
            {resolvedLabel}
          </label>
        )}

        {/* Quick popular bank & e-wallet selector row */}
        {showQuickChips && !isInverse && !isCompact && (
          <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
            {popularProviders.map((provider) => {
              const active = value?.providerId === provider.id;
              return (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => handleSelectProvider(provider)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-xl border px-2 py-1 text-[11px] font-medium transition-colors',
                    active
                      ? 'border-primary bg-primary/10 text-foreground'
                      : 'border-border bg-background/70 text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <ProviderLogo provider={provider} size="xs" />
                  <span className="whitespace-nowrap">{provider.shortName}</span>
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-haspopup="listbox"
          className={cn(
            'flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
            isCompact ? 'min-h-9 py-1.5 text-xs' : 'min-h-11 py-2 text-sm',
            triggerClass
          )}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <ProviderLogo
              providerId={selectedProvider?.id || value?.providerId}
              provider={selectedProvider}
              size={isCompact ? 'xs' : 'sm'}
            />
            <span className="min-w-0 truncate font-medium">
              {selectedProvider
                ? selectedProvider.id === 'lainnya' && value?.providerName
                  ? value.providerName
                  : selectedProvider.name
                : value?.providerName || pick('Pilih bank atau e-wallet', 'Select bank or e-wallet')}
            </span>
          </span>
          <ChevronDown
            className={cn(
              'h-4 w-4 shrink-0 transition-transform',
              open && 'rotate-180',
              isInverse ? 'text-primary-foreground/75' : 'text-muted-foreground'
            )}
          />
        </button>
      </div>

      {/* Searchable Categorized Picker Panel */}
      {open && (
        <div
          role="dialog"
          aria-label={pick('Pilih Bank atau E-Wallet', 'Select Bank or E-Wallet')}
          className="absolute left-0 right-0 z-50 mt-1 rounded-2xl border border-border bg-card shadow-2xl overflow-hidden text-foreground min-w-[280px]"
        >
          {/* Search Input */}
          <div className="p-2.5 border-b border-border bg-card">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={pick('Cari bank atau e-wallet', 'Search bank or e-wallet')}
                className="w-full rounded-xl border border-border bg-background pl-8 pr-8 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/25"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label={pick('Hapus pencarian', 'Clear search')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Category Tabs */}
            <div className="mt-2 flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none">
              {filterTabs.map((tab) => {
                const active = catFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCatFilter(tab.id)}
                    className={cn(
                      'shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap',
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Options List */}
          <div className="max-h-72 overflow-y-auto p-1.5" role="listbox">
            {filteredProviders.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-muted-foreground">
                {pick('Tidak ada hasil untuk', 'No results found for')} &ldquo;{search}&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-0.5">
                {filteredProviders.map((provider) => {
                  const isSelected = value?.providerId === provider.id;
                  return (
                    <button
                      key={provider.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelectProvider(provider)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors',
                        isSelected
                          ? 'bg-primary/10 text-foreground'
                          : 'hover:bg-muted/70 text-foreground'
                      )}
                    >
                      <ProviderLogo provider={provider} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {provider.name}
                        </p>
                        <p className="text-[10.5px] text-muted-foreground">
                          {translateCategoryLabel(provider.category, lang)}
                        </p>
                      </div>
                      {isSelected && <Check className="h-4 w-4 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Optional Account / Phone Details tailored to selected provider */}
      {showDetailFields && value?.providerId && effectiveCat !== 'tunai' && (
        <div
          className={cn(
            'grid grid-cols-1 gap-3 pt-0.5',
            isCustom ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
          )}
        >
          {isCustom && (
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {pick('Nama penyedia', 'Provider name')}
              </label>
              <input
                type="text"
                value={value.providerName || ''}
                onChange={(e) => {
                  const typed = e.target.value;
                  const autoMatch = findProviderByName(typed);
                  if (autoMatch && autoMatch.id !== 'lainnya' && typed.trim().length >= 3) {
                    onChange({
                      ...value,
                      providerId: autoMatch.id,
                      providerName: autoMatch.shortName,
                      category: autoMatch.category,
                    });
                  } else {
                    onChange({ ...value, providerName: typed });
                  }
                }}
                placeholder={pick('Nama bank / e-wallet', 'Bank or wallet name')}
                className={inputClass}
              />
            </div>
          )}

          {isWallet ? (
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {pick('Nomor HP (opsional)', 'Phone number (optional)')}
              </label>
              <input
                type="tel"
                value={value.phoneNumber || ''}
                onChange={(e) => onChange({ ...value, phoneNumber: e.target.value })}
                placeholder={pick('Nomor telepon terdaftar', 'Registered phone number')}
                className={cn(inputClass, 'tabular-nums')}
              />
            </div>
          ) : isBank || isCustom ? (
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {pick('Nomor rekening (opsional)', 'Account number (optional)')}
              </label>
              <input
                type="text"
                value={value.accountNumber || ''}
                onChange={(e) => onChange({ ...value, accountNumber: e.target.value })}
                placeholder={pick('Nomor rekening', 'Account number')}
                className={cn(inputClass, 'tabular-nums')}
              />
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {pick('Atas nama (opsional)', 'Account holder (optional)')}
            </label>
            <input
              type="text"
              value={value.accountHolder || ''}
              onChange={(e) => onChange({ ...value, accountHolder: e.target.value })}
              placeholder={pick('Nama pemilik', 'Owner name')}
              className={inputClass}
            />
          </div>
        </div>
      )}
    </div>
  );
}
