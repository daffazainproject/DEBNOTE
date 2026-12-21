import * as React from 'react';
import {
  ArrowRight,
  FileText,
  Menu,
  Moon,
  Sun,
  X,
} from 'lucide-react';

/**
 * PendulumWipeHero
 *
 * Adapted for DebtNote: a metallic bookmark/tag charm hangs on a cord from a
 * pivot above the frame. The cord's line forms a hard wipe edge between two
 * high-contrast faces: Ink (#141414, the problem) and Light Canvas (#F5F5F7,
 * the solution). Drag and fling the charm, tap it for a tug, brush the cord
 * with the mouse, or focus it and use arrow keys.
 */

export type WipeLink = { label: string; href: string; onClick?: () => void };

export type PendulumWipeHeroProps = {
  /** Any CSS length. Keep it definite: the hero lays out against it. */
  height?: number | string;
  /** Brand wordmark, top left. */
  brand?: string;
  links?: WipeLink[];
  /** Dark-face headlines (the question). Use \n for line break. */
  questions?: string[];
  /** Light-face headlines (the answer). Use \n for line break. */
  answers?: string[];
  /** Supporting line under the headline. */
  tagline?: string;
  ctaLabel?: string;
  ctaHref?: string;
  onCtaClick?: () => void;
  /** Active transaction count shown on the top-right ledger button. */
  recordCount?: number;
  onOpenRecords?: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  /** Optional external/custom charm image URL. Defaults to built-in crisp SVG metallic charm. */
  charm?: string;
  /** Keep swinging while idle. */
  autoplay?: boolean;
  className?: string;
};

const INK = '#09090B';
const LIGHT_FACE = '#FAFAFA';

const DEFAULT_LINKS: WipeLink[] = [
  { label: 'Ringkasan', href: '#workspace' },
  { label: 'Daftar', href: '#workspace' },
  { label: 'Pembayaran', href: '#workspace' },
  { label: 'Dokumen', href: '#workspace' },
];

const DEFAULT_QUESTIONS = [
  'UTANG BELUM\nTERCATAT?',
  'PIUTANG LUPA\nDITAGIH?',
  'BUKTI BAYAR\nTERCECER?',
];

const DEFAULT_ANSWERS = [
  'TERCATAT\nRAPI.',
  'TAGIHAN\nJELAS.',
  'SIAP EKSPOR\nPDF.',
];

// #region physics
export type Swing = { a1: number; w1: number; a2: number; w2: number };

export const SWING = {
  g: 4.6,
  l1: 1,
  l2: 0.08,
  m1: 1.5,
  m2: 1,
  c1: 0.2,
  c2: 3,
  hand: 70,
  lagMax: 1.05,
  stop: 900,
  dt: 1 / 240,
};

export function swingAcc(s: Swing, torque: number): [number, number] {
  const { g, l1, l2, m1, m2, c1, c2 } = SWING;
  const d = s.a1 - s.a2;
  const den = 2 * m1 + m2 - m2 * Math.cos(2 * d);
  const acc1 =
    (-g * (2 * m1 + m2) * Math.sin(s.a1) -
      m2 * g * Math.sin(s.a1 - 2 * s.a2) -
      2 * Math.sin(d) * m2 * (s.w2 * s.w2 * l2 + s.w1 * s.w1 * l1 * Math.cos(d))) /
    (l1 * den);
  const acc2 =
    (2 *
      Math.sin(d) *
      (s.w1 * s.w1 * l1 * (m1 + m2) +
        g * (m1 + m2) * Math.cos(s.a1) +
        s.w2 * s.w2 * l2 * m2 * Math.cos(d))) /
    (l2 * den);
  return [acc1 - c1 * s.w1 + torque, acc2 - c2 * (s.w2 - s.w1)];
}

export function charmAcc(s: Swing, acc1: number): number {
  const { g, l1, l2, c2 } = SWING;
  const ax = l1 * (acc1 * Math.cos(s.a1) - s.w1 * s.w1 * Math.sin(s.a1));
  const ay = l1 * (acc1 * Math.sin(s.a1) + s.w1 * s.w1 * Math.cos(s.a1));
  return -((g + ay) * Math.sin(s.a2) + ax * Math.cos(s.a2)) / l2 - c2 * (s.w2 - s.w1);
}

