import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, inputClass } from "@/components/ui";
import { updatePassword } from "../actions";

export default function AturSandiPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Atur kata sandi baru</h1>
      <ActionForm action={updatePassword}>
        <Field label="Kata sandi baru" hint="Minimal 10 karakter"><input name="password" type="password" minLength={10} required className={inputClass} /></Field>
        <SubmitButton variant="cta" className="w-full">Simpan</SubmitButton>
      </ActionForm>
    </div>
  );
}
