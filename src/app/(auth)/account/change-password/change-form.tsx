"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { NewPasswordFields } from "@/components/ui/new-password-fields";
import { PasswordInput } from "@/components/ui/password-input";
import { SubmitButton } from "@/components/ui/form-bits";
import { FormError } from "@/components/ui/surface";
import { changePasswordAction, type FormState } from "@/server/actions/password";

export function ChangePasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(changePasswordAction, {});
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.message ? <FormError>{state.message}</FormError> : null}
      <Field id="currentPassword" label="كلمة المرور الحالية" error={state.errors?.currentPassword} required>
        <PasswordInput id="currentPassword" name="currentPassword" dir="ltr" autoComplete="current-password" required autoFocus aria-invalid={Boolean(state.errors?.currentPassword)} />
      </Field>
      <NewPasswordFields errors={state.errors} />
      <SubmitButton pendingLabel="جارٍ الحفظ…">حفظ كلمة المرور</SubmitButton>
    </form>
  );
}
