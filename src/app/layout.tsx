import type { Metadata, Viewport } from "next";
import { Alegreya, Alegreya_Sans, Noto_Naskh_Arabic } from "next/font/google";
import "./globals.css";

const alegreya = Alegreya({ subsets: ["latin"], variable: "--font-alegreya", display: "swap", weight: ["500", "700", "800"] });
const alegreyaSans = Alegreya_Sans({ subsets: ["latin"], variable: "--font-alegreya-sans", display: "swap", weight: ["400", "500", "700"] });
const naskh = Noto_Naskh_Arabic({ subsets: ["arabic"], variable: "--font-naskh", display: "swap", weight: ["400", "600"] });

export const metadata: Metadata = {
  title: { default: "Nahwa — Belajar ngaji & agama Islam online", template: "%s · Nahwa" },
  description:
    "Belajar membaca Al-Qur'an (tahsin & tajwid) dan dasar agama Islam — akidah, fiqh ibadah, doa harian, hafalan juz 30 — untuk anak, remaja, dan dewasa. Dikoreksi pengajar yang lolos seleksi bacaan.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#155332" },
    { media: "(prefers-color-scheme: dark)", color: "#04241e" },
  ],
};

// Tetapkan tema sebelum paint: pilihan tersimpan, atau ikut sistem.
const themeScript = `try{var t=localStorage.getItem('nhw-theme');if(!t){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={`${alegreya.variable} ${alegreyaSans.variable} ${naskh.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
