import type { SVGProps } from "react";
import { I_DOT, I_STEM, MARK, WORD } from "@/lib/brand";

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

/* —— Ikon UI (board §5) —— */
export const IconHome = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20h14V9.5" /><path d="M10 20v-6h4v6" /></svg>
);
export const IconKelas = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="3" y="4" width="18" height="13" rx="2" /><path d="m10.5 8.2 4 2.3-4 2.3Z" /><path d="M8 21h8M12 17v4" /></svg>
);
export const IconMateri = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 6.5C10 5 7 4.5 3 5v14c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5Z" /><path d="M12 6.5v14" /></svg>
);
export const IconProgress = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M5 20v-5M10 20V10M15 20v-7M20 20V4" /></svg>
);
export const IconBookmark = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6 3.5h12V21l-6-4.5L6 21Z" /></svg>
);
export const IconSettings = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" /><circle cx="15" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="18" r="2" /></svg>
);
export const IconSearch = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></svg>
);
export const IconBell = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15Z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>
);
export const IconShare = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" /></svg>
);
export const IconOffline = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M2 8.6A15 15 0 0 1 6.8 5.6M22 8.6A15 15 0 0 0 11 4.6" /><path d="M5 12.3a10 10 0 0 1 4-2.6M19 12.3a10 10 0 0 0-3.4-2.3" /><path d="M8.5 15.8a5 5 0 0 1 7 0" /><path d="M12 19.5h.01" /><path d="m3 3 18 18" /></svg>
);
export const IconAlert = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M10.3 4 2.5 18a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 4a2 2 0 0 0-3.4 0Z" /><path d="M12 9.5v4M12 17h.01" /></svg>
);
export const IconInfo = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
);
export const IconCheckCircle = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="9" /><path d="m8 12.5 3 3 5-6" /></svg>
);
export const IconBox = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5Z" /><path d="m3 7.5 9 4.5 9-4.5M12 12v9" /></svg>
);
export const IconChevronRight = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="m9 6 6 6-6 6" /></svg>
);
export const IconChevronLeft = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="m15 6-6 6 6 6" /></svg>
);
export const IconQuiz = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>
);

/* —— Ikon Islami (board §5) —— */
export const IconAlQuran = IconMushaf;
export const IconHadis = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M8 3h10a2 2 0 0 1 2 2v1h-3" /><path d="M8 3a2 2 0 0 0-2 2v13a3 3 0 0 1-3 3h12a2 2 0 0 0 2-2V6" /><path d="M10 9h4M10 13h4" /></svg>
);
export const IconMasjid = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M3 21h18" /><path d="M5 21v-7h14v7" /><path d="M7 14c0-3.5 2.2-5.6 5-6.6 2.8 1 5 3.1 5 6.6" /><path d="M12 7.4V3.5" /><path d="M10.5 21v-3a1.5 1.5 0 0 1 3 0v3" /></svg>
);
export const IconDoa = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M8 21v-3.5L4.5 13V7.5a1.5 1.5 0 0 1 3 0V12" /><path d="M7.5 11V5.5a1.5 1.5 0 0 1 3 0V14" /><path d="M16 21v-3.5l3.5-4.5V7.5a1.5 1.5 0 0 0-3 0V12" /><path d="M16.5 11V5.5a1.5 1.5 0 0 0-3 0V14" /></svg>
);
export const IconAqidah = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6.5 6.5h11v11h-11Z" /><path d="M12 4.2 19.8 12 12 19.8 4.2 12Z" /></svg>
);
export const IconFikih = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 4v16M8 20h8M5 7h14" /><path d="M5 7 2.5 13a2.6 2.6 0 0 0 5 0Z" /><path d="m19 7-2.5 6a2.6 2.6 0 0 0 5 0Z" /></svg>
);
export const IconSirah = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 21v-9" /><path d="M12 12c-1-3-4-4.2-7-3.2 2-3 5-3.3 7-1.2 2-2.1 5-1.8 7 1.2-3-1-6 .2-7 3.2Z" /><path d="M8 21h8" /></svg>
);
export const IconTajwid = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" /></svg>
);
export const IconAdab = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 20s-8-4.6-8-10.2A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.8C20 15.4 12 20 12 20Z" /></svg>
);
export const IconTadabbur = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M5 19C5 10 10 5 20 4c-1 10-6 15-15 15Z" /><path d="m5 19 8-8" /></svg>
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

type LogoTone = "default" | "light" | "mono" | "gold";
/** Warna [ilmu, one, aksen] per varian. default ikut token (otomatis reverse di mode gelap & .bg-deep). */
const TONES: Record<LogoTone, [string, string, string]> = {
  default: ["var(--logo-ilmu)", "var(--logo-one)", "#C8A33B"],
  light: ["#FFFFFF", "#93B4F5", "#C8A33B"],
  mono: ["currentColor", "currentColor", "currentColor"],
  gold: ["#C8A33B", "#C8A33B", "#C8A33B"],
};

