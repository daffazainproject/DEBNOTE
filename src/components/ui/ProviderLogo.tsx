import { Banknote, Building2, QrCode, Wallet } from 'lucide-react';
import { getProviderById, type FinancialProvider } from '../../data/providers';
import { cn } from '../../lib/utils';

interface ProviderLogoProps {
  providerId?: string;
  provider?: FinancialProvider;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<
  NonNullable<ProviderLogoProps['size']>,
  { box: string; icon: string }
> = {
  xs: { box: 'h-5 w-5 rounded-md', icon: 'h-3 w-3' },
  sm: { box: 'h-7 w-7 rounded-lg', icon: 'h-3.5 w-3.5' },
  md: { box: 'h-9 w-9 rounded-xl', icon: 'h-4 w-4' },
  lg: { box: 'h-11 w-11 rounded-2xl', icon: 'h-5 w-5' },
};

/**
 * Custom offline SVG vector emblems for Indonesian banks, syariah/Muhammadiyah BPRS,
 * digital banks, BPD, and e-wallets (GoPay, OVO, DANA, ShopeePay, LinkAja, etc.).
 */
function renderCustomBrandSvg(id: string): React.ReactNode | null {
  switch (id) {
    case 'gopay':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <defs>
            <linearGradient id="gpGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#00AED6" />
              <stop offset="100%" stopColor="#008AB8" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill="url(#gpGrad)" />
          <path d="M0 72 Q50 56 100 72 L100 100 L0 100 Z" fill="#00AA13" fillOpacity="0.32" />
          {/* Wallet silhouette + coin */}
          <rect x="20" y="29" width="60" height="44" rx="12" fill="#FFFFFF" />
          <rect x="52" y="44" width="32" height="16" rx="8" fill="#00AED6" />
          <circle cx="62" cy="52" r="4.2" fill="#FFFFFF" />
          <circle cx="34" cy="40" r="3" fill="#00AA13" />
        </svg>
      );

    case 'ovo':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <defs>
            <linearGradient id="ovoGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#5C3DB3" />
              <stop offset="100%" stopColor="#3B2378" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill="url(#ovoGrad)" />
          {/* Signature OVO thick ring */}
          <circle cx="50" cy="46" r="21" fill="none" stroke="#FFFFFF" strokeWidth="10" />
          <text
            x="50"
            y="84"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Geist, system-ui, sans-serif"
            fontWeight="800"
            fontSize="18"
            letterSpacing="1.6"
          >
            OVO
          </text>
        </svg>
      );

