import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/forms";
import { joinWaitlist } from "../../actions";

export default async function DaftarTunggu({ params }: PageProps<"/belajar/daftar-tunggu/[id]">) {
  const { id } = await params;
  await requireViewer();
  const sb = await createClient();
  const { data: c } = await sb.from("classes").select("id, title").eq("id", id).maybeSingle();
  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageHeader title="Daftar tunggu" subtitle={c?.title} />
      <Card>
        <p className="text-sm">Kami akan menghubungimu bila ada kursi yang kosong. Kamu juga bisa memilih kelas lain atau privat.</p>
        <form action={joinWaitlist} className="mt-3"><input type="hidden" name="class_id" value={id} /><SubmitButton>Masuk daftar tunggu</SubmitButton></form>
      </Card>
    </div>
  );
}
