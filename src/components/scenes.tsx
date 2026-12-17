/*
 * Adegan flat untuk halaman publik, satu keluarga dengan illustrations.tsx (board §10).
 * Warna utama mengikuti kategori (`--cat`). Tidak menggambarkan nabi, malaikat, atau wajah.
 * Koordinat bilangan bulat agar aman hydration.
 */
import { lessonGlyph, lessonScene, type SceneName } from "@/lib/lesson-visuals";
import { categoryFor, categoryStyle, type Category } from "./category";
import { Icon } from "./icons";
import { MosqueSkyline, QuranRehal } from "./illustrations";
import { ArchLine } from "./motifs";
import { cx } from "./ui";

const SKIN = "#E9B98F";
const SKIN_2 = "#D9A177";
const GOLD = "#D4AF5A";
const PAPER = "var(--surface)";
const CAT = "var(--cat)";
const line = { fill: "none", stroke: CAT, strokeWidth: 5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const STAR = "M0-14 4-4 14 0 4 4 0 14-4 4-14 0-4-4Z";
const star = (x: number, y: number, s = 1, o = 1) => <path key={`${x}-${y}`} d={STAR} transform={`translate(${x} ${y}) scale(${s})`} fill={GOLD} opacity={o} />;

/** 25 titik, lima di antaranya bintang (Ulul Azmi). */
const PROPHETS = Array.from({ length: 25 }, (_, i) => ({ x: 36 + (i % 5) * 32, y: 22 + Math.floor(i / 5) * 29, star: i % 6 === 0 }));

const SCENES: Record<SceneName, React.ReactNode> = {
  light: <>
    <circle cx="100" cy="80" r="62" fill={CAT} opacity=".1" /><circle cx="100" cy="80" r="42" fill={CAT} opacity=".16" />
    <g transform="translate(100 80)"><rect x="-24" y="-24" width="48" height="48" fill={CAT} /><rect x="-24" y="-24" width="48" height="48" fill={CAT} transform="rotate(45)" /><circle r="13" fill={PAPER} /></g>
    {star(34, 34, 1)}{star(170, 48, .8)}{star(160, 128, 1)}{star(40, 124, .7, .7)}
  </>,
  prophets: <>{PROPHETS.map((p) => p.star ? star(p.x, p.y, 1) : <circle key={`${p.x}-${p.y}`} cx={p.x} cy={p.y} r="6" fill={CAT} opacity=".45" />)}</>,
  water: <>
    <path d="M74 20h62v18h-18v14h-26V38H74Z" fill={CAT} /><rect x="96" y="8" width="18" height="12" rx="3" fill={GOLD} />
    <path d="M105 62c10 14 14 20 14 27a14 14 0 0 1-28 0c0-7 4-13 14-27Z" fill="var(--brand)" />
    <path d="M30 122c0 24 30 32 70 32s70-8 70-32Z" fill={PAPER} stroke={CAT} strokeWidth="5" strokeLinejoin="round" /><path d="M48 132c20 8 84 8 104 0" {...line} stroke="var(--brand)" opacity=".5" />
    <path d="M60 78c6 8 8 12 8 16a8 8 0 0 1-16 0c0-4 2-8 8-16ZM152 70c6 8 8 12 8 16a8 8 0 0 1-16 0c0-4 2-8 8-16Z" fill="var(--brand)" opacity=".45" />
  </>,
  rug: <>
    <rect x="46" y="6" width="108" height="148" rx="4" fill={CAT} /><rect x="56" y="16" width="88" height="128" fill="none" stroke={GOLD} strokeWidth="3" />
    <path d="M68 136V74c0-20 16-34 32-42 16 8 32 22 32 42v62Z" fill={PAPER} opacity=".92" /><path d="M100 34v22" stroke={GOLD} strokeWidth="3" /><path d="M90 58h20l-4 18H94Z" fill={GOLD} />
    <path d="M78 136c0-16 10-24 22-24s22 8 22 24Z" fill={CAT} opacity=".35" />
    <path d="M52 154v6M66 154v6M80 154v6M94 154v6M108 154v6M122 154v6M136 154v6M148 154v6" stroke={GOLD} strokeWidth="3" />
  </>,
  moon: <>
    <rect x="28" y="30" width="110" height="112" rx="10" fill={PAPER} stroke={CAT} strokeWidth="5" /><path d="M28 40a10 10 0 0 1 10-10h90a10 10 0 0 1 10 10v18H28Z" fill={CAT} />
    <path d="M56 20v20M110 20v20" {...line} stroke={GOLD} strokeWidth={6} />
    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => <rect key={i} x={42 + (i % 4) * 22} y={72 + Math.floor(i / 4) * 22} width="14" height="14" rx="3" fill={i === 6 ? GOLD : CAT} opacity={i === 6 ? 1 : .25} />)}
    <path d="M176 104a34 34 0 1 1-30-50 27 27 0 1 0 30 50Z" fill={GOLD} />{star(172, 36, .8)}
  </>,
  lantern: <>
    <path d="M100 4v18" stroke={GOLD} strokeWidth="4" /><path d="M76 42c0-12 12-20 24-22 12 2 24 10 24 22Z" fill={CAT} /><rect x="70" y="42" width="60" height="10" rx="3" fill={GOLD} />
    <path d="M74 52h52l10 34-14 42H78L64 86Z" fill={PAPER} stroke={CAT} strokeWidth="5" strokeLinejoin="round" /><path d="M100 66c10 14 14 20 14 28a14 14 0 0 1-28 0c0-8 4-14 14-28Z" fill={GOLD} />
    <path d="M100 54v10M78 128l22-18 22 18" {...line} strokeWidth={3} opacity=".5" /><rect x="72" y="128" width="56" height="12" rx="3" fill={CAT} />
    <path d="M44 60a26 26 0 1 1-18-36 20 20 0 1 0 18 36Z" fill={CAT} opacity=".45" />{star(166, 44, .9)}{star(158, 112, .6, .7)}
  </>,
  coins: <>
    {[0, 1, 2, 3].map((i) => <g key={i}><ellipse cx="62" cy={130 - i * 15} rx="32" ry="11" fill={GOLD} /><ellipse cx="62" cy={126 - i * 15} rx="32" ry="11" fill="#E7CB85" /></g>)}
    {[0, 1].map((i) => <g key={i}><ellipse cx="136" cy={130 - i * 15} rx="32" ry="11" fill={GOLD} /><ellipse cx="136" cy={126 - i * 15} rx="32" ry="11" fill="#E7CB85" /></g>)}
    <path d="M136 98V58" {...line} /><path d="M136 78c-22 0-28-14-28-26 18 0 28 10 28 26ZM136 66c0-18 10-28 28-28 0 16-8 28-28 28Z" fill={CAT} />{star(62, 40, 1)}
  </>,
  scales: <>
    <path d="M100 24v112M66 140h68M40 44h120" {...line} /><circle cx="100" cy="22" r="9" fill={GOLD} />
    <path d="M40 46 18 96M40 46l22 50M160 46l-22 50M160 46l22 50" {...line} strokeWidth={3} /><path d="M12 96h56c0 18-12 28-28 28S12 114 12 96ZM132 96h56c0 18-12 28-28 28s-28-10-28-28Z" fill={CAT} />
    <rect x="28" y="74" width="24" height="22" rx="3" fill={GOLD} /><circle cx="160" cy="84" r="12" fill={GOLD} />
  </>,
  shop: <>
    <rect x="36" y="62" width="128" height="84" fill={PAPER} stroke={CAT} strokeWidth="5" /><path d="M26 28h148l12 36H14Z" fill={CAT} />
    <path d="M62 28 52 64h24l5-36ZM119 28l5 36h24l-10-36Z" fill={PAPER} opacity=".85" /><rect x="52" y="82" width="44" height="32" rx="3" fill="var(--brand-soft-2)" /><path d="M112 146V86h34v60" fill={CAT} opacity=".8" />
    <circle cx="138" cy="118" r="3" fill={GOLD} /><path d="M58 98h32" stroke={CAT} strokeWidth="4" strokeLinecap="round" opacity=".5" />{star(184, 22, .7)}
  </>,
  noRiba: <>
    <ellipse cx="100" cy="134" rx="56" ry="9" fill={CAT} opacity=".15" /><circle cx="100" cy="76" r="50" fill={GOLD} /><circle cx="100" cy="76" r="40" fill="#E7CB85" />
    <path d="M84 94l32-36" stroke="var(--navy)" strokeWidth="7" strokeLinecap="round" /><circle cx="85" cy="62" r="7" fill="none" stroke="var(--navy)" strokeWidth="6" /><circle cx="115" cy="90" r="7" fill="none" stroke="var(--navy)" strokeWidth="6" />
    <circle cx="100" cy="76" r="62" fill="none" stroke={CAT} strokeWidth="8" /><path d="M56 32l88 88" stroke={CAT} strokeWidth="8" />
  </>,
  key: <>
    <path d="M28 76 84 30l56 46" {...line} strokeWidth={7} /><path d="M42 72v70h84V72L84 38Z" fill={PAPER} stroke={CAT} strokeWidth="5" strokeLinejoin="round" /><path d="M70 142v-34c0-8 6-12 14-14 8 2 14 6 14 14v34Z" fill={CAT} />
    <circle cx="150" cy="88" r="17" fill="none" stroke={GOLD} strokeWidth="9" /><path d="M150 106v42M150 130h14M150 144h14" stroke={GOLD} strokeWidth="8" strokeLinecap="round" />
  </>,
  partners: <>
    <circle cx="76" cy="80" r="50" fill={CAT} opacity=".8" /><circle cx="126" cy="80" r="50" fill={GOLD} opacity=".85" /><path d="M101 37a50 50 0 0 1 0 86 50 50 0 0 1 0-86Z" fill={PAPER} />
    <path d="M101 62v36M89 74l12-12 12 12" {...line} /><circle cx="54" cy="70" r="9" fill={PAPER} /><path d="M38 98c0-12 7-18 16-18s16 6 16 18Z" fill={PAPER} /><circle cx="148" cy="70" r="9" fill={PAPER} /><path d="M132 98c0-12 7-18 16-18s16 6 16 18Z" fill={PAPER} />
  </>,
  words: <>
    <path d="M22 24h96a12 12 0 0 1 12 12v38a12 12 0 0 1-12 12H60L38 106V86H22a12 12 0 0 1-12-12V36a12 12 0 0 1 12-12Z" fill={CAT} /><path d="M30 46h78M30 64h50" stroke={PAPER} strokeWidth="6" strokeLinecap="round" />
    <path d="M100 98h80a10 10 0 0 1 10 10v26a10 10 0 0 1-10 10h-4v14l-18-14h-58a10 10 0 0 1-10-10v-26a10 10 0 0 1 10-10Z" fill={PAPER} stroke={CAT} strokeWidth="5" strokeLinejoin="round" />
    <path d="M140 136c-16-9-18-16-18-20 0-9 13-11 18-2 5-9 18-7 18 2 0 4-2 11-18 20Z" fill={GOLD} />{star(160, 44, 1)}
  </>,
  hands: <>
    <circle cx="100" cy="56" r="46" fill={CAT} opacity=".12" />{star(100, 34, 1.2)}{star(62, 22, .6, .7)}{star(140, 22, .6, .7)}
    <path d="M96 134c-30-2-52-18-60-46-2-8 8-12 12-4l10 18c-4-18-6-30-4-38 2-7 10-6 11 1l5 30c6 8 16 14 26 18Z" fill={SKIN} /><path d="M104 134c30-2 52-18 60-46 2-8-8-12-12-4l-10 18c4-18 6-30 4-38-2-7-10-6-11 1l-5 30c-6 8-16 14-26 18Z" fill={SKIN_2} />
    <path d="M66 126h68l8 32H58Z" fill={CAT} />
  </>,
  journey: <>
    <path d="M160 46a30 30 0 1 1-24-30 24 24 0 1 0 24 30Z" fill={GOLD} /><path d="M0 130c40-30 70-24 100-6 34-22 68-20 100 2v34H0Z" fill={CAT} opacity=".3" /><path d="M0 146c50-18 130-18 200 0v14H0Z" fill={CAT} opacity=".7" />
    <path d="M44 134V98c0-14 12-20 20-24 8 4 20 10 20 24v36Z" fill={CAT} /><path d="M58 134v-18c0-4 3-6 6-7 3 1 6 3 6 7v18Z" fill={PAPER} /><path d="M64 74V62" stroke={GOLD} strokeWidth="3" />
    <path d="M92 118c16-40 30-56 50-66" {...line} stroke={GOLD} strokeWidth={3} strokeDasharray="2 9" />{star(26, 36, .8)}{star(92, 26, .6, .7)}{star(182, 88, .6)}
  </>,
  book: <svg x="4" y="12" width="192" height="138" viewBox="0 0 220 150"><QuranRehal /></svg>,
  mosque: <svg x="0" y="36" width="200" height="104" viewBox="0 0 320 150"><MosqueSkyline /></svg>,
  award: <>
    <rect x="20" y="22" width="160" height="108" rx="6" fill={PAPER} stroke={CAT} strokeWidth="5" /><rect x="32" y="34" width="136" height="84" fill="none" stroke={GOLD} strokeWidth="2" />
    <path d="M62 56h76M74 72h52" stroke={CAT} strokeWidth="6" strokeLinecap="round" opacity=".55" /><path d="M50 96h44" stroke={CAT} strokeWidth="4" strokeLinecap="round" opacity=".35" />
    <path d="M126 112l-8 40 18-10 18 10-8-40Z" fill={CAT} /><circle cx="136" cy="102" r="20" fill={GOLD} /><path d="M127 102l6 7 13-14" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
  </>,
};

