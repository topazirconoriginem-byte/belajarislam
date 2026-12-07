import { ImageResponse } from "next/og";
import { BRAND, WORD } from "@/lib/brand";

export const alt = "ilmuone — Belajar Al-Qur'an dan Islam, lebih mudah & terarah";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Kartu bagikan (board §13 Social/Share): latar navy, logo reverse, janji brand. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 80, background: BRAND.navy, color: BRAND.white }}>
        <svg width="380" height="80" viewBox="118 148 1762 370">
          <path fill={BRAND.white} d={WORD.ilmu} />
          <path fill={BRAND.reverseBlue} d={WORD.n} />
          <path fill={BRAND.reverseBlue} fillRule="evenodd" d={WORD.oe} />
          <path fill={BRAND.gold} d={WORD.gold} />
        </svg>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.1, letterSpacing: -1.5 }}>Belajar Al-Qur&apos;an dan Islam,</div>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.1, letterSpacing: -1.5, color: BRAND.reverseBlue }}>lebih mudah &amp; terarah.</div>
          <div style={{ marginTop: 28, fontSize: 30, opacity: 0.8 }}>Tahsin, tajwid, akidah, fiqh ibadah, dan hafalan bersama pengajar pilihan.</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 24, color: BRAND.gold }}>
          <div style={{ width: 14, height: 14, background: BRAND.gold, transform: "rotate(45deg)" }} />
          Platform belajar Al-Qur&apos;an &amp; Islam online
        </div>
      </div>
    ),
    size,
  );
}
