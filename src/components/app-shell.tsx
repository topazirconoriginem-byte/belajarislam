import Link from "next/link";
import { getViewer, hasRole, type Viewer } from "@/lib/auth";
import { signOut } from "@/app/(auth)/actions";
import { ThemeToggle } from "./theme-toggle";
import { BottomNav } from "./bottom-nav";
import { FAMILY_ENABLED, MEMORIZATION_ENABLED, PRIVATE_CREDITS_ENABLED } from "@/lib/features";
import { createClient } from "@/lib/supabase/server";
import { Logo, LogoMark } from "./icons";
import { NavLinks, type NavItem } from "./nav-links";

function navFor(v: Viewer): NavItem[] {
  const items: NavItem[] = [];
  if (hasRole(v, "learner")) items.push({ href: "/belajar", label: "Belajar", icon: "mushaf" }, ...(MEMORIZATION_ENABLED ? [{ href: "/belajar/hafalan", label: "Hafalan", icon: "award" } as const] : []), PRIVATE_CREDITS_ENABLED ? { href: "/belajar/privat", label: "Privat", icon: "calendar" } : { href: "/program", label: "Kelas", icon: "calendar" }, { href: "/pesan", label: "Pesan", icon: "chat" });
  if (FAMILY_ENABLED && hasRole(v, "guardian")) items.push({ href: "/wali", label: "Anak & Wali", icon: "users" });
  if (hasRole(v, "teacher")) items.push({ href: "/pengajar", label: "Pengajar", icon: "award" });
  if (hasRole(v, "musyrif")) items.push({ href: "/musyrif", label: "Mutu", icon: "chart" });
  if (hasRole(v, "admin", "content_reviewer")) items.push({ href: "/admin", label: "Admin", icon: "shield" });
  if (hasRole(v, "finance")) items.push({ href: "/admin/keuangan", label: "Keuangan", icon: "wallet" });
  if (hasRole(v, "privacy_admin")) items.push({ href: "/privasi/admin", label: "Privasi", icon: "lock" });
  items.push({ href: "/privasi", label: "Akun", icon: "user" });
  return items;
}

export async function AppShell({ children }: { children: React.ReactNode }) {
  const v = await getViewer();
  const nav = v ? navFor(v) : [];
  // Peserta murni (tanpa peran staf/pengajar/wali) memakai navigasi bawah di layar kecil
  const learnerOnly = !!v && hasRole(v, "learner") && !hasRole(v, "guardian", "teacher", "musyrif", "admin", "content_reviewer", "finance", "privacy_admin");
  const recitation = learnerOnly && v ? !!(await (await createClient()).rpc("recitation_available_for", { p_user: v.userId })).data : false;
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <Link href="/" className="mr-2 flex shrink-0 items-center" aria-label="ilmuone, beranda"><span className="sm:hidden"><LogoMark size={32} /></span><span className="hidden sm:block"><Logo size={30} /></span></Link>
          <nav className={`-mx-1 min-w-0 flex-1 gap-1 overflow-x-auto text-sm [mask-image:linear-gradient(to_right,black_85%,transparent)] [scrollbar-width:none] md:[mask-image:none] ${learnerOnly ? "hidden md:flex" : "flex"}`} aria-label="Navigasi utama">
            <NavLinks items={nav} />
          </nav>
          {learnerOnly && <div className="flex-1 md:hidden" />}
          <ThemeToggle />
          {v && (
            <form action={signOut}>
              <button className="min-h-10 shrink-0 whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-muted hover:bg-brand-soft hover:text-ink">Keluar</button>
            </form>
          )}
        </div>
      </header>
      {FAMILY_ENABLED && v?.profile.status === "pending_guardian" && (
        <div className="bg-warn-soft px-4 py-2 text-center text-sm">
          Akun menunggu persetujuan wali. Kamu belum dapat bertransaksi, bergabung kelas, atau mengunggah rekaman.{" "}
          <Link href="/belajar/persetujuan-wali" className="font-semibold underline">Kirim permintaan ke wali</Link>
        </div>
      )}
      <main className={`mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 ${learnerOnly ? "pb-24 md:pb-8" : ""}`}>{children}</main>
      {learnerOnly && <BottomNav recitation={recitation} />}
    </div>
  );
}
