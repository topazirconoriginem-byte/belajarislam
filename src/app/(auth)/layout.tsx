import Link from "next/link";
import { Suspense } from "react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-8">
      <Link href="/" className="mb-8 text-xl font-bold text-brand">Nahwa<span className="text-accent">.</span> Institute</Link>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-brand-soft" />}>{children}</Suspense>
    </div>
  );
}