    case 'dana':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <defs>
            <linearGradient id="danaGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1B9BF0" />
              <stop offset="100%" stopColor="#0E7FD4" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill="url(#danaGrad)" />
          {/* Signature DANA double wave ribbon */}
          <path
            d="M18 42 Q34 26 50 40 T82 38 L82 60 Q66 74 50 60 T18 62 Z"
            fill="#FFFFFF"
          />
          <path
            d="M28 50 Q40 42 50 50 T72 49"
            fill="none"
            stroke="#118EEA"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'shopeepay':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <defs>
            <linearGradient id="spGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FF6533" />
              <stop offset="100%" stopColor="#E33E1E" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill="url(#spGrad)" />
          {/* Shopping pouch + bold S */}
          <path
            d="M36 33 C36 22 64 22 64 33"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <rect x="22" y="33" width="56" height="47" rx="10" fill="#FFFFFF" />
          <text
            x="50"
            y="68"
            textAnchor="middle"
            fill="#EE4D2D"
            fontFamily="Geist, system-ui, sans-serif"
            fontWeight="900"
            fontSize="36"
          >
            S
          </text>
        </svg>
      );

    case 'linkaja':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#E1251B" />
          <circle cx="78" cy="22" r="24" fill="#FF4B42" fillOpacity="0.45" />
          {/* Interlocked link rings */}
          <path
            d="M36 34 A15 15 0 0 1 66 34 V46"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d="M64 66 A15 15 0 0 1 34 66 V54"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <circle cx="50" cy="50" r="5" fill="#FDE047" />
        </svg>
      );

    case 'astrapay':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#0062B0" />
          <path d="M50 18 L78 74 L63 74 L50 47 L37 74 L22 74 Z" fill="#FFFFFF" />
          <path d="M36 62 L64 62 L58 74 L42 74 Z" fill="#00C2FF" />
        </svg>
      );

    case 'isaku':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#0056A6" />
          <rect x="0" y="76" width="100" height="24" fill="#FACC15" />
          <circle cx="38" cy="30" r="7" fill="#FFFFFF" />
          <rect x="31" y="42" width="14" height="26" rx="7" fill="#FFFFFF" />
          <text
            x="63"
            y="66"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Geist, system-ui, sans-serif"
            fontWeight="900"
            fontSize="36"
          >
            S
          </text>
        </svg>
      );

    case 'doku':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#E11D48" />
          <rect x="0" y="84" width="100" height="16" fill="#18181B" />
          <text
            x="50"
            y="63"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Geist, system-ui, sans-serif"
            fontWeight="900"
            fontSize="44"
          >
            D
          </text>
        </svg>
      );

    case 'flip':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#FF6B00" />
          <path d="M24 62 L52 34 L66 34 L38 62 Z" fill="#FFFFFF" />
          <path d="M44 70 L72 42 L78 42 L50 70 Z" fill="#FFE0C2" />
          <circle cx="72" cy="28" r="6" fill="#FFFFFF" />
        </svg>
      );

    case 'sakuku':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#0072CE" />
          <rect x="20" y="34" width="60" height="44" rx="14" fill="#FFFFFF" />
          <circle cx="50" cy="30" r="10" fill="#34D399" />
          <path d="M24 54 Q50 66 76 54" fill="none" stroke="#0072CE" strokeWidth="5" strokeLinecap="round" />
        </svg>
      );

    case 'motionpay':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#1E40AF" />
          <path d="M18 68 L30 32 L44 32 L50 52 L56 32 L70 32 L82 68 L68 68 L62 48 L54 68 L46 68 L38 48 L32 68 Z" fill="#FFFFFF" />
          <circle cx="80" cy="22" r="8" fill="#F59E0B" />
        </svg>
      );

    case 'kaspro':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#6D28D9" />
          <polygon points="50,18 82,50 50,82 18,50" fill="#38BDF8" fillOpacity="0.32" />
          <text
            x="50"
            y="62"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Geist, system-ui, sans-serif"
            fontWeight="800"
            fontSize="34"
          >
            KP
          </text>
        </svg>
      );

    case 'bca':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#0056A6" />
          <path d="M12 28 Q50 8 88 28 Q50 20 12 28 Z" fill="#4BA3E3" />
          <text
            x="50"
            y="63"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Geist, system-ui, sans-serif"
            fontWeight="900"
            fontSize="30"
            letterSpacing="-1"
          >
            BCA
          </text>
          <rect x="0" y="84" width="100" height="16" fill="#003D79" />
        </svg>
      );

    case 'mandiri':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#003D79" />
          <path d="M10 34 C30 14 55 18 90 30 L90 40 C58 28 34 26 10 42 Z" fill="#F5B314" />
          <text
            x="50"
            y="72"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Geist, system-ui, sans-serif"
            fontWeight="800"
            fontSize="24"
          >
            mandiri
          </text>
        </svg>
      );

    case 'bni':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#005E6A" />
          <polygon points="62,0 100,0 100,38" fill="#F15A23" />
          <text
            x="50"
            y="64"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Geist, system-ui, sans-serif"
            fontWeight="900"
            fontSize="32"
          >
            BNI
          </text>
        </svg>
      );

    case 'bri':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#00529C" />
          <rect x="0" y="82" width="100" height="18" fill="#F37021" />
          <text
            x="50"
            y="60"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Geist, system-ui, sans-serif"
            fontWeight="900"
            fontSize="32"
          >
            BRI
          </text>
        </svg>
      );

    case 'bsi':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#00A39D" />
          <polygon points="74,16 78,26 88,26 80,32 83,42 74,36 65,42 68,32 60,26 70,26" fill="#F8AD3C" />
          <text
            x="44"
            y="68"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Geist, system-ui, sans-serif"
            fontWeight="900"
            fontSize="30"
          >
            BSI
          </text>
        </svg>
      );

    case 'jago':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#FFBF00" />
          <circle cx="76" cy="24" r="10" fill="#7C3AED" />
          <text
            x="48"
            y="66"
            textAnchor="middle"
            fill="#18181B"
            fontFamily="Geist, system-ui, sans-serif"
            fontWeight="900"
            fontSize="26"
          >
            Jago
          </text>
        </svg>
      );

    case 'seabank':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#EE4D2D" />
          <path d="M12 68 Q32 52 50 66 T88 64 L88 86 L12 86 Z" fill="#FFFFFF" fillOpacity="0.28" />
          <text
            x="50"
            y="58"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Geist, system-ui, sans-serif"
            fontWeight="900"
            fontSize="32"
          >
            Sea
          </text>
        </svg>
      );

    case 'blu':
      return (
        <svg viewBox="0 0 100 100" className="h-full w-full block">
          <rect width="100" height="100" fill="#00A3E0" />
          <circle cx="78" cy="26" r="18" fill="#FFFFFF" fillOpacity="0.18" />
          <text
            x="50"
            y="64"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Geist, system-ui, sans-serif"
            fontWeight="900"
            fontSize="34"
            letterSpacing="-1"
          >
            blu
          </text>
        </svg>
      );

    default:
      return null;
  }
}