export function Scene({ name, className }: { name: SceneName; className?: string }) {
  return <svg viewBox="0 0 200 160" className={className} aria-hidden>{SCENES[name]}</svg>;
}

/** Panel bergambar satu pertemuan/kelas: huruf untuk Tahsin, adegan untuk Agama Islam dan uji capaian. */
export function LessonArt({ program, title, hint, className }: { program: string; title: string; hint?: string | null; className?: string }) {
  const glyph = lessonGlyph(program, title);
  const category: Category = program === "tahsin" ? "tahsin" : categoryFor(title, hint) ?? "pai";
  return (
    <div style={categoryStyle(category)} className={cx("relative isolate grid place-items-center overflow-hidden bg-[var(--cat-soft)] [container-type:inline-size]", className)} aria-hidden>
      <div className="khatam absolute inset-0 -z-10 opacity-60" />
      <ArchLine className="absolute bottom-0 left-1/2 -z-10 h-[112%] -translate-x-1/2 text-[var(--cat)] opacity-30" />
      {glyph ? <span dir="rtl" className="whitespace-nowrap font-[family-name:var(--font-naskh)] text-[clamp(1.25rem,20cqw,7.5rem)] leading-[1.7] text-[var(--cat)]">{glyph}</span>
        : <Scene name={lessonScene(title)} className="h-[68%] max-h-60 w-[72%]" />}
    </div>
  );
}

