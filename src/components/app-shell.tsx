import Link from "next/link";
import { getViewer, hasRole, type Viewer } from "@/lib/auth";
import { signOut } from "@/app/(auth)/actions";
import { ThemeToggle } from "./theme-toggle";
import { BottomNav } from "./bottom-nav";
import { createClient } from "@/lib/supabase/server";
import { IconAward, IconCalendar, IconChart, IconChat, IconLock, IconMushaf, IconShield, IconUser, IconUsers, IconWallet, Logo, LogoMark } from "./icons";

type NavItem = { href: string; label: string; icon: typeof IconMushaf };

function navFor(v: Viewer): NavItem[] {
  const items: NavItem[] = [];
  if (hasRole(v, "learner")) items.push({ href: "/belajar", label: "Belajar", icon: IconMushaf }, { href: "/belajar/hafalan", label: "Hafalan", icon: IconAward }, { href: "/belajar/privat", label: "Privat", icon: IconCalendar }, { href: "/pesan", label: "Pesan", icon: IconChat });
  if (hasRole(v, "guardian")) items.push({ href: "/wali", label: "Anak & Wali", icon: IconUsers });
  if (hasRole(v, "teacher")) items.push({ href: "/pengajar", label: "Pengajar", icon: IconAward });
  if (hasRole(v, "musyrif")) items.push({ href: "/musyrif", label: "Mutu", icon: IconChart });
  if (hasRole(v, "admin", "content_reviewer")) items.push({ href: "/admin", label: "Admin", icon: IconShield });
  if (hasRole(v, "finance")) items.push({ href: "/admin/keuangan", label: "Keuangan", icon: IconWallet });
  if (hasRole(v, "privacy_admin")) items.push({ href: "/privasi/admin", label: "Privasi", icon: IconLock });
  items.push({ href: "/privasi", label: "Akun", icon: IconUser });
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
      <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link href="/" className="flex shrink-0 items-center" aria-label="Nahwa, beranda"><span className="sm:hidden"><LogoMark size={30} /></span><span className="hidden sm:block"><Logo size={30} /></span></Link>
          <nav className={`-mx-1 min-w-0 flex-1 gap-1 overflow-x-auto text-sm [mask-image:linear-gradient(to_right,black_85%,transparent)] [scrollbar-width:none] md:[mask-image:none] ${learnerOnly ? "hidden md:flex" : "flex"}`} aria-label="Navigasi utama">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className="flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 font-medium hover:bg-brand-soft"><n.icon size={18} className="text-brand" />{n.label}</Link>
            ))}
          </nav>
          {learnerOnly && <div className="flex-1 md:hidden" />}
          <ThemeToggle />
          {v && (
            <form action={signOut}>
              <button className="min-h-10 shrink-0 whitespace-nowrap rounded-lg px-2.5 text-sm text-muted hover:bg-brand-soft">Keluar</button>
            </form>
          )}
        </div>
      </header>
      {v?.profile.status === "pending_guardian" && (
        <div className="bg-warn-soft px-4 py-2 text-center text-sm">
          Akun menunggu persetujuan wali. Kamu belum dapat bertransaksi, bergabung kelas, atau mengunggah rekaman.{" "}
          <Link href="/belajar/persetujuan-wali" className="font-semibold underline">Kirim permintaan ke wali</Link>
        </div>
      )}
      <main className={`mx-auto max-w-6xl px-4 py-6 ${learnerOnly ? "pb-24 md:pb-6" : ""}`}>{children}</main>
      {learnerOnly && <BottomNav recitation={recitation} />}
    </div>
  );
}
