import type { MainRouteReading } from "./main-route-reading";
import { readAnnualLifeHeading, type ReadingExplanationIndex } from "./reading-explanation-index";
import type { YearDomain } from "./reading-year-comparison";
import { matchesReadingOrigin } from "./local-reading-context";
import { buildReadingMonthPreview } from "./reading-month-preview";
import { monthHasChange, overlapsMonth } from "./reading-years-calendar";

export type { YearDomain } from "./reading-year-comparison";

export type YearPassage = {
  year: number;
  segments: {
    start: string; end: string; caption: string;
    topics: Partial<Record<YearDomain, { id: string; heading: string; text: string; title?: string }>>;
  }[];
  turns: { at: string; label: string }[];
  gaps: string[];
  months: { id: string; start: string; end: string; label: string; domain: YearDomain; text: string; heading?: string; title?: string }[];
};

// Keep the stable domain key for matching records. Only the display title
// changes with the original conclusion's age or background.
export function annualTopicTitle(label: string | undefined) {
  const words = label?.split(" · ");
  const title = words?.length === 2 ? words[1] : undefined;
  return title && !["事业", "工作", "财运", "收入", "感情"].includes(title) ? title : undefined;
}

// Older saved models have their own presentation version. Read only fields
// common to the validated snapshot and the live route, without rebuilding it.
type Route = Pick<MainRouteReading, "status" | "sourceBinding" | "sourceVersions" | "selectedBranchId" | "branches" | "range"
  | "stages" | "turningPoints" | "domainNotes" | "gaps">;

const chronological = (a: { start: string }, b: { start: string }) => Date.parse(a.start) - Date.parse(b.start);

// The month selector is civil, while each archived passage belongs to the
// Lichun year that produced it. Keep original IDs and unclipped source dates.
export function calendarPassages(row: YearPassage, previous: YearPassage | undefined, month: number, topic: YearDomain | "all") {
  const sources = previous?.year === row.year - 1 && month <= 2 ? [previous, row] : [row];
  const overlaps = (period: { start: string; end: string }) => overlapsMonth(period, row.year, month);
  const turns = sources.flatMap(s => s.turns).filter(t => monthHasChange(t.at, row.year, month));
  const segments = sources.flatMap(s => s.segments.filter(overlaps).map(segment => ({ ...segment, year: s.year })));
  const months = sources.flatMap(s => s.months.filter(item => overlaps(item) && (topic === "all" || item.domain === topic))
    .map(item => ({ ...item, year: s.year })));
  return { turns, segments, months };
}

