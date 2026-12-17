"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconAward, IconCalendar, IconChat, IconMushaf, IconUser, IconUsers } from "./icons";
import { FAMILY_ENABLED, MEMORIZATION_ENABLED, PRIVATE_CREDITS_ENABLED } from "@/lib/features";
import { cx } from "./ui";

const BASE = [
  { href: "/belajar", label: "Belajar", icon: IconMushaf, exact: true },
  PRIVATE_CREDITS_ENABLED ? { href: "/belajar/privat", label: "Jadwal privat", icon: IconCalendar } : { href: "/program", label: "Kelas", icon: IconCalendar },
];
const REKAMAN = { href: "/belajar/setoran", label: "Rekaman", icon: IconChat };
const HAFALAN = { href: "/belajar/hafalan", label: "Hafalan", icon: IconAward };
const ANAK = { href: "/wali", label: "Anak", icon: IconUsers };
const PESAN = { href: "/pesan", label: "Pesan", icon: IconChat };
const AKUN = { href: "/privasi", label: "Akun", icon: IconUser };

/** Navigasi bawah untuk peserta di layar kecil (satu ketukan ke empat tujuan utama). */
export function BottomNav({ recitation = false }: { recitation?: boolean }) {
  const path = usePathname();
  const ITEMS: { href: string; label: string; icon: typeof IconMushaf; exact?: boolean }[] = [...BASE, recitation ? REKAMAN : FAMILY_ENABLED ? ANAK : MEMORIZATION_ENABLED ? HAFALAN : PESAN, AKUN];
  return (
    <nav aria-label="Navigasi peserta" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {ITEMS.map((it) => {
          const on = it.exact ? path === it.href || path.startsWith("/belajar/kelas") || path.startsWith("/belajar/lesson") : path.startsWith(it.href);
          return (
            <li key={it.href}>
              <Link href={it.href} aria-current={on ? "page" : undefined}
                    className={cx("relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-medium transition-colors", on ? "font-semibold text-brand" : "text-muted")}>
                {on && <span className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-brand" aria-hidden />}
                <it.icon size={22} />{it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
