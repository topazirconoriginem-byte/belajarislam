import Link from "next/link";
import { Suspense } from "react";
import { TeacherAvatar } from "@/components/teacher-avatar";
import { createClient } from "@/lib/supabase/server";
import { TalaqqiDemo } from "@/components/talaqqi-demo";
import { TalaqqiLoop } from "@/components/talaqqi-loop";
import { Term } from "@/components/term";
import { buttonClass } from "@/components/ui";
import { IconCalendar, IconChat, IconLock, IconShield, IconUser, IconUsers, Khatam } from "@/components/icons";

const faqs = [
  { q: "Saya belum kenal huruf hijaiyah sama sekali. Bisa?", a: "Bisa. Level 0 dimulai dari pengenalan huruf dan harakat. Kamu boleh setor bacaan secara privat, jadi tidak perlu membaca di depan orang lain sampai siap." },
  { q: "Apakah pengajarnya sesama jenis?", a: "Ya. Untuk privat dan semua kelas remaja, pengajar sesama jenis secara default, sesuai kebijakan keamanan Nahwa." },
  { q: "Pengajarnya masih muda. Apakah kompeten?", a: "Setiap pengajar lulus tes bacaan, micro-teaching, dan pelatihan mengajar sebelum menerima murid. Koreksinya diperiksa ulang secara berkala oleh pengajar senior (musyrif)." },
  { q: "Bagaimana untuk remaja 13–17 tahun?", a: "Akun remaja dibuat bersama orang tua atau wali. Wali memberi persetujuan, membayar, dan menerima ringkasan kehadiran serta progres." },
  { q: "Kalau kelas kelompok tidak penuh?", a: "Bila kuota minimum tidak terpenuhi tiga hari sebelum mulai, kamu ditawari pindah kelas, jadwal ulang, atau refund penuh." },
  { q: "Bayarnya pakai apa?", a: "QRIS, Virtual Account, atau e-wallet lewat payment gateway berizin." },
];

const proof = [
  [IconShield, "Materi ditinjau pengajar bersanad"],
  [IconUser, "Pengajar sesama jenis"],
  [IconLock, "Rekamanmu hanya untuk pengajar"],
  [IconCalendar, "Kelas pagi, malam, akhir pekan"],
] as const;

const ways = [
  { icon: IconUsers, title: "Kelas kelompok", body: "5–10 teman seangkatan, satu pengajar, jadwal tetap.", facts: [["Durasi", "60–90 menit/sesi"], ["Giliran baca", "±6 menit tiap sesi"]], href: "/program?format=kelompok", cta: "Pilih jadwal kelas" },
  { icon: IconUser, title: "Privat 1-on-1", body: "Berdua dengan pengajar pilihanmu, di slot yang pas dengan jadwalmu.", facts: [["Paket", "4, 8, atau 12 sesi"], ["Jadwal", "Fleksibel / tetap"]], href: "/program?format=privat", cta: "Lihat paket privat" },
  { icon: Khatam, title: "Anak & keluarga", body: "Kelas usia 3–6 tahun dan paket keluarga — orang tua yang mengelola.", facts: [["Akun", "Dikelola orang tua"], ["Materi", "Tahsin & PAI anak"]], href: "/program?segmen=child", cta: "Lihat kelas anak" },
];