export function stepSwing(s: Swing, torque: number, dragTo: number | null): void {
  const dt = SWING.dt;
  let acc1: number;
  let acc2: number;
  if (dragTo === null) {
    [acc1, acc2] = swingAcc(s, torque);
  } else {
    acc1 = SWING.hand * (dragTo - s.a1) - 2 * Math.sqrt(SWING.hand) * s.w1;
    acc2 = charmAcc(s, acc1);
  }
  const lag = s.a2 - s.a1;
  const over = Math.abs(lag) - SWING.lagMax;
  if (over > 0) {
    acc2 -= Math.sign(lag) * (SWING.stop * over + 14 * Math.abs(s.w2 - s.w1));
  }
  s.w1 += acc1 * dt;
  s.w2 += acc2 * dt;
  const lim = 1.25;
  if (s.a1 > lim && s.w1 > 0) s.w1 *= 0.9;
  if (s.a1 < -lim && s.w1 < 0) s.w1 *= 0.9;
  s.a1 += s.w1 * dt;
  s.a2 += s.w2 * dt;
}

export function amplitudeOf(s: Swing): number {
  const w0sq = SWING.g / (SWING.l1 + SWING.l2);
  const e = (s.w1 * s.w1) / (2 * w0sq) + (1 - Math.cos(s.a1));
  return Math.acos(Math.max(-1, 1 - e));
}

export function pumpTorque(s: Swing, target: number): number {
  const err = target - amplitudeOf(s);
  const k = Math.max(-0.7, Math.min(0.9, 9 * err));
  return (k * s.w1) / (Math.abs(s.w1) + 0.25);
}
// #endregion physics

// #region wipe
export type Pt = [number, number];

export function angleFrom(p: Pt, x: Pt): number {
  return Math.atan2(x[0] - p[0], x[1] - p[1]);
}

export function rightOfLine(p: Pt, a: number, w: number, h: number): Pt[] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const f = (q: Pt) => (q[0] - p[0]) * c - (q[1] - p[1]) * s;
  const box: Pt[] = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];
  const out: Pt[] = [];
  for (let i = 0; i < 4; i++) {
    const A = box[i];
    const B = box[(i + 1) % 4];
    const fa = f(A);
    const fb = f(B);
    if (fa >= 0) out.push(A);
    if ((fa >= 0) !== (fb >= 0)) {
      const t = fa / (fa - fb);
      out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]);
    }
  }
  return out;
}

export function spanOf(
  p: Pt,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): [number, number] {
  const as = [
    angleFrom(p, [x0, y0]),
    angleFrom(p, [x1, y0]),
    angleFrom(p, [x1, y1]),
    angleFrom(p, [x0, y1]),
  ];
  return [Math.min(...as), Math.max(...as)];
}

export function hiddenSide(a: number, span: [number, number]): 'L' | 'R' | null {
  if (a < span[0]) return 'L';
  if (a > span[1]) return 'R';
  return null;
}
// #endregion wipe

