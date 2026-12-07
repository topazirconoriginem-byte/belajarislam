/**
 * Kamus istilah: setiap istilah Arab/khas pesantren di UI publik & peserta harus bisa dijelaskan.
 * `latin` = bentuk tulisan latin/pelafalan; `meaning` = arti dalam bahasa sehari-hari.
 */
export type GlossaryEntry = { term: string; latin?: string; ar?: string; meaning: string };

export const GLOSSARY = {
  talaqqi: { term: "Talaqqi", ar: "تَلَقِّي", meaning: "Belajar langsung dari guru: guru membacakan, murid menirukan, lalu bacaannya dikoreksi." },
  tahsin: { term: "Tahsin", ar: "تَحْسِين", meaning: "Memperbaiki dan memperindah bacaan Al-Qur'an agar sesuai kaidah." },
  tajwid: { term: "Tajwid", ar: "تَجْوِيد", meaning: "Aturan cara membaca Al-Qur'an dengan benar, misalnya kapan berdengung atau dipanjangkan." },
  setoran: { term: "Setoran", meaning: "Rekaman bacaanmu yang dikirim untuk didengar dan dikoreksi pengajar." },
  musyrif: { term: "Musyrif / Musyrifah", ar: "مُشْرِف", meaning: "Pengajar senior yang mengawasi mutu pengajar dan menyetujui kelulusan." },
  ustadz: { term: "Ustadz / Ustadzah", ar: "أُسْتَاذ", meaning: "Sebutan untuk guru laki-laki (ustadz) atau perempuan (ustadzah)." },
  syahadah: { term: "Syahadah", ar: "شَهَادَة", meaning: "Sertifikat penyelesaian satu level di ilmuone (bukan ijazah formal)." },
  munaqasyah: { term: "Munaqasyah", ar: "مُنَاقَشَة", meaning: "Ujian kenaikan level: kamu membaca, pengajar menilai, musyrif menyetujui." },
  makhraj: { term: "Makhraj (makharijul huruf)", ar: "مَخْرَج", meaning: "Tempat keluarnya bunyi huruf — dari tenggorokan, lidah, bibir, atau hidung." },
  sifat: { term: "Sifat huruf", ar: "صِفَات", meaning: "Karakter bunyi huruf, misalnya tebal-tipis, berdesis, atau memantul." },
  mad: { term: "Mad", ar: "مَدّ", meaning: "Bacaan panjang. Mad thabi'i dibaca dua ketukan." },
  ghunnah: { term: "Ghunnah", ar: "غُنَّة", meaning: "Dengung dari rongga hidung, biasanya pada huruf nun dan mim." },
  qalqalah: { term: "Qalqalah", ar: "قَلْقَلَة", meaning: "Bunyi memantul pada huruf ق ط ب ج د saat mati." },
  waqaf: { term: "Waqaf & ibtida'", ar: "وَقْف", meaning: "Tahu di mana berhenti dan dari mana memulai lagi tanpa merusak makna." },
  tilawah: { term: "Tilawah", ar: "تِلَاوَة", meaning: "Membaca Al-Qur'an dengan tartil dan berkesinambungan." },
  tartil: { term: "Tartil", ar: "تَرْتِيل", meaning: "Membaca dengan tenang, jelas, dan sesuai tajwid." },
  hijaiyah: { term: "Huruf hijaiyah", meaning: "Huruf-huruf Arab, dari alif sampai ya." },
  harakat: { term: "Harakat", meaning: "Tanda baca vokal pada huruf Arab: fathah (a), kasrah (i), dhammah (u)." },
  ikhwan: { term: "Ikhwan / Akhwat", ar: "إِخْوَان / أَخَوَات", meaning: "Kelompok belajar laki-laki (ikhwan) atau perempuan (akhwat). Dipakai agar pengajar sesama jenis." },
  wali: { term: "Wali", meaning: "Orang tua atau wali sah dari peserta remaja (13–17 tahun) atau anak (3–6 tahun)." },
  akidah: { term: "Akidah", ar: "عَقِيدَة", meaning: "Keyakinan dasar seorang muslim: tentang Allah, para nabi, malaikat, dan hari akhir." },
  fiqh: { term: "Fiqh", ar: "فِقْه", meaning: "Ilmu tentang tata cara ibadah dan aturan Islam dalam kehidupan sehari-hari." },
  muamalah: { term: "Muamalah", ar: "مُعَامَلَة", meaning: "Aturan Islam dalam hubungan antarmanusia, terutama urusan harta seperti jual beli dan utang." },
  tahfidz: { term: "Tahfidz", ar: "تَحْفِيظ", meaning: "Menghafal Al-Qur'an, biasanya dimulai dari surat-surat pendek juz 30." },
  thaharah: { term: "Thaharah", ar: "طَهَارَة", meaning: "Bersuci: wudhu, mandi wajib, tayamum, dan membersihkan najis." },
  asbabun_nuzul: { term: "Asbabun nuzul", ar: "أَسْبَابُ النُّزُول", meaning: "Peristiwa atau sebab yang melatarbelakangi turunnya suatu ayat." },
  rubrik: { term: "Rubrik", meaning: "Daftar kemampuan yang dinilai, masing-masing dengan skor 1 (belum) sampai 4 (mahir)." },
  murattal: { term: "Murattal", ar: "مُرَتَّل", meaning: "Rekaman bacaan Al-Qur'an oleh qari, untuk ditiru." },
  msi: { term: "Mushaf Standar Indonesia", meaning: "Standar penulisan Al-Qur'an yang ditetapkan Kementerian Agama RI." },
  privat: { term: "Privat", meaning: "Belajar berdua dengan pengajar, jadwal dipilih sendiri." },
} satisfies Record<string, GlossaryEntry>;

export type GlossaryKey = keyof typeof GLOSSARY;
