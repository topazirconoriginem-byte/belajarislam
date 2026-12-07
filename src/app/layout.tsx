import type { Metadata, Viewport } from "next";
import { Amiri, Inter, Manrope, Noto_Naskh_Arabic } from "next/font/google";
import "./globals.css";

// Tipografi ilmuone: Manrope (judul) + Inter (isi/UI); Naskh sebagai cadangan teks Arab.
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap", weight: ["500", "600", "700", "800"] });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", weight: ["400", "500", "600", "700"] });
// Amiri: teks Arab doa/hadis/kutipan (bukan ayat — ayat memakai font MSI, PRD §13.1).
const amiri = Amiri({ subsets: ["arabic"], variable: "--font-amiri", display: "swap", weight: ["400", "700"] });
const naskh = Noto_Naskh_Arabic({ subsets: ["arabic"], variable: "--font-naskh", display: "swap", weight: ["400", "600"] });

export const metadata: Metadata = {
  title: { default: "ilmuone — Belajar Al-Qur'an dan Islam, lebih mudah & terarah", template: "%s · ilmuone" },
  description:
    "Platform belajar Al-Qur'an dan Islam yang modern: tahsin & tajwid, akidah, fiqh ibadah, doa harian, dan hafalan juz 30 — untuk anak, remaja, dan dewasa, bersama pengajar yang lolos seleksi bacaan.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0B2545" },
    { media: "(prefers-color-scheme: dark)", color: "#071629" },
  ],
};

// Tetapkan tema sebelum paint: pilihan tersimpan, atau ikut sistem.
const themeScript = `try{var t=localStorage.getItem('nhw-theme');if(!t){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={`${manrope.variable} ${inter.variable} ${amiri.variable} ${naskh.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