const css =
  '.pwh-root{position:relative;width:100%;overflow:hidden;container-type:size;isolation:isolate;--pwh-g:clamp(16px,3.4cqw,48px);font-family:"Geist",-apple-system,BlinkMacSystemFont,"SF Pro Display",system-ui,sans-serif;-webkit-font-smoothing:antialiased}' +
  '.pwh-face{position:absolute;inset:0;overflow:hidden}' +
  '.pwh-wash{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 80% at 50% -12%,rgba(255,255,255,.08),rgba(255,255,255,0) 62%),radial-gradient(90% 60% at 50% 115%,rgba(0,0,0,.12),rgba(0,0,0,0) 70%)}' +
  '.pwh-bar{position:absolute;left:var(--pwh-g);right:var(--pwh-g);top:clamp(16px,2.4cqw,32px);height:44px;display:flex;align-items:center;justify-content:space-between;gap:24px}' +
  '.pwh-logo{font-size:17px;line-height:1;letter-spacing:.14em;font-weight:700;text-transform:uppercase;text-decoration:none;color:inherit;white-space:nowrap;flex-shrink:0}' +
  '.pwh-links{position:absolute;left:50%;top:0;height:44px;transform:translateX(-50%);display:flex;align-items:center;gap:28px;margin:0;padding:0;list-style:none}' +
  '.pwh-links a,.pwh-links button{color:inherit;background:transparent;border:0;font:inherit;cursor:pointer;text-decoration:none;font-size:14px;font-weight:600;line-height:1;white-space:nowrap;padding:4px 0;position:relative}' +
  '.pwh-links a::after,.pwh-links button::after{content:"";position:absolute;left:0;right:0;bottom:0;height:1px;background:currentColor;transform:scaleX(0);transform-origin:left;transition:transform .25s ease}' +
  '.pwh-links a:hover::after,.pwh-links button:hover::after,.pwh-links a:focus-visible::after,.pwh-links button:focus-visible::after{transform:scaleX(1)}' +
  '.pwh-tools{display:flex;align-items:center;gap:6px;flex-shrink:0}' +
  '.pwh-tool{appearance:none;border:0;background:transparent;color:inherit;font:inherit;font-size:14px;font-weight:600;line-height:1;height:40px;padding:0 10px;border-radius:999px;display:inline-flex;align-items:center;gap:8px;cursor:pointer;white-space:nowrap;transition:background-color .2s ease}' +
  '.pwh-tool:hover{background:color-mix(in srgb,currentColor 10%,transparent)}' +
  '.pwh-tool svg{width:18px;height:18px;flex:none}' +
  '.pwh-count{min-width:20px;height:20px;padding:0 6px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-variant-numeric:tabular-nums;box-sizing:border-box}' +
  '.pwh-menu{display:none}' +
  '.pwh-head{position:absolute;left:var(--pwh-g);right:var(--pwh-g);top:36%;transform:translateY(-50%);margin:0;text-align:center;white-space:pre-line;font-family:"Geist",-apple-system,BlinkMacSystemFont,sans-serif;font-weight:700;line-height:.94;letter-spacing:-.04em;pointer-events:none;user-select:none;-webkit-user-select:none}' +
  '.pwh-line{display:block}' +
  '.pwh-foot{position:absolute;left:var(--pwh-g);right:var(--pwh-g);bottom:clamp(22px,3.2cqw,40px);display:flex;flex-direction:column;align-items:center;gap:14px}' +
  '.pwh-tagline{margin:0;font-size:14.5px;line-height:1.45;text-align:center;opacity:.82;max-width:34em}' +
  '.pwh-cta{display:inline-flex;align-items:center;gap:10px;height:48px;padding:0 28px;border-radius:999px;font-size:15px;font-weight:600;line-height:1;text-decoration:none;white-space:nowrap;border:0;cursor:pointer;transition:transform .22s cubic-bezier(.16,1,.3,1)}' +
  '.pwh-cta:hover{transform:translateY(-2px)}' +
  '.pwh-cta svg{width:16px;height:16px;transition:transform .22s cubic-bezier(.16,1,.3,1)}' +
  '.pwh-cta:hover svg{transform:translateX(3px)}' +
  '.pwh-shade{position:absolute;left:0;top:0;width:72px;transform-origin:0 0;pointer-events:none;background:linear-gradient(to left,rgba(0,0,0,.22),rgba(0,0,0,.06) 40%,rgba(0,0,0,0))}' +
  '.pwh-rope{position:absolute;inset:0;width:100%;height:100%;z-index:4;pointer-events:none;overflow:visible}' +
  '.pwh-charmbox{position:absolute;left:0;top:0;z-index:5;filter:drop-shadow(8px 14px 10px rgba(0,0,0,.32)) drop-shadow(2px 3px 2px rgba(0,0,0,.2))}' +
  '.pwh-charm{position:relative;display:block;padding:0;margin:0;border:0;background:transparent;cursor:grab;touch-action:none;transform-origin:50% 2%;-webkit-tap-highlight-color:transparent}' +
  '.pwh-charm:active{cursor:grabbing}' +
  '.pwh-charm img,.pwh-charm svg.pwh-charm-svg{position:absolute;left:0;top:0;display:block;width:100%;height:100%;max-width:none;object-fit:contain;pointer-events:none;-webkit-user-drag:none}' +
  '.pwh-root a:focus-visible,.pwh-root button:focus-visible{outline:2px solid currentColor;outline-offset:3px}' +
  '.pwh-sheet{position:absolute;inset:0;z-index:7;display:flex;flex-direction:column;padding:var(--pwh-g);box-sizing:border-box;transform:translateY(-102%);transition:transform .42s cubic-bezier(.16,1,.3,1),visibility 0s .42s;visibility:hidden}' +
  '.pwh-sheet[data-open=true]{transform:translateY(0);visibility:visible;transition:transform .42s cubic-bezier(.16,1,.3,1)}' +
  '.pwh-sheet-top{height:44px;display:flex;align-items:center;justify-content:space-between}' +
  '.pwh-sheet ul{list-style:none;margin:auto 0;padding:0;display:flex;flex-direction:column;gap:10px}' +
  '.pwh-sheet ul a,.pwh-sheet ul button{color:inherit;background:transparent;border:0;padding:0;text-align:left;cursor:pointer;text-decoration:none;font-weight:700;font-size:clamp(32px,10cqw,56px);line-height:1.08;letter-spacing:-.02em}' +
  '.pwh-in{animation:pwh-rise .8s cubic-bezier(.16,1,.3,1) both}' +
  '@keyframes pwh-rise{from{opacity:0;transform:translateY(32%)}to{opacity:1;transform:none}}' +
  '.pwh-fade{animation:pwh-fade .7s ease both}' +
  '@keyframes pwh-fade{from{opacity:0}to{opacity:1}}' +
  '@container (max-width:860px){.pwh-links,.pwh-tool-label{display:none}.pwh-menu{display:inline-flex}}' +
  '@container (max-width:520px){.pwh-logo{font-size:15px;letter-spacing:.12em}.pwh-tool{padding:0 8px}.pwh-tagline{font-size:13.5px}}' +
  '@media (prefers-reduced-motion:reduce){.pwh-in,.pwh-fade{animation:none}.pwh-sheet,.pwh-sheet[data-open=true],.pwh-cta,.pwh-cta svg,.pwh-links a::after,.pwh-links button::after{transition:none}}';

