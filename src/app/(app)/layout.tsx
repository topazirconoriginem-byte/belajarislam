import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";

function ShellSkeleton() {
  return (
    <div className="min-h-dvh">
      <div className="h-14 border-b border-line bg-surface" />
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6 lg:px-8" aria-busy="true" aria-label="Memuat">
        <div className="h-8 w-1/3 animate-pulse rounded-lg bg-brand-soft" />
        <div className="h-32 animate-pulse rounded-2xl bg-brand-soft" />
        <div className="h-32 animate-pulse rounded-2xl bg-brand-soft" />
      </div>
    </div>
  );
}

/** Area privat sepenuhnya per-pengguna → di-stream di balik Suspense (Cache Components). */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
