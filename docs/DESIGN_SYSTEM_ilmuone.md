# ilmuone — Design System (implementasi)

Ringkasan cara guideline UI/UX ilmuone diterapkan di kode. Sumber kebenaran token: `src/app/globals.css`.

## Arsitektur

```
Token primitif (--navy-900, --blue-600, --gold-500, …)
  → token semantik (--ink, --brand, --cta, --surface, …) + mode gelap + konteks .bg-deep
    → utilitas Tailwind (bg-surface, text-ink, bg-cta, rounded-3xl, shadow-sm, …)
      → primitif (src/components/ui.tsx: Button/buttonClass, Card, Badge, Tag, Field, Notice,
        Empty, ErrorState, Skeleton, Stat, Meter, Table)
        → pola (primary-action.tsx, tabs.tsx, nav-links.tsx, bottom-nav.tsx, hero-quiz.tsx)
          → halaman
```

Halaman **tidak** memakai hex. Ubah warna di token, bukan di halaman.

## Warna

| Token semantik | Terang | Peran |
|---|---|---|
| `ink` | navy-900 `#172B4D` | teks utama, judul |
| `ink-2` | navy-700 `#25456F` | teks sekunder kuat, nav |
| `muted` | `#5B6473` | teks pendukung (gray-500 diturunkan satu tingkat agar AA di atas blue-100) |
| `brand` | blue-600 `#1E5AA8` | tautan, ikon, progres, status aktif |
| `brand-soft` | blue-100 `#EAF2FF` | permukaan informasi, hover |
| `cta` | blue-600 | **satu** aksi utama per layar |
| `accent` | gold-500 `#D4AF5A` | aksen dekoratif saja (±5%) — jangan untuk teks di latar terang |
| `sand` / `accent-soft` | cream-50 `#FBF4E8` | latar hangat |
| `bg` / `surface` | `#FAFCFF` / `#FFFFFF` | latar halaman / kartu |
| `line` | gray-200 `#E5E7EB` | garis & pembatas |
| `ok` `warn` `danger` | `#2F7D5A` `#8A5A0B` `#B94A48` | semantik (warn teks digelapkan dari `#C58A25` agar AA; `warn-line` = `#C58A25`) |

**Permukaan navy** (`bg-deep`): CSS men-scope ulang `--cta` menjadi putih + teks navy dan logo menjadi versi reverse, sehingga tombol `cta` dan `<Logo>` otomatis benar di hero/footer/panel gelap.

## Tipografi

Manrope (h1–h4, `font-display`) + Inter (isi/UI, `font-sans`), dimuat via `next/font` di `src/app/layout.tsx`. Isi 16px/1.6. Teks Al-Qur'an memakai `.quran` (RTL, 2rem × `--quran-scale`, line-height 2.4) dan selalu disertai sumber (mis. "QS Al-Muzzammil: 4").

## Radius, bayangan, jarak

Skala radius Tailwind dipetakan ulang di `@theme`: `rounded-lg` 8px (tombol/input), `rounded-2xl` 12px (kartu standar), `rounded-3xl` 16px (kartu besar), `rounded-4xl` 24px (hero). `rounded-full` hanya untuk badge/status/filter. Bayangan: `shadow-sm` (level 1 kartu), `shadow-md/lg` (dropdown/popover), `shadow-xl` (modal). Jarak mengikuti kelipatan 4/8 bawaan Tailwind.

## Tombol (`buttonClass`)

| Varian | Guideline | Pakai untuk |
|---|---|---|
| `cta` | Primary (biru) | satu aksi utama per layar |
| `secondary` | Secondary (garis navy) | aksi pendamping ("Jelajahi Kelas") |
| `link` | Tertiary | "Lihat selengkapnya →" |
| `primary` | — (navy solid) | aksi formulir yang butuh bobot tanpa menyaingi `cta` |
| `ghost`, `danger` | — | utilitas |

## Logo

`<Logo>` (wordmark vektor; `tone="light"` atau otomatis di `.bg-deep`/mode gelap) dan `<LogoMark>` (app icon: ubin navy, "o" + bintang delapan emas, nuqta) di `src/components/icons.tsx`. Aset statis: `public/brand/ilmuone-logo.svg`, `ilmuone-logo-reverse.svg`, `ilmuone-mark.svg`; favicon `src/app/icon.svg`. Jangan diregangkan, diputar, diberi bayangan/gradien, atau diwarnai di luar dua varian itu.

## Motif & ikon

Bintang delapan (`Khatam`, `.khatam` pola latar ber-opasitas rendah), nuqta/belah ketupat emas (penanda `Tag`, `ActionList`, eyebrow `PrimaryAction`). Ikon: outline, stroke 2px, ujung membulat, grid 24.

## Keadaan

- Kosong: `<Empty title action>` — judul manusiawi + arahan + satu aksi.
- Galat: `<ErrorState>`; boundary `src/app/(app)/error.tsx`; 404 `src/app/not-found.tsx`.
- Memuat: `<Skeleton>` / `.skeleton`; `src/app/(app)/loading.tsx`.

## Aksesibilitas

Fokus terlihat 2px biru (emas di permukaan navy), target sentuh ≥44px pada tombol/nav, navigasi menandai halaman aktif (`aria-current`), `prefers-reduced-motion` dihormati.
