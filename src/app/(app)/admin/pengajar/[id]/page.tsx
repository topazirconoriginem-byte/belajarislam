import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { FAMILY_ENABLED } from "@/lib/features";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, buttonClass, Card, Field, inputClass, Notice, PageHeader } from "@/components/ui";
import { TeacherAvatar } from "@/components/teacher-avatar";
import { fmtDate } from "@/lib/format";
import { CRED_KIND } from "@/lib/teacher";
import { deleteCredential, reviewCredential, saveCredential, saveTeacherProfile, setProfileVerified } from "../actions";

type Cred = {
  id: string; kind: string; title: string; issuer: string | null; credential_number: string | null; issued_on: string | null; valid_until: string | null;
  description: string | null; document_path: string | null; document_mime: string | null; is_public: boolean; status: string; review_note: string | null;
  verified_at: string | null; sort_order: number;
};
const TONE: Record<string, "ok" | "warn" | "danger"> = { verified: "ok", pending: "warn", rejected: "danger" };
const STATUS: Record<string, string> = { verified: "Terverifikasi", pending: "Menunggu verifikasi", rejected: "Ditolak" };

export default async function AdminPengajarDetail({ params }: PageProps<"/admin/pengajar/[id]">) {
  const { id } = await params;
  const v = await requireRole("admin");
  const sb = await createClient();
  const [{ data: t }, { data: creds }] = await Promise.all([
    sb.from("teacher_profiles").select("user_id, display_name, headline, bio, method_sanad, education, experience_years, teaching_since, specialties, languages, intro_video_url, levels_taught, photo_path, status, profile_verified_at, can_teach_minors, profiles!teacher_profiles_user_id_fkey(email, learning_group)").eq("user_id", id).maybeSingle(),
    sb.from("teacher_certifications").select("id, kind, title, issuer, credential_number, issued_on, valid_until, description, document_path, document_mime, is_public, status, review_note, verified_at, sort_order").eq("teacher_id", id).order("sort_order").order("created_at"),
  ]);
  if (!t) notFound();
  const prof = t.profiles as unknown as { email: string; learning_group: string };
  const list = (creds ?? []) as Cred[];
  const tz = v.profile.timezone;

  return (
    <div className="space-y-5">
      <Link href="/admin/pengajar" className="text-sm text-brand underline">← Semua pengajar</Link>
      <PageHeader title={t.display_name} subtitle={<>{prof.email} · {prof.learning_group === "ikhwan" ? "laki-laki" : "perempuan"}{t.can_teach_minors && ` · lulus safeguarding${FAMILY_ENABLED ? " (boleh mengajar remaja)" : ""}`}</>}
        action={<div className="flex flex-wrap items-center gap-2">
          {t.profile_verified_at && <Link href={`/profil-pengajar/${id}`} target="_blank" className={buttonClass("secondary")}>Lihat profil publik ↗</Link>}
          <ActionForm action={setProfileVerified} className="inline">
            <input type="hidden" name="user_id" value={id} /><input type="hidden" name="verified" value={t.profile_verified_at ? "0" : "1"} />
            <SubmitButton variant={t.profile_verified_at ? "secondary" : "primary"}>{t.profile_verified_at ? "Sembunyikan dari publik" : "Verifikasi & tampilkan publik"}</SubmitButton>
          </ActionForm>
        </div>} />
      {!t.profile_verified_at && <Notice tone="warn">Profil belum tampil di situs. Lengkapi data & minimal satu kredensial terverifikasi, lalu klik &quot;Verifikasi & tampilkan publik&quot;.</Notice>}

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Profil</h2>
        <ActionForm action={saveTeacherProfile} className="grid gap-3 sm:grid-cols-[auto_1fr]">
          <input type="hidden" name="user_id" value={id} />
          <div className="flex flex-col items-center gap-2">
            <TeacherAvatar name={t.display_name} path={t.photo_path} size={112} />
            <label className="text-xs text-brand underline">Ganti foto<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" className="sr-only" /></label>
            <span className="text-[0.7rem] text-muted">JPG/PNG/WebP · maks 2 MB</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nama tampilan"><input name="display_name" required defaultValue={t.display_name} className={inputClass} /></Field>
            <Field label="Ringkasan singkat" hint="Satu kalimat di bawah nama, mis. 'Pengajar tahsin bersanad riwayat Hafs'"><input name="headline" maxLength={120} defaultValue={t.headline ?? ""} className={inputClass} /></Field>
            <div className="sm:col-span-2"><Field label="Tentang pengajar"><textarea name="bio" rows={4} defaultValue={t.bio ?? ""} className={`${inputClass} py-2`} /></Field></div>
            <Field label="Metode & sanad" hint="mis. Metode Talaqqi · sanad riwayat Hafs 'an 'Ashim"><input name="method_sanad" defaultValue={t.method_sanad ?? ""} className={inputClass} /></Field>
            <Field label="Pendidikan"><input name="education" defaultValue={t.education ?? ""} placeholder="mis. S1 Ilmu Al-Qur'an & Tafsir, PTIQ Jakarta" className={inputClass} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Pengalaman (tahun)"><input name="experience_years" type="number" min={0} max={80} defaultValue={t.experience_years ?? ""} className={inputClass} /></Field>
              <Field label="Mengajar sejak"><input name="teaching_since" type="number" min={1950} max={2100} defaultValue={t.teaching_since ?? ""} className={inputClass} /></Field>
            </div>
            <Field label="Level yang diajar" hint="pisahkan koma, mis. 0, 1, 2"><input name="levels_taught" defaultValue={(t.levels_taught as number[]).join(", ")} className={inputClass} /></Field>
            <Field label="Keahlian" hint="pisahkan koma, mis. Tahsin dasar, Tajwid, Fiqh"><input name="specialties" defaultValue={(t.specialties as string[]).join(", ")} className={inputClass} /></Field>
            <Field label="Bahasa pengantar" hint="pisahkan koma"><input name="languages" defaultValue={(t.languages as string[]).join(", ")} placeholder="Indonesia, Arab" className={inputClass} /></Field>
            <div className="sm:col-span-2"><Field label="Video perkenalan (opsional)" hint="Link https YouTube/Drive yang bisa diakses publik"><input name="intro_video_url" type="url" defaultValue={t.intro_video_url ?? ""} className={inputClass} /></Field></div>
            <div><SubmitButton>Simpan profil</SubmitButton></div>
          </div>
        </ActionForm>
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Kredensial & dokumen bukti</h2>
          <p className="text-sm text-muted">Dokumen disimpan privat (hanya admin, pengajar ybs., dan pengawas mutunya). Publik hanya melihat judul, penerbit, dan tanggal kredensial yang <b>terverifikasi</b> dan ditandai &quot;tampil publik&quot;. Mengubah isi kredensial membuatnya perlu diverifikasi ulang.</p>
        </div>
        {!list.length && <p className="text-sm text-muted">Belum ada kredensial.</p>}
        {list.map((c) => (
          <div key={c.id} className="rounded-2xl border border-line p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{c.title} <Badge tone={TONE[c.status]}>{STATUS[c.status]}</Badge> {!c.is_public && <Badge>Internal</Badge>}</p>
                <p className="text-sm text-muted">{CRED_KIND[c.kind]?.label ?? c.kind}{c.issuer && ` · ${c.issuer}`}{c.credential_number && ` · No. ${c.credential_number}`}{c.issued_on && ` · ${fmtDate(c.issued_on, tz)}`}{c.valid_until && ` · berlaku s.d. ${fmtDate(c.valid_until, tz)}`}</p>
                {c.description && <p className="mt-1 text-sm">{c.description}</p>}
                {c.status === "rejected" && c.review_note && <p className="mt-1 text-sm text-danger">Alasan ditolak: {c.review_note}</p>}
              </div>
              {c.document_path ? <a href={`/api/media/kredensial/${c.id}`} target="_blank" rel="noopener" className={buttonClass("secondary")}>Buka dokumen ({c.document_mime === "application/pdf" ? "PDF" : "gambar"}) ↗</a>
                : <Badge tone="warn">Tanpa dokumen</Badge>}
            </div>
            <div className="mt-3 flex flex-wrap gap-3">
              {c.status !== "verified" && (
                <ActionForm action={reviewCredential} className="inline">
                  <input type="hidden" name="id" value={c.id} /><input type="hidden" name="teacher_id" value={id} /><input type="hidden" name="approve" value="1" />
                  <SubmitButton>Verifikasi</SubmitButton>
                </ActionForm>
              )}
              {c.status !== "rejected" && (
                <details className="relative">
                  <summary className={buttonClass("secondary", "cursor-pointer list-none")}>{c.status === "verified" ? "Cabut verifikasi" : "Tolak"}</summary>
                  <ActionForm action={reviewCredential} className="absolute z-20 mt-1 w-72 space-y-2 rounded-2xl border border-line bg-surface p-3 shadow-xl">
                    <input type="hidden" name="id" value={c.id} /><input type="hidden" name="teacher_id" value={id} /><input type="hidden" name="approve" value="0" />
                    <input name="note" required placeholder="Alasan (wajib, tercatat di audit)" className={inputClass} />
                    <SubmitButton variant="danger" className="w-full">Simpan</SubmitButton>
                  </ActionForm>
                </details>
              )}
              <details>
                <summary className={buttonClass("ghost", "cursor-pointer list-none")}>Ubah</summary>
                <CredentialForm teacherId={id} c={c} />
              </details>
              <ActionForm action={deleteCredential} className="inline">
                <input type="hidden" name="id" value={c.id} /><input type="hidden" name="teacher_id" value={id} />
                <button className="min-h-11 px-2 text-sm text-danger underline">Hapus</button>
              </ActionForm>
            </div>
          </div>
        ))}
        <details className="rounded-2xl border border-dashed border-line p-4" open={!list.length}>
          <summary className="cursor-pointer font-semibold text-brand">+ Tambah kredensial</summary>
          <CredentialForm teacherId={id} />
        </details>
      </Card>
    </div>
  );
}

