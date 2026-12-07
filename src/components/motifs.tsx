import { cx } from "./ui";

/*
 * Elemen tanda tangan ilmuone (board §2): bintang delapan, nuqta, arch/mihrab, pola, pemisah,
 * ornamen sudut. Dipakai HEMAT sebagai lapisan identitas, bukan dekorasi di mana-mana.
 * Warna lewat token (accent/brand) sehingga ikut mode gelap.
 */

/** Bintang delapan (garis) — penanda bagian, loading, aksen. */
export function Star8({ size = 32, className, filled = false }: { size?: number; className?: string; filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <g transform="translate(0 3)" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round">
        <rect x="8" y="5" width="16" height="16" />
        <rect x="8" y="5" width="16" height="16" transform="rotate(45 16 13)" />
      </g>
    </svg>
  );
}

/** Nuqta / belah ketupat emas — penanda daftar, highlight mikro. */
export function Nuqta({ size = 8, className }: { size?: number; className?: string }) {
  return <span className={cx("inline-block shrink-0 rotate-45 bg-accent", className)} style={{ width: size, height: size }} aria-hidden />;
}

/** Bingkai arch/mihrab untuk gambar/ilustrasi: puncak membulat, kaki lurus. */
export function ArchFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx("relative overflow-hidden rounded-t-[999px] rounded-b-2xl", className)}>{children}</div>;
}

/** Garis arch saja (dekoratif). */
export function ArchLine({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 160" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M8 158V68C8 36 32 14 60 4c28 10 52 32 52 64v90" />
      <path d="M22 158V72c0-24 17-42 38-52 21 10 38 28 38 52v86" opacity=".5" />
    </svg>
  );
}

/** Pemisah bertanda (signature divider): garis tipis + nuqta di tengah. */
export function Divider({ className }: { className?: string }) {
  return (
    <div className={cx("flex items-center gap-3 text-accent", className)} role="separator">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-current opacity-60" />
      <Nuqta size={7} />
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-current opacity-60" />
    </div>
  );
}

/** Ornamen sudut (sertifikat, kartu promo). Putar dengan className untuk sudut lain. */
export function CornerOrnament({ size = 56, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M2 54V18C2 9 9 2 18 2h36" />
      <path d="M10 54V22c0-7 5-12 12-12h32" opacity=".55" />
      <path d="M18 18l5 5-5 5-5-5Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Latar pola geometri bintang (opasitas rendah) — taruh sebagai lapisan absolut di dalam elemen relative. */
export function PatternBg({ className, fade = "left" }: { className?: string; fade?: "left" | "bottom" | "radial" | "none" }) {
  const mask = {
    left: "[mask-image:linear-gradient(to_left,black,transparent_70%)]",
    bottom: "[mask-image:linear-gradient(to_bottom,transparent,black)]",
    radial: "[mask-image:radial-gradient(closest-side,black,transparent)]",
    none: "",
  }[fade];
  return <div className={cx("khatam pointer-events-none absolute inset-0", mask, className)} aria-hidden />;
}