/**
 * App icon (board §1): ubin navy, batang "i" putih + nuqta emas. Untuk app/PWA, avatar kecil, header mobile.
 * Jangan diwarnai ulang.
 */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="14" fill="#0B2545" />
      <rect x="26" y="26" width="12" height="25" rx="1.5" fill="#FFFFFF" />
      <path d="M32 9.5L39 16.5L32 23.5L25 16.5Z" fill="#C8A33B" />
    </svg>
  );
}

/** Favicon (board §1): "o" berbintang delapan di ubin navy — terbaca di 16–48px. */
export function LogoFavicon({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="14" fill="#0B2545" />
      <path fill="#FFFFFF" fillRule="evenodd" d={MARK.ring} />
      <path fill="#C8A33B" d={MARK.star} />
    </svg>
  );
}

/** Simbol: huruf "i" dengan nuqta emas, tanpa ubin. */
export function LogoSymbol({ size = 32, tone = "default", className }: { size?: number; tone?: LogoTone; className?: string }) {
  const [c, , g] = TONES[tone];
  return (
    <svg height={size} width={Math.round(size * 0.3)} viewBox="118 148 110 362" className={className} aria-hidden>
      <path fill={c} d={I_STEM} /><path fill={g} d={I_DOT} />
    </svg>
  );
}

/** Monogram "io": "i" + "o" berbintang. */
export function LogoMonogram({ size = 32, tone = "default", className }: { size?: number; tone?: LogoTone; className?: string }) {
  const [c, o, g] = TONES[tone];
  return (
    <svg height={size} width={Math.round(size * 1.13)} viewBox="118 148 410 362" className={className} aria-hidden>
      <path fill={c} d={I_STEM} /><path fill={g} d={I_DOT} />
      <g transform="translate(-816 0)">
        <path fill={o} fillRule="evenodd" d="M1061 386a136 136 0 1 0 272 0a136 136 0 1 0 -272 0Z M1123 386a74 74 0 1 0 148 0a74 74 0 1 0 -148 0Z" />
        <path fill={g} d={WORD.gold.slice(WORD.gold.indexOf("M1197"))} />
      </g>
    </svg>
  );
}

/**
 * Wordmark "ilmuone" (navy "ilmu", biru "one", aksen emas). `tone`: default (ikut token — reverse
 * otomatis di mode gelap & .bg-deep), light (reverse), mono (currentColor), gold.
 * `size` ≈ tinggi area logo (px). Jaga ruang kosong ≥ tinggi batang "i" di sekelilingnya.
 */
export function Logo({ size = 32, tagline = false, tone = "default", className }: { size?: number; tagline?: boolean; tone?: LogoTone; className?: string }) {
  const h = Math.round(size * 0.82);
  const [c, o, g] = TONES[tone];
  return (
    <span className={`inline-flex flex-col items-start leading-none ${className ?? ""}`}>
      <svg height={h} width={Math.round(h * 4.76)} viewBox="118 148 1762 370" role="img" aria-label="ilmuone">
        <path fill={c} d={WORD.ilmu} />
        <g fill={o}>
          <path d={WORD.n} />
          <path fillRule="evenodd" d={WORD.oe} />
        </g>
        <path fill={g} d={WORD.gold} />
      </svg>
      {tagline && <span className={`mt-1.5 hidden text-[0.68rem] font-medium tracking-wide sm:block ${tone === "light" ? "text-white/75" : "text-muted"}`}>Belajar Al-Qur&apos;an &amp; Islam</span>}
    </span>
  );
}

/** Lockup: app icon + garis pemisah + wordmark. */
export function LogoLockup({ size = 40, tone = "default", className }: { size?: number; tone?: LogoTone; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-3 ${className ?? ""}`}>
      <LogoMark size={size} />
      <span className="h-[70%] w-px self-stretch bg-current opacity-20" aria-hidden />
      <Logo size={size} tone={tone} />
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

/**
 * Registry ikon bernama — untuk client component atau data (nav, kategori) yang tidak boleh
 * menerima fungsi komponen dari server.
 */
export const ICONS = {
  home: IconHome, kelas: IconKelas, materi: IconMateri, progress: IconProgress, bookmark: IconBookmark, settings: IconSettings,
  search: IconSearch, bell: IconBell, share: IconShare, offline: IconOffline, alert: IconAlert, info: IconInfo,
  checkCircle: IconCheckCircle, box: IconBox, chevronRight: IconChevronRight, chevronLeft: IconChevronLeft, quiz: IconQuiz,
  quran: IconMushaf, mushaf: IconMushaf, hadis: IconHadis, masjid: IconMasjid, doa: IconDoa, aqidah: IconAqidah, fikih: IconFikih,
  sirah: IconSirah, tajwid: IconTajwid, adab: IconAdab, tadabbur: IconTadabbur,
  mic: IconMic, wave: IconWave, users: IconUsers, user: IconUser, calendar: IconCalendar, shield: IconShield, check: IconCheck,
  play: IconPlay, pause: IconPause, replay: IconReplay, chat: IconChat, wallet: IconWallet, chart: IconChart, lock: IconLock,
  award: IconAward, whatsapp: IconWhatsApp,
};
export type IconName = keyof typeof ICONS;
export function Icon({ name, ...p }: P & { name: IconName }) {
  const C = ICONS[name];
  return <C {...p} />;
}
