import type { Metadata, Viewport } from "next";
import { Alegreya, Alegreya_Sans, Noto_Naskh_Arabic } from "next/font/google";
import "./globals.css";

const alegreya = Alegreya({ subsets: ["latin"], variable: "--font-alegreya", display: "swap", weight: ["500", "700", "800"] });
const alegreyaSans = Alegreya_Sans({ subsets: ["latin"], variable: "--font-alegreya-sans", display: "swap", weight: ["400", "500", "700"] });
const naskh = Noto_Naskh_Arabic({ subsets: ["arabic"], variable: "--font-naskh", display: "swap", weight: ["400", "600"] });

export const metadata: Metadata = {
  title: { default: "Nahwa Institute — Belajar ngaji dari nol, tanpa malu", template: "%s · Nahwa Institute" },
  description:
    "Belajar membaca Al-Qur'an, tahsin, dan tajwid untuk remaja & dewasa. Setor bacaan, dikoreksi pengajar tersertifikasi, kemajuan terukur.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1f4e8c" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1628" },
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
