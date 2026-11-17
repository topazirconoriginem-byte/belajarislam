import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Badge, buttonClass, Card } from "@/components/ui";
import { fmtDate, idr, WEEKDAYS } from "@/lib/format";

type Slot = { weekday: number; time: string; minutes?: number };

/** FR-PUB-04: tidak menampilkan link meeting atau data peserta lain. */
export default async function KelasDetail({ params }: PageProps<"/kelas/[id]">) {
  const { id } = await params;
  const sb = await createClient();
  const { data: c } = await sb
    .from("classes")
    .select("id, title, segment, learning_group, capacity, schedule, starts_on, ends_on, status, levels(number, title, focus, duration_weeks), teacher_profiles(display_name, bio, method_sanad), products:price_product_id(id, price_idr)")
    .eq("id", id).eq("format", "group").maybeSingle();
  if (!c) notFound();
  const { data: left } = await sb.rpc("class_seats_left", { p_class: id });
  const lvl = c.levels as unknown as { number: number; title: string; focus: string; duration_weeks: number };
  const t = c.teacher_profiles as unknown as { display_name: string; bio: string | null; method_sanad: string | null } | null;
  const product = c.products as unknown as { id: string; price_idr: number } | null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex flex-wrap gap-1.5"><Badge>Level {lvl.number} — {lvl.title}</Badge><Badge tone="warn">{c.segment === "minor" ? "Remaja 13–17" : "Dewasa 18+"}</Badge><Badge>{c.learning_group === "ikhwan" ? "Kelas laki-laki" : "Kelas perempuan"}</Badge></div>
      <h1 className="mt-3 text-3xl font-bold">{c.title}</h1>
      <p className="mt-2 text-muted">{lvl.focus}</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Jadwal</h2>
          <ul className="mt-2 text-sm">{((c.schedule ?? []) as Slot[]).map((s, i) => <li key={i}>{WEEKDAYS[s.weekday]}, {s.time} WIB ({s.minutes ?? 90} menit)</li>)}</ul>
          {c.starts_on && <p className="mt-2 text-sm text-muted">Mulai {fmtDate(c.starts_on)}{c.ends_on && ` – ${fmtDate(c.ends_on)}`} · {lvl.duration_weeks} minggu</p>}
        </Card>
        <Card>
          <h2 className="font-semibold">Pengajar</h2>
          <p className="mt-2 text-sm font-medium">{t?.display_name}</p>
          <p className="text-sm text-muted">{t?.bio}</p>
        </Card>
      </div>
      <Card className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-2xl font-bold">{idr(product?.price_idr ?? 0)}</div>
          <div className="text-sm text-muted">{(left as number) > 0 ? `Sisa ${left} dari ${c.capacity} kursi` : "Kelas penuh"}</div>
        </div>
        {product && (left as number) > 0 ? (
          <Link href={`/belajar/beli/${product.id}?kelas=${c.id}`} className={buttonClass("primary")}>Daftar kelas ini</Link>
        ) : (
          <Link href={`/belajar/daftar-tunggu/${c.id}`} className={buttonClass("secondary")}>Masuk daftar tunggu</Link>
        )}
      </Card>
      <p className="mt-4 text-xs text-muted">Kelas dibuka bila minimal 5 peserta terdaftar paling lambat H-3. Bila tidak terpenuhi: penggabungan kelas, jadwal ulang, atau refund. Lihat <Link href="/kebijakan/refund" className="underline">kebijakan refund</Link>.</p>
    </div>
  );
}
