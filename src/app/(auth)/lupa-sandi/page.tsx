import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, inputClass } from "@/components/ui";
import { requestPasswordReset } from "../actions";

export default function LupaSandiPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Lupa kata sandi</h1>
      <ActionForm action={requestPasswordReset}>
        <Field label="Email"><input name="email" type="email" required className={inputClass} /></Field>
        <SubmitButton variant="cta" className="w-full">Kirim tautan</SubmitButton>
      </ActionForm>
    </div>
  );
}
