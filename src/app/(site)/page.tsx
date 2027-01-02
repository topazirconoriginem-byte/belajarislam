import Link from "next/link";
import { Suspense } from "react";
import { TeacherAvatar } from "@/components/teacher-avatar";
import { createClient } from "@/lib/supabase/server";
import { LessonExplorer } from "@/components/lesson-explorer";
import { LetterBoard } from "@/components/letter-board";
import { currentTrial, IfTrial, TrialCta, TrialLength } from "@/components/trial-cta";
import { Term } from "@/components/term";
import { idr } from "@/lib/format";
import { buttonClass, Skeleton } from "@/components/ui";
import { IconCalendar, IconChat, IconShield, Khatam } from "@/components/icons";
import { Nuqta } from "@/components/motifs";
import { ProgramRow } from "@/components/program-detail";
import { FAMILY_ENABLED } from "@/lib/features";
import { getCurriculum } from "@/lib/curriculum";

/** `credit` = kalimat tambahan selama potongan trial berlaku. */
const FAQS: { q: string; a: string; family?: boolean; trial?: boolean; credit?: (days: number) => string }[] = [
  { trial: true, q: "Apa yang terjadi saat trial?", a: "Kamu bertemu pengajar lewat Zoom, berdua saja. Kamu mencoba membaca atau belajar sedikit materi, lalu pengajar menyarankan kelas yang cocok beserta catatan apa yang perlu dilatih dulu." },
  { trial: true, q: "Apakah harus ikut trial dulu?", a: "Tidak wajib. Kalau sudah tahu kelas yang cocok, kamu bisa langsung memilih jadwal di Daftar Kelas.", credit: (d) => `Biaya trial dipotong dari harga kelas pertamamu bila kamu mendaftar paling lambat ${d} hari setelah trial.` },
  { q: "Saya belum kenal huruf hijaiyah sama sekali. Bisa?", a: "Bisa. Tahsin Pemula 1 dimulai dari huruf pertama. Kalau belum nyaman membaca di depan orang lain, kelas yang sama bisa diambil privat 1-on-1." },
  { q: "Apakah pengajarnya sesama jenis?", a: `Ya, untuk sesi berdua dengan pengajar${FAMILY_ENABLED ? ", juga semua kelas remaja" : ""}. Kelas kelompok saat ini campuran: laki-laki dan perempuan belajar dalam satu kelas lewat Zoom. Kalau kamu lebih nyaman belajar sendiri, pilih privat.` },
  { q: "Bagaimana cara lulus dan naik kelas?", a: "Di akhir kelas ada uji capaian langsung bersama pengajar, umumnya minimal 8 benar dari 10. Bila kehadiran dan semua capaian terpenuhi, kamu mendapat sertifikat penyelesaian dan bisa lanjut ke kelas berikutnya." },
  { q: "Bagaimana cara membayarnya?", a: "Pesan di ilmuone, transfer sesuai tagihan, lalu kirim buktinya ke admin. Jadwalmu pasti setelah pembayaran dikonfirmasi." },
  { family: true, q: "Bagaimana untuk remaja 13–17 tahun?", a: "Akun remaja dibuat bersama orang tua atau wali. Wali memberi persetujuan, membayar, dan menerima ringkasan kehadiran serta progres." },
  { family: true, q: "Anak saya baru 3–6 tahun. Belajar apa?", a: "Mengenal huruf hijaiyah lewat lagu dan permainan, doa harian, adab, dan kisah nabi. Orang tua yang mengelola akun dan menerima catatan perkembangan." },
];

/** Fakta kelas yang paling sering menentukan pilihan; teks polos, tanpa ikon hiasan. */
const FACTS = ["Online lewat Zoom", "Kelompok kecil 4–10 orang", "Privat dengan pengajar sesama jenis", "Sertifikat penyelesaian kelas"];

