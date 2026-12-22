import { eventRecordSchema, researchNoteRecordSchema, type EventRecord, type ResearchNoteRecord } from "@hakimi/contracts";
import { LOCAL_READING_FEEDBACK_TAG, LOCAL_READING_SNAPSHOT_TAG } from "./local-reading-record";
import { FEEDBACK_RATINGS, FEEDBACK_REVIEW_STATES, LOCAL_READING_REVIEW_TAG, parseReadingFeedback,
  readFeedbackThread, type ReadingFeedbackDocument } from "./local-reading-feedback";
import type { MainRouteReading } from "./main-route-reading";
import type { YearDomain } from "./reading-year-comparison";
import { CASE_REVIEW_EVALUATIONS, LOCAL_READING_CASE_REVIEW_TAG, loadReadingCaseReviewTargets,
  parseReadingCaseReview, readReadingCaseReviewThread, type ReadingCaseReviewTarget } from "./reading-case-review";
import { buildChartSearch } from "./transit-route";
import { safeVisibleText } from "./visible-text";

type Model = Pick<MainRouteReading, "sourceBinding" | "selectedBranchId">;
export type YearRecord = {
  id: string;
  kind: "postscript" | "event" | "feedback";
  year: number | null;
  endYear?: number;
  month?: number;
  endMonth?: number;
  domain?: string;
  domains?: YearDomain[];
  date: string;
  text: string;
  title: string;
  evaluation?: string;
  detail?: string;
  correction?: string;
  original?: string;
  href?: string;
  reportId?: string;
  conclusionId?: string;
  createdAt: string;
  startInstant?: string;
  endExclusiveInstant?: string;
};

export function matchesYearRecordTopic(record: YearRecord, topic: YearDomain | "all") {
  if (topic === "all") return true;
  if (record.domains?.length) return record.domains.includes(topic);
  return !record.domain || record.domain === topic;
}

const eventRatings = { supports: "支持", contradicts: "反例", mixed: "混合", unreviewed: undefined };
const unverified = "部分后记与原报告或更正记录无法核对，未自动对照。可到个人档案查看原记录。";
const unboundFeedback = "部分反馈缺少可核对的原文或命盘信息，请到个人档案查看。";
const invalidFeedbackScope = "部分反馈的年份、顺逆或专题无法核对，未自动对照。可到个人档案查看原记录。";
const unboundEvent = "部分经历的日期或命盘关联需要核对，未自动对照。";

// Free text is not a timestamp. Only surface a month when a single date is
// explicit, never from the save time or the solar-month boundaries.
function occurrenceMonth(date: string) {
  const match = /^(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2}))?$/u.exec(date)
    ?? /^(\d{4})\s*年\s*(\d{1,2})\s*月(?:\s*(\d{1,2})\s*[日号])?$/u.exec(date);
  if (!match) return;
  const month = Number(match[2]);
  const day = Number(match[3] ?? 1);
  const check = new Date(Date.UTC(Number(match[1]), month - 1, day));
  if (check.getUTCMonth() === month - 1 && check.getUTCDate() === day) return month;
}

function projectEvent(event: EventRecord, model: Model, warnings: Set<string>): YearRecord | undefined {
  const { sourceBinding: source, selectedBranchId } = model;
  if (event.caseId !== source.caseId || event.deletedAt || event.revisionId !== null && event.revisionId !== source.revisionId) return;
  if (!eventRecordSchema.safeParse(event).success) { warnings.add(unboundEvent); return; }
  const ref = event.transitNodeRef;
  if (ref && (ref.namespace !== "hakimi-transit-node" || ref.revisionId !== source.revisionId
    || ref.chartResultHash !== source.chartResultHash || ref.ruleProfileDigest !== source.ruleProfileDigest)) {
    warnings.add(unboundEvent);
    return;
  }
  if (ref?.manualDirection && ref.manualDirection !== selectedBranchId) return;
  const { startDate, endDate, timeContext } = event;
  const date = [startDate, endDate].filter(Boolean).join(" 至 ").replace(/T/gu, " ");
  // The event ID is enough to open the original. A pre-1970 node's signed
  // epoch is valid in storage but not accepted by the chart's node URL.
  const href = event.revisionId ? "/cases/" + event.caseId + "/revisions/" + event.revisionId
    + buildChartSearch("research", undefined, { eventId: event.id }) : undefined;
  return {
    id: event.id, kind: "event", year: startDate ? Number(startDate.slice(0, 4)) : null,
    endYear: endDate ? Number(endDate.slice(0, 4)) : undefined,
    endMonth: endDate && endDate.length >= 7 ? Number(endDate.slice(5, 7)) : undefined,
    month: startDate && startDate.length >= 7 ? Number(startDate.slice(5, 7)) : undefined,
    date: timeContext.kind === "zoned_minute" ? date + " " + timeContext.timeZone : date,
    title: safeVisibleText(event.title, "记录的经历"), text: safeVisibleText(event.body, "", 8000),
    evaluation: eventRatings[event.feedback], createdAt: event.createdAt, href
  };
}

