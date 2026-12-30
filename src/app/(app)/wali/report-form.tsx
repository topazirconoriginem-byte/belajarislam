"use client";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, inputClass } from "@/components/ui";
import { reportConcern } from "./actions";

export function ReportForm({ minors = [] }: { minors?: { id: string; name: string }[] }) {
  return (
    <ActionForm action={reportConcern} className="mt-3 space-y-3">
      {minors.length > 0 && (
        <Field label="Terkait"><select name="subject_user_id" className={inputClass}><option value="">Tidak terkait anak tertentu</option>{minors.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
      )}
      <Field label="Kategori">
        <select name="category" required className={inputClass}>
          <option value="perilaku_pengajar">Perilaku pengajar</option><option value="kontak_luar_platform">Kontak di luar platform</option>
          <option value="perundungan">Perundungan</option><option value="konten">Konten</option><option value="privasi">Privasi</option><option value="lainnya">Lainnya</option>
        </select>
      </Field>
      <Field label="Uraian"><textarea name="description" required minLength={10} rows={4} className={`${inputClass} py-2`} /></Field>
      <SubmitButton>Kirim laporan</SubmitButton>
    </ActionForm>
  );
}
