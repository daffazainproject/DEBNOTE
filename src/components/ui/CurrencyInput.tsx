import type { CurrencyCode } from '../../types/debt';
import { formatDigitsWithDots, parseCurrencyDigits } from '../../utils/finance';

interface CurrencyInputProps {
  id?: string;
  value: number;
  currency?: CurrencyCode;
  onChange: (value: number) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  variant?: 'default' | 'inverse';
  'aria-invalid'?: boolean;
}

const PREFIX_MAP: Record<CurrencyCode, string> = {
  IDR: 'Rp',
  USD: '$',
  SGD: 'S$',
  MYR: 'RM',
  EUR: '€',
};

export function CurrencyInput({
  id,
  value,
  currency = 'IDR',
  onChange,
  placeholder = '0',
  className = '',
  disabled = false,
  variant = 'default',
  'aria-invalid': ariaInvalid,
}: CurrencyInputProps) {
  const prefix = PREFIX_MAP[currency] || 'Rp';
  const displayValue = value > 0 ? formatDigitsWithDots(value) : '';
  const isInverse = variant === 'inverse';

  return (
    <div className={`relative flex items-center ${className}`}>
      <span
        className={`pointer-events-none absolute left-3.5 text-sm font-medium select-none ${
          isInverse ? 'text-primary-foreground/75' : 'text-muted-foreground'
        }`}
      >
        {prefix}
      </span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        disabled={disabled}
        aria-invalid={ariaInvalid}
        value={displayValue}
        placeholder={placeholder}
        onChange={(e) => onChange(parseCurrencyDigits(e.target.value))}
        className={`w-full pl-11 pr-3.5 py-2.5 text-sm rounded-xl border tabular-nums focus:outline-none focus:ring-2 transition-shadow disabled:opacity-50 ${
          isInverse
            ? 'border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground placeholder:text-primary-foreground/50 focus:ring-primary-foreground/40'
            : ariaInvalid
              ? 'bg-background text-foreground placeholder:text-muted-foreground border-destructive focus:ring-destructive/30'
              : 'bg-background text-foreground placeholder:text-muted-foreground border-border focus:ring-ring/25'
        }`}
      />
    </div>
  );
}
