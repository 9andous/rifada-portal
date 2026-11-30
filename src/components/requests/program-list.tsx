import { toArabicDigits } from "@/lib/format";

export type ProgramGroupView = { id: string; number: number; name: string; initiatives: { id: string; number: number; name: string }[] };

/**
 * A request's programmes, each with its chosen initiatives under it (owner's review, 2026-11-12: a
 * request may cover several programmes). The main programme comes first. No hooks: server or client.
 */
export function ProgramList({ programs }: { programs: readonly ProgramGroupView[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {programs.map((p) => (
        <li key={p.id} className="min-w-0">
          <p className="font-semibold text-ink">
            <span className="t-figure me-1 text-ink-muted">{toArabicDigits(p.number)}.</span>
            {p.name}
          </p>
          {p.initiatives.length ? (
            <ol className="mt-1 flex flex-col gap-1 border-s-2 border-line ps-3">
              {p.initiatives.map((i) => (
                <li key={i.id} className="flex gap-1.5 text-[0.9375rem] text-ink">
                  <span className="t-figure shrink-0 text-ink-muted">{toArabicDigits(i.number)}.</span>
                  <span className="min-w-0">{i.name}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-1 text-sm text-st-warn">لم تُختر مبادرة من هذا البرنامج.</p>
          )}
        </li>
      ))}
    </ul>
  );
}
