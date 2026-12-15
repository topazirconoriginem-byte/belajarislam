import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Badge, buttonClass, Card } from "@/components/ui";
import { segmentOn } from "@/lib/features";
import { fmtDate, fmtDateTime, groupLabel, idr, levelLabel, segmentLabel, WEEKDAYS } from "@/lib/format";

type Slot = { weekday: number; time: string; minutes?: number };

/** FR-PUB-04: tidak menampilkan link meeting atau data peserta lain. */
export default async function KelasDetail({ params, searchParams }: PageProps<"/kelas/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const peserta = typeof sp.peserta === "string" && /^[0-9a-f-]{36}$/.test(sp.peserta) ? sp.peserta : "";
  const sb = await createClient();
  const { data: c } = await sb
    .from("classes")
    .select("id, title, segment, learning_group, capacity, min_quota, schedule, starts_on, ends_on, session_count, status, levels(number, title, focus, duration_weeks, track, programs(title)), teacher_profiles(display_name, bio, method_sanad), products:price_product_id(id, price_idr)")
    .eq("id", id).eq("format", "group").maybeSingle();
  if (!c || !segmentOn(c.segment)) notFound();
  const { data: left } = await sb.rpc("class_seats_left", { p_class: id });
  const lvl = c.levels as unknown as { number: number; title: string; focus: string; duration_weeks: number; track: string; programs: { title: string } | null };
  const t = c.teacher_profiles as unknown as { display_name: string; bio: string | null; method_sanad: string | null } | null;
  const product = c.products as unknown as { id: string; price_idr: number } | null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex flex-wrap gap-1.5">{lvl.programs && <Badge>{lvl.programs.title}</Badge>}<Badge>{levelLabel(lvl)}</Badge><Badge tone="warn">{segmentLabel(c.segment)}</Badge><Badge>{groupLabel(c.learning_group)}</Badge></div>
      <h1 className="mt-3 text-3xl font-bold">{c.title}</h1>
      <p className="mt-2 text-muted">{lvl.focus}</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Jadwal</h2>
          <ul className="mt-2 text-sm">{((c.schedule ?? []) as Slot[]).map((s, i) => <li key={i}>{WEEKDAYS[s.weekday]}, {s.time} WIB ({s.minutes ?? 90} menit)</li>)}</ul>
          {c.starts_on && <p className="mt-2 text-sm text-muted">{c.session_count ? <><b className="text-ink">{c.session_count} sesi</b> · </> : null}Mulai {fmtDate(c.starts_on)}{c.ends_on && ` – selesai ${fmtDate(c.ends_on)}`}</p>}
        </Card>
        <Card>
          <h2 className="font-semibold">Pengajar</h2>
          <p className="mt-2 text-sm font-medium">{t?.display_name}</p>
          <p className="text-sm text-muted">{t?.bio}</p>
        </Card>
      </div>
      <Suspense fallback={<Card className="mt-4 text-sm text-muted">Memuat alur sesi…</Card>}>
        <Syllabus classId={c.id} />
      </Suspense>
      <Card className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-2xl font-bold">{idr(product?.price_idr ?? 0)}</div>
          <div className="text-sm text-muted">{(left as number) > 0 ? `Sisa ${left} dari ${c.capacity} kursi` : "Kelas penuh"}</div>
        </div>
        {product && (left as number) > 0 ? (
          <Link href={`/belajar/beli/${product.id}?kelas=${c.id}${peserta ? `&peserta=${peserta}` : ""}`} className={buttonClass("primary")}>{c.segment === "child" ? "Daftarkan anak" : "Daftar kelas ini"}</Link>
        ) : (
          <Link href={`/belajar/daftar-tunggu/${c.id}`} className={buttonClass("secondary")}>Masuk daftar tunggu</Link>
        )}
      </Card>
      <p className="mt-4 text-xs text-muted">Kelas dikonfirmasi bila minimal {c.min_quota} peserta terdaftar paling lambat H-3; daftar teman sekelas tampil setelah kelas dikonfirmasi. Bila tidak terpenuhi: penggabungan kelas, jadwal ulang, atau refund. Lihat <Link href="/kebijakan/refund" className="underline">kebijakan refund</Link>.</p>
    </div>
  );
}

/** Silabus publik: judul & ringkasan tiap sesi + tanggal (isi materi hanya untuk peserta). */
async function Syllabus({ classId }: { classId: string }) {
  const sb = await createClient();
  const { data } = await sb.rpc("rpc_class_session_outline", { p_class: classId });
  const rows = (data ?? []) as { seq: number; start_at: string | null; title: string; summary: string | null; status: string }[];
  const live = rows.filter((r) => r.status !== "cancelled");
  if (!live.length) return null;
  return (
    <Card className="mt-4">
      <h2 className="font-semibold">Alur {live.length} sesi</h2>
      <ol className="mt-3 space-y-2">
        {live.map((r) => (
          <li key={r.seq} className="flex gap-3 text-sm">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold tabular-nums text-brand">{r.seq}</span>
            <div className="min-w-0">
              <p className="font-medium">{r.title}{r.start_at && <span className="ml-2 text-xs font-normal text-muted">{fmtDateTime(r.start_at)}</span>}</p>
              {r.summary && <p className="text-muted">{r.summary}</p>}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
