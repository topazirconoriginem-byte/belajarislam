
/*
 * Set ilustrasi flat ilmuone (board §10). Warna lewat token (ikut mode gelap); hanya aksen
 * memakai hex tetap. Semua koordinat bilangan bulat (aman hydration).
 */
const GOLD = "#D4AF5A";

type I = { className?: string; title?: string };
const a11y = (title?: string) => (title ? { role: "img", "aria-label": title } : { "aria-hidden": true });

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
      <path d="M110 12l7 7-7 7-7-7Z" fill={GOLD} />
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
