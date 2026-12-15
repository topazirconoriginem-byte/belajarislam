import { ImageResponse } from "next/og";
import { BRAND, MARK } from "@/lib/brand";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Ikon iOS: app icon utama board — "o" berbintang (cincin putih + bintang emas) di ubin Knowledge Blue. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: BRAND.blue }}>
        <svg width="180" height="180" viewBox="0 0 64 64">
          <path fill={BRAND.white} fillRule="evenodd" d={MARK.ring} />
          <path fill={BRAND.gold} d={MARK.star} />
        </svg>
      </div>
    ),
    size,
  );
}
