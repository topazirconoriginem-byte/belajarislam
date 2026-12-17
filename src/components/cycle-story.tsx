"use client";
import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";
import { buttonClass, cx } from "./ui";
import { IconAward, IconCalendar, IconCheck, IconChat, IconMushaf, IconReplay, IconUsers } from "./icons";

/** Satu siklus belajar di ilmuone (PRD §5.2) — 6 langkah, narasi orang kedua, tanpa auto-play. */
const STEPS = [
  { key: "tes", icon: IconMushaf, eyebrow: "Hari 1 · 10 menit", title: "Tes penempatan", body: "Baca beberapa potongan ayat dari ponselmu. Pengajar mendengarkan dan merekomendasikan kelas yang pas — tanpa perlu membaca di depan siapa pun.", Visual: PlacementCard },
  { key: "pilih", icon: IconUsers, eyebrow: "Minggu 1", title: "Pilih kelas atau privat", body: "Gabung kelas kecil 4–10 orang dengan jadwal tetap, atau ambil kelas yang sama secara privat 1-on-1. Pengajarnya sesama jenis.", Visual: ClassCard },
  { key: "kelas", icon: IconCalendar, eyebrow: "Tiap pekan", title: "Belajar bareng pengajar", body: "Lewat video call, pengajar mencontohkan bacaan, lalu kamu membaca bergiliran. Materi tiap sesi sudah disiapkan dan bisa diulang kapan saja.", Visual: LiveCard },
  { key: "koreksi", icon: IconChat, eyebrow: "Di setiap sesi", title: "Dikoreksi, lalu diulang", body: "Pengajar memberi contoh, kamu menirukan (talaqqi), lalu mengulang sampai tepat (takrar). Catatan dan nilai tiap sesi tersimpan di akunmu.", Visual: FeedbackCard },
  { key: "uji", icon: IconCheck, eyebrow: "Pertemuan terakhir", title: "Uji capaian", body: "Pengajar menguji langsung sesuai target kelas, umumnya minimal 8 benar dari 10. Belum lulus? Kamu mendapat rencana perbaikan dan jadwal uji ulang.", Visual: OutcomeCard },
  { key: "naik", icon: IconAward, eyebrow: "Setelah lulus", title: "Sertifikat & kelas berikutnya", body: "Sertifikat penyelesaian terbit, lalu kamu melanjutkan ke kelas berikutnya dalam jalur enam kelas.", Visual: LevelUpCard },
];