type Fit = { q: number[]; a: number[]; w: number; h: number };

function lines(s: string) {
  return s.split('\n');
}

function DefaultMetallicTagCharm() {
  return (
    <svg
      className="pwh-charm-svg"
      viewBox="0 0 120 146"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="dnMetalBody" x1="15" y1="20" x2="105" y2="140" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8F9FA" />
          <stop offset="28%" stopColor="#CFD4DA" />
          <stop offset="52%" stopColor="#FFFFFF" />
          <stop offset="78%" stopColor="#8E969E" />
          <stop offset="100%" stopColor="#D7DCE2" />
        </linearGradient>
        <linearGradient id="dnMetalRing" x1="46" y1="2" x2="74" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="50%" stopColor="#868E96" />
          <stop offset="100%" stopColor="#E9ECEF" />
        </linearGradient>
      </defs>
      {/* Ring */}
      <circle cx="60" cy="12" r="9" stroke="url(#dnMetalRing)" strokeWidth="4.2" />
      {/* Connector bar */}
      <rect x="57" y="18" width="6" height="14" rx="3" fill="url(#dnMetalRing)" />
      {/* Sculpted ledger seal tag */}
      <path
        d="M32 34C32 29.5817 35.5817 26 40 26H80C84.4183 26 88 29.5817 88 34L98 52V124C98 132.837 90.8366 140 82 140H38C29.1634 140 22 132.837 22 124V52L32 34Z"
        fill="url(#dnMetalBody)"
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="1.5"
      />
      {/* Inner recessed hairline */}
      <rect
        x="31"
        y="46"
        width="58"
        height="84"
        rx="10"
        stroke="rgba(20,20,20,0.2)"
        strokeWidth="1.2"
      />
      {/* Top punch eyelet */}
      <circle cx="60" cy="37" r="4.5" fill="#1C1C1E" fillOpacity="0.82" />
      {/* Embossed DebtNote ledger lines & obsidian notch */}
      <rect x="42" y="64" width="22" height="5" rx="2.5" fill="#09090B" />
      <rect x="42" y="77" width="36" height="3.2" rx="1.6" fill="rgba(20,20,20,0.45)" />
      <rect x="42" y="86" width="30" height="3.2" rx="1.6" fill="rgba(20,20,20,0.32)" />
      <rect x="42" y="95" width="36" height="3.2" rx="1.6" fill="rgba(20,20,20,0.28)" />
      {/* Subtle monogram */}
      <text
        x="60"
        y="119"
        textAnchor="middle"
        fill="rgba(20,20,20,0.55)"
        fontSize="11"
        fontWeight="700"
        letterSpacing="1.8"
        fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
      >
        DN
      </text>
    </svg>
  );
}

