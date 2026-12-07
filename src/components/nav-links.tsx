"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconAward, IconCalendar, IconChart, IconChat, IconLock, IconMushaf, IconShield, IconUser, IconUsers, IconWallet } from "./icons";
import { cx } from "./ui";

const ICONS = { award: IconAward, calendar: IconCalendar, chart: IconChart, chat: IconChat, lock: IconLock, mushaf: IconMushaf, shield: IconShield, user: IconUser, users: IconUsers, wallet: IconWallet };
export type NavIcon = keyof typeof ICONS;
export type NavItem = { href: string; label: string; icon: NavIcon };

/** Navigasi utama area login dengan penanda halaman aktif ("Saya di mana?"). */
export function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname();
  // Tautan terpanjang yang cocok yang aktif (mis. /admin/keuangan mengalahkan /admin).
  const active = items.filter((n) => path === n.href || path.startsWith(n.href + "/")).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <>
      {items.map((n) => {
        const Icon = ICONS[n.icon];
        const on = n.href === active;
        return (
          <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
                className={cx("flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 font-medium transition-colors",
                  on ? "bg-brand-soft text-brand" : "text-ink-2 hover:bg-brand-soft/60 hover:text-ink")}>
            <Icon size={18} className={on ? "text-brand" : "text-muted"} />{n.label}
          </Link>
        );
      })}
    </>
  );
}