type Who = { kind: "m" | "f"; tone?: string };
/** Figur setengah badan untuk ubin panggilan video (tanpa wajah). */
export function Person({ kind, tone = "var(--blue)", className }: Who & { className?: string }) {
  return (
    <svg viewBox="0 0 120 100" className={className} aria-hidden>
      {kind === "m" ? <>
        <path d="M18 100c0-26 16-38 42-38s42 12 42 38Z" fill={tone} /><path d="M50 62l10 13 10-13" fill="#FFFFFF" /><rect x="54" y="48" width="12" height="17" rx="4" fill={SKIN_2} />
        <circle cx="60" cy="36" r="19" fill={SKIN} /><path d="M41 30c0-18 38-18 38 0v3H41Z" fill="var(--navy)" /><path d="M41 31h38" stroke={GOLD} strokeWidth="4" />
      </> : <>
        <path d="M16 100c0-28 16-42 44-42s44 14 44 42Z" fill={tone} /><path d="M33 42c0-36 54-36 54 0 0 20-6 36-27 42-21-6-27-22-27-42Z" fill={tone} stroke="#FFFFFF" strokeOpacity=".25" strokeWidth="2" /><ellipse cx="60" cy="38" rx="14" ry="17" fill={SKIN} />
        <path d="M46 30c4-9 24-9 28 0" fill="none" stroke={GOLD} strokeWidth="3" strokeLinecap="round" />
      </>}
    </svg>
  );
}

