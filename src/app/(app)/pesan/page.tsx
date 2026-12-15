import Link from "next/link";
import { requireViewer, hasRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Empty, inputClass, Notice, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { FAMILY_ENABLED } from "@/lib/features";
import { sendMessage } from "../belajar/actions";

/** FR-COM-02: pesan peserta ↔ pengajar saja, terekam & dapat diaudit. Tidak ada pesan antar peserta. */
export default async function PesanPage({ searchParams }: PageProps<"/pesan">) {
  const v = await requireViewer();
  const sp = await searchParams;
  const sb = await createClient();
  const isTeacher = hasRole(v, "teacher");
  const { data: threads } = await sb.from("message_threads")
    .select("id, learner_id, teacher_id, last_message_at, learner:learner_id(full_name), teacher_profiles(display_name)")
    .order("last_message_at", { ascending: false, nullsFirst: false });
  // Daftar lawan bicara yang sah: pengajar di kelas saya / peserta di kelas saya
  const { data: myClasses } = await sb.from("class_members").select("classes(teacher_id, teacher_profiles(display_name))").eq("user_id", v.userId).eq("status", "active");
  const teacherOptions = new Map<string, string>();
  for (const m of myClasses ?? []) {
    const c = m.classes as unknown as { teacher_id: string; teacher_profiles: { display_name: string } };
    teacherOptions.set(c.teacher_id, c.teacher_profiles.display_name);
  }
  const activeTeacher = typeof sp.pengajar === "string" ? sp.pengajar : null;
  const activeLearner = typeof sp.peserta === "string" ? sp.peserta : null;
  const thread = threads?.find((t) => (activeTeacher && t.teacher_id === activeTeacher && t.learner_id === v.userId) || (activeLearner && t.learner_id === activeLearner && t.teacher_id === v.userId));
  const { data: msgs } = thread ? await sb.from("messages").select("id, sender_id, body, created_at").eq("thread_id", thread.id).order("created_at") : { data: null };
  const counterpartLearner = isTeacher && activeLearner ? activeLearner : v.userId;
  const counterpartTeacher = isTeacher && activeLearner ? v.userId : activeTeacher;

  return (
    <div className="space-y-4">
      <PageHeader title="Pesan" subtitle={`Semua pesan tersimpan di platform.${FAMILY_ENABLED ? " Untuk remaja, wali menerima ringkasan." : ""}`} />
      <Notice>Jangan bagikan nomor pribadi atau akun media sosial. Kontak di luar platform {FAMILY_ENABLED && "dengan peserta remaja "}tidak diperbolehkan.</Notice>
      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <Card className="space-y-1 p-2">
          {threads?.map((t) => (
            <Link key={t.id} href={isTeacher && t.teacher_id === v.userId ? `/pesan?peserta=${t.learner_id}` : `/pesan?pengajar=${t.teacher_id}`} className="block rounded-lg px-3 py-2 text-sm hover:bg-brand-soft">
              {t.teacher_id === v.userId ? (t.learner as unknown as { full_name: string })?.full_name : (t.teacher_profiles as unknown as { display_name: string })?.display_name}
            </Link>
          ))}
          {[...teacherOptions].filter(([id]) => !threads?.some((t) => t.teacher_id === id)).map(([id, name]) => (
            <Link key={id} href={`/pesan?pengajar=${id}`} className="block rounded-lg px-3 py-2 text-sm text-muted hover:bg-brand-soft">+ {name}</Link>
          ))}
          {!threads?.length && !teacherOptions.size && <Empty>Belum ada percakapan.</Empty>}
        </Card>
        {counterpartTeacher ? (
          <Card className="flex flex-col gap-3">
            <ul className="max-h-[55vh] space-y-2 overflow-y-auto">
              {msgs?.map((m) => (
                <li key={m.id} className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${m.sender_id === v.userId ? "ml-auto bg-brand text-brand-ink" : "bg-brand-soft"}`}>
                  {m.body}<div className="mt-0.5 text-[10px] opacity-70">{fmtDateTime(m.created_at, v.profile.timezone)}</div>
                </li>
              ))}
            </ul>
            <ActionForm action={sendMessage} className="flex gap-2">
              <input type="hidden" name="learner_id" value={counterpartLearner} />
              <input type="hidden" name="teacher_id" value={counterpartTeacher} />
              <input name="body" required maxLength={4000} className={inputClass} placeholder="Tulis pesan…" />
              <SubmitButton>Kirim</SubmitButton>
            </ActionForm>
          </Card>
        ) : <Empty>Pilih percakapan.</Empty>}
      </div>
    </div>
  );
}