export function yearPassages(model: Route, index: ReadingExplanationIndex): YearPassage[] {
  const { sourceBinding: binding, selectedBranchId: branch, range } = model;
  const source = index.sourceSnapshot;
  const { startYear, endYear } = range;
  if (model.status !== "ready" || !["three_years", "ten_years"].includes(range.mode) || !branch || branch === "unresolved"
    || !model.branches.some(item => item.id === branch)
    || source.caseId !== binding.caseId || source.revisionId !== binding.revisionId
    || source.chartResultHash !== binding.chartResultHash || source.ruleProfileDigest !== binding.ruleProfileDigest
    || source.sourceVersions.some(version => !model.sourceVersions.includes(version))
    || source.includeHour !== binding.includeHour || startYear === null || endYear === null
    || !Number.isInteger(startYear) || !Number.isInteger(endYear) || endYear < startYear
    || endYear - startYear >= (range.mode === "three_years" ? 3 : 10)) return [];

  const rows = new Map<number, YearPassage>();
  for (let year = startYear; year <= endYear; year++) {
    rows.set(year, { year, segments: [], turns: [], gaps: [], months: [] });
  }
  for (const gap of model.gaps) {
    if (gap.branchId === branch) rows.get(gap.year)?.gaps.push(gap.message);
  }
  const conclusions = new Map(index.conclusions.map(item => [item.stableId, item]));
  if (conclusions.size !== index.conclusions.length) return [];
  for (const stage of model.stages) {
    if (stage.branchId !== branch) continue;
    for (const { year, nodeRef, startInstant: start, endExclusiveInstant: end } of stage.yearLinks) {
      const row = rows.get(year);
      if (!row) continue;
      if (nodeRef.revisionId !== binding.revisionId || nodeRef.chartResultHash !== binding.chartResultHash
        || nodeRef.nodeType !== "year" || !(Date.parse(start) < Date.parse(end))) return [];
      const topics: YearPassage["segments"][number]["topics"] = {};
      for (const note of model.domainNotes) {
        const { target, domain, conclusionId: id } = note;
        if (target.branchId !== branch || target.year !== year || target.startInstant !== start || target.endExclusiveInstant !== end) continue;
        const item = conclusions.get(id);
        if (!item || !id.startsWith(binding.revisionId + "/") || item.domain !== domain || !matchesReadingOrigin(source, item)
          || item.scope.level !== "year" || item.scope.year !== year || item.scope.branchId !== branch
          || item.scope.startInstant !== start || item.scope.endExclusiveInstant !== end
          || item.direction !== note.direction || item.text !== note.text || topics[domain]) return [];
        // Live headings are bound to the exact producer object. A saved
        // conclusion has no such binding and must keep its entire literal.
        const title = annualTopicTitle(item.label);
        topics[domain] = { id, heading: readAnnualLifeHeading(item) ?? item.text, text: item.text, ...(title && { title }) };
      }
      row.segments.push({ start, end, caption: stage.caption, topics });
    }
  }

  const hasSegment = (link: MainRouteReading["turningPoints"][number]["before"]) =>
    link.nodeRef.revisionId === binding.revisionId && link.nodeRef.chartResultHash === binding.chartResultHash
    && rows.get(link.year)?.segments.some(s => s.start === link.startInstant && s.end === link.endExclusiveInstant);
  for (const point of model.turningPoints) {
    if (point.branchId === branch && point.year === point.after.year && point.year - point.before.year >= 0
      && point.year - point.before.year <= 1 && point.atInstant === point.after.startInstant
      && point.before.endExclusiveInstant === point.atInstant && hasSegment(point.before) && hasSegment(point.after)) {
      rows.get(point.year)!.turns.push({ at: point.atInstant, label: point.headline });
    }
  }

  // The live reader prepares months on demand. A saved route normally has
  // annual evidence only. Never extend a month across a handover or a gap.
  for (const item of index.conclusions) {
    const { scope, domain, stableId: id } = item;
    const { year, startInstant: start, endExclusiveInstant: end } = scope;
    if (scope.level !== "month" || scope.branchId !== branch || year === null || !start || !end
      || (domain !== "career" && domain !== "wealth" && domain !== "relationship")
      || item.origin === "personal" || !id.startsWith(`${binding.revisionId}/month:${branch}:${year}:`) || !id.endsWith(":" + domain)) continue;
    const row = rows.get(year);
    const from = Date.parse(start), until = Date.parse(end);
    if (row && from < until && row.segments.some(s => Date.parse(s.start) <= from && until <= Date.parse(s.end))) {
      const preview = buildReadingMonthPreview(index, item);
      row.months.push({ id, start, end, label: item.label, domain, text: item.text,
        ...(preview.projectionState === "producer_preview" ? {heading: preview.meaning, title: preview.domainLabel} : {}) });
    }
  }
  for (const row of rows.values()) {
    row.segments.sort(chronological);
    if (row.segments.some((s, i) => i > 0 && Date.parse(s.start) < Date.parse(row.segments[i - 1]!.end))) return [];
    row.turns.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    row.months.sort(chronological);
  }
  const ordered = [...rows.values()];
  return ordered.some(row => row.segments.length) ? ordered : [];
}
