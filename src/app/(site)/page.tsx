import Link from "next/link";
import { Suspense } from "react";
import { TeacherAvatar } from "@/components/teacher-avatar";
import { createClient } from "@/lib/supabase/server";
import { CycleStory } from "@/components/cycle-story";
import { HeroQuiz } from "@/components/hero-quiz";
import { Term } from "@/components/term";
import { idr } from "@/lib/format";
import { buttonClass, Skeleton, Tag } from "@/components/ui";
import { IconCalendar, IconChart, IconChat, IconMushaf, IconShield, IconUser, IconUsers, Khatam } from "@/components/icons";
import { CategoryBadge } from "@/components/category";
import { HeroMosqueArch } from "@/components/illustrations";
import { FAMILY_ENABLED, SEGMENTS } from "@/lib/features";
import { getPublicSyllabus, SYLLABUS, type SyllabusPillar } from "@/lib/syllabus";

const FAQS: { q: string; a: string; family?: boolean }[] = [
  { q: "Saya belum kenal huruf hijaiyah sama sekali. Bisa?", a: "Bisa. Tahsin dimulai dari mengenal huruf dan harakat, lalu makhraj, baru tajwid bab demi bab. Kalau belum nyaman membaca di depan orang lain, kamu bisa mengambil kelas yang sama secara privat 1-on-1." },
  { q: "Apakah pengajarnya sesama jenis?", a: `Ya. Untuk privat${FAMILY_ENABLED ? " dan semua kelas remaja" : ""}, pengajar sesama jenis secara default, sesuai kebijakan keamanan ilmuone.` },
  { q: "Pengajarnya masih muda. Apakah kompeten?", a: "Setiap pengajar lulus tes bacaan, micro-teaching, dan pelatihan mengajar sebelum menerima murid. Kelulusan tiap kelas disetujui pengajar senior (musyrif)." },
  { family: true, q: "Bagaimana untuk remaja 13–17 tahun?", a: "Akun remaja dibuat bersama orang tua atau wali. Wali memberi persetujuan, membayar, dan menerima ringkasan kehadiran serta progres." },
  { q: "Kalau kelas kelompok tidak penuh?", a: "Bila kuota minimum tidak terpenuhi tiga hari sebelum mulai, kamu ditawari pindah kelas, jadwal ulang, atau refund penuh." },
  { q: "Selain ngaji, apa lagi yang dipelajari?", a: "Ada program Agama Islam: akidah, fiqh, akhlak, muamalah, dan doa harian. Materinya bertahap dalam enam kelas, dari Pemula 1 sampai Akhir 2." },
  { q: "Bagaimana cara lulus dan naik kelas?", a: "Di akhir kelas ada uji capaian langsung bersama pengajar, umumnya minimal 8 benar dari 10. Bila kehadiran dan semua capaian terpenuhi, kamu mendapat sertifikat penyelesaian dan bisa lanjut ke kelas berikutnya." },
  { family: true, q: "Anak saya baru 3–6 tahun. Belajar apa?", a: "Mengenal huruf hijaiyah lewat lagu dan permainan, doa harian, adab, dan kisah nabi. Orang tua yang mengelola akun dan menerima catatan perkembangan." },
  { q: "Bayarnya pakai apa?", a: "Transfer bank, lalu kirim buktinya ke admin lewat WhatsApp. Kelasmu aktif setelah pembayaran dikonfirmasi." },
];
const faqs = FAQS.filter((f) => FAMILY_ENABLED || !f.family);

/** Proposisi nilai ilmuone (4 pilar). Klaim faktual & berbasis proses — lihat aturan copy di CLAUDE.md. */
const proof = [
  [IconUsers, "Kelas kecil & personal", "4–10 orang per kelas, atau privat 1-on-1"],
  [IconCalendar, "Fleksibel", "Online, sesuai waktumu"],
  [IconChart, "Terukur", "Progres jelas dan bertahap"],
  [IconShield, "Terpercaya", "Materi dikurasi & ditinjau sebelum terbit"],
] as const;

