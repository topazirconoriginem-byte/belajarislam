import Link from "next/link";
import { getViewer, hasRole, type Viewer } from "@/lib/auth";
import { signOut } from "@/app/(auth)/actions";

type NavItem = { href: string; label: string };

function navFor(v: Viewer): NavItem[] {
  const items: NavItem[] = [];
  if (hasRole(v, "learner")) items.push({ href: "/belajar", label: "Belajar" }, { href: "/belajar/privat", label: "Privat" }, { href: "/pesan", label: "Pesan" });
  if (hasRole(v, "guardian")) items.push({ href: "/wali", label: "Portal Wali" });
  if (hasRole(v, "teacher")) items.push({ href: "/pengajar", label: "Pengajar" });
  if (hasRole(v, "musyrif")) items.push({ href: "/musyrif", label: "Mutu" });
  if (hasRole(v, "admin", "content_reviewer")) items.push({ href: "/admin", label: "Admin" });
  if (hasRole(v, "finance")) items.push({ href: "/admin/keuangan", label: "Keuangan" });
  if (hasRole(v, "privacy_admin")) items.push({ href: "/privasi/admin", label: "Privasi" });
  items.push({ href: "/privasi", label: "Akun & Privasi" });
  return items;
}

export async function AppShell({ children }: { children: React.ReactNode }) {
  const v = await getViewer();
  const nav = v ? navFor(v) : [];
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link href="/" className="font-bold text-brand">Nahwa<span className="text-accent">.</span></Link>
          <nav className="-mx-1 flex flex-1 gap-1 overflow-x-auto text-sm" aria-label="Navigasi utama">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-lg px-2.5 py-1.5 hover:bg-brand-soft">{n.label}</Link>
            ))}
          </nav>
          {v && (
            <form action={signOut}>
              <button className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm text-muted hover:bg-brand-soft">Keluar</button>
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
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