export function CycleStory() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const s = STEPS[active];
  const last = active === STEPS.length - 1;
  const go = (i: number, focus = false) => {
    const n = (i + STEPS.length) % STEPS.length;
    setActive(n);
    const el = tabs.current[n];
    if (focus) el?.focus();
    el?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); go(active + 1, true); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(active - 1, true); }
  };

  return (
    <div>
      {/* Stepper: chip yang bisa digeser di mobile, garis progres di desktop */}
      <div className="relative">
        <div className="absolute left-[8%] right-[8%] top-5 hidden h-1 rounded-full bg-line lg:block" aria-hidden>
          <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.round((active / (STEPS.length - 1)) * 100)}%` }} />
        </div>
        <div role="tablist" aria-label="Langkah siklus belajar" onKeyDown={onKey}
          className="relative -mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-6 lg:gap-0 lg:overflow-visible lg:px-0">
          {STEPS.map((x, i) => {
            const on = i === active;
            const done = i < active;
            return (
              <button key={x.key} ref={(el) => { tabs.current[i] = el; }} role="tab" id={`tab-${x.key}`} aria-selected={on} aria-controls="cycle-panel" tabIndex={on ? 0 : -1}
                onClick={() => go(i)}
                className={cx("flex shrink-0 snap-start items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold transition lg:flex-col lg:gap-2 lg:border-0 lg:bg-transparent lg:px-1 lg:py-0",
                  on ? "border-brand bg-brand text-brand-ink lg:text-ink" : "border-line bg-surface text-muted hover:text-ink lg:hover:bg-transparent")}>
                <span className={cx("grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold lg:h-10 lg:w-10 lg:text-sm lg:ring-4 lg:ring-bg",
                  on ? "bg-ink text-bg" : done ? "bg-brand text-brand-ink" : "bg-brand-soft text-brand")}>
                  {done ? <IconCheck size={16} /> : i + 1}
                </span>
                <span className="whitespace-nowrap lg:whitespace-normal lg:text-center lg:leading-tight">{x.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div id="cycle-panel" role="tabpanel" aria-labelledby={`tab-${s.key}`}
        className="mt-6 grid gap-6 rounded-[28px] border border-line bg-surface p-5 sm:p-8 lg:mt-8 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-10">
        <div key={s.key} className="motion-safe:animate-[fadeUp_.35s_ease-out]">
          <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-warn"><s.icon size={18} />{s.eyebrow}</p>
          <h3 className="mt-2 text-2xl font-bold sm:text-3xl">{s.title}</h3>
          <p className="mt-3 text-lg text-muted">{s.body}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {last ? (
              <>
                <Link href="/daftar" className={buttonClass("cta")}>Mulai siklus pertamamu →</Link>
                <button type="button" onClick={() => go(0)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-brand hover:bg-brand-soft"><IconReplay size={16} /> Ulangi dari awal</button>
              </>
            ) : (
              <button type="button" onClick={() => go(active + 1)} className={buttonClass("primary")}>Langkah berikutnya →</button>
            )}
            <span className="text-sm text-muted tabular-nums">{active + 1} / {STEPS.length}</span>
          </div>
        </div>
        <div key={`v-${s.key}`} className="min-w-0 motion-safe:animate-[fadeUp_.35s_ease-out]"><s.Visual /></div>
      </div>
    </div>
  );
}

/* ---------- Visual mock (statis, hanya token warna, angka bulat) ---------- */

function Mock({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx("mx-auto w-full max-w-md rounded-3xl border border-line bg-bg p-5 shadow-sm", className)}>{children}</div>;
}

function PlacementCard() {
  return (
    <Mock>
      <p className="text-xs font-bold uppercase tracking-wider text-muted">Hasil tes penempatan</p>
      <p className="mt-2 font-display text-2xl font-bold">Tahsin Pemula 2</p>
      <p className="mt-1 text-sm text-muted">Huruf & harakat sudah dikenal. Fokus: huruf bersambung, tanwin, sukun, dan tasydid.</p>
      <ul className="mt-4 space-y-2 text-sm">
        {[["Pengenalan huruf", 4], ["Harakat", 3], ["Bacaan bersambung", 2]].map(([k, v]) => (
          <li key={k as string} className="flex items-center gap-3"><span className="w-36 shrink-0">{k}</span>
            <span className="flex flex-1 gap-1">{[1, 2, 3, 4].map((n) => <span key={n} className={cx("h-2 flex-1 rounded-full", n <= (v as number) ? "bg-brand" : "bg-brand-soft")} />)}</span></li>
        ))}
      </ul>
    </Mock>
  );
}

function ClassCard() {
  return (
    <Mock>
      <div className="flex flex-wrap gap-1.5 text-xs font-semibold"><span className="rounded-full bg-brand-soft px-2.5 py-0.5">Tahsin</span><span className="rounded-full bg-brand-soft px-2.5 py-0.5">Kelompok · Ikhwan</span></div>
      <p className="mt-2 font-display text-xl font-bold">Pemula 2 — Malam</p>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><IconCalendar size={16} /> Selasa & Kamis · 19.30 · 4 pertemuan</p>
      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="flex -space-x-2">{["A", "R", "F", "D", "Y", "M"].map((c) => <span key={c} className="grid h-8 w-8 place-items-center rounded-full border-2 border-bg bg-sand text-xs font-bold">{c}</span>)}</div>
        <span className="rounded-full bg-warn-soft px-2.5 py-1 text-xs font-bold text-warn">Sisa 4 kursi</span>
      </div>
      <p className="mt-4 border-t border-line pt-3 text-sm text-muted">atau <b className="text-ink">Privat 1-on-1</b> — materi sama, jadwal kamu yang pilih.</p>
    </Mock>
  );
}

function LiveCard() {
  return (
    <Mock>
      <div className="flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-wider text-muted">Pertemuan 2 dari 4</p><span className="flex items-center gap-1.5 rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-bold text-danger"><span className="h-2 w-2 rounded-full bg-danger" />Live 19.30</span></div>
      <p className="mt-2 font-display text-xl font-bold">Tanwin & sukun</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {["Ustadz", "Kamu", "A", "R", "F", "D"].map((n, i) => (
          <div key={n} className={cx("grid aspect-video place-items-center rounded-xl text-xs font-bold", i === 1 ? "bg-cta text-cta-ink ring-2 ring-cta" : i === 0 ? "bg-deep text-deep-ink" : "bg-sand")}>{n}</div>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">Giliranmu membaca: <b className="text-ink">±6 menit</b> · materi bisa diulang setelah sesi.</p>
    </Mock>
  );
}

function FeedbackCard() {
  return (
    <Mock>
      <p className="text-xs font-bold uppercase tracking-wider text-muted">Catatan pengajar · Pertemuan 2</p>
      <p className="mt-2 font-display text-xl font-bold">Contoh umpan balik</p>
      <ul className="mt-4 space-y-2 text-sm">
        <li className="flex gap-2 rounded-xl bg-ok-soft px-3 py-2"><IconCheck size={18} className="shrink-0 text-ok" /> Bacaan fathah dan kasrah sudah tepat.</li>
        <li className="flex gap-2 rounded-xl bg-warn-soft px-3 py-2"><IconReplay size={18} className="shrink-0 text-warn" /> Ulangi perbedaan bunyi ha dan kha.</li>
      </ul>
      <p className="mt-4 border-t border-line pt-3 text-sm text-muted">Nilai sesi: <b className="text-ink">4 dari 5</b></p>
    </Mock>
  );
}

function OutcomeCard() {
  return (
    <Mock>
      <p className="text-xs font-bold uppercase tracking-wider text-muted">Uji capaian · Tahsin Pemula 1</p>
      <p className="mt-2 font-display text-3xl font-bold tabular-nums">9 <span className="text-lg text-muted">dari 10 benar</span></p>
      <div className="mt-4 flex gap-1" aria-hidden>{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <span key={n} className={cx("h-2.5 flex-1 rounded-full", n <= 9 ? "bg-ok" : "bg-line")} />)}</div>
      <p className="mt-4 flex items-center gap-2 text-sm"><IconCheck size={18} className="text-ok" /> Syarat lulus minimal 8 dari 10 terpenuhi.</p>
    </Mock>
  );
}

function LevelUpCard() {
  return (
    <Mock className="space-y-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-muted">Kemajuanmu</p>
        <ul className="mt-2 space-y-1.5 text-sm">
          {[["Huruf bersambung", 2, 4], ["Tanwin & sukun", 2, 3], ["Tasydid", 3, 4]].map(([k, a, b]) => (
            <li key={k as string} className="flex items-center justify-between gap-3"><span>{k}</span><span className="font-semibold tabular-nums"><span className="text-muted">{a}</span> → <span className="text-ok">{b}</span>/4</span></li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl bg-deep p-4 text-deep-ink">
        <p className="text-xs font-bold uppercase tracking-wider opacity-75">Sertifikat penyelesaian kelas</p>
        <p className="mt-1 font-display text-lg font-bold">Tahsin Pemula 2 ✓</p>
      </div>
      <p className="flex items-center gap-2 text-sm font-semibold text-brand"><IconReplay size={16} /> Berlanjut ke Tahsin Menengah 1</p>
    </Mock>
  );
}
