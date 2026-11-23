import type { SVGProps } from "react";

/** Set ikon garis custom (24px, stroke 1.75) — konsisten di seluruh aplikasi. */
type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 20) => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.75, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true,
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

/** Pola bintang delapan (khatam) sebagai ornamen tunggal. */
export function Khatam({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="10" y="10" width="20" height="20" />
      <rect x="10" y="10" width="20" height="20" transform="rotate(45 20 20)" />
      <circle cx="20" cy="20" r="4" />
    </svg>
  );
}

/** Tanda brand: bintang khatam kuning di ubin hijau. */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#155332" />
      <g fill="none" stroke="#FFD500" strokeWidth="3.5" strokeLinejoin="round">
        <rect x="19" y="19" width="26" height="26" />
        <rect x="19" y="19" width="26" height="26" transform="rotate(45 32 32)" />
      </g>
      <circle cx="32" cy="32" r="5.5" fill="#DEE2B1" />
    </svg>
  );
}

/** Logo lengkap: tanda + wordmark "Nahwa" (+ tagline opsional). `tone="light"` untuk latar gelap. */
export function Logo({ size = 32, tagline = false, tone = "default", className }: { size?: number; tagline?: boolean; tone?: "default" | "light"; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ""}`}>
      <LogoMark size={size} />
      <span className="flex flex-col leading-none">
        <span className={`font-display text-xl font-extrabold tracking-tight ${tone === "light" ? "text-deep-ink" : "text-ink"}`}>Nahwa</span>
        {tagline && <span className={`mt-1 hidden text-[0.65rem] sm:block font-semibold uppercase tracking-[0.12em] ${tone === "light" ? "text-deep-ink/70" : "text-muted"}`}>Platform belajar ngaji online</span>}
      </span>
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