const Tile = ({ who, name, className }: { who: Who; name?: string; className?: string }) => (
  <div className={cx("relative flex items-end justify-center overflow-hidden rounded-xl bg-brand-soft-2", className)}>
    <Person {...who} className="h-[88%] w-full" />
    {name && <span className="absolute bottom-1.5 left-1.5 rounded-md bg-deep/85 px-2 py-0.5 text-xs font-semibold text-deep-ink">{name}</span>}
  </div>
);

/** Jendela kelas Zoom: huruf di papan, pengajar, dan peserta. Ilustrasi, bukan tangkapan layar. */
export function ClassWindow({ className }: { className?: string }) {
  return (
    <div className={cx("rounded-4xl bg-deep p-3 text-deep-ink shadow-2xl sm:p-4", className)} role="img" aria-label="Ilustrasi trial lewat Zoom: pengajar mencontohkan huruf ba, peserta menirukan">
      <div className="flex items-center justify-between px-1 pb-3 text-sm font-semibold"><span>Trial bersama pengajar</span><span className="flex gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-white/25" /><i className="h-2.5 w-2.5 rounded-full bg-white/25" /><i className="h-2.5 w-2.5 rounded-full bg-accent" /></span></div>
      <div className="grid grid-cols-[1.5fr_1fr] gap-2.5 sm:gap-3">
        <div className="relative row-span-2 grid min-h-60 place-items-center overflow-hidden rounded-xl bg-accent-soft text-ink sm:min-h-72">
          <div className="khatam absolute inset-0 opacity-70" />
          <div className="relative text-center">
            <span dir="rtl" className="block font-[family-name:var(--font-naskh)] text-8xl leading-[1.7] text-brand sm:text-9xl sm:leading-[1.7]">بَ</span>
            <span className="text-sm font-semibold">Dengarkan, lalu tirukan</span>
            <span className="mt-3 flex h-8 items-center justify-center gap-1">{[10, 18, 28, 16, 32, 22, 12, 26, 18, 30, 14, 8].map((h, i) => <i key={i} className="w-1 rounded-full bg-accent" style={{ height: h }} />)}</span>
          </div>
        </div>
        <Tile who={{ kind: "m", tone: "var(--navy)" }} name="Pengajar" /><Tile who={{ kind: "m" }} name="Kamu" />
      </div>
      <div className="flex justify-center gap-2.5 pt-3">{(["mic", "chat", "users"] as const).map((n) => <span key={n} className="grid h-9 w-9 place-items-center rounded-full bg-white/12"><Icon name={n} size={17} /></span>)}</div>
    </div>
  );
}

