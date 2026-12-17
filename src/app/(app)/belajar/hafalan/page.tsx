import Link from "next/link";
import { redirect } from "next/navigation";
import { MEMORIZATION_ENABLED } from "@/lib/features";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonClass, Card, Notice, PageHeader } from "@/components/ui";
import { pickTab, Tabs } from "@/components/tabs";
import { COLLECTIONS, loadMemorization, MemoList, MemoSummary } from "@/components/memorization";
import { COLLECTION_LABEL } from "@/lib/syllabus";

/** Hafalan saya (PLAN Silabus Fase 3): doa harian, juz 30, surat pilihan — status dari pengajar. */
export default async function HafalanPage({ searchParams }: PageProps<"/belajar/hafalan">) {
  if (!MEMORIZATION_ENABLED) redirect("/belajar");
  const v = await requireViewer();
  const sp = await searchParams;
  const tab = pickTab(sp.tab, COLLECTIONS, "doa");
  const sb = await createClient();
  const [{ items, progress }, { data: members }] = await Promise.all([
    loadMemorization(sb, v.userId),
    sb.from("class_members").select("class_id").eq("user_id", v.userId).eq("status", "active"),
  ]);
  // Kelas pertama yang membuka setoran rekaman (saklar per program)
  let recClass: string | null = null;
  for (const m of members ?? []) {
    const { data } = await sb.rpc("recitation_enabled_for", { p_class: m.class_id });
    if (data) { recClass = m.class_id; break; }
  }
  const active = v.profile.status === "active";
  return (
    <div className="space-y-5">
      <PageHeader title="Hafalan saya" subtitle="Doa harian, surat juz 30, dan surat pilihan. Status lancar diberikan pengajar setelah mendengar hafalanmu."
        action={<Link href="/belajar" className={buttonClass("secondary")}>← Belajar</Link>} />
      <Card><MemoSummary items={items} progress={progress} /></Card>
      {!recClass && <Notice>Perdengarkan hafalan langsung ke pengajar saat sesi. {members?.length ? "Setoran rekaman belum dibuka untuk kelasmu." : "Daftar kelas dulu agar pengajar bisa menilai hafalanmu."}</Notice>}
      <Tabs base="/belajar/hafalan" active={tab} tabs={COLLECTIONS.map((c) => ({ key: c, label: COLLECTION_LABEL[c] }))} />
      <MemoList items={items} progress={progress} learnerId={v.userId} canMark={active} collection={tab}
        setorHref={recClass && active ? (id) => `/belajar/setoran/baru?kelas=${recClass}&hafalan=${id}` : undefined} />
    </div>
  );
}
