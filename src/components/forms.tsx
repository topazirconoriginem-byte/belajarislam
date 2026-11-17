"use client";
import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass, Notice, type BtnVariant } from "./ui";
import type { ActionState } from "@/lib/errors";

export function SubmitButton({ children, variant = "primary", className, pendingText }: { children: ReactNode; variant?: BtnVariant; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClass(variant, className)} aria-busy={pending}>
      {pending ? pendingText ?? "Memproses…" : children}
    </button>
  );
}

/** Form dengan server action yang mengembalikan ActionState → menampilkan error/sukses. */
export function ActionForm({
  action,
  children,
  className,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: ReactNode;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className ?? "space-y-4"}>
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      {state?.ok && state.message && <Notice tone="ok">{state.message}</Notice>}
      {children}
    </form>
  );
}
