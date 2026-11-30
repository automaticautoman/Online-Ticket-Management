"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/login/actions";
import { Notice, greenButton, pillInput } from "@/components/ui";

type Field = { name: string; label: string; type?: string; autoComplete?: string; required?: boolean };

export default function AuthForm({
  action,
  fields,
  submitLabel,
  next,
}: {
  action: (state: FormState, fd: FormData) => Promise<FormState>;
  fields: Field[];
  submitLabel: string;
  next: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form key={state.attempt ?? 0} action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      {state.error && <Notice tone="error">{state.error}</Notice>}
      {fields.map((f) => (
        <div key={f.name} className="space-y-1">
          <label htmlFor={f.name} className="block px-2 text-sm text-neutral-300">
            {f.label}
          </label>
          <input
            id={f.name}
            name={f.name}
            type={f.type ?? "text"}
            autoComplete={f.autoComplete}
            required={f.required ?? true}
            defaultValue={f.type === "password" ? undefined : state.values?.[f.name]}
            className={pillInput}
          />
        </div>
      ))}
      <button className={`${greenButton} w-full`} disabled={pending}>
        {pending ? "Please wait…" : submitLabel}
      </button>
    </form>
  );
}