function CredentialForm({ teacherId, c }: { teacherId: string; c?: Cred }) {
  return (
    <ActionForm action={saveCredential} className="mt-3 grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="teacher_id" value={teacherId} />
      {c && <input type="hidden" name="id" value={c.id} />}
      <Field label="Jenis"><select name="kind" defaultValue={c?.kind ?? "sanad"} className={inputClass}>{Object.entries(CRED_KIND).map(([k, v]) => <option key={k} value={k}>{v.label} — {v.hint}</option>)}</select></Field>
      <Field label="Judul"><input name="title" required defaultValue={c?.title} placeholder="mis. Ijazah Al-Qur'an riwayat Hafs 'an 'Ashim" className={inputClass} /></Field>
      <Field label="Diberikan oleh"><input name="issuer" defaultValue={c?.issuer ?? ""} placeholder="Nama guru / pesantren / penyelenggara" className={inputClass} /></Field>
      <Field label="Nomor dokumen (opsional)"><input name="credential_number" defaultValue={c?.credential_number ?? ""} className={inputClass} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Tanggal terbit"><input name="issued_on" type="date" defaultValue={c?.issued_on ?? ""} className={inputClass} /></Field>
        <Field label="Berlaku s.d."><input name="valid_until" type="date" defaultValue={c?.valid_until ?? ""} className={inputClass} /></Field>
      </div>
      <Field label="Urutan tampil"><input name="sort_order" type="number" defaultValue={c?.sort_order ?? 0} className={inputClass} /></Field>
      <div className="sm:col-span-2"><Field label="Keterangan (opsional)" hint="mis. rantai sanad singkat atau cakupan ijazah"><textarea name="description" rows={2} defaultValue={c?.description ?? ""} className={`${inputClass} py-2`} /></Field></div>
      <Field label={c?.document_path ? "Ganti dokumen bukti" : "Dokumen bukti"} hint="PDF/JPG/PNG/WebP · maks 4 MB · disimpan privat"><input name="document" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="block w-full text-sm" /></Field>
      <label className="flex min-h-11 items-center gap-2 self-end text-sm"><input type="checkbox" name="is_public" defaultChecked={c?.is_public ?? true} /> Tampilkan di profil publik setelah terverifikasi</label>
      <div className="sm:col-span-2"><SubmitButton variant="secondary">{c ? "Simpan perubahan" : "Tambah kredensial"}</SubmitButton></div>
    </ActionForm>
  );
}
