# ilmuone — Design System (implementasi)

Ringkasan cara board **"IlmuOne Design System — Master Asset Library"** diterapkan di kode. Sumber kebenaran token:
`src/app/globals.css`. Galeri komponen tidak disimpan di repo; cek visual lewat halaman yang memakainya.

## Arsitektur

```
Token primitif (--navy, --blue, --gold, --cream, --neutral-*, --success/--warning/--error/--info-500)
  → token semantik (--ink, --brand, --cta, --surface, --ok/--warn/--danger/--info, --cat-*) + mode gelap + konteks .bg-deep
    → utilitas Tailwind (bg-surface, text-ink, bg-cta, rounded-3xl, shadow-sm, …)
      → primitif   src/components/ui.tsx        (buttonClass, Card, Badge, Tag, Field, Switch/Checkbox/Radio,
                                                  Avatar, Notice, Empty/ErrorState/SuccessState/OfflineState,
                                                  Spinner, Skeleton, Stat, Meter, Table)
      → brand      src/components/icons.tsx      (Logo, LogoLockup, LogoSymbol, LogoMonogram, LogoMark,
                                                  LogoFavicon, ikon UI & Islami + <Icon name>), src/lib/brand.ts
      → motif      src/components/motifs.tsx     (Star8, Nuqta, ArchFrame, ArchLine, Divider, CornerOrnament, PatternBg)
      → kategori   src/components/category.tsx   (CategoryBadge, categoryFor, categoryStyle)
      → belajar    src/components/learning.tsx   (CourseCover, CourseCard, LessonList, ProgressRing, StatusLegend)
      → konten     src/components/content.tsx    (AyatCard, HadisCard, DoaCard, QuoteCard, SourceNote)
      → ilustrasi  src/components/illustrations.tsx (LearnerMale/Female, QuranRehal, MosqueSkyline, HeroMosqueArch)
      → audio      src/components/audio-player.tsx
        → pola (primary-action.tsx, tabs.tsx, nav-links.tsx, bottom-nav.tsx, hero-quiz.tsx) → halaman
```

Halaman **tidak** memakai hex. Hex hanya boleh di token (`globals.css`), aset vektor (`icons.tsx`, `illustrations.tsx`,
`brand.ts`), template email, gambar OG/apple-icon, `themeColor`, dan logo pihak ketiga (tombol Google).

## Warna (palet board)

| Token semantik | Terang | Peran |
|---|---|---|
| `ink` | navy `#0B2545` | teks utama, judul, tombol `primary` |
| `ink-2` | `#1E3A5F` | teks sekunder kuat, nav |
| `muted` | neutral-700 `#475569` | teks pendukung (AA di atas putih & blue-50) |
| `brand` / `cta` | blue `#2563EB` (hover `#1D4ED8`) | tautan, ikon, progres; `cta` = **satu** aksi utama per layar |
| `brand-soft` / `brand-soft-2` | blue-50 `#EFF6FF` / blue-100 `#DBEAFE` | permukaan informasi, hover, status aktif |
| `accent` | gold `#C8A33B` | dekoratif saja (nuqta, bintang, cincin progres) — jangan untuk teks di latar terang |
| `sand` / `accent-soft` | cream `#FAF7EE` | latar hangat |
| `bg` / `surface` / `line` | `#F8FAFC` / `#FFFFFF` / `#E2E8F0` | latar halaman / kartu / garis |
| `ok` `warn` `danger` `info` | `#15803D` `#B45309` `#B91C1C` `#0369A1` | **teks** status (turunan gelap agar AA) |
| `*-line` | `#16A344` `#F59E0B` `#EF4444` `#0EA5E9` | hex board untuk ikon/isian/garis status |
| `*-soft` | tint 100 | latar `Notice`/`Badge` |
| `--cat-{tahsin,tajwid,fikih,aqidah,sirah,adab,tadabbur}` (+ `-soft`) | — | badge kategori: tint lembut + warna ikon; label tetap `text-ink` |

**Permukaan navy** (`bg-deep`): CSS men-scope ulang `--cta` menjadi putih + teks navy dan `--logo-*` ke versi reverse,
sehingga tombol `cta` dan `<Logo>` otomatis benar di hero/footer/`PrimaryAction`. Mode gelap: `html[data-theme="dark"]`.

## Tipografi

