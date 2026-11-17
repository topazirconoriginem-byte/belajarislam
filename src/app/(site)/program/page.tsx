import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, inputClass, buttonClass } from "@/components/ui";
import { idr, WEEKDAYS } from "@/lib/format";

export const metadata: Metadata = { title: "Program & Kelas" };

type Slot = { weekday: number; time: string; minutes?: number };
const daypart = (t: string) => {
  const h = Number(t.slice(0, 2));
  return h < 11 ? "pagi" : h < 17 ? "siang" : "malam";
};

/** FR-PUB-02/03: katalog per level dengan filter; tanpa link Zoom atau data peserta (FR-PUB-04). */
export default async function ProgramPage({ searchParams }: PageProps<"/program">) {
  const sp = await searchParams;
  const f = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const sb = await createClient();
  const [{ data: levels }, { data: classes }, { data: privat }] = await Promise.all([
    sb.from("levels").select("id, number, title, focus, typical_learner, duration_weeks, programs(title)").eq("status", "published").order("number"),
    sb.from("classes").select("id, title, level_id, segment, learning_group, capacity, schedule, starts_on, status, teacher_profiles(display_name), products:price_product_id(price_idr)")
      .eq("format", "group").in("status", ["open", "confirmed"]),
    sb.from("products").select("id, name, credits, price_idr").eq("kind", "private_credits").eq("active", true).order("credits"),
  ]);
  const seats = new Map<string, number>();
  await Promise.all((classes ?? []).map(async (c) => {
    const { data } = await sb.rpc("class_seats_left", { p_class: c.id });
    seats.set(c.id, (data as number) ?? 0);
  }));

  const filtered = (classes ?? []).filter((c) => {
    const slots = (c.schedule ?? []) as Slot[];
    if (f("level") && c.level_id !== f("level")) return false;
    if (f("kelompok") && c.learning_group !== f("kelompok")) return false;
    if (f("segmen") && c.segment !== f("segmen")) return false;
    if (f("waktu") === "akhir_pekan" && !slots.some((s) => s.weekday === 0 || s.weekday === 6)) return false;
    if (["pagi", "siang", "malam"].includes(f("waktu")) && !slots.some((s) => daypart(s.time) === f("waktu"))) return false;
    return true;
  });
  const showGroup = f("format") !== "privat";
  const showPrivate = f("format") !== "kelompok";

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold">Program & Kelas</h1>
      <form className="mt-6 grid gap-2 sm:grid-cols-6" role="search">
        <select name="format" defaultValue={f("format")} className={inputClass} aria-label="Format"><option value="">Semua format</option><option value="kelompok">Kelompok</option><option value="privat">Privat</option></select>
        <select name="level" defaultValue={f("level")} className={inputClass} aria-label="Level"><option value="">Semua level</option>{levels?.map((l) => <option key={l.id} value={l.id}>Level {l.number} — {l.title}</option>)}</select>
        <select name="waktu" defaultValue={f("waktu")} className={inputClass} aria-label="Jadwal"><option value="">Semua jadwal</option><option value="pagi">Pagi</option><option value="siang">Siang</option><option value="malam">Malam</option><option value="akhir_pekan">Akhir pekan</option></select>
        <select name="kelompok" defaultValue={f("kelompok")} className={inputClass} aria-label="Kelompok belajar"><option value="">Laki-laki & perempuan</option><option value="ikhwan">Laki-laki (ikhwan)</option><option value="akhwat">Perempuan (akhwat)</option></select>
        <select name="segmen" defaultValue={f("segmen")} className={inputClass} aria-label="Segmen"><option value="">Remaja & dewasa</option><option value="minor">Remaja (13–17)</option><option value="adult">Dewasa (18+)</option></select>
        <button className={buttonClass("primary")}>Terapkan</button>
      </form>

      <section className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {levels?.map((l) => (
          <Card key={l.id}><Badge>Level {l.number}</Badge><h2 className="mt-2 font-semibold">{l.title}</h2><p className="mt-1 text-xs text-muted">{l.focus}</p><p className="mt-2 text-xs">{l.duration_weeks} minggu</p></Card>
        ))}
      </section>

      {showGroup && (
        <section className="mt-10">
          <h2 className="text-xl font-bold">Kelas kelompok</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((c) => {
              const lvl = levels?.find((l) => l.id === c.level_id);
              const left = seats.get(c.id) ?? 0;
              return (
                <Card key={c.id} className="flex flex-col">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge>Level {lvl?.number}</Badge>
                    <Badge tone="warn">{c.segment === "minor" ? "Remaja" : "Dewasa"}</Badge>
                    <Badge>{c.learning_group === "ikhwan" ? "Laki-laki" : "Perempuan"}</Badge>
                  </div>
                  <h3 className="mt-2 font-semibold">{c.title}</h3>
                  <p className="text-sm text-muted">{(c.teacher_profiles as unknown as { display_name: string } | null)?.display_name}</p>
                  <ul className="mt-2 text-sm">{((c.schedule ?? []) as Slot[]).map((s, i) => <li key={i}>{WEEKDAYS[s.weekday]} {s.time} WIB · {s.minutes ?? 90} mnt</li>)}</ul>
                  <div className="mt-auto flex items-end justify-between pt-4">
                    <div>
                      <div className="font-bold">{idr((c.products as unknown as { price_idr: number } | null)?.price_idr ?? 0)}</div>
                      <div className={left <= 2 ? "text-xs font-semibold text-danger" : "text-xs text-muted"}>{left > 0 ? `Sisa ${left} kursi` : "Penuh — daftar tunggu"}</div>
                    </div>
                    <Link href={`/kelas/${c.id}`} className={buttonClass("primary")}>Detail</Link>
                  </div>
                </Card>
              );
            })}
          </div>
          {!filtered.length && <Empty>Belum ada kelas yang cocok dengan filter. Coba privat, atau konsultasi via WhatsApp.</Empty>}
        </section>
      )}

      {showPrivate && (
        <section className="mt-10">
          <h2 className="text-xl font-bold">Privat 1-on-1</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {privat?.map((p) => (
              <Card key={p.id}><h3 className="font-semibold">{p.name}</h3><p className="text-sm text-muted">{p.credits} sesi · jadwal fleksibel</p><div className="mt-3 text-xl font-bold">{idr(p.price_idr)}</div>
                <Link href={`/belajar/beli/${p.id}`} className={buttonClass("primary", "mt-3 w-full")}>Beli paket</Link></Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
