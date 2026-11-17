"use client";
import { useSyncExternalStore } from "react";
import { IconMoon, IconSun } from "./icons";

// Tema disimpan di <html data-theme>; ikuti perubahannya tanpa setState di effect.
function subscribe(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}
const getTheme = () => document.documentElement.dataset.theme ?? "light";

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => null);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => {
        document.documentElement.dataset.theme = next;
        try { localStorage.setItem("nhw-theme", next); } catch {}
      }}
      className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-brand-soft hover:text-ink"
      aria-label={theme === "dark" ? "Gunakan mode terang" : "Gunakan mode gelap"}
    >
      {theme === "dark" ? <IconSun /> : <IconMoon />}
    </button>
  );
}
