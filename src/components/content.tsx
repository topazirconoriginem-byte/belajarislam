import type { ReactNode } from "react";
import { IconHadis, IconMateri, IconMushaf } from "./icons";
import { cx } from "./ui";

/*
 * Komponen konten Islami (board §8). Sumber WAJIB (prop `source` required): ayat → "QS Nama: ayat",
 * hadis → perawi & nomor, kutipan → nama + kitab. Ayat memakai .quran (font MSI); doa/hadis .arabic.
 */

/** Catatan sumber/referensi. */
export function SourceNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cx("flex items-start gap-1.5 text-xs font-medium text-muted", className)}>
      <IconMateri size={14} className="mt-px shrink-0" /><span>{children}</span>
    </p>
  );
}

function Shell({ icon, kind, children, className }: { icon: ReactNode; kind: string; children: ReactNode; className?: string }) {
  return (
    <figure className={cx("rounded-2xl border border-line bg-surface p-5 shadow-sm", className)}>
      <figcaption className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">
        <span className="text-accent">{icon}</span>{kind}
      </figcaption>
      {children}
    </figure>
  );
}

/** Ayat Al-Qur'an: teks Arab besar, terjemahan terpisah, sumber. Latin opsional. */
export function AyatCard({ arabic, translation, latin, source, className }: { arabic: string; translation: ReactNode; latin?: string; source: string; className?: string }) {
  return (
    <Shell icon={<IconMushaf size={16} />} kind="Ayat Al-Qur'an" className={className}>
      <p className="quran text-ink" lang="ar">{arabic}</p>
      {latin && <p className="mt-2 text-sm italic text-ink-2" lang="ar-Latn">{latin}</p>}
      <p className="mt-3 border-t border-line pt-3 text-ink-2">“{translation}”</p>
      <SourceNote className="mt-2">{source}</SourceNote>
    </Shell>
  );
}

/** Hadis: Arab opsional (Amiri), terjemahan, perawi/nomor. */
export function HadisCard({ arabic, translation, source, className }: { arabic?: string; translation: ReactNode; source: string; className?: string }) {
  return (
    <Shell icon={<IconHadis size={16} />} kind="Hadis" className={className}>
      {arabic && <p className="arabic mb-3 text-ink" lang="ar">{arabic}</p>}
      <p className="text-ink-2">“{translation}”</p>
      <SourceNote className="mt-2">{source}</SourceNote>
    </Shell>
  );
}

/** Doa harian: Arab (Amiri), Latin, arti, sumber. */
export function DoaCard({ title, arabic, latin, translation, source, className }: { title: string; arabic: string; latin?: string; translation: ReactNode; source: string; className?: string }) {
  return (
    <Shell icon={<span aria-hidden>◆</span>} kind={title} className={className}>
      <p className="arabic text-ink" lang="ar">{arabic}</p>
      {latin && <p className="mt-2 text-sm italic text-ink-2" lang="ar-Latn">{latin}</p>}
      <p className="mt-2 text-sm text-ink-2">Artinya: “{translation}”</p>
      <SourceNote className="mt-2">{source}</SourceNote>
    </Shell>
  );
}

/** Kutipan/nasihat ulama. */
export function QuoteCard({ text, source, className }: { text: ReactNode; source: string; className?: string }) {
  return (
    <Shell icon={<span className="font-display text-base leading-none">❝</span>} kind="Nasihat" className={className}>
      <blockquote className="font-display text-lg font-semibold leading-snug text-ink">{text}</blockquote>
      <SourceNote className="mt-3">{source}</SourceNote>
    </Shell>
  );
}
