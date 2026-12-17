import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, inputClass, buttonClass } from "@/components/ui";
import { CourseCard } from "@/components/learning";
import { categoryFor } from "@/components/category";
import { AUDIENCE_LABEL, groupLabel, idr, levelLabel, segmentLabel, WEEKDAYS } from "@/lib/format";
import { criteriaText, type Outcome } from "@/components/outcomes";
import { FAMILY_ENABLED, PRIVATE_GROUP_ENABLED, segmentOn, SEGMENTS } from "@/lib/features";
import { settingNumber } from "@/lib/settings";
import { getPublicSyllabus, syllabusFor } from "@/lib/syllabus";

export const metadata: Metadata = { title: "Program & Kelas" };

type Slot = { weekday: number; time: string; minutes?: number };
type Lvl = { id: string; number: number; title: string; focus: string | null; track: string; segment: string | null; program_id: string; session_count: number; outcomes: Outcome[] };
const daypart = (t: string) => {
  const h = Number(t.slice(0, 2));
  return h < 11 ? "pagi" : h < 17 ? "siang" : "malam";
};

/**
 * FR-PUB-02/03: katalog per program → segmen usia → kelas standar; kelas khusus berjenjang terpisah;
 * paket privat per jenis (1-1, keluarga, instansi). Tanpa link Zoom atau data peserta (FR-PUB-04).
 */
