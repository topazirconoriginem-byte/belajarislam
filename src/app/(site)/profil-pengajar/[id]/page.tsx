import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Badge, buttonClass } from "@/components/ui";
import { TeacherAvatar } from "@/components/teacher-avatar";
import { fmtDate } from "@/lib/format";
import { CRED_KIND } from "@/lib/teacher";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Profil publik pengajar: hanya profil terverifikasi & kredensial terverifikasi (RLS). Dokumen bukti tidak pernah dipublikasikan. */
export default async function ProfilPengajar({ params }: PageProps<"/profil-pengajar/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const sb = await createClient();
  const [{ data: t }, { data: creds }] = await Promise.all([
    sb.from("teacher_profiles").select("user_id, display_name, headline, bio, method_sanad, education, experience_years, teaching_since, specialties, languages, intro_video_url, levels_taught, photo_path").eq("user_id", id).maybeSingle(),
    sb.from("teacher_certifications").select("id, kind, title, issuer, issued_on, description, verified_at").eq("teacher_id", id).eq("status", "verified").eq("is_public", true).order("sort_order"),
  ]);
  if (!t) notFound();
  const levels = t.levels_taught as number[];
  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:px-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="min-w-0 space-y-8">
      <header className="flex flex-wrap items-center gap-5">
        <TeacherAvatar name={t.display_name} path={t.photo_path} size={112} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl font-bold">{t.display_name}</h1>
          {t.headline && <p className="mt-1 text-lg text-muted">{t.headline}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(creds?.length ?? 0) > 0 && <Badge tone="ok">✓ {creds!.length} kredensial terverifikasi</Badge>}
            {t.experience_years != null && <Badge>{t.experience_years} tahun mengajar</Badge>}
            {!!levels.length && <Badge>Mengajar Level {levels.join(", ")}</Badge>}
          </div>
        </div>
      </header>

      {t.bio && <section><h2 className="mb-2 text-lg font-semibold">Tentang</h2><p className="whitespace-pre-line leading-relaxed">{t.bio}</p></section>}

      <section className="grid gap-4 sm:grid-cols-2">
        {t.method_sanad && <Info label="Metode & sanad">{t.method_sanad}</Info>}
        {t.education && <Info label="Pendidikan">{t.education}</Info>}
        {t.teaching_since && <Info label="Mengajar sejak">{t.teaching_since}</Info>}
        {!!(t.languages as string[]).length && <Info label="Bahasa pengantar">{(t.languages as string[]).join(", ")}</Info>}
        {!!(t.specialties as string[]).length && <div className="sm:col-span-2"><Info label="Keahlian"><span className="flex flex-wrap gap-1.5">{(t.specialties as string[]).map((s) => <Badge key={s}>{s}</Badge>)}</span></Info></div>}
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Kredensial terverifikasi</h2>
        <p className="mb-3 text-sm text-muted">Dokumen asli telah diperiksa tim ilmuone. Dokumen tidak dipublikasikan untuk melindungi data pribadi.</p>
        {!creds?.length ? <p className="text-sm text-muted">Belum ada kredensial yang ditampilkan.</p> : (
          <ul className="space-y-3">
            {creds.map((c) => (
              <li key={c.id} className="rounded-2xl border border-line bg-surface p-4">
                <p className="font-semibold">{c.title}</p>
                <p className="text-sm text-muted">{CRED_KIND[c.kind]?.label ?? c.kind}{c.issuer && ` · ${c.issuer}`}{c.issued_on && ` · ${fmtDate(c.issued_on)}`}</p>
                {c.description && <p className="mt-1 text-sm">{c.description}</p>}
                {c.verified_at && <p className="mt-1 text-xs text-ok">✓ Diverifikasi {fmtDate(c.verified_at)}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      </div>
      <aside className="space-y-3 rounded-3xl bg-deep p-5 text-deep-ink lg:sticky lg:top-20">
        <p className="text-xs font-bold uppercase tracking-wider opacity-75">Belajar bersama {t.display_name.split(" ")[0]}</p>
        <p className="text-lg font-bold leading-snug">Mulai dari kelas kelompok atau sesi privat 1-on-1.</p>
        <Link href="/belajar/privat" className={buttonClass("cta", "w-full")}>Booking sesi privat →</Link>
        <Link href="/program" className="grid min-h-11 place-items-center text-sm font-semibold underline-offset-4 hover:underline">Lihat jadwal kelas</Link>
        {t.intro_video_url && <a href={t.intro_video_url} target="_blank" rel="noopener noreferrer" className="grid min-h-11 place-items-center text-sm font-semibold underline-offset-4 hover:underline">Tonton video perkenalan ↗</a>}
      </aside>
    </div>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="rounded-2xl border border-line bg-surface p-4"><p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p><div className="mt-1">{children}</div></div>;
}