Manrope (h1–h4, `font-display`) + Inter (isi/UI, `font-sans`), via `next/font` di `src/app/layout.tsx`. Isi 16px/1.6.
- **Ayat Al-Qur'an** → `.quran` (font MSI/LPMQ, cadangan Noto Naskh/Amiri; RTL; `2rem × --quran-scale`, line-height 2.4).
- **Doa, hadis, kutipan Arab** → `.arabic` (Amiri, 1.75rem, line-height 2.1).
- Keduanya **wajib** disertai sumber (`SourceNote`; prop `source` di `AyatCard`/`HadisCard`/`DoaCard` wajib).

## Radius, bayangan, jarak

Skala radius Tailwind dipetakan ulang: `rounded-lg` 8px (tombol/input), `rounded-2xl` 12px (kartu standar),
`rounded-3xl` 16px (kartu besar, `CourseCard`), `rounded-4xl` 24px (hero). `rounded-full` hanya badge/avatar/status.
Bayangan: `shadow-sm` (kartu), `shadow-md/lg` (hover/dropdown), `shadow-xl` (modal). Kontainer halaman:
`mx-auto max-w-7xl px-4 sm:px-6 lg:px-8`.

## Tombol (`buttonClass`)

| Varian | Pakai untuk |
|---|---|
| `cta` | satu aksi utama per layar (biru) |
| `primary` | aksi bobot tinggi yang tidak boleh menyaingi `cta` (navy) — mis. "Daftar" di header |
| `secondary` | aksi pendamping (garis) |
| `link` | tersier, "Lihat selengkapnya →" |
| `ghost`, `danger` | utilitas |

## Logo & ikon aplikasi

`<Logo tone="default|light|mono|gold">` (wordmark vektor; otomatis reverse di `.bg-deep`/mode gelap), `LogoLockup`,
`LogoSymbol` (i + nuqta), `LogoMonogram` ("io"), `LogoMark` (app icon: ubin navy, "i" putih, nuqta emas),
`LogoFavicon`. Aset statis di `public/brand/` (logo, reverse, mono, gold, symbol, monogram, mark, mark-maskable,
favicon, notification-icon); favicon `src/app/icon.svg`, `src/app/apple-icon.tsx`, `src/app/opengraph-image.tsx`.
Jangan diregangkan, diputar, diberi bayangan/gradien, atau diwarnai di luar varian di atas.

## Motif, ikon, ilustrasi

- Motif: bintang delapan (`Star8`, pola `public/pattern-khatam.svg` via `.khatam`/`PatternBg`), nuqta emas, lengkung
  arch. Arch/masjid hanya di hero, sampul kelas, panel auth, sertifikat — tidak di dashboard.
- Ikon: outline, stroke 2px, ujung membulat, grid 24. Dari client component pakai `<Icon name="…">` (registry `ICONS`).
- Ilustrasi: SVG flat, tanpa detail wajah, warna dari token (ikut mode gelap), geometri dibulatkan.
- Sampul kelas: tidak ada kolom gambar — `CourseCover` menggenerate tint kategori + pola + arch + ikon.

## Komponen belajar

- `CourseCard`: satu aksi; metadata opsional (prop kosong = tidak tampil, **jangan mengarang** rating/"Populer").
- Progres dua sumbu (Keterlibatan vs Penguasaan, `fn_class_progress`) **tidak** digabung: `CourseCard.progress` /
  `ProgressRing` untuk satu sumbu, sumbu lain di `footer`/teks.
- `LessonList`: status `done | current | todo | locked` (+ `aria-current="step"`).

## Keadaan

- Kosong: `<Empty title action>` (ilustrasi `QuranRehal`) — judul manusiawi + arahan + satu aksi.
- Galat: `<ErrorState>`; boundary `src/app/(app)/error.tsx`; 404 `src/app/not-found.tsx`.
- Berhasil / luring: `<SuccessState>`, `<OfflineState>`. Memuat: `<Skeleton>`, `<Spinner>`, `src/app/(app)/loading.tsx`.

## Aksesibilitas

Teks ≥ 4.5:1 (status memakai turunan gelap), fokus terlihat 2px biru (emas di permukaan navy), target sentuh ≥ 44px,
navigasi menandai halaman aktif (`aria-current`), kontrol formulir memakai input native, `prefers-reduced-motion`
dihormati (shimmer/spinner/transisi).