/** `trial` = hanya tampil bila trial bisa dipesan; `plain` = teks pengganti saat trial ditutup. */
const STEPS: { title: string; body: string; plain?: string; trial?: boolean }[] = [
  { trial: true, title: "Trial bersama pengajar", body: "Pilih jam yang cocok, lalu bertemu pengajar lewat Zoom. Kamu mencoba membaca atau belajar sedikit, dan pengajar mengenali kondisimu." },
  { title: "Pilih kelas", body: "Pengajar menyarankan kelas beserta catatannya. Pilih kelompok dengan jadwal tetap, atau privat dengan jadwal yang disepakati.", plain: "Baca silabus tiap kelas, lalu pilih kelompok dengan jadwal tetap atau privat dengan jadwal yang disepakati." },
  { title: "Belajar tiap pekan", body: "Tiap pertemuan 60 menit. Pengajar memberi contoh, kamu menirukan, lalu mengulang sampai tepat." },
  { title: "Uji capaian, lalu naik kelas", body: "Di akhir kelas ada uji langsung bersama pengajar. Setelah lulus, kamu menerima sertifikat penyelesaian dan bisa lanjut ke kelas berikutnya." },
];

const wrap = "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8";

async function Programs() {
  const programs = await getCurriculum(await createClient());
  if (!programs) return <p className="mt-8"><Link href="/program" className="font-semibold text-brand underline">Buka Daftar Kelas</Link></p>;
  return <div className="mt-10 space-y-14 sm:mt-14 sm:space-y-20">{programs.map((p, i) => <ProgramRow key={p.slug} p={p} flip={i % 2 === 1} />)}</div>;
}

async function Lessons() {
  const programs = await getCurriculum(await createClient());
  if (programs) return <LessonExplorer programs={programs} />;
  return <div className={wrap}><p className="rounded-2xl border border-white/15 p-6 text-deep-ink/85">Isi pelajaran belum bisa dimuat. Coba muat ulang halaman, atau <Link href="/program" className="font-semibold underline">buka Daftar Kelas</Link>.</p></div>;
}

function LessonsSkeleton() {
  return <div className={wrap} aria-hidden><div className="h-13 w-72 rounded-xl bg-white/10" /><div className="mt-10 h-96 rounded-3xl bg-white/5" /></div>;
}

async function Steps() {
  const offer = await currentTrial();
  return (
    <ol className="border-t border-line">
      {STEPS.filter((s) => offer || !s.trial).map((s, i) => (
        <li key={s.title} className="grid grid-cols-[3rem_1fr] gap-x-4 border-b border-line py-6 sm:grid-cols-[5rem_1fr] sm:py-8">
          <span className="font-display text-4xl font-extrabold leading-none tabular-nums text-brand sm:text-5xl" aria-hidden>{i + 1}</span>
          <div><h3 className="text-xl font-bold sm:text-2xl">{s.title}</h3><p className="mt-1.5 max-w-[56ch] text-muted">{offer ? s.body : s.plain ?? s.body}</p></div>
        </li>
      ))}
    </ol>
  );
}