const WAYS = [
  { icon: IconUsers, title: "Kelas kelompok", body: "4–10 peserta, satu pengajar, jadwal tetap.", facts: [["Durasi", "60 menit/sesi"], ["Giliran baca", "±6 menit tiap sesi"]], href: "/program?format=kelompok", cta: "Pilih jadwal kelas", price: "kelompok" as const },
  { icon: IconUser, title: "Privat 1-on-1", body: "Berdua dengan pengajar, di jadwal yang disepakati bersama admin.", facts: [["Materi", "Sama dengan kelas kelompok"], ["Jadwal", "Sesuai kesepakatan"]], href: "/program?format=privat", cta: "Lihat paket privat", price: "privat" as const },
  { icon: Khatam, title: "Anak & keluarga", body: "Kelas usia 3–6 tahun dan paket keluarga — orang tua yang mengelola.", facts: [["Akun", "Dikelola orang tua"], ["Materi", "Huruf hijaiyah, doa harian, kisah nabi"]], href: "/program?segmen=child", cta: "Lihat kelas anak", price: undefined, family: true },
];
const ways = WAYS.filter((w) => FAMILY_ENABLED || !("family" in w));

/** Tingkat tahsin dewasa (docs/SILABUS_Dewasa.md) untuk rekomendasi kuis — judul dari DB, bukan hardcode. */
async function Quiz() {
  const sb = await createClient();
  const { data } = await sb.from("levels").select("number, title, focus, programs!inner(slug)")
    .eq("programs.slug", "tahsin").eq("track", "standard").eq("segment", "adult").eq("status", "published").neq("outcomes", "[]").order("number");
  return <HeroQuiz levels={(data ?? []).map(({ number, title, focus }) => ({ number, title, focus }))} />;
}

function QuizSkeleton() {
  return (
    <div className="rounded-3xl border border-line bg-surface p-5 shadow-lg sm:p-7" aria-hidden>
      <Skeleton className="h-3 w-40" />
      <Skeleton className="mt-5 h-1.5" />
      <Skeleton className="mt-5 h-7 w-3/4" />
      <div className="mt-4 grid gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div>
    </div>
  );
}

/** Harga "mulai dari" yang transparan — termurah dari paket privat aktif / kelas kelompok terbuka. */
async function PriceFrom({ kind }: { kind: "privat" | "kelompok" }) {
  const sb = await createClient();
  let min: number | null = null;
  if (kind === "privat") {
    const { data } = await sb.from("products").select("price_idr").eq("kind", "private_credits").eq("active", true).or(`segment.is.null,segment.in.(${SEGMENTS.join(",")})`).order("price_idr").limit(1);
    min = data?.[0]?.price_idr ?? null;
  } else {
    const { data } = await sb.from("classes").select("products:price_product_id(price_idr)").eq("format", "group").in("segment", SEGMENTS).in("status", ["open", "confirmed"]);
    const prices = (data ?? []).map((c) => (c.products as unknown as { price_idr: number } | null)?.price_idr).filter((p): p is number => p != null && p > 0);
    min = prices.length ? Math.min(...prices) : null;
  }
  return min != null ? <>Mulai <b>{idr(min)}</b></> : <>Harga di halaman program</>;
}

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
          <Link key={t.user_id} href={`/profil-pengajar/${t.user_id}`} className="flex gap-4 rounded-2xl border border-line bg-surface p-5 shadow-sm transition-colors duration-200 hover:border-brand">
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

/** Silabus dua pilar dari tabel syllabus_topics (cadangan statis saat streaming/gagal). */
async function Materi() {
  return <MateriGrid pillars={await getPublicSyllabus(await createClient())} />;
}

function MateriGrid({ pillars }: { pillars: SyllabusPillar[] }) {
  return (
    <div className="mt-8 grid gap-4 lg:grid-cols-2">
      {pillars.map((p, i) => {
        const Ico = i === 0 ? IconMushaf : Khatam;
        return (
          <div key={p.slug} className="flex flex-col rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7">
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand"><Ico size={26} /></span>
              <div><h3 className="text-2xl font-bold">{p.title}</h3><p className="text-muted">{p.tagline}</p></div>
            </div>
            <ol className="mt-5 grid gap-3">
              {p.components.map((c, n) => (
                <li key={c.title} className="rounded-2xl bg-bg p-4">
                  <p className="font-bold"><span className="mr-2 font-display text-brand">{n + 1}.</span>{c.title}</p>
                  <p className="mt-0.5 text-sm text-muted">{c.summary}</p>
                  <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
                    {c.topics.map((t) => <span key={t} className="rounded-full bg-sand px-2 py-0.5 text-ink-2">{t}</span>)}
                  </p>
                </li>
              ))}
            </ol>
            <Link href={`/program?program=${p.slug}`} className={buttonClass("secondary", "mt-6 self-start")}>Lihat kelas {p.title} →</Link>
          </div>
        );
      })}
    </div>
  );
}

