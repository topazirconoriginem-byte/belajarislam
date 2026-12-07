"use client";
import { useState } from "react";
import { Card } from "./ui";
import { AudioPlayer } from "./audio-player";

type Ayah = { surah: number; ayah: number; text_ar: string; translit?: string | null; translation_id?: string | null; audio_path: string | null };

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
      <ol className="divide-y divide-line">
        {ayahs.map((a) => (
          <li key={a.ayah} onClick={() => setActive(a.ayah)} className={`cursor-pointer space-y-2 rounded-xl px-3 py-4 transition-colors ${active === a.ayah ? "bg-accent-soft ring-1 ring-inset ring-accent/40" : "hover:bg-brand-soft/40"}`}>
            <p className="quran" lang="ar" dir="rtl" style={{ ["--quran-scale" as string]: scale }}>
              {a.text_ar} <span className="text-accent">﴿{toArabicDigits(a.ayah)}﴾</span>
            </p>
            {/* Latin & arti selalu terlihat agar pembaca yang belum lancar huruf Arab tetap paham */}
            {a.translit && <p className="text-sm italic text-ink/80" lang="ar-Latn">{a.translit}</p>}
            {a.translation_id && <p className="border-t border-line/70 pt-2 text-sm text-ink-2"><span className="font-semibold">{a.ayah}.</span> {a.translation_id}</p>}
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-muted">Latin hanya bantu pelafalan — tetap ikuti bacaan pengajar, karena beberapa bunyi Arab tidak ada padanannya.</p>
      {active != null && ayahs.find((a) => a.ayah === active)?.audio_path && (
        <div className="mt-3"><AudioPlayer key={active} label={`Murattal ayat ${active}`} autoPlay src={`/api/media/murattal/${ayahs[0].surah}-${active}`} /></div>
      )}
    </Card>
  );
}