export default async function ProgramPage({ searchParams }: PageProps<"/program">) {
  const sp = await searchParams;
  const f = (k: string) => (typeof sp[k] === "string" && (k !== "segmen" || FAMILY_ENABLED) ? (sp[k] as string) : "");
  const sb = await createClient();
  const syllabus = await getPublicSyllabus(sb);
  const [{ data: programs }, { data: levels }, { data: classes }, { data: privat }] = await Promise.all([
    sb.from("programs").select("id, slug, title, summary").eq("status", "published").order("sort_order"),
    sb.from("levels").select("id, number, title, focus, track, segment, program_id, session_count, outcomes").eq("status", "published").order("number"),
    sb.from("classes").select("id, title, level_id, segment, learning_group, capacity, schedule, starts_on, session_count, status, teacher_profiles(display_name), products:price_product_id(price_idr)")
      .eq("format", "group").in("segment", SEGMENTS).in("status", ["open", "confirmed"]).order("starts_on"),
    sb.from("products").select("id, name, description, credits, price_idr, max_participants, session_minutes, audience, segment, program_id, level_id").eq("kind", "private_credits").eq("active", true).order("price_idr"),
  ]);
  const lvlBy = new Map(((levels ?? []) as Lvl[]).map((l) => [l.id, l]));
  const progBy = new Map((programs ?? []).map((p) => [p.id, p]));
  const seats = new Map<string, number>();
  await Promise.all((classes ?? []).map(async (c) => {
    const { data } = await sb.rpc("class_seats_left", { p_class: c.id });
    seats.set(c.id, (data as number) ?? 0);
  }));

  const prog = (programs ?? []).find((p) => p.slug === f("program"));
  const filtered = (classes ?? []).filter((c) => {
    const slots = (c.schedule ?? []) as Slot[];
    const lvl = lvlBy.get(c.level_id);
    if (prog && lvl?.program_id !== prog.id) return false;
    if (f("kelompok") && c.learning_group && c.learning_group !== f("kelompok")) return false;
    if (f("segmen") && c.segment !== f("segmen")) return false;
    if (f("waktu") === "akhir_pekan" && !slots.some((s) => s.weekday === 0 || s.weekday === 6)) return false;
    if (["pagi", "siang", "malam"].includes(f("waktu")) && !slots.some((s) => daypart(s.time) === f("waktu"))) return false;
    return true;
  });
  const standard = filtered.filter((c) => lvlBy.get(c.level_id)?.track === "standard");
  const special = filtered.filter((c) => lvlBy.get(c.level_id)?.track !== "standard");
  const order = (p: { level_id: string | null }) => { const l = p.level_id ? lvlBy.get(p.level_id) : undefined; return l ? (progBy.get(l.program_id)?.slug === "tahsin" ? 0 : 100) + l.number : 999; };
  const pkgs = (privat ?? []).filter((p) => segmentOn(p.segment) && (PRIVATE_GROUP_ENABLED || p.max_participants === 1) && (!prog || !p.program_id || p.program_id === prog.id) && (!f("segmen") || !p.segment || p.segment === f("segmen"))).sort((a, b) => order(a) - order(b));
  const privateBy = new Map(pkgs.filter((p) => p.level_id).map((p) => [p.level_id, p]));
  const groupPrice = await settingNumber(sb, "pricing.group_per_session", 50000);
  const showGroup = f("format") !== "privat";
  const showPrivate = f("format") !== "kelompok";
  const peserta = f("peserta");
  const qs = (extra: Record<string, string>) => {
    const q = new URLSearchParams(Object.fromEntries(Object.entries({ ...Object.fromEntries(["program", "segmen", "peserta"].map((k) => [k, f(k)])), ...extra }).filter(([, v]) => v)));
    return `/program?${q}`;
  };
  // Ringkasan jumlah kelas per program × segmen (untuk kartu program)
  const countBy = (programId: string, seg: string) =>
    (classes ?? []).filter((c) => lvlBy.get(c.level_id)?.program_id === programId && c.segment === seg).length;

  // Tingkat dewasa = kurikulum standar yang punya capaian (docs/SILABUS_Dewasa.md)
  const tiers = (programId: string) => ((levels ?? []) as Lvl[]).filter((l) => l.program_id === programId && l.segment === "adult" && l.track === "standard" && l.outcomes.length > 0);

  const classCard = (c: NonNullable<typeof classes>[number]) => {
    const lvl = lvlBy.get(c.level_id);
    const left = seats.get(c.id) ?? 0;
    const prog = lvl ? progBy.get(lvl.program_id) : undefined;
    const sched = ((c.schedule ?? []) as Slot[]).map((x) => `${WEEKDAYS[x.weekday]} ${x.time} WIB · ${x.minutes ?? 90} mnt`).join(", ");
    return (
      <CourseCard key={c.id} href={`/kelas/${c.id}${peserta ? `?peserta=${peserta}` : ""}`}
        category={categoryFor(prog?.slug, lvl?.title, c.title) ?? "pai"}
        eyebrow={prog?.title} title={c.title}
        subtitle={<>{levelLabel(lvl)} · {(c.teacher_profiles as unknown as { display_name: string } | null)?.display_name}</>}
        badges={<><Badge tone="gold">{segmentLabel(c.segment)}</Badge><Badge>{groupLabel(c.learning_group)}</Badge></>}
        meta={[
          ...(sched ? [{ icon: "calendar" as const, text: sched }] : []),
          ...(c.session_count ? [{ icon: "materi" as const, text: <>{c.session_count} pertemuan{c.starts_on ? ` · mulai ${c.starts_on}` : ""}</> }] : []),
        ]}
        footer={<>
          <div className="font-display text-lg font-extrabold">{idr((c.products as unknown as { price_idr: number } | null)?.price_idr ?? 0)}</div>
          <div className={left <= 2 ? "text-xs font-semibold text-danger" : "text-xs text-muted"}>{left > 0 ? `Sisa ${left} kursi` : "Penuh — daftar tunggu"}</div>
        </>}
        cta="Lihat detail" />
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold">Program & Kelas</h1>
      <p className="mt-2 max-w-2xl text-muted">Dua program yang saling melengkapi: Tahsin untuk bacaan Al-Qur&apos;an, Agama Islam untuk akidah, fiqh, akhlak, dan doa harian. {FAMILY_ENABLED ? "Pilih program dan usia, lalu daftar. Anak usia 3–6 tahun didaftarkan oleh orang tua." : "Untuk dewasa 18 tahun ke atas: enam kelas berurutan di tiap program, dari Pemula sampai Akhir."}</p>

      <section className="mt-6 grid gap-4 md:grid-cols-2">
        {programs?.map((p) => (
          <Card key={p.id} className={prog?.id === p.id ? "border-brand" : ""}>
            <h2 className="text-lg font-bold">{p.title}</h2>
            {p.summary && <p className="mt-1 text-sm text-muted">{p.summary}</p>}
            {syllabusFor(p.slug, syllabus) && (
              <details className="group mt-3 rounded-xl bg-bg px-3 py-2 text-sm">
                <summary className="cursor-pointer list-none font-semibold text-brand [&::-webkit-details-marker]:hidden">
                  Materi yang dipelajari ({syllabusFor(p.slug, syllabus)!.components.length} bagian) <span className="inline-block transition-transform group-open:rotate-90" aria-hidden>›</span>
                </summary>
                <ul className="mt-2 space-y-1.5">
                  {syllabusFor(p.slug, syllabus)!.components.map((c) => (
                    <li key={c.title}><span className="font-semibold">{c.title}</span> <span className="text-muted">— {c.topics.join(", ")}</span></li>
                  ))}
                </ul>
                {FAMILY_ENABLED && <p className="mt-2 text-xs text-muted">Kedalaman materi menyesuaikan usia kelas.</p>}
              </details>
            )}
            {tiers(p.id).length > 0 && (
              <div className="mt-3">
                <h3 className="text-sm font-semibold">{FAMILY_ENABLED ? "Tingkat untuk dewasa" : "Enam kelas berurutan"}</h3>
                <ol className="mt-1 divide-y divide-line">
                  {tiers(p.id).map((l) => (
                    <li key={l.id} className="py-2 text-sm">
                      <details className="group">
                        <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                          <span className="font-semibold">{l.title}</span> <span className="text-muted">· {l.session_count} pertemuan</span> <span className="inline-block text-brand transition-transform group-open:rotate-90" aria-hidden>›</span>
                          {l.focus && <span className="block text-muted">{l.focus}</span>}
                        </summary>
                        <ul className="mt-2 space-y-2 rounded-xl bg-bg px-3 py-2">
                          {l.outcomes.map((o) => <li key={o.key}><span className="font-semibold">{o.title}.</span> {o.outcome} <span className="text-muted">Syarat lulus: {criteriaText(o).toLowerCase()}.</span></li>)}
                          <li className="text-muted">Kelompok {idr(groupPrice * l.session_count)}{privateBy.has(l.id) && <> · Privat 1-1 {idr(privateBy.get(l.id)!.price_idr)} <Link href={`/belajar/beli/${privateBy.get(l.id)!.id}${peserta ? `?peserta=${peserta}` : ""}`} className="inline-block py-1 font-semibold text-brand hover:underline">Ambil privat →</Link></>}</li>
                        </ul>
                      </details>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {SEGMENTS.filter((s) => countBy(p.id, s) > 0).map((s) => (
                <Link key={s} href={qs({ program: p.slug, segmen: s })} className={buttonClass(prog?.id === p.id && f("segmen") === s ? "primary" : "secondary")}>
                  {FAMILY_ENABLED ? `${segmentLabel(s)} · ${countBy(p.id, s)} kelas` : `Lihat ${countBy(p.id, s)} kelas`}
                </Link>
              ))}
              {!SEGMENTS.some((s) => countBy(p.id, s) > 0) && <span className="text-sm text-muted">Jadwal kelas berikutnya segera dibuka.</span>}
            </div>
          </Card>
        ))}
      </section>

      <form className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" role="search">
        {peserta && <input type="hidden" name="peserta" value={peserta} />}
        <select name="program" defaultValue={f("program")} className={inputClass} aria-label="Program"><option value="">Semua program</option>{programs?.map((p) => <option key={p.id} value={p.slug}>{p.title}</option>)}</select>
        {FAMILY_ENABLED && <select name="segmen" defaultValue={f("segmen")} className={inputClass} aria-label="Usia"><option value="">Semua usia</option>{SEGMENTS.map((s) => <option key={s} value={s}>{segmentLabel(s)}</option>)}</select>}
        <select name="format" defaultValue={f("format")} className={inputClass} aria-label="Format"><option value="">Kelompok & privat</option><option value="kelompok">Kelompok</option><option value="privat">Privat</option></select>
        <select name="waktu" defaultValue={f("waktu")} className={inputClass} aria-label="Jadwal"><option value="">Semua jadwal</option><option value="pagi">Pagi</option><option value="siang">Siang</option><option value="malam">Malam</option><option value="akhir_pekan">Akhir pekan</option></select>
        <select name="kelompok" defaultValue={f("kelompok")} className={inputClass} aria-label="Kelompok belajar"><option value="">Laki-laki & perempuan</option><option value="ikhwan">Laki-laki</option><option value="akhwat">Perempuan</option></select>
        <button className={buttonClass("primary", "col-span-2 sm:col-span-1")}>Terapkan</button>
      </form>

      {showGroup && (
        <section className="mt-10">
          <h2 className="text-xl font-bold">{FAMILY_ENABLED ? "Kelas standar" : "Kelas kelompok"}</h2>
          <p className="text-sm text-muted">{FAMILY_ENABLED ? "Kurikulum baku per program & usia. Tidak perlu tes penempatan." : "4–10 peserta, 60 menit lewat Zoom. Belum yakin mulai dari mana? Ikuti tes penempatan setelah mendaftar."}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{standard.map(classCard)}</div>
          {!standard.length && <Empty>Belum ada kelas yang cocok. Coba ubah filter, pilih privat, atau konsultasi via WhatsApp.</Empty>}
        </section>
      )}

      {showGroup && special.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-bold">Kelas khusus berjenjang</h2>
          <p className="text-sm text-muted">Untuk yang ingin mendalami per level (mis. tajwid lanjutan). Konsultasikan level yang cocok dengan admin atau ikuti tes penempatan.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{special.map(classCard)}</div>
        </section>
      )}

      {showPrivate && (
        <section className="mt-10">
          <h2 className="text-xl font-bold">Kelas privat</h2>
          <p className="text-sm text-muted">Materi sama dengan kelas kelompok, berdua dengan pengajar. Setelah pembayaran dikonfirmasi, admin menyepakati jadwalnya denganmu.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {pkgs.map((p) => (
              <Card key={p.id} className="flex flex-col">
                <div className="flex flex-wrap gap-1.5"><Badge>{AUDIENCE_LABEL[p.audience] ?? p.audience}</Badge>{p.segment && <Badge tone="warn">{segmentLabel(p.segment)}</Badge>}</div>
                <h3 className="mt-2 font-semibold">{p.level_id && lvlBy.has(p.level_id) ? levelLabel(lvlBy.get(p.level_id)) : p.name}</h3>
                <p className="text-sm text-muted">{p.credits} pertemuan{p.session_minutes ? ` × ${p.session_minutes} mnt` : ""} · {p.max_participants > 1 ? `hingga ${p.max_participants} peserta` : "1 peserta"}</p>
                {p.description && !p.level_id && <p className="mt-1 text-xs text-muted">{p.description}</p>}
                <div className="mt-auto pt-3">
                  <div className="text-xl font-bold">{idr(p.price_idr)}</div>
                  {p.audience === "corporate"
                    ? <p className="mt-3 text-xs text-muted">Kelas instansi disiapkan admin (jadwal, kuota, tagihan). Hubungi admin ilmuone; karyawan bergabung dengan kode kelas.</p>
                    : <Link href={`/belajar/beli/${p.id}${peserta ? `?peserta=${peserta}` : ""}`} className={buttonClass("primary", "mt-3 w-full")}>Ambil privat</Link>}
                </div>
              </Card>
            ))}
          </div>
          {!pkgs.length && <Empty>Paket privat segera tersedia.</Empty>}
        </section>
      )}
    </div>
  );
}
