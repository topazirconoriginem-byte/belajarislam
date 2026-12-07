import { cx } from "./ui";

/*
 * Set ilustrasi flat ilmuone (board §10). Warna lewat token (ikut mode gelap); hanya kulit & aksen
 * memakai hex tetap. Figur tanpa detail wajah. Semua koordinat bilangan bulat (aman hydration).
 */
const SKIN = "#E9B98F";
const SKIN_2 = "#D9A177";
const GOLD = "#C8A33B";

type I = { className?: string; title?: string };
const a11y = (title?: string) => (title ? { role: "img", "aria-label": title } : { "aria-hidden": true });

/** Pelajar laki-laki berpeci membaca di tablet. */
export function LearnerMale({ className, title }: I) {
  return (
    <svg viewBox="0 0 160 160" className={className} {...a11y(title)}>
      <ellipse cx="80" cy="152" rx="54" ry="6" fill="var(--ink)" opacity=".08" />
      <path d="M36 152c0-36 18-52 44-52s44 16 44 52Z" fill="var(--brand)" />
      <path d="M68 101l12 14 12-14" fill="#FFFFFF" opacity=".9" />
      <rect x="73" y="84" width="14" height="18" rx="4" fill={SKIN_2} />
      <circle cx="80" cy="66" r="22" fill={SKIN} />
      <path d="M58 58c0-17 44-17 44 0v4H58Z" fill="var(--deep)" />
      <rect x="58" y="58" width="44" height="5" fill={GOLD} opacity=".9" />
      <g transform="rotate(-8 90 128)">
        <rect x="60" y="110" width="58" height="38" rx="5" fill="var(--deep)" />
        <rect x="64" y="114" width="50" height="30" rx="3" fill="var(--brand-soft-2)" />
        <path d="M70 122h28M70 129h36M70 136h22" stroke="var(--brand)" strokeWidth="3" strokeLinecap="round" opacity=".6" />
      </g>
      <circle cx="58" cy="132" r="7" fill={SKIN} />
      <circle cx="118" cy="124" r="7" fill={SKIN} />
    </svg>
  );
}

/** Pelajar perempuan berhijab memegang mushaf terbuka. */
export function LearnerFemale({ className, title }: I) {
  return (
    <svg viewBox="0 0 160 160" className={className} {...a11y(title)}>
      <ellipse cx="80" cy="152" rx="54" ry="6" fill="var(--ink)" opacity=".08" />
      <path d="M34 152c0-38 18-56 46-56s46 18 46 56Z" fill="var(--deep)" />
      <path d="M50 76c0-34 60-34 60 0 0 20-10 34-30 40-20-6-30-20-30-40Z" fill="var(--brand)" />
      <ellipse cx="80" cy="72" rx="15" ry="18" fill={SKIN} />
      <path d="M64 64c4-10 28-10 32 0" fill="none" stroke="var(--brand)" strokeWidth="6" strokeLinecap="round" />
      <path d="M52 124l28 8 28-8v18l-28 8-28-8Z" fill="#FFFFFF" />
      <path d="M80 132v18" stroke="var(--line)" strokeWidth="2" />
      <path d="M58 130l16 4M58 136l16 4M86 134l16-4M86 140l16-4" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" opacity=".5" />
      <path d="M52 124l28 8 28-8" fill="none" stroke={GOLD} strokeWidth="3" />
      <circle cx="50" cy="132" r="7" fill={SKIN} />
      <circle cx="110" cy="132" r="7" fill={SKIN} />
    </svg>
  );
}

/** Mushaf terbuka di atas rehal (board §10). */
export function QuranRehal({ className, title }: I) {
  return (
    <svg viewBox="0 0 220 150" className={className} {...a11y(title)} fill="none">
      <path d="M40 140 110 92l70 48" stroke={GOLD} strokeWidth="6" strokeLinecap="round" />
      <path d="M60 140 110 104l50 36" stroke={GOLD} strokeWidth="4" strokeLinecap="round" opacity=".6" />
      <path d="M110 40c-18-10-46-12-74-6v66c28-6 56-4 74 6 18-10 46-12 74-6V34c-28-6-56-4-74 6Z" fill="var(--surface)" stroke="var(--deep)" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M110 40v66" stroke="var(--deep)" strokeWidth="3" />
      <g stroke="var(--brand)" strokeWidth="2.5" strokeLinecap="round" opacity=".55">
        <path d="M50 52c16-3 34-2 48 3M50 64c16-3 34-2 48 3M50 76c16-3 34-2 48 3" />
        <path d="M122 55c14-5 32-6 48-3M122 67c14-5 32-6 48-3M122 79c14-5 32-6 48-3" />
      </g>
      <g transform="translate(110 20)" fill={GOLD}>
        <path d="M0-9 2.6-2.6 9 0 2.6 2.6 0 9-2.6 2.6-9 0-2.6-2.6Z" />
      </g>
      <path d="M150 18l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z M70 22l1.5 3 3 1.5-3 1.5L70 31l-1.5-3-3-1.5 3-1.5Z" fill={GOLD} opacity=".7" />
    </svg>
  );
}