// Feedback choices save the original subject ID, not a separate reading scope.
// Check repeated identifiers in the ID itself. A January segment can belong
// to the preceding solar year, so its timestamp must never supply that year.
const yearId = /(?<year>\d{4})/u.source;
const branchId = /(?<branch>locked|forward|backward)/u.source;
const domainId = /(?<domain>career|wealth|relationship)/u.source;
const nodeId = /-?\d+\.[a-f0-9]{64}/u.source;
const instant = /(?<start>\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)/u.source;
const plainMonth = new RegExp(`^month-${nodeId}$`, "u");
const annualSegment = `${yearId}-${branchId}:${instant}`;
const monthSegment = String.raw`(?<node>${nodeId})-${branchId}:\k<node>:(?:${nodeId}|year-only):${instant}-${domainId}`;
const subjectFormat = (prefix: string, suffix: string) => ({ prefix, pattern: new RegExp(`^${prefix}${suffix}$`, "u") });
const feedbackFormats = [
  subjectFormat("annual-domain-", `${annualSegment}-${domainId}`),
  subjectFormat("contextual-annual-", `${annualSegment}-${domainId}`),
  subjectFormat("annual-life-story-", String.raw`${yearId}-${branchId}-\k<branch>:${instant}`),
  subjectFormat("annual-month-story-", `${yearId}-${monthSegment}`),
  subjectFormat("monthly-domain-", monthSegment),
  subjectFormat("life-stage-year-", `${branchId}:${nodeId}:${yearId}`),
  subjectFormat("event-", String.raw`${yearId}-annual-event:\k<year>:(?<domain>career|wealth|relationship|change):[^:\s]+:[^:\s]+`),
  subjectFormat("annual-event-composed-", `${annualSegment}-settlement-closeout`),
  subjectFormat("annual-event-", `${annualSegment}-${domainId}-(?:work-change|study|proposal|delivery|settlement|new-collaboration|shared-arrangements)`)
];

type FeedbackScope = Pick<YearRecord, "year" | "domain" | "domains"> & { branch?: string };
function feedbackScope(id: string, label: string): FeedbackScope | undefined {
  // Only the two old month choices store their solar year in the label.
  const monthYear = () => /^(\d{4})年/u.exec(label)?.[1];
  const format = feedbackFormats.find(entry => id.startsWith(entry.prefix));
  if (!format) {
    const year = plainMonth.test(id) ? monthYear() : /^annual-(\d{4})$/u.exec(id)?.[1];
    return { year: year ? Number(year) : null };
  }
  const fields = format.pattern.exec(id)?.groups;
  if (!fields) return;
  if (fields.start) {
    const start = new Date(fields.start);
    if (!Number.isFinite(start.getTime()) || start.toISOString() !== fields.start) return;
  }
  if (format.prefix === "annual-event-composed-") {
    return { year: Number(fields.year), branch: fields.branch, domains: ["career", "wealth"] };
  }
  const year = format.prefix === "monthly-domain-" ? monthYear() : fields.year;
  return { year: year ? Number(year) : null, branch: fields.branch, domain: fields.domain };
}

