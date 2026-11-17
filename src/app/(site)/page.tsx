import Link from "next/link";
import { Suspense } from "react";
import { TeacherAvatar } from "@/components/teacher-avatar";
import { createClient } from "@/lib/supabase/server";
import { TalaqqiDemo } from "@/components/talaqqi-demo";
import { TalaqqiLoop } from "@/components/talaqqi-loop";
import { Term } from "@/components/term";
import { IconCalendar, IconChat, IconLock, IconShield, IconUser, IconUsers, Khatam } from "@/components/icons";

const faqs = [
  { q: "Saya belum kenal huruf hijaiyah sama sekali. Bisa?", a: "Bisa. Level 0 dimulai dari pengenalan huruf dan harakat. Kamu boleh setor bacaan secara privat, jadi tidak perlu membaca di depan orang lain sampai siap." },
  { q: "Apakah pengajarnya sesama jenis?", a: "Ya. Untuk privat dan semua kelas remaja, pengajar sesama jenis secara default, sesuai kebijakan Dewan Pembina." },
  { q: "Pengajarnya masih muda. Apakah kompeten?", a: "Setiap pengajar lulus tes bacaan, micro-teaching, dan sertifikasi internal. Koreksinya diperiksa ulang secara berkala oleh pengajar senior (musyrif)." },
  { q: "Bagaimana untuk remaja 13–17 tahun?", a: "Akun remaja dibuat bersama orang tua atau wali. Wali memberi persetujuan, membayar, dan menerima ringkasan kehadiran serta progres." },
  { q: "Kalau kelas kelompok tidak penuh?", a: "Bila kuota minimum tidak terpenuhi tiga hari sebelum mulai, kamu ditawari pindah kelas, jadwal ulang, atau refund penuh." },
  { q: "Bayarnya pakai apa?", a: "QRIS, Virtual Account, atau e-wallet lewat payment gateway berizin." },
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
              {t.method_sanad && <p className="mt-2 text-sm text-accent">{t.method_sanad}</p>}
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
      {/* Hero: demo talaqqi adalah elemen yang paling diingat */}
      <section className="relative overflow-hidden">
        <div className="khatam pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 [mask-image:linear-gradient(to_left,black,transparent)] lg:block" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 pb-16 pt-10 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
          <div>
            <h1 className="text-[2.6rem] font-extrabold leading-[1.05] sm:text-6xl">
              Belajar ngaji dari nol, tanpa malu.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted sm:text-xl">
              Rekam bacaanmu dari ponsel. Pengajar sebaya yang tersertifikasi mendengarkan, lalu menandai bagian yang perlu diperbaiki tepat di detiknya.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/daftar" className="inline-flex min-h-12 items-center rounded-full bg-brand px-6 text-lg font-bold text-brand-ink hover:opacity-90">Mulai tes penempatan</Link>
              <Link href="/program" className="inline-flex min-h-12 items-center rounded-full border border-line bg-surface px-6 text-lg font-semibold hover:bg-brand-soft">Lihat jadwal kelas</Link>
            </div>
            <ul className="mt-8 grid max-w-lg gap-3 text-muted sm:grid-cols-2">
              <li className="flex items-center gap-2"><IconShield className="text-accent" /> Materi diperiksa dewan ulama</li>
              <li className="flex items-center gap-2"><IconUser className="text-accent" /> Pengajar sesama jenis</li>
              <li className="flex items-center gap-2"><IconLock className="text-accent" /> Rekamanmu hanya untuk pengajar</li>
              <li className="flex items-center gap-2"><IconCalendar className="text-accent" /> Kelas pagi, malam, akhir pekan</li>
            </ul>
          </div>
          <TalaqqiDemo />
        </div>
      </section>

      <section id="cara-kerja" className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <h2 className="max-w-2xl text-3xl font-bold sm:text-4xl">Baca, dikoreksi, ulangi — sampai bacaanmu benar</h2>
          <p className="mt-3 max-w-2xl text-lg text-muted">Cara belajar Al-Qur&apos;an sejak dulu disebut <Term k="talaqqi">talaqqi</Term>: membaca di hadapan guru, dikoreksi, lalu mengulang. Kami membawanya ke ponselmu.</p>
          <div className="mt-10"><TalaqqiLoop /></div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
        <h2 className="text-3xl font-bold sm:text-4xl">Pilih cara belajar yang cocok</h2>
        <div className="mt-8 grid gap-0 overflow-hidden rounded-[28px] border border-line md:grid-cols-2">
          <div className="bg-surface p-6 sm:p-8">
            <IconUsers size={32} className="text-brand" />
            <h3 className="mt-3 text-2xl font-bold">Kelas kelompok</h3>
            <p className="mt-2 text-muted">5–10 teman seangkatan, satu pengajar, jadwal tetap dua kali seminggu.</p>
            <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              <dt className="text-muted">Durasi</dt><dd>60–90 menit per sesi</dd>
              <dt className="text-muted">Giliran baca</dt><dd>±6 menit per peserta, tiap sesi</dd>
              <dt className="text-muted">Cocok untuk</dt><dd>Yang suka ritme dan teman belajar</dd>
            </dl>
            <Link href="/program?format=kelompok" className="mt-6 inline-flex min-h-11 items-center rounded-full bg-brand px-5 font-semibold text-brand-ink">Lihat kelas</Link>
          </div>
          <div className="border-t border-line bg-brand-soft p-6 sm:p-8 md:border-l md:border-t-0">
            <IconUser size={32} className="text-brand" />
            <h3 className="mt-3 text-2xl font-bold">Privat 1-on-1</h3>
            <p className="mt-2 text-muted">Berdua dengan pengajar pilihanmu, booking slot yang pas dengan jadwalmu.</p>
            <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              <dt className="text-muted">Paket</dt><dd>4, 8, atau 12 sesi</dd>
              <dt className="text-muted">Jadwal</dt><dd>Fleksibel, atau tetap tiap minggu</dd>
              <dt className="text-muted">Cocok untuk</dt><dd>Yang sibuk atau ingin fokus penuh</dd>
            </dl>
            <Link href="/program?format=privat" className="mt-6 inline-flex min-h-11 items-center rounded-full border border-brand px-5 font-semibold text-brand">Lihat paket privat</Link>
          </div>
        </div>
      </section>

      <section id="pengajar" className="mx-auto max-w-6xl px-4 pb-16">
        <h2 className="text-3xl font-bold sm:text-4xl">Pengajar sebaya, diawasi pengajar senior</h2>
        <p className="mt-3 max-w-2xl text-lg text-muted">Generasi milenial dan Gen Z yang lulus seleksi bacaan dan pelatihan mengajar. Setiap koreksi mereka diperiksa ulang oleh pengajar senior (<Term k="musyrif">musyrif</Term>).</p>
        <Suspense fallback={<div className="mt-8 h-32 animate-pulse rounded-2xl bg-brand-soft" />}><Teachers /></Suspense>
      </section>

      <section className="bg-[#14213d] text-[#e9edf5]">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:py-20 lg:grid-cols-2">
          <div>
            <Khatam size={48} className="text-accent" />
            <h2 className="mt-4 text-3xl font-bold sm:text-4xl">Untuk orang tua: anak belajar, Anda tetap tenang</h2>
            <p className="mt-3 text-lg opacity-80">Akun remaja dibuat bersama wali. Semua komunikasi pengajar dengan remaja terjadi di dalam platform dan tercatat.</p>
            <Link href="/daftar?sebagai=wali" className="mt-6 inline-flex min-h-12 items-center rounded-full bg-[#d9b44a] px-6 font-bold text-[#14213d]">Daftar sebagai wali</Link>
          </div>
          <ul className="grid gap-4 self-center">
            {[
              [IconShield, "Persetujuan Anda dulu", "Akun remaja tidak bisa belajar, membayar, atau merekam sebelum Anda menyetujui."],
              [IconCalendar, "Ringkasan tiap minggu", "Jadwal, kehadiran, status setoran, dan catatan pengajar dikirim ke email atau WhatsApp."],
              [IconChat, "Tanpa kontak di luar platform", "Pengajar dilarang meminta nomor pribadi atau media sosial remaja. Ada saluran lapor langsung ke lembaga."],
            ].map(([I, title, body]) => {
              const Ico = I as typeof IconShield;
              return (
                <li key={title as string} className="flex gap-4 rounded-2xl border border-white/10 p-4">
                  <Ico size={24} className="mt-0.5 shrink-0 text-accent" />
                  <div><p className="font-bold">{title as string}</p><p className="opacity-75">{body as string}</p></div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl px-4 py-16 sm:py-20">
        <h2 className="text-3xl font-bold sm:text-4xl">Yang sering ditanyakan</h2>
        <div className="mt-6 divide-y divide-line border-y border-line">
          {faqs.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold">
                {f.q}
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-muted transition-transform duration-200 group-open:rotate-45" aria-hidden>+</span>
              </summary>
              <p className="mt-2 text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="khatam border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-16 text-center">
          <p className="quran !text-center text-3xl text-brand" lang="ar">وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا</p>
          <p className="mt-1 italic text-muted">wa rattilil-qur&apos;āna tartīlā</p>
          <p className="mt-1 text-muted">“Dan bacalah Al-Qur&apos;an itu dengan <Term k="tartil">tartil</Term>.” (QS Al-Muzzammil: 4)</p>
          <Link href="/daftar" className="mt-8 inline-flex min-h-12 items-center rounded-full bg-brand px-7 text-lg font-bold text-brand-ink">Mulai tes penempatan gratis</Link>
        </div>
      </section>
    </>
  );
}