/** Siluet masjid: kubah utama, dua menara, kubah samping (board §10). */
export function MosqueSkyline({ className, title }: I) {
  return (
    <svg viewBox="0 0 320 150" className={className} {...a11y(title)}>
      <path d="M8 146h304" stroke="var(--line)" strokeWidth="3" strokeLinecap="round" />
      {/* menara */}
      {[56, 250].map((x) => (
        <g key={x}>
          <rect x={x} y="44" width="14" height="102" fill="var(--brand-soft-2)" />
          <rect x={x - 3} y="68" width="20" height="6" rx="2" fill="var(--brand)" opacity=".5" />
          <path d={`M${x - 2} 44 L${x + 7} 22 L${x + 16} 44 Z`} fill="var(--brand)" />
          <path d={`M${x + 7} 22 V12`} stroke={GOLD} strokeWidth="2.5" strokeLinecap="round" />
        </g>
      ))}
      {/* kubah samping */}
      <path d="M86 146V104c0-14 12-24 26-26 14 2 26 12 26 26v42Z" fill="var(--brand-soft-2)" />
      <path d="M182 146V104c0-14 12-24 26-26 14 2 26 12 26 26v42Z" fill="var(--brand-soft-2)" />
      {/* bangunan & kubah utama */}
      <rect x="112" y="96" width="96" height="50" fill="var(--brand-soft)" stroke="var(--brand-soft-2)" strokeWidth="2" />
      <path d="M116 96c0-30 20-50 44-58 24 8 44 28 44 58Z" fill="var(--brand)" />
      <path d="M130 96c0-22 14-38 30-45" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity=".35" />
      <path d="M160 38V20" stroke={GOLD} strokeWidth="3" strokeLinecap="round" />
      <path d="M160 10l4 6-4 6-4-6Z" fill={GOLD} />
      {/* pintu & jendela arch */}
      <path d="M150 146v-22c0-6 4-10 10-12 6 2 10 6 10 12v22Z" fill="var(--deep)" opacity=".85" />
      {[126, 186].map((x) => <path key={x} d={`M${x} 132v-12c0-4 3-7 6-8 3 1 6 4 6 8v12Z`} fill="var(--deep)" opacity=".5" />)}
    </svg>
  );
}

/** Komposisi hero: arch berpola + siluet masjid + bintang (board §9 landing). */
export function HeroMosqueArch({ className, title }: I) {
  return (
    <div className={cx("relative", className)} {...a11y(title)}>
      <svg viewBox="0 0 400 440" className="h-full w-full">
        <defs>
          <linearGradient id="hero-arch-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--brand-soft-2)" />
            <stop offset="1" stopColor="var(--accent-soft)" />
          </linearGradient>
        </defs>
        <path d="M24 440V196C24 104 104 40 200 14c96 26 176 90 176 182v244Z" fill="url(#hero-arch-sky)" />
        <path d="M24 440V196C24 104 104 40 200 14c96 26 176 90 176 182v244" fill="none" stroke={GOLD} strokeWidth="3" />
        <path d="M44 440V200C44 118 116 62 200 38c84 24 156 80 156 162v240" fill="none" stroke={GOLD} strokeWidth="1.5" opacity=".45" />
        <g transform="translate(200 96)" fill="none" stroke={GOLD} strokeWidth="2.5">
          <rect x="-18" y="-18" width="36" height="36" />
          <rect x="-18" y="-18" width="36" height="36" transform="rotate(45)" />
          <circle r="7" fill={GOLD} stroke="none" />
        </g>
      </svg>
      <MosqueSkyline className="absolute inset-x-[9%] bottom-0 w-[82%]" />
    </div>
  );
}
