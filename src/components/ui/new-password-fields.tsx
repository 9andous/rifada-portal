"use client";

import { Check, Circle, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { PASSWORD_RULES } from "@/lib/validation/auth";
import { Field } from "./field";
import { PasswordInput } from "./password-input";

type Rule = { key: string; label: string; ok: boolean };

/** One rule of the checklist: open circle before typing, green check when met, red cross when not. */
function RuleItem({ rule, typed }: { rule: Rule; typed: boolean }) {
  const state = !typed ? "idle" : rule.ok ? "ok" : "bad";
  return (
    <li className={cn("flex items-center gap-2 text-sm", state === "ok" ? "text-st-ok" : state === "bad" ? "text-st-bad" : "text-ink-muted")}>
      <span
        aria-hidden="true"
        className={cn(
          "flex size-[18px] shrink-0 items-center justify-center rounded-full [&_svg]:size-3",
          state === "ok" ? "bg-st-ok text-white" : state === "bad" ? "bg-st-bad-soft text-st-bad" : "text-ink-subtle",
        )}
      >
        {state === "ok" ? <Check strokeWidth={3} /> : state === "bad" ? <X strokeWidth={3} /> : <Circle strokeWidth={2} />}
      </span>
      <span>{rule.label}</span>
      <span className="sr-only">{state === "ok" ? ": متحقق" : ": غير متحقق"}</span>
    </li>
  );
}

/**
 * The new password and its confirmation, with the rules the password must meet listed under it and
 * ticked as the user types (owner's review, 2026-11-12), so nobody loses time on a password the
 * server refuses. The server checks the same rules again (newPasswordSchema).
 */
export function NewPasswordFields({
  newLabel = "كلمة المرور الجديدة",
  confirmLabel = "تأكيد كلمة المرور الجديدة",
  errors,
}: {
  newLabel?: string;
  confirmLabel?: string;
  errors?: Partial<Record<string, string>>;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const rules: Rule[] = PASSWORD_RULES.map((r) => ({ key: r.key, label: r.label, ok: r.test(password) }));
  const match: Rule = { key: "match", label: "تطابق كلمة المرور وتأكيدها", ok: confirm.length > 0 && confirm === password };

  return (
    <>
      <Field id="newPassword" label={newLabel} error={errors?.newPassword} required>
        <PasswordInput
          id="newPassword"
          name="newPassword"
          dir="ltr"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={Boolean(errors?.newPassword)}
          aria-describedby="newPassword-rules"
        />
      </Field>
      <div id="newPassword-rules" className="-mt-1 rounded-md border border-line bg-surface-muted px-4 py-3" aria-live="polite">
        <p className="mb-2 text-sm font-semibold text-ink">يجب أن تتضمن كلمة المرور:</p>
        <ul className="flex flex-col gap-1.5">
          {rules.map((r) => (
            <RuleItem key={r.key} rule={r} typed={password.length > 0} />
          ))}
          <RuleItem rule={match} typed={confirm.length > 0} />
        </ul>
      </div>
      <Field id="confirmPassword" label={confirmLabel} error={errors?.confirmPassword} required>
        <PasswordInput
          id="confirmPassword"
          name="confirmPassword"
          dir="ltr"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-invalid={Boolean(errors?.confirmPassword)}
        />
      </Field>
    </>
  );
}
