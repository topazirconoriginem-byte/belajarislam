"use client";
import { useState } from "react";
import { Card } from "./ui";

type Ayah = { surah: number; ayah: number; text_ar: string; audio_path: string | null };

const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

/**
 * FR-LRN-05: teks Rasm Utsmani (sumber MSI dari tabel quran_sources), RTL, ukuran huruf dapat diatur,
 * sorot per ayat, audio murattal per ayat (hanya bila sumber berlisensi tersedia).
 */
export function QuranViewer({ ayahs }: { ayahs: Ayah[] }) {
  const [scale, setScale] = useState(1);
  const [active, setActive] = useState<number | null>(null);
  return (
    <Card>
      <div className="mb-3 flex items-center justify-end gap-2 text-sm">
        <span className="text-muted">Ukuran huruf</span>
        <button aria-label="Perkecil" className="h-9 w-9 rounded-lg bg-brand-soft" onClick={() => setScale((s) => Math.max(0.8, s - 0.15))}>A−</button>
        <button aria-label="Perbesar" className="h-9 w-9 rounded-lg bg-brand-soft" onClick={() => setScale((s) => Math.min(2.2, s + 0.15))}>A+</button>
      </div>
      <div className="quran" lang="ar" dir="rtl" style={{ ["--quran-scale" as string]: scale }}>
        {ayahs.map((a) => (
          <span key={a.ayah} onClick={() => setActive(a.ayah)} className={`cursor-pointer rounded px-1 ${active === a.ayah ? "bg-warn-soft" : ""}`}>
            {a.text_ar} <span className="text-accent">﴿{toArabicDigits(a.ayah)}﴾</span>{" "}
          </span>
        ))}
      </div>
      {active != null && ayahs.find((a) => a.ayah === active)?.audio_path && (
        <audio className="mt-3 w-full" controls autoPlay src={`/api/media/murattal/${ayahs[0].surah}-${active}`} />
      )}
    </Card>
  );
}
