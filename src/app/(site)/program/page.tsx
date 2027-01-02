import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { ProgramDetail } from "@/components/program-detail";
import { KELOMPOK, matchSchedule, ScheduleCard, SCHEDULE_SELECT, WAKTU, type ScheduleRow } from "@/components/schedule-card";
import { IfTrial, TrialCta } from "@/components/trial-cta";
import { buttonClass, Empty } from "@/components/ui";
import { getCurriculum, levelName } from "@/lib/curriculum";
import { FAMILY_ENABLED, SEGMENTS } from "@/lib/features";
import { tierOf, TIERS } from "@/lib/lesson-visuals";
import { ClassFilter } from "./class-filter";

export const metadata: Metadata = { title: "Daftar Kelas", description: "Kelas Tahsin Al-Qur'an dan Agama Islam untuk dewasa: silabus lengkap dan jadwal tiap kelas, dari Pemula, Menengah, sampai Akhir." };

/**
 * FR-PUB-02/03: program → tingkat (Pemula/Menengah/Akhir) → kelas. Tiap kelas memuat silabus lengkap, ada atau
 * tidak ada jadwal. Filter waktu, kelompok, dan "dibuka" menyisakan kelas yang jadwalnya cocok.
 */
export default async function DaftarKelas({ searchParams }: PageProps<"/program">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const pick = (k: string, allowed: readonly string[]) => (allowed.includes(one(k)) ? one(k) : "");
  const sb = await createClient();
  const [programs, { data }] = await Promise.all([
    getCurriculum(sb),
    sb.from("classes").select(SCHEDULE_SELECT).eq("format", "group").in("segment", SEGMENTS).in("status", ["open", "confirmed"]).order("starts_on"),
  ]);
  const all = programs ?? [];
  // Filter kelompok hanya berguna bila ada jadwal khusus laki-laki/perempuan
  const split = ((data ?? []) as unknown as ScheduleRow[]).some((c) => c.learning_group);
  const f = {
    program: pick("program", all.map((p) => p.slug)), tingkat: pick("tingkat", TIERS.map((t) => t.toLowerCase())),
    waktu: pick("waktu", Object.keys(WAKTU)), kelompok: split ? pick("kelompok", Object.keys(KELOMPOK)) : "", peserta: FAMILY_ENABLED ? one("peserta") : "",
  };
  const onlyOpen = one("dibuka") === "1";
  const classes = ((data ?? []) as unknown as ScheduleRow[]).filter((c) => matchSchedule(c, f.waktu, f.kelompok));
  const openBy = (id: string) => classes.filter((c) => c.level_id === id);
  const needOpen = onlyOpen || !!f.waktu || !!f.kelompok;
  const shown = all.filter((p) => !f.program || p.slug === f.program).map((p) => ({
    p, levels: p.levels.filter((l) => (!f.tingkat || tierOf(levelName(l.title)).toLowerCase() === f.tingkat) && (!needOpen || openBy(l.id).length > 0)),
  })).filter((x) => x.levels.length);
  // Kelas di luar silabus (khusus, anak, kurikulum lama): bagian sendiri bila tidak menyaring program/tingkat
  const known = new Set(all.flatMap((p) => p.levels.map((l) => l.id)));
  const others = f.program || f.tingkat ? [] : classes.filter((c) => !known.has(c.level_id));
  const suffix = f.peserta ? `?peserta=${f.peserta}` : "";
  const opts = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
  const wrap = "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8";

  return (
    <>
      <header className="bg-sky">
        <div className={`${wrap} pb-16 pt-10 sm:pt-14`}>
          <h1 className="text-4xl font-extrabold sm:text-6xl">Daftar Kelas</h1>
          <p className="mt-4 max-w-[60ch] text-lg text-ink-2">Dua program, masing-masing dari Pemula, Menengah, sampai Akhir. Silabus tiap kelas tampil lengkap, termasuk yang jadwal kelompoknya belum dibuka.</p>
        </div>
      </header>

      <div className={`${wrap} pb-14 sm:pb-20`}>
        {programs ? <>
          <div className="relative -mt-9">
            <ClassFilter current={f} onlyOpen={onlyOpen} count={shown.reduce((n, x) => n + x.levels.length, 0)} total={known.size} groups={[
              { key: "program", label: "Program", all: "Semua", options: all.map((p) => ({ value: p.slug, label: p.title })) },
              { key: "tingkat", label: "Tingkat", all: "Semua", options: TIERS.map((t) => ({ value: t.toLowerCase(), label: t })) },
              { key: "waktu", label: "Waktu belajar", all: "Semua", options: opts(WAKTU) },
              ...(split ? [{ key: "kelompok", label: "Kelompok", all: "Semua", options: opts(KELOMPOK) }] : []),
            ]} />
          </div>
          {shown.length > 0 ? <div className="mt-12 space-y-20 sm:space-y-28">
            {/* Tautan lama ?format=privat langsung ke bagian privat di halaman kelas */}
            {shown.map(({ p, levels }) => <ProgramDetail key={p.slug} p={p} levels={levels} openBy={openBy} suffix={suffix} hash={one("format") === "privat" ? "#privat" : ""} />)}
          </div> : others.length === 0 && (
            <div className="mt-10"><Empty title="Belum ada jadwal yang cocok dengan filter ini." action={<Link href={`/program${suffix}`} className={buttonClass("secondary")}>Lihat semua kelas</Link>}>Jadwal kelompok dibuka bergiliran. Coba waktu lain, atau ambil kelasnya secara privat.</Empty></div>
          )}
        </> : <div className="mt-10"><Empty title="Daftar kelas belum bisa dimuat.">Coba muat ulang halaman beberapa saat lagi.</Empty></div>}

        {others.length > 0 && (
          <section className="mt-20">
            <h2 className="text-3xl font-bold">{FAMILY_ENABLED ? "Kelas anak, remaja & khusus" : "Kelas khusus"}</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{others.map((c) => <ScheduleCard key={c.id} c={c} peserta={f.peserta} kelas={c.title} />)}</div>
          </section>
        )}
      </div>

      <IfTrial>
      <section className="border-t border-line">
        <div className={`${wrap} flex flex-wrap items-center justify-between gap-6 py-12 sm:py-16`}>
          <div>
            <h2 className="text-3xl font-bold sm:text-4xl">Belum yakin mulai dari kelas mana?</h2>
            <p className="mt-3 max-w-[48ch] text-lg text-ink-2">Ikuti trial. Kamu membaca atau belajar sedikit bersama pengajar, lalu pengajar menyarankan kelas yang pas.</p>
          </div>
          <TrialCta className="min-h-13 px-7 text-base" />
        </div>
      </section>
      </IfTrial>
    </>
  );
}