export function PendulumWipeHero({
  height = 'min(86svh, 760px)',
  brand = 'DEBTNOTE',
  links = DEFAULT_LINKS,
  questions = DEFAULT_QUESTIONS,
  answers = DEFAULT_ANSWERS,
  tagline = 'Catat utang-piutang, kelola cicilan lintas bank dan e-wallet, terbitkan surat tagihan, dan ekspor dokumen PDF A4 profesional.',
  ctaLabel = 'Mulai Catat Sekarang',
  ctaHref = '#workspace',
  onCtaClick,
  recordCount = 0,
  onOpenRecords,
  theme = 'light',
  onToggleTheme,
  charm,
  autoplay = true,
  className,
}: PendulumWipeHeroProps) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const faceRRef = React.useRef<HTMLDivElement>(null);
  const shadeRef = React.useRef<HTMLDivElement>(null);
  const ropeRef = React.useRef<SVGLineElement>(null);
  const ropeShRef = React.useRef<SVGLineElement>(null);
  const ropeHiRef = React.useRef<SVGLineElement>(null);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const charmRef = React.useRef<HTMLButtonElement>(null);
  const menuBtnRef = React.useRef<HTMLButtonElement>(null);
  const sheetRef = React.useRef<HTMLDivElement>(null);

  const [faces, setFaces] = React.useState({ L: 0, R: 0 });
  const [fit, setFit] = React.useState<Fit | null>(null);
  const [size, setSize] = React.useState({ w: 0, h: 0 });
  const [menu, setMenu] = React.useState(false);

  const live = React.useRef({
    s: { a1: -0.46, w1: 0, a2: -0.46, w2: 0 } as Swing,
    faces: { L: 0, R: 0 },
    armed: { L: false, R: false },
    w: 0,
    h: 0,
    fit: null as Fit | null,
    drag: null as null | {
      id: number;
      to: number;
      hist: [number, number][];
      moved: number;
      x0: number;
      y0: number;
    },
    lastUser: -1e9,
    t0: 0,
    reduced: false,
    autoplay,
    nq: questions.length,
    na: answers.length,
    hover: null as null | [number, number, number],
  });
  live.current.autoplay = autoplay;
  live.current.nq = questions.length;
  live.current.na = answers.length;

  const geo = React.useCallback((w: number, h: number, reduced: boolean) => {
    const base = Math.max(0.72 * h, Math.min(1.85 * h, 1.2 * w));
    const g = Math.max(16, Math.min(48, w * 0.034));
    const px = reduced ? g * 0.5 : w / 2;
    const py = Math.min(0.58 * h - base, -(w / 2) / Math.tan(0.72));
    const L = 0.58 * h - py;
    const charmSize = Math.max(52, Math.min(92, h * 0.1, w * 0.15));
    return { L, p: [px, py] as Pt, charm: charmSize };
  }, []);

  React.useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let alive = true;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const w = r.width;
      const h = r.height;
      if (!w || !h) return;
      const g = Math.max(16, Math.min(48, w * 0.034));
      const ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) return;
      ctx.font = '700 100px "Plus Jakarta Sans", system-ui, sans-serif';
      const avail = w - 2 * g - 16;
      const sizeOf = (t: string) => {
        const ls = lines(t);
        let widest = 1;
        for (const l of ls) widest = Math.max(widest, ctx.measureText(l).width);
        const s = Math.max(
          28,
          Math.min((avail / widest) * 96, w * 0.105, (h * 0.28) / (ls.length * 0.96))
        );
        return { s, w: (widest * s) / 100, h: ls.length * 0.96 * s };
      };
      const q = questions.map(sizeOf);
      const a = answers.map(sizeOf);
      const all = q.concat(a);
      const out: Fit = {
        q: q.map((x) => x.s),
        a: a.map((x) => x.s),
        w: Math.max(...all.map((x) => x.w)),
        h: Math.max(...all.map((x) => x.h)),
      };
      if (!alive) return;
      live.current.fit = out;
      live.current.w = w;
      live.current.h = h;
      setFit(out);
      setSize({ w, h });
    };
    measure();
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts?.ready) {
      fonts.ready.then(measure).catch(() => {});
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [questions, answers]);

  React.useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const st = live.current;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    st.reduced = mq.matches;
    const onMq = () => {
      st.reduced = mq.matches;
    };
    mq.addEventListener('change', onMq);

    let raf = 0;
    let last = performance.now();
    st.t0 = last;
    let acc = 0;
    let visible = true;
    const io = new IntersectionObserver((es) => {
      visible = es[0] ? es[0].isIntersecting : true;
    });
    io.observe(el);

    if (st.reduced) {
      st.s.a1 = 0;
      st.s.a2 = 0;
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dtw = Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = st.w;
      const h = st.h;
      const f = st.fit;
      if (!w || !h || !f || !visible) return;
      const { L, p, charm: cs } = geo(w, h, st.reduced);
      const s = st.s;
      const t = (now - st.t0) / 1000;

      const cx = w / 2;
      const cy = h * 0.36;
      const zone = spanOf(p, cx - f.w / 2, cy - f.h / 2, cx + f.w / 2, cy + f.h / 2);
      const copyAmp = Math.max(-zone[0], zone[1]) + 0.06;
      const idle = now - st.lastUser > 3200 && !st.drag;
      let torque = 0;
      if (!st.reduced && !st.drag && st.autoplay && idle && t > 1.4) {
        torque = pumpTorque(s, Math.min(1.05, copyAmp + 0.03));
      }

      acc += dtw;
      let steps = 0;
      while (acc >= SWING.dt && steps < 40) {
        stepSwing(s, torque, st.drag ? st.drag.to : null);
        acc -= SWING.dt;
        steps++;
      }
      if (steps >= 40) acc = 0;

      const a = s.a1;
      const hid = hiddenSide(a, zone);
      let changed = false;
      if (hid === 'L') {
        if (st.armed.L) {
          st.faces = { L: (st.faces.L + 1) % st.na, R: st.faces.R };
          st.armed.L = false;
          changed = true;
        }
      } else {
        st.armed.L = true;
      }
      if (hid === 'R') {
        if (st.armed.R) {
          st.faces = { L: st.faces.L, R: (st.faces.R + 1) % st.nq };
          st.armed.R = false;
          changed = true;
        }
      } else {
        st.armed.R = true;
      }
      if (changed) setFaces({ ...st.faces });

      const drop = st.reduced ? 1 : dropIn(t);
      const rl = L * drop;
      const rx = p[0] + rl * Math.sin(a);
      const ry = p[1] + rl * Math.cos(a);
      const poly = rightOfLine(p, a, w, h);
      const fr = faceRRef.current;
      if (fr) {
        fr.style.clipPath = poly.length
          ? 'polygon(' +
            poly.map((q) => q[0].toFixed(2) + 'px ' + q[1].toFixed(2) + 'px').join(',') +
            ')'
          : 'polygon(0 0,0 0,0 0)';
      }
      const sh = shadeRef.current;
      if (sh) {
        sh.style.height = (L + h * 2).toFixed(0) + 'px';
        sh.style.transform =
          'translate(' +
          p[0].toFixed(2) +
          'px,' +
          p[1].toFixed(2) +
          'px) rotate(' +
          (-a).toFixed(5) +
          'rad) translateX(-100%)';
      }
      const rope = ropeRef.current;
      const ropeSh = ropeShRef.current;
      const ropeHi = ropeHiRef.current;
      if (rope && ropeSh && ropeHi) {
        const hx = -0.7 * Math.cos(a);
        const hy = 0.7 * Math.sin(a);
        for (const [ln, dx, dy] of [
          [rope, 0, 0],
          [ropeSh, 7, 11],
          [ropeHi, hx, hy],
        ] as [SVGLineElement, number, number][]) {
          ln.setAttribute('x1', (p[0] + dx).toFixed(2));
          ln.setAttribute('y1', (p[1] + dy).toFixed(2));
          ln.setAttribute('x2', (rx + dx).toFixed(2));
          ln.setAttribute('y2', (ry + dy).toFixed(2));
        }
      }
      const box = boxRef.current;
      const ch = charmRef.current;
      if (box && ch) {
        box.style.transform =
          'translate(' +
          (rx - cs / 2).toFixed(2) +
          'px,' +
          (ry - cs * 0.04).toFixed(2) +
          'px)';
        ch.style.transform = 'rotate(' + (-s.a2).toFixed(5) + 'rad)';
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      mq.removeEventListener('change', onMq);
    };
  }, [geo]);

  React.useEffect(() => {
    if (!menu) return;
    const first = sheetRef.current?.querySelector('a, button') as HTMLElement | null;
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(false);
        menuBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = rootRef.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const kick = (dir: number, amount: number) => {
    const st = live.current;
    st.s.w1 += dir * amount;
    st.lastUser = performance.now();
  };

  const tugDir = () => {
    const s = live.current.s;
    return s.w1 !== 0 ? Math.sign(s.w1) : -Math.sign(s.a1 || 1);
  };

  const onCharmDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = live.current;
    if (!st.w) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { p } = geo(st.w, st.h, st.reduced);
    const q = local(e);
    const a = angleFrom(p, q);
    st.drag = {
      id: e.pointerId,
      to: a,
      hist: [[performance.now(), a]],
      moved: 0,
      x0: q[0],
      y0: q[1],
    };
    st.lastUser = performance.now();
  };

  const onCharmMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = live.current;
    const d = st.drag;
    if (!d || d.id !== e.pointerId) return;
    const { p } = geo(st.w, st.h, st.reduced);
    const q = local(e);
    const a = Math.max(-1.2, Math.min(1.2, angleFrom(p, q)));
    d.to = a;
    d.moved = Math.max(d.moved, Math.hypot(q[0] - d.x0, q[1] - d.y0));
    const now = performance.now();
    d.hist.push([now, a]);
    while (d.hist.length > 2 && now - d.hist[0][0] > 90) d.hist.shift();
    st.lastUser = now;
  };

  const onCharmUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = live.current;
    const d = st.drag;
    if (!d || d.id !== e.pointerId) return;
    st.drag = null;
    st.lastUser = performance.now();
    if (d.moved < 6) {
      kick(tugDir(), 0.75);
      return;
    }
    const h0 = d.hist[0];
    const h1 = d.hist[d.hist.length - 1];
    const dt = (h1[0] - h0[0]) / 1000;
    if (dt > 0.008) st.s.w1 = Math.max(-3.2, Math.min(3.2, (h1[1] - h0[1]) / dt));
  };

  const onRootMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = live.current;
    if (st.drag || e.pointerType !== 'mouse' || !st.w) return;
    const { L, p } = geo(st.w, st.h, st.reduced);
    const q = local(e);
    const prev = st.hover;
    const now = performance.now();
    st.hover = [q[0], q[1], now];
    if (!prev || now - prev[2] > 80) return;
    const a = st.s.a1;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const along = (q[0] - p[0]) * s + (q[1] - p[1]) * c;
    const across = (q[0] - p[0]) * c - (q[1] - p[1]) * s;
    if (along < 0 || along > L * 1.08 || Math.abs(across) > 26) return;
    const mv = (q[0] - prev[0]) * c - (q[1] - prev[1]) * s;
    st.s.w1 += Math.max(-0.12, Math.min(0.12, (mv / L) * 1.6));
    st.lastUser = now;
  };

  const onCharmKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      kick(e.key === 'ArrowLeft' ? -1 : 1, 0.6);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      kick(tugDir(), 0.75);
    }
  };

  const { charm: charmSize } = geo(size.w || 1440, size.h || 760, false);

  const renderFace = (side: 'L' | 'R') => {
    const light = side === 'L';
    const bg = light ? LIGHT_FACE : INK;
    const fg = light ? INK : LIGHT_FACE;
    const list = light ? answers : questions;
    const idx = faces[side] % list.length;
    const fs = fit ? (light ? fit.a : fit.q)[idx] : 0;
    const tab = light ? -1 : undefined;

    return (
      <div
        ref={light ? undefined : faceRRef}
        className="pwh-face"
        aria-hidden={light ? true : undefined}
        style={{ background: bg, color: fg, zIndex: light ? 0 : 2 }}
      >
        <div className="pwh-wash" />
        <header className="pwh-bar pwh-fade">
          <a className="pwh-logo" href="#top" tabIndex={tab}>
            {brand}
          </a>
          <nav aria-label="Navigasi Utama">
            <ul className="pwh-links">
              {links.map((l) => (
                <li key={l.label}>
                  {l.onClick ? (
                    <button
                      type="button"
                      tabIndex={tab}
                      onClick={l.onClick}
                    >
                      {l.label}
                    </button>
                  ) : (
                    <a href={l.href} tabIndex={tab}>
                      {l.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </nav>
          <div className="pwh-tools">
            {onToggleTheme && (
              <button
                type="button"
                className="pwh-tool"
                tabIndex={tab}
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Ubah ke Mode Terang' : 'Ubah ke Mode Gelap'}
              >
                {theme === 'dark' ? <Sun /> : <Moon />}
                <span className="pwh-tool-label">{theme === 'dark' ? 'Terang' : 'Gelap'}</span>
              </button>
            )}
            <button
              type="button"
              className="pwh-tool"
              tabIndex={tab}
              onClick={onOpenRecords}
              aria-label={`Catatan transaksi, ${recordCount} transaksi`}
            >
              <FileText />
              <span className="pwh-count" style={{ background: fg, color: bg }}>
                {recordCount}
              </span>
            </button>
            <button
              ref={light ? undefined : menuBtnRef}
              type="button"
              className="pwh-tool pwh-menu"
              tabIndex={tab}
              aria-expanded={menu}
              aria-label="Menu"
              onClick={() => setMenu(true)}
            >
              <Menu />
            </button>
          </div>
        </header>

        <h1
          className="pwh-head"
          style={{
            fontSize: fs ? fs.toFixed(2) + 'px' : '9.5cqw',
            visibility: fit ? 'visible' : 'hidden',
          }}
        >
          {lines(list[idx]).map((l, i) => (
            <span
              key={i}
              className="pwh-line pwh-in"
              style={{ animationDelay: (0.45 + i * 0.08).toFixed(2) + 's' }}
            >
              {l}
            </span>
          ))}
        </h1>

        <div className="pwh-foot pwh-fade">
          <p className="pwh-tagline">{tagline}</p>
          {onCtaClick ? (
            <button
              type="button"
              className="pwh-cta"
              tabIndex={tab}
              onClick={onCtaClick}
              style={{ background: fg, color: bg }}
            >
              {ctaLabel}
              <ArrowRight />
            </button>
          ) : (
            <a
              className="pwh-cta"
              href={ctaHref}
              tabIndex={tab}
              style={{ background: fg, color: bg }}
            >
              {ctaLabel}
              <ArrowRight />
            </a>
          )}
        </div>
      </div>
    );
  };

  return (
    <section
      id="top"
      ref={rootRef}
      className={'pwh-root' + (className ? ' ' + className : '')}
      onPointerMove={onRootMove}
      style={
        {
          height,
          width: '100%',
          background: INK,
          color: LIGHT_FACE,
        } as React.CSSProperties
      }
      aria-label="DebtNote Hero"
    >
      <style>{css}</style>
      {renderFace('L')}
      <div ref={shadeRef} className="pwh-shade" style={{ zIndex: 1 }} />
      {renderFace('R')}

      <svg className="pwh-rope" aria-hidden="true">
        <line ref={ropeShRef} stroke="rgba(0,0,0,.14)" strokeWidth={3} strokeLinecap="round" />
        <line ref={ropeRef} stroke="#8E8E93" strokeWidth={2} strokeLinecap="round" />
        <line ref={ropeHiRef} stroke="rgba(255,255,255,.35)" strokeWidth={0.8} strokeLinecap="round" />
      </svg>

      <div
        ref={boxRef}
        className="pwh-charmbox"
        style={{ width: charmSize, height: charmSize * 1.2167 }}
      >
        <button
          ref={charmRef}
          type="button"
          className="pwh-charm"
          aria-label="Ayunkan bandul untuk membalik tampilan"
          onPointerDown={onCharmDown}
          onPointerMove={onCharmMove}
          onPointerUp={onCharmUp}
          onPointerCancel={onCharmUp}
          onKeyDown={onCharmKey}
          style={{ width: charmSize, height: charmSize * 1.2167 }}
        >
          {charm ? (
            <img
              src={charm}
              alt=""
              width={Math.round(charmSize)}
              height={Math.round(charmSize * 1.2167)}
              draggable={false}
              referrerPolicy="no-referrer"
            />
          ) : (
            <DefaultMetallicTagCharm />
          )}
        </button>
      </div>

      <div
        ref={sheetRef}
        className="pwh-sheet"
        data-open={menu}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        style={{ background: INK, color: LIGHT_FACE }}
      >
        <div className="pwh-sheet-top">
          <span className="pwh-logo">{brand}</span>
          <button
            type="button"
            className="pwh-tool"
            aria-label="Tutup menu"
            tabIndex={menu ? undefined : -1}
            onClick={() => {
              setMenu(false);
              menuBtnRef.current?.focus();
            }}
          >
            <X />
          </button>
        </div>
        <ul>
          {links.map((l) => (
            <li key={l.label}>
              {l.onClick ? (
                <button
                  type="button"
                  tabIndex={menu ? undefined : -1}
                  onClick={() => {
                    setMenu(false);
                    l.onClick?.();
                  }}
                >
                  {l.label}
                </button>
              ) : (
                <a
                  href={l.href}
                  tabIndex={menu ? undefined : -1}
                  onClick={() => setMenu(false)}
                >
                  {l.label}
                </a>
              )}
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="pwh-cta"
          tabIndex={menu ? undefined : -1}
          onClick={() => {
            setMenu(false);
            onCtaClick?.();
          }}
          style={{ background: LIGHT_FACE, color: INK, alignSelf: 'flex-start' }}
        >
          {ctaLabel}
          <ArrowRight />
        </button>
      </div>

      <p
        style={{
          position: 'absolute',
          width: 1,
          height: 1,
          overflow: 'hidden',
          clip: 'rect(0 0 0 0)',
          margin: 0,
        }}
        aria-live="polite"
      >
        {lines(questions[faces.R % questions.length]).join(' ') +
          ' ' +
          lines(answers[faces.L % answers.length]).join(' ')}
      </p>
    </section>
  );
}

function dropIn(t: number) {
  const u = Math.max(0, t - 0.15);
  if (u <= 0) return 0.55;
  const k = 1 - Math.exp(-5.2 * u) * Math.cos(7.5 * u);
  return 0.55 + 0.45 * Math.min(1.04, k);
}

export default PendulumWipeHero;