export function ProviderLogo({
  providerId,
  provider,
  size = 'md',
  className,
}: ProviderLogoProps) {
  const info = provider || getProviderById(providerId);
  const sz = SIZE_CLASSES[size];

  if (!info) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center bg-muted text-muted-foreground ring-1 ring-black/5 dark:ring-white/10',
          sz.box,
          className
        )}
        aria-hidden="true"
      >
        <Building2 className={sz.icon} />
      </span>
    );
  }

  if (info.id === 'tunai') {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center shadow-sm ring-1 ring-black/10',
          sz.box,
          className
        )}
        style={{ backgroundColor: info.bgColor, color: info.textColor }}
        aria-hidden="true"
      >
        <Banknote className={sz.icon} />
      </span>
    );
  }

  if (info.id === 'qris') {
    return (
      <span
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center overflow-hidden shadow-sm ring-1 ring-black/10',
          sz.box,
          className
        )}
        style={{ backgroundColor: info.bgColor, color: info.textColor }}
        aria-hidden="true"
      >
        <span
          className="absolute right-0 top-0 h-1.5 w-1.5 rounded-bl-sm"
          style={{ backgroundColor: info.accentColor || '#EF4444' }}
        />
        <QrCode className={sz.icon} />
      </span>
    );
  }

  if (info.id === 'lainnya') {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center shadow-sm ring-1 ring-black/10',
          sz.box,
          className
        )}
        style={{ backgroundColor: info.bgColor, color: info.textColor }}
        aria-hidden="true"
      >
        <Wallet className={sz.icon} />
      </span>
    );
  }

  const customSvg = renderCustomBrandSvg(info.id);
  if (customSvg) {
    return (
      <span
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center overflow-hidden shadow-sm ring-1 ring-black/10',
          sz.box,
          className
        )}
        aria-hidden="true"
      >
        {customSvg}
      </span>
    );
  }

  const isThreeChars = info.monogram.length >= 3;
  const fontSize = isThreeChars ? '29' : '38';

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden shadow-sm ring-1 ring-black/10',
        sz.box,
        className
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" className="h-full w-full block">
        <rect width="100" height="100" fill={info.bgColor} />
        <polygon points="0,0 100,0 0,68" fill="#FFFFFF" fillOpacity="0.1" />
        {info.category === 'bank_syariah' ? (
          <>
            <path
              d="M0,78 Q50,62 100,78 L100,100 L0,100 Z"
              fill={info.accentColor || '#F5B314'}
              fillOpacity="0.92"
            />
            <circle cx="80" cy="20" r="9" fill={info.accentColor || '#F5B314'} fillOpacity="0.85" />
          </>
        ) : info.category === 'ewallet' ? (
          <circle cx="84" cy="18" r="24" fill={info.accentColor || '#FFFFFF'} fillOpacity="0.28" />
        ) : (
          <rect
            x="0"
            y="84"
            width="100"
            height="16"
            fill={info.accentColor || '#FFFFFF'}
            fillOpacity="0.88"
          />
        )}
        <text
          x="50"
          y={info.category === 'ewallet' ? '63' : '56'}
          textAnchor="middle"
          fill={info.textColor}
          fontFamily="Geist, system-ui, sans-serif"
          fontWeight="800"
          fontSize={fontSize}
          letterSpacing={isThreeChars ? '-1.5' : '-0.5'}
        >
          {info.monogram}
        </text>
      </svg>
    </span>
  );
}
