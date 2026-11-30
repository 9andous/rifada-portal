"use client";

import { Check, LoaderCircle, Search, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { FormError } from "@/components/ui/surface";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { formatNumber, toArabicDigits } from "@/lib/format";
import { changeScopeAction } from "@/server/actions/requests";

export type ScopeProgram = { id: string; number: number; name: string; initiatives: { id: string; number: number; name: string }[] };

/**
 * «تعديل البرنامج والمبادرات» (D-116): the supervisor or the unit manager moves a request under
 * review to the right programme and initiatives when the association chose wrongly. The project's
 * content cannot be changed here. The change is recorded in «سجل الطلب».
 */
export function ScopeEditor({ requestId, programs, programIds, initiativeIds }: { requestId: string; programs: ScopeProgram[]; programIds: string[]; initiativeIds: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>(initiativeIds);
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // Several programmes may be chosen (owner's review, 2026-11-12): a programme is chosen when one of
  // its initiatives is ticked. The current main programme stays first; the others follow in order of choice.
  const programOf = (iid: string) => programs.find((p) => p.initiatives.some((i) => i.id === iid))?.id;
  const chosenPrograms: string[] = [];
  for (const pid of [...programIds, ...chosen.map(programOf)]) {
    if (pid && !chosenPrograms.includes(pid) && chosen.some((iid) => programOf(iid) === pid)) chosenPrograms.push(pid);
  }
  const q = query.trim();
  const match = (i: { number: number; name: string }) => !q || i.name.includes(q) || toArabicDigits(i.number) === q || String(i.number) === q;
  const total = programs.reduce((n, p) => n + p.initiatives.length, 0);
  const toggle = (id: string) => setChosen((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  async function submit() {
    setErrors({});
    setMessage(null);
    if (chosen.length === 0) {
      setErrors({ initiativeIds: "اختر مبادرة واحدة على الأقل." });
      return;
    }
    setPending(true);
    const r = await changeScopeAction(requestId, chosenPrograms, chosen, note);
    setPending(false);
    if (!r.ok) {
      setErrors(r.errors ?? {});
      setMessage(r.message ?? "تعذّر حفظ التعديل.");
      return;
    }
    setOpen(false);
    toast("حُفظت البرامج والمبادرات", { description: "سُجّل ذلك في سجل الطلب، وتُبلَّغ الجمعية بالتعديل عند القرار." });
    router.refresh();
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        if (pending) return;
        setOpen(v);
        if (v) {
          setChosen(initiativeIds);
          setQuery("");
          setNote("");
          setErrors({});
          setMessage(null);
        }
      }}
    >
      <Dialog.Trigger asChild>
        <Button variant="outline" size="sm">
          {programIds.length ? "تعديل" : "تحديد البرنامج والمبادرات"}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[var(--overlay)]" />
        <Dialog.Content className="fixed inset-x-0 top-1/2 z-50 mx-auto flex max-h-[92vh] w-[min(95vw,42rem)] -translate-y-1/2 flex-col overflow-clip rounded-2xl border border-line bg-surface shadow-3 focus:outline-none">
          <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
            <div>
              <Dialog.Title className="t-section">البرامج والمبادرات</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-ink-muted">
                صنّف الطلب تحت برنامج أو أكثر من برامج مساره، ومبادرة أو أكثر من كل برنامج. لا يتغير بذلك محتوى الطلب ولا ملفاته، وتُبلَّغ الجمعية بالتعديل عند القرار.
              </Dialog.Description>
            </div>
            <Dialog.Close className="text-ink-subtle hover:text-ink" aria-label="إغلاق" disabled={pending}>
              <X aria-hidden="true" strokeWidth={1.75} className="size-5" />
            </Dialog.Close>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
            {message ? <FormError>{message}</FormError> : null}
            <fieldset aria-describedby={errors.initiativeIds || errors.programId ? "scope-initiatives-error" : undefined}>
              <legend className="flex w-full items-center justify-between text-sm font-semibold text-ink">
                <span>المبادرات حسب البرنامج</span>
                <span className="t-caption font-normal">
                  البرامج: {formatNumber(chosenPrograms.length)} · المبادرات: {formatNumber(chosen.length)}
                </span>
              </legend>
              {total > 6 ? (
                <span className="relative mt-2 block">
                  <Search aria-hidden="true" strokeWidth={1.75} className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="البحث في المبادرات"
                    aria-label="البحث في المبادرات"
                    className="h-10 w-full rounded-md border border-line-strong bg-surface ps-9 pe-3 text-sm text-ink placeholder:text-ink-subtle focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/20"
                  />
                </span>
              ) : null}
              <div className="mt-3 flex flex-col gap-4">
                {programs.map((p) => {
                  const shown = p.initiatives.filter(match);
                  if (q && shown.length === 0) return null;
                  const count = p.initiatives.filter((i) => chosen.includes(i.id)).length;
                  const main = chosenPrograms[0] === p.id;
                  return (
                    <section key={p.id} aria-label={p.name} className={cn("rounded-lg border p-3", count ? "border-primary bg-primary-soft/20" : "border-line")}>
                      <h3 className="mb-2 flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
                        <span className="t-figure text-ink-muted">{toArabicDigits(p.number)}.</span>
                        {p.name}
                        {count ? <span className="t-caption font-normal">({formatNumber(count)} مختارة)</span> : null}
                        {main ? <span className="rounded border border-primary px-1.5 text-xs font-semibold text-primary">البرنامج الرئيس</span> : null}
                      </h3>
                      <ul className="flex flex-col gap-1.5">
                        {shown.map((i) => {
                          const selected = chosen.includes(i.id);
                          return (
                            <li key={i.id}>
                              <label
                                className={cn(
                                  // relative: the hidden checkbox must sit inside its own row, or focusing it scrolls the
                                  // dialog frame and the list slides out of view (owner's report, 2026-10-31).
                                  "relative flex cursor-pointer items-center gap-3 rounded-md border bg-surface px-3 py-2 text-sm transition-colors",
                                  "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus",
                                  selected ? "border-primary bg-primary-soft/50" : "border-line hover:border-primary",
                                )}
                              >
                                <input type="checkbox" checked={selected} onChange={() => toggle(i.id)} className="sr-only" />
                                <span
                                  aria-hidden="true"
                                  className={cn("flex size-[18px] shrink-0 items-center justify-center rounded border-2", selected ? "border-primary bg-primary text-primary-ink" : "border-line-strong bg-surface")}
                                >
                                  {selected ? <Check strokeWidth={3} className="size-3" /> : null}
                                </span>
                                <span className="text-ink">
                                  <span className="t-figure me-1 text-ink-muted">{toArabicDigits(i.number)}.</span>
                                  {i.name}
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  );
                })}
              </div>
              {errors.initiativeIds || errors.programId ? (
                <p id="scope-initiatives-error" role="alert" className="mt-2 text-sm font-semibold text-danger">
                  {errors.initiativeIds ?? errors.programId}
                </p>
              ) : null}
            </fieldset>

            <Field id="scope-note" label="سبب التعديل" hint="اختياري؛ يظهر في سجل الطلب." error={errors.note}>
              <Textarea id="scope-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
            </Field>
          </div>

          <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
            <Dialog.Close asChild>
              <Button variant="outline" disabled={pending}>
                إلغاء
              </Button>
            </Dialog.Close>
            <Button variant="primary" onClick={() => void submit()} disabled={pending || chosen.length === 0}>
              {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
              {pending ? "جارٍ الحفظ…" : "حفظ التعديل"}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