const TONES = ["var(--blue)", "var(--cat-sirah)", "var(--cat-adab)", "var(--cat-fikih)", "var(--navy)", "var(--cat-tadabbur)"];
/** Ubin peserta untuk kartu pilihan belajar: berdua, kelompok, atau privat. */
export function CallTiles({ mode, className }: { mode: "trial" | "group" | "private"; className?: string }) {
  if (mode === "group") return (
    <div className={cx("grid grid-cols-3 gap-2 bg-brand-soft p-4", className)} aria-hidden>{TONES.map((tone, i) => <Tile key={i} who={{ kind: "f", tone }} className="h-full min-h-0 bg-surface" />)}</div>
  );
  const kind = mode === "trial" ? "m" : "f";
  return (
    <div className={cx("relative grid grid-cols-2 gap-2 p-4", mode === "trial" ? "bg-accent-soft" : "bg-brand-soft", className)} aria-hidden>
      <Tile who={{ kind, tone: "var(--navy)" }} className="h-full min-h-0 bg-surface" /><Tile who={{ kind, tone: mode === "trial" ? "var(--blue)" : "var(--cat-adab)" }} className="h-full min-h-0 bg-surface" />
      <span className="absolute left-1/2 top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-brand text-brand-ink shadow-md"><Icon name={mode === "trial" ? "chat" : "calendar"} size={22} /></span>
    </div>
  );
}

/** Kelas berurutan sebagai anak tangga (langkah "Pilih kelas"). */
export function Ladder({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 160" className={className} aria-hidden>
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={10 + i * 31} y={128 - i * 19} width="27" height={32 + i * 19} rx="4" fill="var(--brand)" opacity={i === 1 ? 1 : .22 + i * .04} />)}
      <path d="M54 100V66" stroke={GOLD} strokeWidth="4" strokeLinecap="round" /><path d="M54 66h30l-8 10 8 10H54Z" fill={GOLD} />{star(176, 12, .8)}
    </svg>
  );
}

