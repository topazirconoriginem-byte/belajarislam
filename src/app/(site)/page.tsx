import Link from "next/link";
import { Suspense } from "react";
import { TeacherAvatar } from "@/components/teacher-avatar";
import { createClient } from "@/lib/supabase/server";
import { LessonExplorer } from "@/components/lesson-explorer";
import { TrialCta, TrialLength } from "@/components/trial-cta";
import { Term } from "@/components/term";
import { idr } from "@/lib/format";
import { buttonClass, Skeleton } from "@/components/ui";
import { Icon, IconCalendar, IconChat, IconShield, Khatam, type IconName } from "@/components/icons";
import { MosqueSkyline } from "@/components/illustrations";
import { ArchLine } from "@/components/motifs";
import { ProgramCard } from "@/components/program-detail";
import { CallTiles, ClassWindow, Ladder, LessonArt, Person } from "@/components/scenes";
import { FAMILY_ENABLED } from "@/lib/features";
import { getCurriculum } from "@/lib/curriculum";
import { getTrialOffer } from "@/lib/trial";

const FAQS: { q: string; a: string; family?: boolean }[] = [
  { q: "Apa yang terjadi saat trial?", a: "Kamu bertemu pengajar lewat Zoom, berdua saja. Kamu mencoba membaca atau belajar sedikit materi, lalu pengajar menyarankan kelas yang cocok beserta catatan apa yang perlu dilatih dulu." },
  { q: "Apakah harus ikut trial dulu?", a: "Tidak wajib. Kalau sudah tahu kelas yang cocok, kamu bisa langsung memilih jadwal di Daftar Kelas. Biaya trial terpisah dan tidak dipotong dari harga kelas." },
  { q: "Saya belum kenal huruf hijaiyah sama sekali. Bisa?", a: "Bisa. Tahsin Pemula 1 dimulai dari huruf pertama. Kalau belum nyaman membaca di depan orang lain, kelas yang sama bisa diambil privat 1-on-1." },
  { q: "Apakah pengajarnya sesama jenis?", a: `Ya, untuk trial dan kelas privat${FAMILY_ENABLED ? ", juga semua kelas remaja" : ""}. Kelas kelompok dipisah untuk laki-laki dan perempuan.` },
  { q: "Bagaimana cara lulus dan naik kelas?", a: "Di akhir kelas ada uji capaian langsung bersama pengajar, umumnya minimal 8 benar dari 10. Bila kehadiran dan semua capaian terpenuhi, kamu mendapat sertifikat penyelesaian dan bisa lanjut ke kelas berikutnya." },
  { q: "Bagaimana cara membayarnya?", a: "Pesan di ilmuone, transfer sesuai tagihan, lalu kirim buktinya ke admin. Jadwalmu pasti setelah pembayaran dikonfirmasi." },
  { family: true, q: "Bagaimana untuk remaja 13–17 tahun?", a: "Akun remaja dibuat bersama orang tua atau wali. Wali memberi persetujuan, membayar, dan menerima ringkasan kehadiran serta progres." },
  { family: true, q: "Anak saya baru 3–6 tahun. Belajar apa?", a: "Mengenal huruf hijaiyah lewat lagu dan permainan, doa harian, adab, dan kisah nabi. Orang tua yang mengelola akun dan menerima catatan perkembangan." },
];
const faqs = FAQS.filter((f) => FAMILY_ENABLED || !f.family);

const FACTS: [IconName, string][] = [["play", "Online lewat Zoom"], ["users", "Kelompok kecil 4–10 orang"], ["shield", "Pengajar sesama jenis"], ["award", "Sertifikat penyelesaian kelas"]];

const STEPS = [
  { title: "Trial bersama pengajar", art: <CallTiles mode="trial" className="h-full" />, body: "Pilih jam yang cocok, lalu bertemu pengajar lewat Zoom. Kamu mencoba membaca atau belajar sedikit, pengajar mengenali kondisimu." },
  { title: "Pilih kelas", art: <div className="grid h-full place-items-center bg-brand-soft p-5"><Ladder className="h-full" /></div>, body: "Pengajar menyarankan kelas beserta catatannya. Pilih kelompok dengan jadwal tetap, atau privat dengan jadwal yang disepakati." },
  { title: "Belajar tiap pekan", art: <LessonArt program="tahsin" title="Fathah, kasrah, dhammah" className="h-full" />, body: "Tiap pertemuan 60 menit. Pengajar memberi contoh, kamu menirukan, lalu mengulang sampai tepat." },
  { title: "Uji capaian & lanjut", art: <LessonArt program="pai" title="Uji capaian" hint="adab" className="h-full" />, body: "Di akhir kelas ada uji langsung bersama pengajar. Lulus, terima sertifikat penyelesaian, lalu naik ke kelas berikutnya." },
];

