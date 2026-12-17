import type { SupabaseClient } from "@supabase/supabase-js";
import { segmentOn } from "./features";

/**
 * Peta silabus (docs/PLAN_Silabus_Mengajar.md §1). Sumber kebenaran: tabel `syllabus_topics`
 * (migrasi 0022). Daftar statis di bawah hanya cadangan bila database tidak terjangkau
 * (mis. build tanpa env) agar halaman publik tetap tampil.
 */
export type SyllabusComponent = { title: string; summary: string; topics: string[] };
export type SyllabusPillar = { slug: string; title: string; tagline: string; components: SyllabusComponent[] };

export const SYLLABUS: SyllabusPillar[] = [
  {
    slug: "tahsin",
    title: "Tahsin Al-Qur'an",
    tagline: "Dari mengenal huruf sampai membaca dengan tajwid yang benar.",
    components: [
      { title: "Mengenal huruf hijaiyah", summary: "Bentuk dan bunyi 28 huruf, dari alif sampai ya.", topics: ["Bentuk huruf", "Bunyi huruf", "Huruf yang mirip"] },
      { title: "Mengenal harakat", summary: "Fathah, kasrah, dhammah, tanwin, sukun, dan tasydid.", topics: ["Harakat & tanwin", "Sukun & tasydid", "Membaca bersambung"] },
      { title: "Makhraj & sifat huruf", summary: "Dari mana bunyi huruf keluar dan bagaimana karakternya.", topics: ["Tempat keluar huruf", "Tebal-tipis huruf", "Sifat huruf"] },
      {
        title: "Tajwid",
        summary: "Aturan membaca, dipelajari bab demi bab.",
        topics: ["Nun sukun & tanwin", "Mim sukun", "Ghunnah", "Lam ta'rif", "Mad", "Qalqalah", "Ra & lam jalalah", "Waqaf & ibtida'", "Bacaan gharib", "Musykilat (lafal rawan keliru)"],
      },
    ],
  },
  {
    slug: "pai",
    title: "Agama Islam",
    tagline: "Dasar-dasar iman, ibadah, muamalah, dan adab.",
    components: [
      { title: "Akidah & akhlak", summary: "Mengenal Allah, rukun Islam & iman, serta adab sehari-hari.", topics: ["Rukun Islam", "Rukun iman", "Mengenal nabi & malaikat", "Sifat wajib, mustahil & jaiz bagi Allah", "Asmaul husna", "Adab harian", "Kalimat thayyibah"] },
      { title: "Fiqh ibadah", summary: "Tata cara ibadah wajib dan sunnah.", topics: ["Thaharah (bersuci)", "Shalat & niat shalat fardhu", "Puasa", "Zakat"] },
      { title: "Fiqh muamalah", summary: "Aturan Islam dalam urusan harta sehari-hari.", topics: ["Prinsip halal-haram", "Jual beli", "Sewa-menyewa", "Utang piutang", "Kerja sama usaha", "Infak, sedekah, wakaf"] },
      { title: "Hafalan surat", summary: "Juz 30 dan surat pilihan, dihafal bertahap.", topics: ["Juz 30", "Surat pilihan"] },
      { title: "Doa harian", summary: "Doa untuk aktivitas sehari-hari.", topics: ["Doa tidur & bangun tidur", "Doa masuk & keluar masjid", "Doa keluar & masuk rumah", "Doa sesudah shalat", "Doa perlindungan & keselamatan", "Dzikir pagi & petang"] },
      { title: "Qur'an & hadits tematik", summary: "Memahami makna ayat dan hadits pilihan beserta kisah turunnya.", topics: ["Turunnya Al-Qur'an", "Makna surat & asbabun nuzul (mis. Al-Fil)", "Berbakti pada orang tua", "Isra Mi'raj", "Ayat kewajiban puasa Ramadhan", "Ayat kewajiban zakat", "Sejarah pembukuan Al-Qur'an"] },
      { title: "Kisah nabi & sejarah Islam", summary: "Kisah teladan para nabi dan perjalanan umat Islam.", topics: ["Nabi ulul azmi", "Bulan hijriyah"] },
    ],
  },
];

