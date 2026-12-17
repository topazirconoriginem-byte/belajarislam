import Link from "next/link";
import { requireRole } from "@/lib/auth";

const NAV = [
  ["/admin", "Laporan"], ["/admin/kelas", "Kelas"], ["/admin/trial", "Trial"], ["/admin/katalog", "Katalog & Harga"], ["/admin/pengguna", "Pengguna"], ["/admin/pengajar", "Profil Pengajar"],
  ["/admin/konten", "Konten"], ["/admin/keuangan", "Keuangan"], ["/admin/pengaturan", "Kebijakan"],
] as const;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("admin", "finance", "content_reviewer");
  return (
    <div className="space-y-5">
      <nav className="-mx-1 flex gap-1 overflow-x-auto text-sm" aria-label="Admin">
        {NAV.map(([href, label]) => <Link key={href} href={href} className="whitespace-nowrap rounded-lg border border-line bg-surface px-3 py-1.5 hover:bg-brand-soft">{label}</Link>)}
      </nav>
      {children}
    </div>
  );
}