export default function Home() {
  return (
    <>
      {/* Hero (§19): janji brand + 1 aksi utama + 1 sekunder; kuis 3 ketukan memberi titik mulai */}
      <section className="bg-sky relative overflow-hidden border-b border-line">
        <div className="khatam pointer-events-none absolute inset-y-0 right-0 w-full opacity-80 [mask-image:linear-gradient(to_left,black,transparent_65%)]" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 pb-14 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:px-8 lg:pb-20 lg:pt-20">
          <div>
            <Tag>Platform belajar Al-Qur&apos;an &amp; Islam {FAMILY_ENABLED ? "untuk semua" : "untuk dewasa 18+"}</Tag>
            <h1 className="mt-4 text-[2.25rem] font-extrabold leading-[1.1] text-ink sm:text-5xl lg:text-[3.25rem]">
              Belajar ngaji dari nol, <span className="text-brand">tanpa malu.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted">
              Dibimbing pengajar milenial &amp; Gen Z yang kompeten, relevan, dan dekat dengan gaya belajar generasi sekarang — lolos seleksi bacaan &amp; pelatihan mengajar. Tahsin, tajwid, dan dasar agama Islam, kapan saja dan di mana saja.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/daftar" className={buttonClass("cta", "min-h-12 px-6")}>Mulai Belajar</Link>
              <Link href="/program" className={buttonClass("secondary", "min-h-12 px-6")}>Jelajahi Kelas</Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-sm font-medium text-ink-2">
              <li className="flex items-center gap-2"><IconUser size={18} className="text-brand" />Pengajar sesama jenis</li>
              <li className="flex items-center gap-2"><IconUsers size={18} className="text-brand" />4–10 orang per kelas</li>
              <li className="flex items-center gap-2"><IconCalendar size={18} className="text-brand" />Tes penempatan ±5 menit</li>
            </ul>
          </div>
          <div className="relative">
            <div className="pointer-events-none absolute -right-4 -top-10 hidden h-[560px] w-[400px] xl:block" aria-hidden><HeroMosqueArch className="h-full w-full" /></div>
            <div className="relative xl:mr-auto xl:mt-40 xl:max-w-[380px]"><Suspense fallback={<QuizSkeleton />}><Quiz /></Suspense></div>
          </div>
        </div>
      </section>

      {/* Strip bukti — padat, 4 kolom */}
      <section className="border-b border-line bg-bg">
        <ul className="mx-auto grid max-w-7xl grid-cols-2 gap-x-4 px-4 sm:px-6 lg:grid-cols-4 lg:px-8">
          {proof.map(([I, t, d]) => (
            <li key={t} className="flex items-center gap-3 py-5"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><I size={20} /></span>
              <span><span className="block text-sm font-bold text-ink sm:text-base">{t}</span><span className="block text-xs text-muted sm:text-sm">{d}</span></span></li>
          ))}
        </ul>
      </section>

      {/* Jelajahi kategori (§19) — pintu masuk cepat ke program */}
      <section aria-labelledby="kategori" className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 sm:pt-16 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="kategori" className="text-2xl font-bold sm:text-3xl">Temukan yang ingin kamu pelajari</h2>
          <Link href="/program" className={buttonClass("link")}>Semua kelas →</Link>
        </div>
        <ul className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {(["tahsin", "tajwid", "aqidah", "fikih", "sirah", "adab", "tadabbur"] as const).map((k) => (
            <li key={k}><Link href={`/program?program=${k === "tahsin" || k === "tajwid" ? "tahsin" : "pai"}`} className="block rounded-2xl transition-transform duration-200 hover:-translate-y-0.5"><CategoryBadge category={k} className="w-full" /></Link></li>
          ))}
        </ul>
      </section>

      {/* Apa yang dipelajari — dua pilar silabus mengajar (lib/syllabus.ts) */}
      <section id="materi" className="mx-auto max-w-7xl scroll-mt-16 px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr] lg:items-end">
          <h2 className="text-3xl font-bold sm:text-4xl">Yang kamu pelajari</h2>
          <p className="text-lg text-muted">Dua jalur yang saling melengkapi: <Term k="tahsin">tahsin</Term> agar bacaan Al-Qur&apos;an benar, dan Agama Islam agar paham apa yang diyakini dan diamalkan. {FAMILY_ENABLED ? "Kedalaman materi menyesuaikan usia — anak, remaja, atau dewasa." : "Keduanya disusun untuk dewasa, dari Pemula sampai Akhir."}</p>
        </div>
        <Suspense fallback={<MateriGrid pillars={SYLLABUS} />}><Materi /></Suspense>
      </section>

      <section id="cara-kerja" className="mx-auto max-w-7xl scroll-mt-16 px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr] lg:items-end">
          <h2 className="text-3xl font-bold sm:text-4xl">Satu siklus belajar di ilmuone</h2>
          <p className="text-lg text-muted">Bacaan Al-Qur&apos;an dipelajari dengan cara yang sejak dulu disebut <Term k="talaqqi">talaqqi</Term>: membaca di hadapan guru, dikoreksi, lalu mengulang. Begini rasanya di ilmuone — dari hari pertama sampai naik kelas.</p>
        </div>
        <div className="mt-8"><CycleStory /></div>
      </section>

      <section className="bg-sand">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 sm:py-16">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-3xl font-bold sm:text-4xl">Mulai siklus pertamamu</h2>
            <Link href="/program" className="inline-flex min-h-11 items-center font-semibold text-brand hover:underline">Semua program →</Link>
          </div>
          <div className={`mt-8 grid gap-4 ${ways.length > 2 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
            {ways.map((w, i) => (
              <div key={w.title} className={`flex flex-col rounded-3xl p-6 sm:p-7 ${i === 0 ? "bg-deep text-deep-ink" : "border border-line bg-surface shadow-sm"}`}>
                <span className={`grid h-12 w-12 place-items-center rounded-2xl ${i === 0 ? "bg-white/10 text-accent" : "bg-brand-soft text-brand"}`}><w.icon size={26} /></span>
                <h3 className="mt-4 text-2xl font-bold">{w.title}</h3>
                <p className={`mt-1 ${i === 0 ? "opacity-80" : "text-muted"}`}>{w.body}</p>
                <dl className="mt-5 space-y-1.5 text-sm">
                  {w.facts.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4"><dt className={i === 0 ? "opacity-70" : "text-muted"}>{k}</dt><dd className="font-semibold">{v}</dd></div>
                  ))}
                </dl>
                {w.price && <p className={`mt-4 rounded-xl px-3 py-2 text-sm ${i === 0 ? "bg-white/10" : "bg-sand/60"}`}><Suspense fallback="Memuat harga…"><PriceFrom kind={w.price} /></Suspense></p>}
                <Link href={w.href} className={buttonClass(i === 0 ? "cta" : "secondary", "mt-6 self-start")}>{w.cta} →</Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pengajar" className="mx-auto max-w-7xl scroll-mt-16 px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr] lg:items-end">
          <h2 className="text-3xl font-bold sm:text-4xl">Yang menemanimu belajar</h2>
          <p className="text-lg text-muted">Generasi milenial dan Gen Z yang lolos seleksi bacaan dan pelatihan mengajar. Setiap koreksi mereka diperiksa ulang oleh pengajar senior (<Term k="musyrif">musyrif</Term>).</p>
        </div>
        <Suspense fallback={<div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}</div>}><Teachers /></Suspense>
      </section>

      {FAMILY_ENABLED && (
      <section className="bg-deep text-deep-ink">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:px-8 sm:py-16 lg:grid-cols-2">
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

      <section id="faq" className="mx-auto max-w-7xl scroll-mt-16 px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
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

      <section className="khatam border-t border-line bg-sand">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-6 px-4 py-12 sm:px-6 lg:px-8 text-center lg:flex-row lg:justify-between lg:text-left">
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