/** Pilihan belajar sebagai perbandingan: baris yang sama untuk tiap pilihan, harga dari database. */
async function Ways() {
  const [programs, offer] = await Promise.all([createClient().then(getCurriculum), currentTrial()]);
  const levels = programs?.flatMap((p) => p.levels) ?? [];
  const min = (xs: number[]) => (xs.length ? Math.min(...xs) : null);
  const group = min(levels.map((l) => l.group_price));
  const priv = min(levels.flatMap((l) => (l.private ? [l.private.price] : [])));
  const ways: { title: string; fit: string; rows: [string, string][]; price: string | null; unit: string; href: string; cta: string }[] = [
    ...(offer ? [{ title: "Trial", fit: "Belum yakin mulai dari mana.", rows: [["Peserta", "Berdua dengan pengajar"], ["Jadwal", "Kamu yang memilih jamnya"], ["Hasil", "Saran kelas dan catatan latihan"], ...(offer.credit_days > 0 ? [["Biaya", `Dipotong dari kelas pertama bila daftar dalam ${offer.credit_days} hari`]] : [])] as [string, string][], price: idr(offer.price_idr), unit: `sekali, ${offer.minutes} menit`, href: "/belajar/trial", cta: "Pilih jadwal trial" }] : []),
    { title: "Kelas kelompok", fit: "Ingin belajar rutin bersama teman sekelas.", rows: [["Peserta", "4–10 orang, laki-laki dan perempuan"], ["Jadwal", "Tetap tiap pekan, 60 menit"], ["Hasil", "Uji capaian dan sertifikat penyelesaian"]], price: group ? idr(group) : null, unit: "mulai, per kelas", href: "/program", cta: "Lihat jadwal kelompok" },
    { title: "Privat 1-on-1", fit: "Ingin seluruh waktu untuk bacaan dan pertanyaanmu.", rows: [["Peserta", "Berdua dengan pengajar"], ["Jadwal", "Disepakati bersama admin"], ["Hasil", "Materi dan syarat lulus sama dengan kelompok"]], price: priv ? idr(priv) : null, unit: "mulai, per kelas", href: "/program", cta: "Pilih kelas privat" },
    ...(FAMILY_ENABLED ? [{ title: "Anak & keluarga", fit: "Untuk anak usia 3–6 tahun.", rows: [["Peserta", "Anak, didampingi orang tua"], ["Jadwal", "Paket keluarga"]] as [string, string][], price: null, unit: "", href: "/program", cta: "Lihat kelas anak" }] : []),
  ];
  return (
    <ul className="mt-8 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface md:grid md:auto-cols-fr md:grid-flow-col md:divide-x md:divide-y-0">
      {ways.map((w) => (
        <li key={w.title} className="flex flex-col p-6 sm:p-8">
          <h3 className="text-2xl font-bold">{w.title}</h3>
          <p className="mt-1 text-ink-2">{w.fit}</p>
          <dl className="mb-8 mt-6 space-y-4">{w.rows.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>
          <div className="mt-auto flex flex-wrap items-end justify-between gap-4">
            <p>{w.price ? <><span className="block text-sm text-muted">{w.unit}</span><span className="font-display text-3xl font-extrabold tabular-nums">{w.price}</span></> : <span className="text-sm text-muted">Harga ada di halaman kelas</span>}</p>
            <Link href={w.href} className={buttonClass("secondary")}>{w.cta}</Link>
          </div>
        </li>
      ))}
    </ul>
  );
}

async function Teachers() {
  const sb = await createClient();
  const { data: teachers } = await sb.from("teacher_profiles").select("user_id, display_name, headline, bio, photo_path, experience_years").limit(6);
  if (!teachers?.length) return <p className="text-muted">Profil pengajar sedang kami verifikasi dan akan tampil di sini.</p>;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {teachers.map((t) => (
        <li key={t.user_id} className="relative flex items-center gap-4 py-5">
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

async function Faqs() {
  const offer = await currentTrial();
  return FAQS.filter((f) => (FAMILY_ENABLED || !f.family) && (offer || !f.trial)).map((f) => (
    <details key={f.q} className="group border-b border-line py-4 first:pt-0">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold hover:text-brand [&::-webkit-details-marker]:hidden">
        {f.q}
        <span className="grid h-8 w-8 shrink-0 place-items-center text-2xl font-normal text-brand transition-transform duration-200 group-open:rotate-45" aria-hidden>+</span>
      </summary>
      <p className="mt-2 max-w-[65ch] text-muted">{f.a}{offer && offer.credit_days > 0 && f.credit && ` ${f.credit(offer.credit_days)}`}</p>
    </details>
  ));
}

export default function Home() {
  return (
    <>
      <section className="bg-sky overflow-hidden">
        <div className={`${wrap} grid gap-x-12 gap-y-12 pt-12 sm:pt-16 lg:grid-cols-[1.15fr_1fr]`}>
          <div className="lg:self-center lg:pb-20">
            <h1 className="max-w-[12ch] text-[2.75rem] font-extrabold leading-[1.05] sm:text-6xl xl:text-7xl">Belajar ngaji dari nol, <span className="text-brand">tanpa malu.</span></h1>
            <p className="mt-5 max-w-[46ch] text-lg text-ink-2 sm:text-xl"><IfTrial fallback="Mulai dari huruf pertama. Pengajar memberi contoh, kamu menirukan, dan bacaanmu dibetulkan saat itu juga.">Mulai dengan trial <TrialLength /> bersama pengajar. Kamu membaca, pengajar menyarankan kelas yang pas.</IfTrial></p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <TrialCta className="min-h-13 px-7 text-base" />
              <a href="#materi" className="inline-flex min-h-11 items-center font-semibold text-brand underline-offset-4 hover:underline">Lihat isi pelajaran</a>
            </div>
            <ul className="mt-10 grid max-w-lg gap-x-8 gap-y-2.5 border-t border-ink/15 pt-6 text-[0.9375rem] font-medium sm:grid-cols-2">
              {FACTS.map((text) => <li key={text} className="flex items-center gap-3"><Nuqta size={7} />{text}</li>)}
            </ul>
          </div>
          <LetterBoard className="mx-auto w-full max-w-md lg:self-end" />
        </div>
      </section>

      <section id="program" className={`${wrap} scroll-mt-16 py-14 sm:py-20`}>
        <h2 className="max-w-[20ch] text-3xl font-bold sm:text-5xl">Dua program yang saling melengkapi</h2>
        <p className="mt-4 max-w-[60ch] text-lg text-muted"><Term k="tahsin">Tahsin</Term> agar bacaan Al-Qur&apos;an benar, Agama Islam agar paham yang diyakini dan diamalkan. Boleh ambil salah satu atau keduanya.</p>
        <Suspense fallback={<div className="mt-14 space-y-20"><Skeleton className="h-96 rounded-4xl" /><Skeleton className="h-96 rounded-4xl" /></div>}><Programs /></Suspense>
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

      <section id="cara-mulai" className={`${wrap} grid scroll-mt-16 gap-x-16 gap-y-8 py-14 sm:py-20 lg:grid-cols-[1fr_1.8fr]`}>
        <div className="lg:sticky lg:top-28 lg:self-start">
          <h2 className="text-3xl font-bold sm:text-5xl">Cara mulai</h2>
          <p className="mt-4 max-w-[36ch] text-lg text-muted">Satu kelas terdiri dari 4 sampai 8 pertemuan. Kamu diuji dulu sebelum naik ke kelas berikutnya.</p>
        </div>
        <Suspense fallback={<Skeleton className="h-96 rounded-3xl" />}><Steps /></Suspense>
      </section>

      <section className="bg-sand">
        <div className={`${wrap} py-14 sm:py-20`}>
          <h2 className="max-w-[24ch] text-3xl font-bold sm:text-4xl">Belajar bersama teman sekelas, atau berdua saja</h2>
          <Suspense fallback={<Skeleton className="mt-8 h-96 rounded-3xl" />}><Ways /></Suspense>
        </div>
      </section>

      <section id="pengajar" className={`${wrap} grid scroll-mt-16 gap-x-16 gap-y-8 py-14 sm:py-20 lg:grid-cols-2`}>
        <div>
          <h2 className="text-3xl font-bold sm:text-5xl">Yang menemanimu belajar</h2>
          <p className="mt-4 max-w-[48ch] text-lg text-muted">Tiap pengajar lolos seleksi bacaan dan pelatihan mengajar sebelum memegang kelas. Kelulusanmu disetujui pengajar senior (<Term k="musyrif">musyrif</Term>).</p>
        </div>
        <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}><Teachers /></Suspense>
      </section>

      {FAMILY_ENABLED && (
      <section className="bg-deep text-deep-ink">
        <div className={`${wrap} grid gap-10 py-12 sm:py-16 lg:grid-cols-2`}>
          <div>
            <Khatam size={44} className="text-accent" />
            <h2 className="mt-4 text-3xl font-bold sm:text-4xl">Untuk orang tua: anak belajar, Anda tetap tenang</h2>
            <p className="mt-3 text-lg opacity-80">Dari huruf hijaiyah, doa harian, sampai adab sehari-hari. Anda bisa melihat apa yang dipelajari anak tiap sesi. Akun remaja dibuat bersama wali; anak 3–6 tahun cukup profil yang Anda kelola. Semua komunikasi pengajar terjadi di dalam platform dan tercatat.</p>
            <Link href="/daftar?sebagai=wali" className={buttonClass("cta", "mt-6 min-h-12 px-6")}>Daftar sebagai orang tua</Link>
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

      <section id="faq" className="scroll-mt-16 border-t border-line">
        <div className={`${wrap} grid gap-x-16 gap-y-8 py-14 sm:py-20 lg:grid-cols-[1fr_1.8fr]`}>
          <div className="lg:sticky lg:top-28 lg:self-start">
            <h2 className="max-w-[16ch] text-3xl font-bold sm:text-4xl">Yang sering ditanyakan</h2>
            <p className="mt-3 max-w-[36ch] text-lg text-muted"><IfTrial fallback="Sudah jelas? Buat akun, lalu pilih kelasmu.">Masih ragu? Temui pengajarnya dulu lewat trial, baru pilih kelas.</IfTrial></p>
            <TrialCta className="mt-6 min-h-13 px-7 text-base" />
          </div>
          <div><Suspense fallback={<Skeleton className="h-80 rounded-2xl" />}><Faqs /></Suspense></div>
        </div>
      </section>
    </>
  );
}
