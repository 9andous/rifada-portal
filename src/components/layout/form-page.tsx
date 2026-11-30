import type { ReactNode } from "react";
import { toArabicDigits } from "@/lib/format";
import { Panel, PanelHeader } from "@/components/ui/surface";
import { FreshOnReturn } from "./fresh-on-return";

type GuideStep = { title: string; text: string };

/**
 * A «new …» page: the form across the width, beside a short guide to what happens after saving.
 * The form starts empty on every visit: with Cache Components a page left behind keeps its state,
 * so a create form would otherwise reopen the item created on the previous visit.
 */
export function FormPage({
  title,
  description,
  guide,
  children,
}: {
  title: string;
  description?: string;
  guide: { title: string; steps: GuideStep[]; note?: ReactNode };
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <Panel className="min-w-0">
        <PanelHeader title={title} description={description} />
        <div className="px-6 pb-6">
          <FreshOnReturn>{children}</FreshOnReturn>
        </div>
      </Panel>
      <aside className="flex flex-col gap-5 xl:sticky xl:top-[168px]">
        <section className="band-scope relative overflow-hidden rounded-xl bg-band p-6 text-band-ink shadow-1">
          <p className="text-xs font-medium text-band-gold">كيف يعمل</p>
          <h2 className="mt-1 text-lg font-bold">{guide.title}</h2>
          <ol className="mt-5 flex flex-col">
            {guide.steps.map((s, i) => (
              <li key={s.title} className="relative flex gap-4 pb-5 last:pb-0">
                {i < guide.steps.length - 1 ? <span aria-hidden="true" className="absolute start-[17px] top-9 bottom-0 w-px bg-white/15" /> : null}
                <span aria-hidden="true" className="t-figure relative flex size-9 shrink-0 items-center justify-center rounded-full border border-band-gold/40 bg-white/[0.06] text-sm font-bold text-band-gold">
                  {toArabicDigits(i + 1)}
                </span>
                <span className="min-w-0 pt-0.5">
                  <span className="block font-bold">{s.title}</span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-band-ink-muted">{s.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
        {guide.note ? <section className="rounded-xl border border-accent/40 bg-accent-soft/50 p-5 text-sm leading-relaxed text-ink">{guide.note}</section> : null}
      </aside>
    </div>
  );
}