const wrap = "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8";

async function Programs() {
  const programs = await getCurriculum(await createClient());
  if (!programs) return <p className="mt-8"><Link href="/program" className="font-semibold text-brand underline">Buka Daftar Kelas</Link></p>;
  return <div className="mt-8 grid gap-5 lg:grid-cols-2">{programs.map((p) => <ProgramCard key={p.slug} p={p} />)}</div>;
}

async function Lessons() {
  const programs = await getCurriculum(await createClient());
  if (programs) return <LessonExplorer programs={programs} />;
  return <div className={wrap}><p className="rounded-2xl border border-white/15 p-6 text-deep-ink/85">Isi pelajaran belum bisa dimuat. Coba muat ulang halaman, atau <Link href="/program" className="font-semibold underline">buka Daftar Kelas</Link>.</p></div>;
}

function LessonsSkeleton() {
  return <div className={wrap} aria-hidden><div className="h-13 w-72 rounded-xl bg-white/10" /><div className="mt-10 h-96 rounded-3xl bg-white/5" /></div>;
}

/** Tiga pilihan belajar dengan harga dari database. */
async function Ways() {
  const sb = await createClient();
  const [programs, offer] = await Promise.all([getCurriculum(sb), getTrialOffer(sb)]);
  const levels = programs?.flatMap((p) => p.levels) ?? [];
  const min = (xs: number[]) => (xs.length ? Math.min(...xs) : null);
  const group = min(levels.map((l) => l.group_price));
  const priv = min(levels.flatMap((l) => (l.private ? [l.private.price] : [])));
  const ways = [
    ...(offer ? [{ title: "Trial", art: "trial" as const, points: [`${offer.minutes} menit berdua dengan pengajar`, "Mencoba belajar langsung", "Mendapat saran kelas dan catatan latihan"], price: idr(offer.price_idr), unit: "sekali", href: "/belajar/trial", cta: "Pilih jadwal trial" }] : []),
    { title: "Kelas kelompok", art: "group" as const, points: ["4–10 peserta, dipisah laki-laki dan perempuan", "Jadwal tetap, 60 menit tiap pertemuan", "Belajar dan mengulang bersama teman sekelas"], price: group && idr(group), unit: "mulai, per kelas", href: "/program", cta: "Lihat daftar kelas" },
    { title: "Privat 1-on-1", art: "private" as const, points: ["Materi dan syarat lulus yang sama", "Seluruh waktu untuk bacaan dan pertanyaanmu", "Jadwal disepakati bersama admin"], price: priv && idr(priv), unit: "mulai, per kelas", href: "/program", cta: "Pilih kelas" },
    ...(FAMILY_ENABLED ? [{ title: "Anak & keluarga", art: "group" as const, points: ["Kelas usia 3–6 tahun", "Paket keluarga, dikelola orang tua"], price: null, unit: "", href: "/program", cta: "Lihat kelas anak" }] : []),
  ];
  return (
    <ul className="mt-8 grid gap-4 md:auto-cols-fr md:grid-flow-col">
      {ways.map((w) => (
        <li key={w.title} className="relative flex flex-col overflow-hidden rounded-4xl border border-line bg-surface transition-shadow duration-200 hover:shadow-md">
          <CallTiles mode={w.art} className="h-52" />
          <div className="flex flex-1 flex-col p-6 sm:p-7">
          <h3 className="text-2xl font-bold">{w.title}</h3>
          <ul className="mb-6 mt-3 space-y-2 text-ink-2">{w.points.map((x) => <li key={x} className="flex gap-2.5"><Icon name="check" size={18} className="mt-1 shrink-0 text-brand" />{x}</li>)}</ul>
          <p className="mt-auto">{w.price ? <><span className="font-display text-2xl font-extrabold tabular-nums">{w.price}</span> <span className="text-sm text-muted">{w.unit}</span></> : <span className="text-sm text-muted">Harga ada di halaman kelas</span>}</p>
          <Link href={w.href} className="mt-3 inline-flex min-h-11 items-center self-start font-semibold text-brand after:absolute after:inset-0 hover:underline">{w.cta} →</Link>
          </div>
        </li>
      ))}
    </ul>
  );
}

