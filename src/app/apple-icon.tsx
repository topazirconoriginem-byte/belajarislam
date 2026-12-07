import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Ikon iOS: app icon board — batang "i" putih + nuqta emas di ubin navy. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: BRAND.navy }}>
        <svg width="180" height="180" viewBox="0 0 64 64">
          <rect x="26" y="26" width="12" height="25" rx="1.5" fill={BRAND.white} />
          <path d="M32 9.5L39 16.5L32 23.5L25 16.5Z" fill={BRAND.gold} />
        </svg>
      </div>
    ),
    size,
  );
}
