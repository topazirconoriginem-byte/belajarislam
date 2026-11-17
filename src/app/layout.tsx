import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Noto_Naskh_Arabic } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
const naskh = Noto_Naskh_Arabic({ subsets: ["arabic"], variable: "--font-naskh", display: "swap", weight: ["400", "600"] });

export const metadata: Metadata = {
  title: { default: "Nahwa Institute — Belajar Ngaji dari Nol, Tanpa Malu", template: "%s · Nahwa Institute" },
  description:
    "Belajar membaca Al-Qur'an, tahsin, dan tajwid untuk remaja & dewasa. Talaqqi digital: setoran, koreksi pengajar tersertifikasi, rubrik terukur.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f5c4a" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={`${jakarta.variable} ${naskh.variable}`}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
