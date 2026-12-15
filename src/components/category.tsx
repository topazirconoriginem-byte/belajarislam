import type { CSSProperties } from "react";
import { Icon, type IconName } from "./icons";
import { cx } from "./ui";

/*
 * Kategori/program (board §12). Warna kategori hanya sebagai tint lembut + warna ikon;
 * label selalu teks ink agar kontras AA di semua tint.
 */
export type Category = "tahsin" | "tajwid" | "fikih" | "aqidah" | "sirah" | "adab" | "tadabbur" | "pai";

export const CATEGORIES: Record<Category, { label: string; icon: IconName; tone: string }> = {
  tahsin: { label: "Tahsin & Tilawah", icon: "quran", tone: "tahsin" },
  tajwid: { label: "Tajwid", icon: "tajwid", tone: "tajwid" },
  fikih: { label: "Fikih", icon: "fikih", tone: "fikih" },
  aqidah: { label: "Aqidah", icon: "aqidah", tone: "aqidah" },
  sirah: { label: "Sirah", icon: "sirah", tone: "sirah" },
  adab: { label: "Adab & Akhlak", icon: "adab", tone: "adab" },
  tadabbur: { label: "Tadabbur", icon: "tadabbur", tone: "tadabbur" },
  pai: { label: "Agama Islam", icon: "masjid", tone: "tajwid" },
};

const RULES: [RegExp, Category][] = [
  [/tajwid|makhraj|sifat huruf|ghunnah|mad\b/i, "tajwid"],
  [/tahsin|hijaiyah|huruf|harakat|iqro|tilawah/i, "tahsin"],
  [/fiq|fikih|ibadah|muamalah|thaharah|shalat|salat|wudhu|puasa|zakat/i, "fikih"],
  [/[ae]qidah|akidah|tauhid|iman|rukun/i, "aqidah"],
  [/sirah|kisah|sejarah|nabi|sahabat/i, "sirah"],
  [/adab|akhlak/i, "adab"],
  [/tadabbur|tafsir|tematik|hadits|hadis|qur.?an-hadits/i, "tadabbur"],
  [/\bpai\b|agama islam/i, "pai"],
];

/** Tebak kategori dari slug program / judul level / topik silabus. `null` bila tidak dikenali. */
export function categoryFor(...texts: (string | null | undefined)[]): Category | null {
  const t = texts.filter(Boolean).join(" ");
  for (const [re, c] of RULES) if (re.test(t)) return c;
  return null;
}

/** Variabel CSS warna kategori untuk komponen lain (cover kelas, aksen kartu). */
export const categoryStyle = (c: Category): CSSProperties =>
  ({ "--cat": `var(--cat-${CATEGORIES[c].tone})`, "--cat-soft": `var(--cat-${CATEGORIES[c].tone}-soft)` }) as CSSProperties;

/** Lencana kategori: ubin (default, board §12) atau pil ringkas (`compact`). */
export function CategoryBadge({ category, compact = false, className }: { category: Category; compact?: boolean; className?: string }) {
  const c = CATEGORIES[category];
  if (compact) {
    return (
      <span style={categoryStyle(category)} className={cx("inline-flex items-center gap-1.5 rounded-full bg-[var(--cat-soft)] px-2.5 py-1 text-xs font-semibold text-ink", className)}>
        <Icon name={c.icon} size={14} className="text-[var(--cat)]" />{c.label}
      </span>
    );
  }
  return (
    <span style={categoryStyle(category)} className={cx("inline-flex min-w-20 flex-col items-center gap-1.5 rounded-2xl bg-[var(--cat-soft)] px-3 py-3 text-sm font-semibold text-ink", className)}>
      <Icon name={c.icon} size={26} className="text-[var(--cat)]" />{c.label}
    </span>
  );
}
