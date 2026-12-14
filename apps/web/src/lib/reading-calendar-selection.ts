import { z } from "zod";
import type { RevisionRecord } from "@hakimi/contracts";
import { describePeach, peachComparison, peachTiming } from "./period-peach";
import type { ReadingConclusion, ReadingExplanationIndex } from "./reading-explanation-index";
import type { RelationshipYearReading } from "./reading-relationship-year";

const instant = z.string().datetime({ offset: true });
const pair = z.string().regex(/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/u);
const line = z.string().min(1).max(30000);
const monthSchema = z.object({
  label: z.string().min(1).max(30), ganZhi: pair,
  startInstant: instant, endExclusiveInstant: instant,
  peach: z.object({ summary: line, explanation: line, timing: line,
    origins: z.array(z.enum(["year", "day"])).min(1).max(2) }).strict().nullable(),
  periods: z.array(z.object({
    id: line, startInstant: instant, endExclusiveInstant: instant,
    luck: pair.nullable(), basis: line, support: z.array(line).max(500)
  }).strict()).min(1).max(8)
}).strict();

// Only new calendar saves carry this selection. Older one-conclusion snapshots
// keep their original selection, wording, exclusions and byte representation.
export const calendarSelectionSchema = z.object({
  kind: z.literal("calendar"), domain: z.literal("relationship"),
  year: z.number().int(), branchId: z.enum(["locked", "forward", "backward"]),
  yearGanZhi: pair, natal: z.object({ year: pair, month: pair, day: pair, hour: pair }).strict(),
  range: z.enum(["year", "month"]), months: z.array(monthSchema).min(1).max(12)
}).strict();
export type CalendarSelection = z.infer<typeof calendarSelectionSchema>;
export type CalendarMonth = CalendarSelection["months"][number];

export function freezeCalendarSelection(revision: RevisionRecord, reading: RelationshipYearReading,
  branchId: string, monthStart?: string): CalendarSelection | undefined {
  if (reading.monthsStatus !== "ready" || !["locked", "forward", "backward"].includes(branchId)
    || ["unknown_hour", "date_only"].includes(revision.input.timePrecision)) return;
  const months = reading.months.filter(month => (!monthStart || month.startInstant === monthStart) && month.periods.length);
  if (!months.length || months.some(month => month.gap)) return;
  const chart = peachComparison(revision);
  const { year, month, day, hour } = revision.facts.pillars;
  const selection = calendarSelectionSchema.safeParse({
    kind: "calendar", domain: "relationship", year: reading.year, branchId, yearGanZhi: reading.ganZhi,
    natal: { year: year.ganZhi, month: month.ganZhi, day: day.ganZhi, hour: hour.ganZhi },
    range: monthStart ? "month" : "year",
    months: months.map(m => {
      const hit = chart && describePeach(chart, "流月", m.ganZhi);
      const luck = reading.periods.filter(period => period.startInstant < m.endExclusiveInstant && m.startInstant < period.endExclusiveInstant);
      return { label: m.label, ganZhi: m.ganZhi, startInstant: m.startInstant, endExclusiveInstant: m.endExclusiveInstant,
        peach: hit && chart ? { summary: hit.summary, explanation: chart.explanation, timing: peachTiming(chart, reading.ganZhi, luck.map(p => p.ganZhi)),
          origins: hit.matched.map(origin => origin.position) } : null,
        periods: m.periods.map(p => ({ id: `${revision.id}/month:${branchId}:${reading.year}:${p.id}:relationship`,
          startInstant: p.startInstant, endExclusiveInstant: p.endExclusiveInstant,
          luck: p.dayunGanZhi, basis: p.basis, support: p.support ?? [] })) };
    })
  });
  return selection.success ? selection.data : undefined;
}

export function calendarTitle(calendar: CalendarSelection) {
  const month = calendar.range === "month" ? calendar.months[0]!.label : "";
  return `${calendar.year}年${month}感情解读`;
}

export function calendarConclusions(index: ReadingExplanationIndex, calendar: CalendarSelection): ReadingConclusion[] {
  const fail = (): never => { throw new Error("月份与原来的解读对不上，请重新打开这一年的感情解读。"); };
  const snapshot = index.sourceSnapshot;
  if (!snapshot.includeHour || (calendar.range === "month" && calendar.months.length !== 1)) fail();
  for (const position of ["year", "month", "day", "hour"] as const) {
    if (snapshot.wordPillars && snapshot.wordPillars[position] !== calendar.natal[position]) fail();
  }
  const matching = index.conclusions.filter(c => c.domain === calendar.domain && c.scope.year === calendar.year && c.scope.branchId === calendar.branchId);
  const annual = matching.filter(c => c.scope.level === "year");
  const byId = new Map(matching.filter(c => c.scope.level === "month").map(c => [c.stableId, c]));
  const chosen = new Set<string>();
  let previous: string | undefined;
  for (const month of calendar.months) {
    if ((previous && previous !== month.startInstant) || month.startInstant >= month.endExclusiveInstant) fail();
    let start = month.startInstant;
    for (const period of month.periods) {
      const item = byId.get(period.id);
      if (!item || chosen.has(period.id) || item.scope.startInstant !== period.startInstant || item.scope.endExclusiveInstant !== period.endExclusiveInstant
        || start !== period.startInstant || start >= period.endExclusiveInstant
        || !period.id.startsWith(`${snapshot.revisionId}/month:${calendar.branchId}:${calendar.year}:`) || !period.id.endsWith(":relationship")
        || !item.evidence.facts.some(fact => fact.startsWith(`流月 ${month.ganZhi}；`))) fail();
      chosen.add(period.id);
      start = period.endExclusiveInstant;
    }
    if (start !== month.endExclusiveInstant) fail();
    previous = start;
  }
  if (calendar.range === "year") {
    if (!annual.length || chosen.size !== byId.size || annual.some(c => c.evidence.annualWords && c.evidence.annualWords.yearGanZhi !== calendar.yearGanZhi)) fail();
    for (const c of annual) chosen.add(c.stableId);
  }
  return matching.filter(c => chosen.has(c.stableId));
}

export function calendarLines(calendar: CalendarSelection, month: CalendarMonth) {
  const n = calendar.natal;
  return [`年柱${n.year}、月柱${n.month}、日柱${n.day}、时柱${n.hour}。流年${calendar.yearGanZhi}，流月${month.ganZhi}。`,
    ...(month.peach ? [month.peach.summary, month.peach.explanation, month.peach.timing] : []),
    ...month.periods.flatMap(p => [p.luck ? `${p.luck}大运` : "这段还未进入大运。", ...p.support, p.basis])];
}