async function Teachers() {
  const sb = await createClient();
  const { data: teachers } = await sb.from("teacher_profiles")
    .select("user_id, display_name, headline, bio, method_sanad, photo_path, experience_years, teacher_certifications(id)")
    .eq("teacher_certifications.status", "verified").eq("teacher_certifications.is_public", true).limit(6);
  if (!teachers?.length) return <p className="mt-6 text-muted">Profil pengajar sedang kami verifikasi dan akan tampil di sini.</p>;
  return (
    <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {teachers.map((t) => {
        const n = (t.teacher_certifications as { id: string }[]).length;
        return (
          <Link key={t.user_id} href={`/profil-pengajar/${t.user_id}`} className="flex gap-4 rounded-2xl border border-line bg-surface p-5 transition hover:border-brand">
            <TeacherAvatar name={t.display_name} path={t.photo_path} size={56} />
            <div className="min-w-0">
              <h3 className="text-lg font-bold">{t.display_name}</h3>
              {(t.headline || t.bio) && <p className="mt-1 line-clamp-3 text-muted">{t.headline || t.bio}</p>}
              {t.method_sanad && <p className="mt-2 text-sm font-semibold text-brand">{t.method_sanad}</p>}
              <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
                {n > 0 && <span className="rounded-full bg-ok-soft px-2 py-0.5 font-semibold text-ok">✓ {n} kredensial terverifikasi</span>}
                {t.experience_years != null && <span className="rounded-full bg-brand-soft px-2 py-0.5">{t.experience_years} th mengajar</span>}
              </p>
              <span className="mt-2 inline-block text-sm font-semibold text-brand">Lihat profil →</span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

export default function Home() {
  return (
    <>
      {/* Hero: gelap, satu CTA kuning, demo talaqqi sebagai bukti */}
      <section className="relative overflow-hidden bg-deep text-deep-ink">
        <div className="khatam pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_left,black,transparent_70%)]" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 pb-14 pt-10 sm:pt-14 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold"><span className="h-2 w-2 rounded-full bg-cta" aria-hidden />Platform belajar ngaji online</p>
            <h1 className="mt-4 text-[2.6rem] font-extrabold leading-[1.05] sm:text-6xl">
              Belajar ngaji dari nol, <span className="text-cta">tanpa malu.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg opacity-85 sm:text-xl">
              Rekam bacaanmu dari ponsel. Pengajar sebaya yang lolos seleksi bacaan mendengarkan, lalu menandai bagian yang perlu diperbaiki tepat di detiknya.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/daftar" className={buttonClass("cta", "min-h-13 px-7 text-lg")}>Mulai tes penempatan gratis →</Link>
              <Link href="/program" className="inline-flex min-h-12 items-center rounded-full border border-white/25 px-6 text-lg font-semibold hover:bg-white/10">Lihat jadwal kelas</Link>
            </div>
            <p className="mt-4 text-sm opacity-70">±10 menit · tanpa bayar · langsung tahu level yang pas</p>
          </div>
          <div className="text-ink"><TalaqqiDemo /></div>
        </div>
      </section>

      {/* Strip bukti — padat, 4 kolom */}
      <section className="border-b border-line bg-surface">
        <ul className="mx-auto grid max-w-6xl grid-cols-2 gap-x-4 px-4 lg:grid-cols-4">
          {proof.map(([I, t]) => (
            <li key={t} className="flex items-center gap-3 py-4 text-sm font-semibold sm:text-base"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sand text-brand"><I size={20} /></span>{t}</li>
          ))}
        </ul>
      </section>

      <section id="cara-kerja" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-12 sm:py-16">
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr] lg:items-end">
          <h2 className="text-3xl font-bold sm:text-4xl">Baca, dikoreksi, ulangi — sampai bacaanmu benar</h2>
          <p className="text-lg text-muted">Cara belajar Al-Qur&apos;an sejak dulu disebut <Term k="talaqqi">talaqqi</Term>: membaca di hadapan guru, dikoreksi, lalu mengulang. Kami membawanya ke ponselmu.</p>
        </div>
        <div className="mt-8 rounded-[28px] border border-line bg-surface p-4 sm:p-8"><TalaqqiLoop /></div>
      </section>

      <section className="bg-sand/60">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-3xl font-bold sm:text-4xl">Pilih cara belajar yang cocok</h2>
            <Link href="/program" className="font-semibold text-brand hover:underline">Semua program →</Link>
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {ways.map((w, i) => (
              <div key={w.title} className={`flex flex-col rounded-3xl p-6 ${i === 0 ? "bg-deep text-deep-ink" : "border border-line bg-surface"}`}>
                <span className={`grid h-12 w-12 place-items-center rounded-2xl ${i === 0 ? "bg-cta text-cta-ink" : "bg-brand-soft text-brand"}`}><w.icon size={26} /></span>
                <h3 className="mt-4 text-2xl font-bold">{w.title}</h3>
                <p className={`mt-1 ${i === 0 ? "opacity-80" : "text-muted"}`}>{w.body}</p>
                <dl className="mt-5 space-y-1.5 text-sm">
                  {w.facts.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4"><dt className={i === 0 ? "opacity-70" : "text-muted"}>{k}</dt><dd className="font-semibold">{v}</dd></div>
                  ))}
                </dl>
                <Link href={w.href} className={buttonClass(i === 0 ? "cta" : "secondary", "mt-6 self-start")}>{w.cta} →</Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pengajar" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-12 sm:py-16">
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr] lg:items-end">
          <h2 className="text-3xl font-bold sm:text-4xl">Pengajar sebaya, diawasi pengajar senior</h2>
          <p className="text-lg text-muted">Generasi milenial dan Gen Z yang lolos seleksi bacaan dan pelatihan mengajar. Setiap koreksi mereka diperiksa ulang oleh pengajar senior (<Term k="musyrif">musyrif</Term>).</p>
        </div>
        <Suspense fallback={<div className="mt-8 h-32 animate-pulse rounded-2xl bg-brand-soft" />}><Teachers /></Suspense>
      </section>

      <section className="bg-deep text-deep-ink">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:py-16 lg:grid-cols-2">
          <div>
            <Khatam size={48} className="text-cta" />
            <h2 className="mt-4 text-3xl font-bold sm:text-4xl">Untuk orang tua: anak belajar, Anda tetap tenang</h2>
            <p className="mt-3 text-lg opacity-80">Akun remaja dibuat bersama wali; anak 3–6 tahun cukup profil yang Anda kelola. Semua komunikasi pengajar terjadi di dalam platform dan tercatat.</p>
            <Link href="/daftar?sebagai=wali" className={buttonClass("cta", "mt-6 min-h-12 px-6")}>Daftar sebagai orang tua →</Link>
          </div>
          <ul className="grid gap-3 self-center">
            {[
              [IconShield, "Persetujuan Anda dulu", "Akun remaja tidak bisa belajar, membayar, atau merekam sebelum Anda menyetujui."],
              [IconCalendar, "Ringkasan tiap minggu", "Jadwal, kehadiran, nilai sesi, dan catatan pengajar dikirim ke email atau WhatsApp."],
              [IconChat, "Tanpa kontak di luar platform", "Pengajar dilarang meminta nomor pribadi atau media sosial anak. Ada saluran lapor langsung ke tim Nahwa."],
            ].map(([I, title, body]) => {
              const Ico = I as typeof IconShield;
              return (
                <li key={title as string} className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                  <Ico size={24} className="mt-0.5 shrink-0 text-cta" />
                  <div><p className="font-bold">{title as string}</p><p className="opacity-75">{body as string}</p></div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-12 sm:py-16">
        <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
          <div>
            <h2 className="text-3xl font-bold sm:text-4xl">Yang sering ditanyakan</h2>
            <p className="mt-3 text-muted">Masih ragu? Tanya admin lewat WhatsApp di bagian bawah halaman.</p>
            <Link href="/daftar" className={buttonClass("primary", "mt-5")}>Coba tes penempatan</Link>
          </div>
          <div className="grid gap-x-8 md:grid-cols-2">
            {faqs.map((f) => (
              <details key={f.q} className="group border-b border-line py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {f.q}
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-muted transition-transform duration-200 group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="mt-2 text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="khatam border-t border-line bg-sand/40">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-4 py-12 text-center lg:flex-row lg:justify-between lg:text-left">
          <div>
            <p className="quran !text-center text-3xl text-brand lg:!text-left" lang="ar">وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا</p>
            <p className="mt-1 text-muted">“Dan bacalah Al-Qur&apos;an itu dengan <Term k="tartil">tartil</Term>.” (QS Al-Muzzammil: 4)</p>
          </div>
          <Link href="/daftar" className={buttonClass("cta", "min-h-13 px-8 text-lg")}>Mulai tes penempatan gratis →</Link>
        </div>
      </section>
    </>
  );
}
