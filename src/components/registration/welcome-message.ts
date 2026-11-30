import { brand } from "@/config/brand";
import { ltr } from "@/lib/format";

import type { ShareMessage } from "@/components/ui/one-time-secret";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The message the super admin pastes into an email or chat to hand an approved association its
 * sign-in details. HTML (inline styles, table layout: what mail clients keep) for email, plain
 * text for chat apps. Built in the browser only; nothing is sent or stored.
 */
export function welcomeMessage({ associationName, username, password, origin }: { associationName: string; username: string; password: string; origin: string }): ShareMessage {
  const loginUrl = `${origin}/login`;
  const logo = `${origin}${brand.logo.white.src}`;

  const text = [
    "السلام عليكم ورحمة الله وبركاته،",
    "",
    `السادة/ ${associationName} المحترمون`,
    "",
    `يسرّنا إبلاغكم باعتماد طلب تسجيل جمعيتكم في منصة ${brand.unitName}، وقد أُنشئ حساب الجمعية ببيانات الدخول الآتية:`,
    "",
    `رابط المنصة: ${ltr(loginUrl)}`,
    `اسم الدخول (رقم الترخيص): ${ltr(username)}`,
    `كلمة المرور المؤقتة: ${ltr(password)}`,
    "",
    "عند أول دخول يُطلب منكم تعيين كلمة مرور جديدة خاصة بكم. نرجو عدم مشاركة بيانات الدخول مع أي جهة أخرى.",
    "",
    "مع خالص التحية،",
    brand.unitName,
    brand.presidencyName,
  ].join("\n");

  const row = (label: string, value: string, mono = false) => `
        <tr>
          <td style="padding:10px 16px;border-bottom:1px solid #e3e7e4;color:#5b6660;font-size:13px;white-space:nowrap">${label}</td>
          <td style="padding:10px 16px;border-bottom:1px solid #e3e7e4"><span dir="ltr" style="font-weight:700;color:#1b2420;${mono ? "font-family:Consolas,'Courier New',monospace;font-size:16px;letter-spacing:1px;background:#f3f5f4;border:1px solid #cfd6d2;border-radius:6px;padding:3px 10px" : "font-size:14px"}">${esc(value)}</span></td>
        </tr>`;

  const html = `<div dir="rtl" lang="ar" style="background:#f4f3ef;padding:24px 12px;font-family:Cairo,Tahoma,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e3e7e4;border-radius:14px;overflow:hidden;border-collapse:separate">
    <tr>
      <td style="background:#074d31;padding:22px 24px;color:#ffffff">
        <img src="${esc(logo)}" alt="${esc(brand.presidencyName)}" width="96" style="display:block;margin-bottom:12px;border:0">
        <div style="font-size:16px;font-weight:700">${esc(brand.unitName)}</div>
        <div style="margin-top:12px;height:3px;width:48px;background:#d8c48f"></div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;color:#1b2420;font-size:14px;line-height:1.9">
        <p style="margin:0 0 4px">السلام عليكم ورحمة الله وبركاته،</p>
        <p style="margin:0 0 16px">السادة/ <strong>${esc(associationName)}</strong> المحترمون</p>
        <p style="margin:0 0 18px">يسرّنا إبلاغكم باعتماد طلب تسجيل جمعيتكم في المنصة، وقد أُنشئ حساب الجمعية ببيانات الدخول الآتية:</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e7e4;border-radius:10px;border-collapse:separate;overflow:hidden">${row("رابط المنصة", loginUrl)}${row("اسم الدخول (رقم الترخيص)", username)}${row("كلمة المرور المؤقتة", password, true)}
        </table>
        <p style="margin:20px 0;text-align:center">
          <a href="${esc(loginUrl)}" style="display:inline-block;background:#177a4d;color:#ffffff;text-decoration:none;font-weight:700;padding:11px 28px;border-radius:10px">الدخول إلى المنصة</a>
        </p>
        <div style="background:#f8f3e6;border-right:4px solid #a38439;border-radius:8px;padding:12px 16px;font-size:13px;color:#4a3d17">
          عند أول دخول يُطلب منكم تعيين كلمة مرور جديدة خاصة بكم. نرجو عدم مشاركة بيانات الدخول مع أي جهة أخرى.
        </div>
        <p style="margin:22px 0 0">مع خالص التحية،<br><strong>${esc(brand.unitName)}</strong><br><span style="color:#5b6660;font-size:13px">${esc(brand.presidencyName)}</span></p>
      </td>
    </tr>
  </table>
</div>`;

  return { html, text };
}

