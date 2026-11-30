import { cn } from "@/lib/cn";
import { formatNumber, toArabicDigits } from "@/lib/format";
import { parseGoals, parseTargetGroups, type RequestGoal, type TargetGroup } from "@/lib/requests";

// «الأهداف والمخرجات المتوقعة» and «الفئات المستهدفة» as small tables (owner's review, 2026-11-12):
// the text in one column and the number or the measure in its own, so they no longer run together.
// Shared by the association's form summary, its request page, the staff request page and the print.
// No hooks: usable from server and client components alike.

// Borders on the rows, not the cells, so every hairline runs the full width. Both tables share one
// grid: a narrow centred «م», the text, then a fixed column for the number or the measure.
const ROW = "border-b border-line last:border-b-0";
const CELL = "px-4 py-2.5 align-middle";
const SEQ = "w-12 text-center";
const HEAD = "border-b border-line bg-surface-sunken px-4 py-2.5 text-start text-sm font-bold text-ink";

function Frame({ caption, children }: { caption: string; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-md border border-line bg-surface">
      <table className="w-full table-fixed border-collapse text-[0.9375rem] leading-relaxed">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

const Empty = () => <span className="text-ink-subtle">—</span>;

/** The target groups with the number each targets, and the total. */
export function TargetGroupsTable({ value, groups }: { value?: string | null; groups?: readonly TargetGroup[] }) {
  const rows = (groups ?? parseTargetGroups(value)).filter((g) => g.name.trim());
  if (rows.length === 0) return <Empty />;
  const counted = rows.filter((g) => g.count);
  const total = counted.reduce((sum, g) => sum + Number(g.count), 0);
  return (
    <Frame caption="الفئات المستهدفة">
      <thead>
        <tr>
          <th scope="col" className={cn(HEAD, SEQ)}>م</th>
          <th scope="col" className={HEAD}>الفئة</th>
          <th scope="col" className={cn(HEAD, "w-40 text-center")}>العدد المستهدف</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((g, i) => (
          <tr key={i} className={ROW}>
            <td className={cn(CELL, SEQ, "t-figure text-ink-muted")}>{toArabicDigits(i + 1)}</td>
            <td className={cn(CELL, "break-words text-ink")}>{g.name}</td>
            <td className={cn(CELL, "t-figure text-center font-semibold", g.count ? "text-ink" : "text-st-warn")}>
              {g.count ? formatNumber(Number(g.count)) : "لم يُكتب"}
            </td>
          </tr>
        ))}
      </tbody>
      {rows.length > 1 && counted.length ? (
        <tfoot>
          <tr className="bg-surface-muted">
            <th scope="row" colSpan={2} className="border-t border-line px-4 py-2.5 text-start text-sm font-bold text-ink">
              الإجمالي
            </th>
            <td className="t-figure border-t border-line px-4 py-2.5 text-center font-bold text-brand-ink">{formatNumber(total)}</td>
          </tr>
        </tfoot>
      ) : null}
    </Frame>
  );
}

/** The goals, each with its measure («مؤشر القياس»). */
export function GoalsTable({ value, goals }: { value?: string | null; goals?: readonly RequestGoal[] }) {
  const rows = (goals ?? parseGoals(value)).filter((g) => g.goal.trim());
  if (rows.length === 0) return <Empty />;
  return (
    <Frame caption="الأهداف والمخرجات المتوقعة">
      <thead>
        <tr>
          <th scope="col" className={cn(HEAD, SEQ)}>م</th>
          <th scope="col" className={HEAD}>الهدف أو المخرج</th>
          <th scope="col" className={cn(HEAD, "w-40 text-center")}>مؤشر القياس</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((g, i) => (
          <tr key={i} className={ROW}>
            <td className={cn(CELL, SEQ, "t-figure text-ink-muted")}>{toArabicDigits(i + 1)}</td>
            <td className={cn(CELL, "break-words text-ink")}>{g.goal}</td>
            <td className={cn(CELL, "break-words text-center", g.measure.trim() ? "t-figure font-semibold text-ink" : "font-semibold text-st-warn")}>{g.measure.trim() ? toArabicDigits(g.measure) : "لم يُكتب"}</td>
          </tr>
        ))}
      </tbody>
    </Frame>
  );
}
