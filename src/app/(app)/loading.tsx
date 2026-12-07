import { Skeleton } from "@/components/ui";

/** Kerangka dashboard saat data dimuat (§29) — bentuknya mengikuti PrimaryAction + DashboardGrid. */
export default function Loading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Memuat halaman">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-36 rounded-3xl" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Skeleton className="h-48 rounded-3xl" />
          <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-40 rounded-3xl" /><Skeleton className="h-40 rounded-3xl" /></div>
        </div>
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    </div>
  );
}
