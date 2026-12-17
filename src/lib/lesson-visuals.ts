/**
 * Huruf & tanda baca penanda pertemuan Tahsin di halaman publik. Bukan potongan ayat.
 * Kuncinya judul pertemuan/kelas di docs/SILABUS_Dewasa.md; judul yang diubah admin kembali memakai ikon.
 */
const TAHSIN: Record<string, string> = {
  // kelas
  "Pemula 1": "ا ب ت", "Pemula 2": "ـبـ ـتـ", "Menengah 1": "نْ", "Menengah 2": "مْ", "Akhir 1": "ـَا", "Akhir 2": "رَ رِ",
  // Pemula 1
  "Huruf hijaiyah tunggal": "ا ب ت", "Fathah, kasrah, dhammah": "بَ بِ بُ", "Dasar makhraj": "ع ح خ", "Takrar & uji capaian": "بَ تِ ثُ",
  // Pemula 2
  "Huruf bersambung": "بـ ـبـ ـب", "Tanwin, sukun & tasydid": "بً بْ بّ", "Dasar sifat huruf": "ص س",
  // Menengah
  "Izhar halqi & idgham": "نْ ع", "Iqlab & ikhfa' haqiqi": "نْ ب", "Ghunnah musyaddadah": "نّ مّ", "Hukum mim sukun": "مْ ب", "Lam ta'rif": "الـ", "Latihan gabungan": "نْ مْ",
  // Akhir
  "Mad thabi'i": "ـَا ـُو", "Mad far'i karena hamzah": "ـَا ء", "Mad far'i karena sukun": "ـَا ـْ", "Qalqalah": "قْ طْ", "Ra' tebal & tipis": "رَ رِ", "Lam jalalah & latihan ra'": "لَ لِ",
};

export const lessonGlyph = (program: string, title: string): string | null => (program === "tahsin" ? TAHSIN[title] ?? null : null);

export type SceneName = "light" | "prophets" | "water" | "rug" | "moon" | "lantern" | "coins" | "scales" | "shop" | "noRiba" | "key" | "partners" | "words" | "hands" | "journey" | "book" | "mosque" | "award";

/** Judul pertemuan → adegan. Urutan penting: aturan pertama yang cocok dipakai. */
const SCENE_RULES: [RegExp, SceneName][] = [
  [/^uji capaian/i, "award"], [/rasul|ulul azmi/i, "prophets"], [/sifat-sifat|asmaul/i, "book"], [/malaikat/i, "light"], [/rukun islam|rukun iman/i, "mosque"],
  [/wudhu|tayamum|mandi|najis/i, "water"], [/shalat/i, "rug"], [/hijriah/i, "moon"], [/puasa/i, "lantern"], [/riba/i, "noRiba"], [/ijarah|sewa/i, "key"],
  [/syirkah|mudharabah/i, "partners"], [/utang|qard|infak|wakaf|zakat/i, "coins"], [/halal/i, "scales"], [/jual beli/i, "shop"], [/isra/i, "journey"],
  [/adab|thayyibah/i, "words"], [/hafalan|turunnya|asbabun|gharib|musykilat|waqf|ibtida|ayat/i, "book"], [/doa|dzikir/i, "hands"], [/uji capaian/i, "award"],
];
export const lessonScene = (title: string): SceneName => SCENE_RULES.find(([re]) => re.test(title))?.[1] ?? "book";

/** Pertemuan (indeks) yang mewakili tiap kelas Agama Islam di sampul kartunya. */
const PAI_COVER: Record<string, number> = { "Pemula 1": 0, "Pemula 2": 3, "Menengah 1": 2, "Menengah 2": 0, "Akhir 1": 1, "Akhir 2": 1 };
export const coverTitle = (program: string, name: string, sessions: { title: string }[]) =>
  program === "tahsin" ? name : sessions[PAI_COVER[name] ?? 0]?.title ?? name;

export const TIERS = ["Pemula", "Menengah", "Akhir"] as const;
/** "Menengah 2" → "Menengah" */
export const tierOf = (name: string) => TIERS.find((t) => name.startsWith(t)) ?? "Pemula";
/** Gambaran tiap tingkat (docs/SILABUS_Dewasa.md §2–4). */
export const TIER_INTRO: Record<string, Record<(typeof TIERS)[number], string>> = {
  tahsin: {
    Pemula: "Untuk yang belum kenal huruf atau masih terbata-bata. Mulai dari huruf tunggal sampai membaca ayat pendek.",
    Menengah: "Untuk yang sudah bisa membaca, tetapi tajwidnya belum rapi. Hukum bacaan langsung dipraktikkan pada ayat.",
    Akhir: "Untuk yang sudah menguasai tajwid terapan. Menyempurnakan panjang bacaan, tempat berhenti, dan bacaan khusus.",
  },
  pai: {
    Pemula: "Dasar yang dipakai setiap hari: rukun iman, bersuci, shalat, puasa, dan zakat.",
    Menengah: "Akhlak dan muamalah sehari-hari, ditambah hafalan surah pendek dan doa harian.",
    Akhir: "Muamalah lanjutan, hafalan pilihan, dan mengenal bagaimana Al-Qur'an diturunkan dan dikumpulkan.",
  },
};

/** Bidang belajar per program (docs/SILABUS_Dewasa.md §3–4). */
export const PROGRAM_AREAS: Record<string, { title: string; body: string; category: "tahsin" | "tajwid" | "tadabbur" | "aqidah" | "fikih" | "adab" | "sirah"; icon?: "wallet" | "doa"; levels: string }[]> = {
  tahsin: [
    { title: "Huruf & harakat", body: "Huruf tunggal dan bersambung, fathah-kasrah-dhammah, tanwin, sukun, tasydid, dasar makhraj dan sifat huruf.", category: "tahsin", levels: "Pemula" },
    { title: "Tajwid terapan", body: "Nun sukun dan tanwin, ghunnah, mim sukun, dan lam ta'rif, langsung dipraktikkan pada ayat.", category: "tajwid", levels: "Menengah" },
    { title: "Tajwid lanjutan", body: "Mad, qalqalah, ra' tebal-tipis, waqf dan ibtida', sampai bacaan gharib dan musykilat.", category: "tadabbur", levels: "Akhir" },
  ],
  pai: [
    { title: "Akidah & akhlak", body: "Rukun Islam dan iman, malaikat, rasul, sifat Allah, asmaul husna, adab harian, dan kalimat thayyibah.", category: "aqidah", levels: "Pemula 1, Menengah 1" },
    { title: "Fiqh ibadah", body: "Bersuci, wudhu, tayamum, mandi wajib, praktik shalat fardhu, serta dasar puasa dan zakat.", category: "fikih", levels: "Pemula" },
    { title: "Fiqh muamalah", body: "Halal-haram, jual beli, larangan riba, sewa-menyewa, utang piutang, syirkah, infak, sedekah, dan wakaf.", category: "tajwid", icon: "wallet", levels: "Menengah, Akhir 1" },
    { title: "Hafalan & doa", body: "Surah pendek Juz 'Amma, doa harian, doa perlindungan, dan dzikir pagi-petang.", category: "adab", icon: "doa", levels: "Menengah 2, Akhir" },
    { title: "Ulumul Qur'an & sirah", body: "Dalil ibadah, Isra Mi'raj, turunnya dan kodifikasi Al-Qur'an, serta asbabun nuzul.", category: "sirah", levels: "Menengah 2, Akhir 2" },
  ],
};
