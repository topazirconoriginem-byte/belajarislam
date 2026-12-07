"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";
import { cx } from "./ui";

export type NavItem = { href: string; label: string; icon: IconName };

/** Navigasi utama area login dengan penanda halaman aktif ("Saya di mana?"). */
export function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname();
  // Tautan terpanjang yang cocok yang aktif (mis. /admin/keuangan mengalahkan /admin).
  const active = items.filter((n) => path === n.href || path.startsWith(n.href + "/")).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <>
      {items.map((n) => {
        const on = n.href === active;
        return (
          <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
                className={cx("flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 font-medium transition-colors",
                  on ? "bg-brand-soft text-brand" : "text-ink-2 hover:bg-brand-soft/60 hover:text-ink")}>
            <Icon name={n.icon} size={18} className={on ? "text-brand" : "text-muted"} />{n.label}
          </Link>
        );
      })}
    </>
  );
}