async function Teachers() {
  const sb = await createClient();
  const { data: teachers } = await sb.from("teacher_profiles").select("user_id, display_name, headline, bio, photo_path, experience_years").limit(6);
  if (!teachers?.length) return <p className="mt-6 text-muted">Profil pengajar sedang kami verifikasi dan akan tampil di sini.</p>;
  return (
    <ul className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
      {teachers.map((t) => (
        <li key={t.user_id} className="relative flex gap-4">
          <TeacherAvatar name={t.display_name} path={t.photo_path} size={56} />
          <div className="min-w-0">
            <h3 className="text-lg font-bold"><Link href={`/profil-pengajar/${t.user_id}`} className="after:absolute after:inset-0 hover:text-brand">{t.display_name}</Link></h3>
            {(t.headline || t.bio) && <p className="line-clamp-2 text-muted">{t.headline || t.bio}</p>}
            {t.experience_years != null && <p className="mt-1 text-sm text-muted">{t.experience_years} tahun mengajar</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  return (
    <>
      <section className="bg-sky relative overflow-hidden">
        <div className={`${wrap} relative grid gap-x-12 pt-12 sm:pt-16 lg:grid-cols-[1.1fr_1fr] lg:pt-0`}>
          <div className="pb-14 lg:self-center lg:pb-24">
            <h1 className="max-w-[12ch] text-[2.75rem] font-extrabold leading-[1.05] sm:text-6xl xl:text-7xl">Belajar ngaji dari nol, <span className="text-brand">tanpa malu.</span></h1>
            <p className="mt-5 max-w-[46ch] text-lg text-ink-2 sm:text-xl">Mulai dengan trial <TrialLength /> bersama pengajar. Kamu membaca, pengajar menyarankan kelas yang pas.</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <TrialCta className="min-h-13 px-7 text-base" />
              <a href="#materi" className="inline-flex min-h-11 items-center font-semibold text-brand underline-offset-4 hover:underline">Lihat isi pelajaran</a>
            </div>
            <ul className="mt-9 grid max-w-lg gap-x-6 gap-y-3 text-[0.9375rem] font-medium sm:grid-cols-2">
              {FACTS.map(([icon, text]) => <li key={text} className="flex items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface text-brand shadow-sm"><Icon name={icon} size={20} /></span>{text}</li>)}
            </ul>
          </div>
          <div className="relative pb-12 lg:self-end lg:pb-0">
            <ArchLine className="absolute bottom-0 left-1/2 hidden h-[96%] -translate-x-1/2 text-accent opacity-80 lg:block" />
            <MosqueSkyline className="relative mx-auto -mb-1 w-56 sm:w-64 lg:mt-20 lg:w-72" />
            <ClassWindow className="relative mx-auto max-w-lg lg:mb-14" />
            <div className="relative mx-auto mt-4 flex w-fit items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-3 shadow-lg lg:absolute lg:-left-8 lg:bottom-6 lg:mt-0">
              <Icon name="checkCircle" size={26} className="text-ok" /><p className="text-sm text-muted">Saran pengajar<b className="block text-base text-ink">Tahsin Pemula 2</b></p>
            </div>
          </div>
        </div>
      </section>

      <section id="program" className={`${wrap} scroll-mt-16 py-14 sm:py-20`}>
        <h2 className="max-w-[20ch] text-3xl font-bold sm:text-5xl">Dua program yang saling melengkapi</h2>
        <p className="mt-4 max-w-[60ch] text-lg text-muted"><Term k="tahsin">Tahsin</Term> agar bacaan Al-Qur&apos;an benar, Agama Islam agar paham yang diyakini dan diamalkan. Boleh ambil salah satu atau keduanya.</p>
        <Suspense fallback={<div className="mt-8 grid gap-5 lg:grid-cols-2"><Skeleton className="h-[34rem] rounded-4xl" /><Skeleton className="h-[34rem] rounded-4xl" /></div>}><Programs /></Suspense>
      </section>

      {/* Isi pelajaran: silabus dari database, satu pertemuan per slide */}
      <section id="materi" aria-labelledby="materi-judul" className="relative scroll-mt-16 overflow-hidden bg-deep py-14 text-deep-ink sm:py-20">
        <div className="khatam pointer-events-none absolute inset-0 opacity-40 [mask-image:radial-gradient(90%_70%_at_100%_0%,black,transparent)]" aria-hidden />
        <div className="relative">
          <div className={wrap}>
            <h2 id="materi-judul" className="max-w-[22ch] text-3xl font-bold sm:text-5xl">Lihat apa yang kamu pelajari, pertemuan demi pertemuan</h2>
            <p className="mb-8 mt-4 max-w-[60ch] text-lg text-deep-ink/80">Pilih program dan kelasnya, lalu geser. Tiap slide adalah satu pertemuan 60 menit bersama pengajar.</p>
          </div>
          <Suspense fallback={<LessonsSkeleton />}><Lessons /></Suspense>
        </div>
      </section>

      <section id="cara-mulai" className={`${wrap} scroll-mt-16 py-14 sm:py-20`}>
        <h2 className="text-3xl font-bold sm:text-5xl">Cara mulai</h2>
        <ol className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <div className="relative"><div className="h-48 overflow-hidden rounded-3xl" aria-hidden>{s.art}</div>
                <span className="absolute -bottom-5 left-5 grid h-12 w-12 place-items-center rounded-full border-4 border-bg bg-brand font-display text-xl font-extrabold text-brand-ink">{i + 1}</span></div>
              <h3 className="mt-8 text-xl font-bold">{s.title}</h3><p className="mt-1.5 text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-sand">
        <div className={`${wrap} py-14 sm:py-20`}>
          <h2 className="text-3xl font-bold sm:text-5xl">Pilihan belajar</h2>
          <Suspense fallback={<div className="mt-8 grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-52 rounded-3xl" />)}</div>}><Ways /></Suspense>
        </div>
      </section>

      <section id="pengajar" className={`${wrap} scroll-mt-16 py-14 sm:py-20`}>
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.4fr]">
        <div className="relative isolate flex h-72 items-end justify-center overflow-hidden rounded-4xl bg-brand-soft" aria-hidden>
          <div className="khatam absolute inset-0 -z-10" />
          <Person kind="m" tone="var(--navy)" className="-mr-8 h-[78%]" /><Person kind="f" tone="var(--blue)" className="h-[78%]" />
        </div>
        <div>
        <h2 className="text-3xl font-bold sm:text-5xl">Yang menemanimu belajar</h2>
        <p className="mt-3 max-w-[62ch] text-lg text-muted">Pengajar muda yang lolos seleksi bacaan dan pelatihan mengajar. Kelulusan tiap kelas disetujui pengajar senior (<Term k="musyrif">musyrif</Term>).</p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-3">
          {([["mic", "Seleksi bacaan"], ["materi", "Pelatihan mengajar"], ["shield", "Diawasi musyrif"]] as [IconName, string][]).map(([icon, t]) => <li key={t} className="flex items-center gap-3 font-semibold"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-brand"><Icon name={icon} size={22} /></span>{t}</li>)}
        </ul>
        </div>
        </div>
        <Suspense fallback={<div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>}><Teachers /></Suspense>
      </section>

      {FAMILY_ENABLED && (
      <section className="bg-deep text-deep-ink">
        <div className={`${wrap} grid gap-10 py-12 sm:py-16 lg:grid-cols-2`}>
          <div>
            <Khatam size={44} className="text-accent" />
            <h2 className="mt-4 text-3xl font-bold sm:text-4xl">Untuk orang tua: anak belajar, Anda tetap tenang</h2>
            <p className="mt-3 text-lg opacity-80">Dari huruf hijaiyah, doa harian, sampai adab sehari-hari — Anda bisa melihat apa yang dipelajari anak tiap sesi. Akun remaja dibuat bersama wali; anak 3–6 tahun cukup profil yang Anda kelola. Semua komunikasi pengajar terjadi di dalam platform dan tercatat.</p>
            <Link href="/daftar?sebagai=wali" className={buttonClass("cta", "mt-6 min-h-12 px-6")}>Daftar sebagai orang tua →</Link>
          </div>
          <ul className="grid gap-3 self-center">
            {[
              [IconShield, "Persetujuan Anda dulu", "Akun remaja tidak bisa belajar, membayar, atau merekam sebelum Anda menyetujui."],
              [IconCalendar, "Ringkasan tiap minggu", "Jadwal, kehadiran, materi yang dibahas, nilai sesi, dan catatan pengajar dikirim ke email atau WhatsApp."],
              [IconChat, "Tanpa kontak di luar platform", "Pengajar dilarang meminta nomor pribadi atau media sosial anak. Ada saluran lapor langsung ke tim ilmuone."],
            ].map(([I, title, body]) => {
              const Ico = I as typeof IconShield;
              return (
                <li key={title as string} className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                  <Ico size={24} className="mt-0.5 shrink-0 text-accent" />
                  <div><p className="font-bold">{title as string}</p><p className="opacity-75">{body as string}</p></div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
      )}

      <section id="faq" className="scroll-mt-16 bg-sand">
        <div className={`${wrap} grid gap-x-16 gap-y-8 py-14 sm:py-20 lg:grid-cols-[1fr_1.5fr]`}>
          <div className="lg:sticky lg:top-28 lg:self-start">
            <MosqueSkyline className="mb-6 w-full max-w-xs" />
            <h2 className="max-w-[16ch] text-3xl font-bold sm:text-4xl">Coba dulu, baru pilih kelas</h2>
            <p className="mt-3 max-w-[40ch] text-lg text-muted">Pilih jam yang cocok, lalu temui pengajarmu lewat Zoom.</p>
            <TrialCta className="mt-6 min-h-13 px-7 text-base" />
          </div>
          <div>
            <h3 className="sr-only">Yang sering ditanyakan</h3>
            {faqs.map((f) => (
              <details key={f.q} className="group border-b border-line py-4 first:pt-0">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span className="grid h-8 w-8 shrink-0 place-items-center text-2xl font-normal text-brand transition-transform duration-200 group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="mt-2 max-w-[65ch] text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
