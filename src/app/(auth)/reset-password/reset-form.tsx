"use client";

import Link from "next/link";
import { useActionState } from "react";
import { NewPasswordFields } from "@/components/ui/new-password-fields";
import { SubmitButton } from "@/components/ui/form-bits";
import { Alert, FormError } from "@/components/ui/surface";
import { resetPasswordAction, type FormState } from "@/server/actions/password";

export function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState<FormState, FormData>(resetPasswordAction, {});

  if (state.ok) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success">{state.message}</Alert>
        <Link href="/login" className="text-sm text-primary underline-offset-4 hover:underline">
          الانتقال إلى تسجيل الدخول
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="token" value={token} />
      {state.message ? <FormError>{state.message}</FormError> : null}
      <NewPasswordFields errors={state.errors} confirmLabel="تأكيد كلمة المرور" />
      <SubmitButton pendingLabel="جارٍ الحفظ…">تعيين كلمة المرور</SubmitButton>
    </form>
  );
}