function projectFeedback(record: ResearchNoteRecord, doc: ReadingFeedbackDocument, model: Model, warnings: Set<string>): YearRecord | undefined {
  const { source, subjectId, subjectLabel, originalConclusion, actualSituation, rating, aspect, occurredAt } = doc;
  const binding = model.sourceBinding;
  if (source.revisionId !== binding.revisionId || source.chartResultHash !== binding.chartResultHash
    || source.includeHour !== binding.includeHour) { warnings.add(unboundFeedback); return; }

  const scope = feedbackScope(subjectId, subjectLabel);
  if (!scope) { warnings.add(invalidFeedbackScope); return; }
  const { year, branch, domain, domains } = scope;
  if (branch && branch !== model.selectedBranchId) return;
  const date = safeVisibleText(occurredAt, "", 300);
  return {
    id: record.id, kind: "feedback", year, month: occurrenceMonth(date), domain, domains,
    title: safeVisibleText(subjectLabel, "解读反馈"), text: safeVisibleText(actualSituation, "", 8000),
    original: safeVisibleText(originalConclusion, "", 10000), evaluation: FEEDBACK_RATINGS[rating],
    detail: safeVisibleText(aspect, "", 2000) || undefined, date, createdAt: record.createdAt
  };
}

function inScope(target: ReadingCaseReviewTarget, model: Model) {
  const s = target.sourceSnapshot, binding = model.sourceBinding;
  return s.caseId === binding.caseId && s.revisionId === binding.revisionId && s.chartResultHash === binding.chartResultHash
    && s.ruleProfileDigest === binding.ruleProfileDigest && s.includeHour === binding.includeHour;
}

