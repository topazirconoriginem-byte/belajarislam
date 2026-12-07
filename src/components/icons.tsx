import type { SVGProps } from "react";

/** Set ikon garis (outline, ujung membulat, stroke 2px pada grid 24px) — satu gaya di seluruh aplikasi (§13). */
type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 20) => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true,
});

export const IconMic = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
);
export const IconWave = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0" /></svg>
);
export const IconMushaf = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 6c-2-1.5-5-2-8-1.5V19c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5c-3-.5-6 0-8 1.5Z" /><path d="M12 6v14.5" /></svg>
);
export const IconUsers = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6" /></svg>
);
export const IconUser = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
);
export const IconCalendar = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
);
export const IconShield = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></svg>
);
export const IconCheck = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="m5 12 5 5 9-10" /></svg>
);
export const IconPlay = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M7 4.5v15l12-7.5-12-7.5Z" fill="currentColor" /></svg>
);
export const IconPause = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M8 5v14M16 5v14" strokeWidth={3} /></svg>
);
export const IconReplay = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4" /></svg>
);
export const IconChat = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 5h16v11H9l-5 4V5Z" /></svg>
);
export const IconSun = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
);
export const IconMoon = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></svg>
);
export const IconWallet = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="3" y="6" width="18" height="14" rx="2" /><path d="M3 10h18M16 15h2" /></svg>
);
export const IconChart = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
);
export const IconLock = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
);
export const IconWhatsApp = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 20l1.3-3.8A8 8 0 1 1 8 19l-4 1Z" /><path d="M9 9.5c.5 2.5 2.5 4.5 5 5l1.2-1.2 2 1-.4 1.7c-4.3.3-8.6-4-8.3-8.3L10.2 7l1 2-1.2 1.2" /></svg>
);
export const IconAward = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="9" r="6" /><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7" /></svg>
);

/** Bintang delapan (khatam) sebagai ornamen tunggal — motif identitas ilmuone, pakai hemat. */
export function Khatam({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="10" y="10" width="20" height="20" />
      <rect x="10" y="10" width="20" height="20" transform="rotate(45 20 20)" />
      <circle cx="20" cy="20" r="4" />
    </svg>
  );
}

/* Geometri logo ilmuone (dibangun ulang dari wordmark resmi; aset statis di /public/brand). */
const WORD = {
  ilmu: "M133 262H211V507H133Z M246 170H323V507H246Z M357 262H431V507H357Z M357 507V383.5A121.5 121.5 0 0 1 600 383.5V507H523V368A46 46 0 0 0 431 368V507Z M523 507V385A123 123 0 0 1 769 385V507H690V367A45 45 0 0 0 600 367V507Z M796 262V387A125 125 0 0 0 1046 387V262H970V399A48 48 0 0 1 874 399V262Z M970 300V507H1046V300Z",
  n: "M1350 262H1423V507H1350Z M1350 507V384.5A122.5 122.5 0 0 1 1595 384.5V507H1517V369A47 47 0 0 0 1423 369V507Z",
  oe: "M1061 386a136 136 0 1 0 272 0a136 136 0 1 0 -272 0Z M1123 386a74 74 0 1 0 148 0a74 74 0 1 0 -148 0Z M1874.5 406A133 133 0 1 0 1850.6 464.2L1801.2 428.3A72 72 0 0 1 1673.8 406ZM1674.4 364A72 72 0 0 1 1811.6 364Z",
  gold: "M173 153L223 203L173 253L123 203Z M1197 328L1211.5 350.9L1238 345L1232.1 371.5L1255 386L1232.1 400.5L1238 427L1211.5 421.1L1197 444L1182.5 421.1L1156 427L1161.9 400.5L1139 386L1161.9 371.5L1156 345L1182.5 350.9Z",
};
const MARK = {
  ring: "M13 34a19 19 0 1 0 38 0a19 19 0 1 0 -38 0Z M22.5 34a9.5 9.5 0 1 0 19 0a9.5 9.5 0 1 0 -19 0Z",
  gold: "M32 26.4L33.88 29.47L37.37 28.63L36.53 32.12L39.6 34L36.53 35.88L37.37 39.37L33.88 38.53L32 41.6L30.12 38.53L26.63 39.37L27.47 35.88L24.4 34L27.47 32.12L26.63 28.63L30.12 29.47Z M14 7.5L19 12.5L14 17.5L9 12.5Z",
};

/**
 * App icon / tanda ringkas: ubin navy, huruf "o" dengan bintang delapan emas, nuqta emas.
 * Untuk favicon, avatar kecil, header mobile. Jangan diwarnai ulang.
 */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="14" fill="#172B4D" />
      <path fill="#FFFFFF" fillRule="evenodd" d={MARK.ring} />
      <path fill="#D4AF5A" d={MARK.gold} />
    </svg>
  );
}

/**
 * Wordmark "ilmuone" (navy "ilmu", biru "one", aksen emas). Warna lewat token --logo-* sehingga
 * otomatis versi reverse di mode gelap dan di permukaan navy (.bg-deep). `tone="light"` memaksa reverse.
 * `size` ≈ tinggi area logo (px). Jaga ruang kosong ≥ tinggi batang "i" di sekelilingnya.
 */
export function Logo({ size = 32, tagline = false, tone = "default", className }: { size?: number; tagline?: boolean; tone?: "default" | "light"; className?: string }) {
  const h = Math.round(size * 0.82);
  const light = tone === "light";
  return (
    <span className={`inline-flex flex-col items-start leading-none ${className ?? ""}`}>
      <svg height={h} width={Math.round(h * 4.76)} viewBox="118 148 1762 370" role="img" aria-label="ilmuone">
        <path fill={light ? "#FFFFFF" : "var(--logo-ilmu)"} d={WORD.ilmu} />
        <g fill={light ? "#A9C8F5" : "var(--logo-one)"}>
          <path d={WORD.n} />
          <path fillRule="evenodd" d={WORD.oe} />
        </g>
        <path fill="#D4AF5A" d={WORD.gold} />
      </svg>
      {tagline && <span className={`mt-1.5 hidden text-[0.68rem] font-medium tracking-wide sm:block ${light ? "text-white/75" : "text-muted"}`}>Belajar Al-Qur&apos;an &amp; Islam</span>}
    </span>
  );
}

/** Ilustrasi mushaf di atas rehal — untuk keadaan kosong & sambutan. */
export function RehalIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 150" className={className} aria-hidden fill="none">
      <path d="M40 140 110 92l70 48" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" />
      <path d="M60 140 110 104l50 36" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" opacity=".6" />
      <path d="M110 40c-18-10-46-12-74-6v66c28-6 56-4 74 6 18-10 46-12 74-6V34c-28-6-56-4-74 6Z" fill="var(--surface)" stroke="var(--brand)" strokeWidth="3" />
      <path d="M110 40v66" stroke="var(--brand)" strokeWidth="3" />
      <g stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" opacity=".7">
        <path d="M50 52c16-3 34-2 48 3M50 64c16-3 34-2 48 3M50 76c16-3 34-2 48 3" />
        <path d="M122 55c14-5 32-6 48-3M122 67c14-5 32-6 48-3M122 79c14-5 32-6 48-3" />
      </g>
      <g transform="translate(110 22)" stroke="var(--accent)" strokeWidth="1.5">
        <rect x="-7" y="-7" width="14" height="14" />
        <rect x="-7" y="-7" width="14" height="14" transform="rotate(45)" />
      </g>
    </svg>
  );
}