export const syllabusFor = (slug: string, list: SyllabusPillar[] = SYLLABUS) => list.find((p) => p.slug === slug);

export type TopicRow = {
  id: string; parent_id: string | null; code: string; title: string; summary: string | null; node_type: "pillar" | "component" | "subcomponent" | "topic";
  segments: string[]; depth_note: Record<string, string>; sort_order: number; active: boolean;
};

const bySort = (a: TopicRow, b: TopicRow) => a.sort_order - b.sort_order || a.title.localeCompare(b.title);

/** Susun baris datar menjadi pilar → kelompok tampil → topik. Komponen bersubkomponen ditampilkan per subkomponen. */
export function buildPillars(rows: TopicRow[]): SyllabusPillar[] {
  const kids = (id: string) => rows.filter((r) => r.parent_id === id && r.active).sort(bySort);
  return rows.filter((r) => r.node_type === "pillar" && r.active).sort(bySort).map((p) => ({
    slug: p.code, title: p.title, tagline: p.summary ?? "",
    components: kids(p.id).flatMap((c) => {
      const subs = kids(c.id).filter((x) => x.node_type === "subcomponent");
      const groups = subs.length ? subs : [c];
      return groups.map((g) => ({ title: g.title, summary: g.summary ?? "", topics: kids(g.id).filter((t) => t.node_type === "topic").map((t) => t.title) }));
    }).filter((g) => g.topics.length),
  }));
}

/** Topik untuk segmen yang sedang dilayani (kosong = semua segmen). */
const taught = (r: TopicRow) => !r.segments.length || r.segments.some(segmentOn);

/** Silabus publik dari database (cadangan statis bila gagal). */
export async function getPublicSyllabus(sb: SupabaseClient): Promise<SyllabusPillar[]> {
  try {
    const [{ data, error }, { data: ids }] = await Promise.all([
      sb.from("syllabus_topics").select("id, parent_id, code, title, summary, node_type, segments, depth_note, sort_order, active").eq("active", true),
      sb.rpc("rpc_taught_topics"),
    ]);
    if (error || !data?.length || !ids?.length) return SYLLABUS;
    const inLevels = new Set(ids as string[]); // topik yang diajarkan di level terbit
    const built = buildPillars((data as TopicRow[]).filter((r) => taught(r) && (r.node_type !== "topic" || inLevels.has(r.id))));
    return built.length ? built : SYLLABUS;
  } catch {
    return SYLLABUS;
  }
}

export type TopicOption = { id: string; title: string; group: string };

/** Topik daun untuk pemilih (rencana sesi, materi), dikelompokkan per komponen/subkomponen. */
export async function topicOptions(sb: SupabaseClient): Promise<TopicOption[]> {
  const { data } = await sb.from("syllabus_topics").select("id, parent_id, code, title, summary, node_type, segments, depth_note, sort_order, active").eq("active", true);
  const rows = ((data ?? []) as TopicRow[]).filter(taught);
  const by = new Map(rows.map((r) => [r.id, r]));
  return rows.filter((r) => r.node_type === "topic").sort((a, b) => a.code.localeCompare(b.code)).map((t) => {
    const parent = t.parent_id ? by.get(t.parent_id) : undefined;
    return { id: t.id, title: t.title, group: parent?.title ?? "" };
  });
}

export const MEMO_STATUS = ["belum", "proses", "lancar", "mutqin"] as const;
export type MemoStatus = (typeof MEMO_STATUS)[number];
export const MEMO_LABEL: Record<MemoStatus, string> = { belum: "Belum", proses: "Sedang menghafal", lancar: "Lancar", mutqin: "Mutqin" };
export const COLLECTION_LABEL: Record<string, string> = { doa: "Doa harian", juz30: "Juz 30", pilihan: "Surat pilihan" };