// The caller supplies one case's notes, including referenced report snapshots
// and archived entries for chain verification. Load each needed snapshot once,
// then pass only that conclusion's chain into the existing read-only verifier.
export async function collectYearRecords(model: Model, notes: readonly ResearchNoteRecord[], events: readonly EventRecord[])
  : Promise<{ items: YearRecord[]; warnings: string[] }> {
  const { caseId, revisionId } = model.sourceBinding;
  const items: YearRecord[] = [], warnings = new Set<string>();
  const reports = new Map<string, ResearchNoteRecord>();
  const chains = new Map<string, Map<string, ResearchNoteRecord[]>>();
  const feedback = new Map<string, YearRecord>();
  const reviews = new Map<string, ResearchNoteRecord[]>();
  const local = new Map<string, ResearchNoteRecord | null>();
  for (const note of notes) {
    if (note.caseId !== caseId || note.anchor.kind !== "revision" || note.anchor.revisionId !== revisionId) continue;
    local.set(note.id, local.has(note.id) ? null : note);
  }
  for (const note of local.values()) {
    if (!note) { warnings.add("有重复的记录编号，未自动选择其中一条。"); continue; }
    if (note.tags.includes(LOCAL_READING_SNAPSHOT_TAG)) {
      if (note.lifecycle === "active") reports.set(note.id, note);
    } else if (note.tags.includes(LOCAL_READING_CASE_REVIEW_TAG)) {
      const parsed = parseReadingCaseReview(note.body);
      if (parsed.kind !== "entry" || !researchNoteRecordSchema.safeParse(note).success) {
        if (note.lifecycle === "active") warnings.add(unverified);
        continue;
      }
      const { reportRef, conclusion } = parsed.value.target;
      if (conclusion.scope.level === "natal" || conclusion.scope.branchId !== model.selectedBranchId) continue;
      const byConclusion = chains.get(reportRef.noteId) ?? new Map<string, ResearchNoteRecord[]>();
      const chain = byConclusion.get(conclusion.stableId) ?? [];
      chain.push(note);
      byConclusion.set(conclusion.stableId, chain);
      chains.set(reportRef.noteId, byConclusion);
    } else if (note.tags.includes(LOCAL_READING_FEEDBACK_TAG)) {
      if (note.lifecycle !== "active" && !note.tags.includes(LOCAL_READING_REVIEW_TAG)) continue;
      if (!researchNoteRecordSchema.safeParse(note).success) { warnings.add(unboundFeedback); continue; }
      const parsed = parseReadingFeedback(note.body);
      if (parsed.kind === "review" && note.tags.includes(LOCAL_READING_REVIEW_TAG)) {
        const id = parsed.value.root.noteId;
        const chain = reviews.get(id) ?? [];
        chain.push(note);
        reviews.set(id, chain);
      } else if (parsed.kind === "feedback" && !note.tags.includes(LOCAL_READING_REVIEW_TAG)) {
        const item = projectFeedback(note, parsed.value, model, warnings);
        if (item) feedback.set(note.id, item);
      } else if (note.lifecycle === "active") warnings.add(unboundFeedback);
    }
  }

  for (const [id, item] of feedback) {
    items.push(item);
    const chain = reviews.get(id);
    if (!chain) continue;
    const root = local.get(id)!;
    const thread = await readFeedbackThread(root, chain);
    if (thread.issues.length) { warnings.add(unboundFeedback); continue; }
    for (const { record, value } of thread.reviews) {
      if (record.lifecycle !== "active") continue;
      const date = safeVisibleText(value.occurredAt, "", 300);
      items.push({ ...item, id: record.id, title: "复核 · " + item.title, text: safeVisibleText(value.notes, "", 8000),
        evaluation: FEEDBACK_REVIEW_STATES[value.state], detail: safeVisibleText(value.revisedConclusion, "", 8000) || undefined,
        date, month: occurrenceMonth(date), createdAt: record.createdAt });
    }
  }
  for (const [id, chain] of reviews) {
    if (!local.get(id) && chain.some(r => r.lifecycle === "active")) warnings.add(unboundFeedback);
  }

  for (const [reportId, byConclusion] of chains) {
    const report = reports.get(reportId);
    if (![...byConclusion.values()].some(chain => chain.some(r => r.lifecycle === "active"))) continue;
    if (!report) { warnings.add(unverified); continue; }
    try {
      const targets = new Map((await loadReadingCaseReviewTargets(report)).map(t => [t.conclusion.stableId, t]));
      for (const [conclusionId, chain] of byConclusion) {
        const target = targets.get(conclusionId);
        if (!target || !inScope(target, model)) { warnings.add(unverified); continue; }
        const { scope, domain, label, text } = target.conclusion;
        if (scope.level === "natal" || scope.branchId !== model.selectedBranchId || scope.year === null) {
          warnings.add(unverified);
          continue;
        }
        const thread = await readReadingCaseReviewThread(target, chain);
        if (thread.parallel) warnings.add("有并行保存的后记，已分别列出。请回到原句核对后接续。");
        else if (thread.issues.length) { warnings.add(unverified); continue; }
        for (const { record, value } of thread.entries) {
          if (record.lifecycle !== "active") continue;
          const { fact, evaluation, correctionOf, correctionReason } = value;
          const date = safeVisibleText(fact.occurredAt, "", 300);
          items.push({
            id: record.id, kind: "postscript", year: scope.year, month: occurrenceMonth(date), domain, date,
            title: safeVisibleText(label, "原解读"), text: safeVisibleText(fact.description, "", 8000),
            evaluation: evaluation.category === "not_evaluated" ? undefined : CASE_REVIEW_EVALUATIONS[evaluation.category],
            detail: safeVisibleText(evaluation.notes, "", 8000) || undefined,
            correction: correctionOf ? safeVisibleText(correctionReason, "更正", 2000) : undefined,
            original: safeVisibleText(text, "", 10000), createdAt: record.createdAt, reportId, conclusionId,
            startInstant: scope.startInstant ?? undefined, endExclusiveInstant: scope.endExclusiveInstant ?? undefined,
            href: "/reports?" + new URLSearchParams({ case: caseId, report: reportId, review: record.id })
          });
        }
      }
    } catch { warnings.add(unverified); }
  }
  for (const event of events) {
    try {
      const item = projectEvent(event, model, warnings);
      if (item) items.push(item);
    } catch { warnings.add(unboundEvent); }
  }
  return { items, warnings: [...warnings] };
}
