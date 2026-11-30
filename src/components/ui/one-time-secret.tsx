"use client";

import { Check, Copy, Mail } from "lucide-react";
import { useState } from "react";
import { Button } from "./button";
import { Alert } from "./surface";

/** A ready message holding the credentials: HTML for mail clients, plain text for chat apps. */
export type ShareMessage = { html: string; text: string };

/** Rich copy (keeps the design when pasted into email) with plain text alongside; plain text only where rich copy is unavailable. */
async function copyRich(message: ShareMessage) {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
    await navigator.clipboard.write([
      new ClipboardItem({ "text/html": new Blob([message.html], { type: "text/html" }), "text/plain": new Blob([message.text], { type: "text/plain" }) }),
    ]);
  } else {
    await navigator.clipboard.writeText(message.text);
  }
}

/**
 * Shows a temporary password exactly once (D-034). The value comes from the server action's
 * response and lives only in the calling component's state; nothing is stored, logged or put in a
 * URL. Leaving or refreshing the page discards it.
 */
export function OneTimeSecret({
  username,
  password,
  title,
  usernameLabel = "اسم المستخدم",
  message,
}: {
  username: string;
  password: string;
  title: string;
  /** What the sign-in name is called (an association signs in with its email, D-149). */
  usernameLabel?: string;
  /** Adds «نسخ رسالة الدخول»: the credentials in a message ready to send (built on click, in the browser). */
  message?: () => ShareMessage;
}) {
  const [copied, setCopied] = useState<"done" | "message" | "failed" | null>(null);

  async function copy(what: "done" | "message") {
    try {
      if (what === "message" && message) await copyRich(message());
      else await navigator.clipboard.writeText(password);
      setCopied(what);
    } catch {
      setCopied("failed");
    }
  }

  return (
    <Alert tone="warning" title={title}>
      <p>انسخ كلمة المرور المؤقتة الآن وسلّمها لصاحب الحساب بطريقة آمنة. لن تظهر مرة أخرى، ولا تُحفظ في النظام إلا بصيغة مشفرة.</p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2">
        <dt className="t-label">{usernameLabel}</dt>
        <dd>
          <bdi dir="ltr" className="font-semibold text-ink">
            {username}
          </bdi>
        </dd>
        <dt className="t-label">كلمة المرور المؤقتة</dt>
        <dd className="flex flex-wrap items-center gap-3">
          <bdi dir="ltr" data-testid="one-time-password" className="select-all rounded-sm border border-line-strong bg-surface-muted px-3 py-1.5 font-mono text-base tracking-wider text-ink">
            {password}
          </bdi>
          <Button variant="outline" size="sm" onClick={() => copy("done")}>
            {copied === "done" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied === "done" ? "نُسخت" : "نسخ كلمة المرور"}
          </Button>
          {message ? (
            <Button variant="primary" size="sm" onClick={() => copy("message")}>
              {copied === "message" ? <Check aria-hidden="true" /> : <Mail aria-hidden="true" />}
              {copied === "message" ? "نُسخت الرسالة" : "نسخ رسالة الدخول"}
            </Button>
          ) : null}
        </dd>
      </dl>
      <p className="sr-only" aria-live="polite">
        {copied === "message" ? "نُسخت رسالة الدخول، الصقها في البريد الإلكتروني أو المحادثة." : copied === "done" ? "نُسخت كلمة المرور." : ""}
      </p>
      {copied === "message" ? <p className="mt-2 t-caption">نُسخت رسالة جاهزة ببيانات الدخول. الصقها في البريد الإلكتروني فتظهر بتنسيقها، أو في المحادثة نصًّا.</p> : null}
      {copied === "failed" ? <p className="mt-2 text-st-bad">تعذّر النسخ تلقائيًا؛ حدّد كلمة المرور وانسخها يدويًا.</p> : null}
      <p className="mt-3 t-caption">سيُطلب من صاحب الحساب تعيين كلمة مرور جديدة عند أول تسجيل دخول.</p>
    </Alert>
  );
}
