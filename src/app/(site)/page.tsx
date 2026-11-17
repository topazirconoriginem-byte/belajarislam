import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { buttonClass, Card } from "@/components/ui";

const steps = [
  { t: "Tes penempatan", d: "Rekam 3–5 potongan bacaan. Pengajar menilai dengan rubrik dalam 48 jam dan merekomendasikan level." },
  { t: "Pilih format", d: "Kelas kelompok 5–10 orang dengan jadwal tetap, atau privat 1-on-1 yang bisa di-booking fleksibel." },
  { t: "Belajar & setoran", d: "Materi mikro 5–10 menit, sesi live, lalu setor rekaman bacaan — dikoreksi tanpa harus membaca di depan orang." },
  { t: "Koreksi & naik level", d: "Skor rubrik per kompetensi, komentar bertanda waktu, contoh audio. Lulus munaqasyah → syahadah." },
];

const faqs = [
  { q: "Saya belum kenal huruf hijaiyah sama sekali. Bisa?", a: "Bisa. Level 0 dimulai dari pengenalan huruf dan harakat. Tidak ada yang dipermalukan — setoran bisa dikirim secara privat." },
  { q: "Apakah pengajarnya sesama jenis?", a: "Ya, untuk privat dan semua kelas remaja pengajar sesama jenis secara default, sesuai kebijakan Dewan Pembina." },
  { q: "Bagaimana dengan remaja 13–17 tahun?", a: "Akun remaja dibuat bersama orang tua/wali. Wali memberi persetujuan, membayar, dan menerima ringkasan kehadiran & progres." },
  { q: "Pembayarannya bagaimana?", a: "Melalui payment gateway berizin: QRIS, Virtual Account, dan e-wallet." },
  { q: "Kalau kelas kelompok tidak penuh?", a: "Bila kuota minimum tidak terpenuhi H-3, Anda ditawari penggabungan kelas, jadwal ulang, atau refund penuh." },
];

export default async function Home() {
  const sb = await createClient();
  const { data: teachers } = await sb.from("teacher_profiles").select("user_id, display_name, bio, method_sanad").limit(6);
  return (
    <>
      <section className="bg-brand text-brand-ink">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:py-20">
          <p className="quran !text-right text-3xl opacity-90" lang="ar">وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا</p>
          <h1 className="mt-4 max-w-2xl text-4xl font-extrabold leading-tight sm:text-5xl">Belajar ngaji dari nol, tanpa malu.</h1>
          <p className="mt-4 max-w-xl text-lg opacity-90">
            Dikoreksi langsung oleh pengajar sebaya yang kompeten, dengan materi yang direview ulama dan kemajuan yang terukur. Untuk remaja & dewasa.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/daftar" className="inline-flex min-h-11 items-center rounded-xl bg-surface px-5 font-semibold text-brand">Mulai tes penempatan</Link>
            <Link href="/program" className="inline-flex min-h-11 items-center rounded-xl border border-brand-ink/40 px-5 font-semibold">Lihat program & jadwal</Link>
          </div>
        </div>
      </section>

      <section id="cara-kerja" className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-2xl font-bold">Talaqqi digital, langkah demi langkah</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.t}><Card className="h-full"><div className="text-sm font-bold text-accent">0{i + 1}</div><h3 className="mt-1 font-semibold">{s.t}</h3><p className="mt-2 text-sm text-muted">{s.d}</p></Card></li>
          ))}
        </ol>
      </section>

      <section className="bg-surface">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-14 sm:grid-cols-2">
          <Card><h3 className="text-lg font-bold">Kelas Kelompok</h3><p className="mt-2 text-sm text-muted">5–10 peserta, satu pengajar, 2 sesi/minggu, teman seangkatan. Remaja dan dewasa tidak dicampur.</p></Card>
          <Card><h3 className="text-lg font-bold">Privat 1-on-1</h3><p className="mt-2 text-sm text-muted">Paket kredit 4/8/12 sesi. Booking slot pengajar pilihan, atau jadwal tetap mingguan.</p></Card>
        </div>
      </section>

      <section id="pengajar" className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-2xl font-bold">Pengajar tersertifikasi, disupervisi musyrif</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(teachers ?? []).map((t) => (
            <Card key={t.user_id}><div className="font-semibold">{t.display_name}</div><p className="mt-1 text-sm text-muted">{t.bio}</p>{t.method_sanad && <p className="mt-2 text-xs">Metode/sanad: {t.method_sanad}</p>}</Card>
          ))}
          {!teachers?.length && <p className="text-sm text-muted">Profil pengajar segera hadir.</p>}
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl px-4 pb-16">
        <h2 className="text-2xl font-bold">Pertanyaan umum</h2>
        <div className="mt-4 divide-y divide-line rounded-2xl border border-line bg-surface">
          {faqs.map((f) => (
            <details key={f.q} className="group p-4"><summary className="cursor-pointer font-medium">{f.q}</summary><p className="mt-2 text-sm text-muted">{f.a}</p></details>
          ))}
        </div>
        <div className="mt-8 text-center"><Link href="/daftar" className={buttonClass("primary")}>Daftar sekarang</Link></div>
      </section>
    </>
  );
}
