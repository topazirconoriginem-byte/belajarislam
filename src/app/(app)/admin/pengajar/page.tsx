import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, PageHeader } from "@/components/ui";
import { cell, DataTable } from "@/components/data-table";
import { TableToolbar } from "@/components/table-toolbar";
import { TeacherAvatar } from "@/components/teacher-avatar";
import { parseTableParams, safeLike } from "@/lib/table-params";

const STATUS: Record<string, string> = { candidate: "Kandidat", training: "Pelatihan", active: "Aktif", on_leave: "Cuti", inactive: "Tidak aktif" };

/** Daftar pengajar: kelengkapan profil & kredensial yang menunggu verifikasi. */
export default async function AdminPengajar({ searchParams }: PageProps<"/admin/pengajar">) {
  await requireRole("admin");
  const sp = await searchParams;
  const p = parseTableParams(sp, {
    sortable: ["display_name", "updated_at"], defaultSort: "display_name", defaultDesc: false,
    filters: { status: Object.keys(STATUS), tampil: ["ya", "tidak"] },
  });
  const sb = await createClient();
  let q = sb.from("teacher_profiles")
    .select("user_id, display_name, headline, photo_path, status, profile_verified_at, bio, education, teacher_certifications(status)", { count: "exact" })
    .order(p.sort, { ascending: !p.desc }).range(p.from, p.to);
  if (p.q) q = q.ilike("display_name", `%${safeLike(p.q)}%`);
  if (p.filters.status) q = q.eq("status", p.filters.status);
  if (p.filters.tampil === "ya") q = q.not("profile_verified_at", "is", null);
  if (p.filters.tampil === "tidak") q = q.is("profile_verified_at", null);
  const { data, count, error } = await q;
  if (error) throw new Error(error.message);

  return (
    <div className="space-y-4">
      <PageHeader title="Profil & Kredensial Pengajar" subtitle="Lengkapi profil dan dokumen bukti (sanad, ijazah, sertifikat). Hanya profil terverifikasi dan kredensial terverifikasi yang tampil di situs publik." />
      <TableToolbar placeholder="Cari nama pengajar" filters={[
        { key: "status", label: "Status", options: Object.entries(STATUS).map(([value, label]) => ({ value, label })) },
        { key: "tampil", label: "Tampil publik", options: [{ value: "ya", label: "Ya" }, { value: "tidak", label: "Belum" }] },
      ]} />
      <DataTable sp={sp} params={p} total={count ?? 0} columns={[
        { key: "display_name", label: "Pengajar", sortable: true }, { key: "status", label: "Status" }, { key: "public", label: "Tampil publik" },
        { key: "profile", label: "Kelengkapan profil" }, { key: "cred", label: "Kredensial" }, { key: "act", label: "" },
      ]}>
        {data?.map((t) => {
          const creds = t.teacher_certifications as { status: string }[];
          const verified = creds.filter((c) => c.status === "verified").length;
          const pending = creds.filter((c) => c.status === "pending").length;
          const filled = [t.headline, t.bio, t.education, t.photo_path].filter(Boolean).length;
          return (
            <tr key={t.user_id}>
              <td className={cell}><div className="flex items-center gap-3"><TeacherAvatar name={t.display_name} path={t.photo_path} size={36} /><div><b>{t.display_name}</b>{t.headline && <div className="text-xs text-muted">{t.headline}</div>}</div></div></td>
              <td className={cell}>{STATUS[t.status] ?? t.status}</td>
              <td className={cell}>{t.profile_verified_at ? <Badge tone="ok">Ya</Badge> : <Badge tone="warn">Belum</Badge>}</td>
              <td className={cell}><span className="tabular-nums">{filled}/4</span> <span className="text-xs text-muted">foto · ringkasan · bio · pendidikan</span></td>
              <td className={cell}><span className="flex flex-wrap gap-1"><Badge tone="ok">{verified} terverifikasi</Badge>{pending > 0 && <Badge tone="warn">{pending} menunggu</Badge>}</span></td>
              <td className={cell}><Link href={`/admin/pengajar/${t.user_id}`} className="rounded-lg border border-line px-3 py-1 text-xs font-semibold hover:bg-brand-soft">Kelola</Link></td>
            </tr>
          );
        })}
      </DataTable>
      <p className="text-sm text-muted">Menambah pengajar baru: beri peran <b>Pengajar</b> di <Link href="/admin/pengguna?role=teacher" className="text-brand underline">Pengguna</Link>, lalu lengkapi profilnya di sini.</p>
    </div>
  );
}
