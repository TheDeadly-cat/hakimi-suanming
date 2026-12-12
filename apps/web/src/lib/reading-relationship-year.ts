import type { RevisionRecord } from "@hakimi/contracts";
import { LunarUtil } from "lunar-typescript";
import { canonicalizeStrengthTenGod } from "../../../../packages/bazi-interpretation/src/strength-policy";
import type { AnnualMonthContext, AnnualMonth } from "./annual-month-context";
import type { AnnualDomainBranchId } from "./local-annual-domain-reading";
import type { LocalAnnualOutlook, LocalAnnualYear, LocalAnnualDayunSegment } from "./local-annual-outlook";
import type { ReadingConclusion, ReadingExplanationIndex } from "./reading-explanation-index";

export type RelationshipLuckPeriod = Pick<LocalAnnualDayunSegment,
  "ganZhi" | "stemTenGod" | "startInstant" | "endExclusiveInstant" | "sourceStartInstant" | "sourceEndExclusiveInstant">;
export interface RelationshipMonthReading {
  id: string; label: string; ganZhi: string; stemTenGod: string;
  startInstant: string; endExclusiveInstant: string; gap: string | null;
  periods: { id: string; startInstant: string; endExclusiveInstant: string; dayunGanZhi: string | null;
    text: string; basis: string; support?: string[]; personal: boolean }[];
}
export interface RelationshipYearReading {
  year: number; ganZhi: string; stemTenGod: string; startInstant: string; endExclusiveInstant: string;
  periods: RelationshipLuckPeriod[];
  months: RelationshipMonthReading[];
  monthsStatus: "loading" | "ready" | "unavailable";
}

type CalendarMonth = Omit<RelationshipMonthReading, "periods"> & {
  periods: Omit<RelationshipMonthReading["periods"][number], "text" | "personal">[];
};
interface RelationshipCalendar {
  binding: AnnualMonthContext["sourceBinding"];
  year: number; ganZhi: string | null; startInstant: string | null; endExclusiveInstant: string | null;
  branches: Map<AnnualDomainBranchId, CalendarMonth[]>;
}
const natalColumns: Record<string, string> = { year: "年", month: "月", day: "日", hour: "时" };
export interface ReadingTimeSource {
  annual: LocalAnnualOutlook | null;
  index: ReadingExplanationIndex | null;
  calendar: RelationshipCalendar | null;
  requestedYear: number;
  loading: boolean;
  error: string | null;
}

function supportedMonthFacts(item: ReadingConclusion, month: CalendarMonth, day: RevisionRecord["facts"]["pillars"]["day"]) {
  if (item.origin === "personal") return [];
  // These decisions were attached to the sentences actually printed for this month's event.
  const facts = item.evidence.ruleApplications.filter(rule => rule.ruleId === "independent-event-evidence")
    .flatMap(rule => [...rule.support, ...rule.limitations.filter(line => line.startsWith("本月干"))]);
  const stem = month.ganZhi[0];
  return [...new Set(facts.flatMap(fact => {
    // The palace comparison is already printed in full next to the reading.
    if (fact.startsWith(`本月${month.ganZhi}与原日支${day.branch}有`)) return [];
    if (fact.startsWith(`本月透${stem}${month.stemTenGod}，属于传统财星视角的主星角色；`)
      || fact.startsWith(`本月透${stem}${month.stemTenGod}，属于传统官杀视角的主星角色；`)) {
      return [`月干${stem}对日干${day.stem}叫${month.stemTenGod}。这份读法把${month.stemTenGod}当作伴侣星，这个月出现了这个字。`];
    }
    const contact = /^本月干(.)与原(year|month|day|hour)柱明透(.)(正财|正官|七杀)有(天干五合|天干冲)；原星位置保留。$/u.exec(fact);
    if (contact && contact[1] === stem) {
      const [, monthStem, position, natalStem, god, kind] = contact;
      return [`出生盘${natalColumns[position!]}干的${natalStem}是${god}，这份读法用它看伴侣。月干${monthStem}与${natalStem}${kind === "天干五合" ? "相合" : "相冲"}。`];
    }
    return [fact];
  }))];
}

function projectMonth(revision: RevisionRecord, year: LocalAnnualYear, month: AnnualMonth,
  branch: AnnualMonth["branches"][number]): CalendarMonth {
  const day = revision.facts.pillars.day;
  const monthBranch = month.ganZhi[1]!;
  const relation = month.monthlyRelationshipFacts[0]?.relationType;
  const periods = branch.periods.flatMap(({ monthlySegment, startInstant, endExclusiveInstant }) => {
    if (!monthlySegment.domains.some(domain => domain.id === "relationship")) return [];
    const luckRef = monthlySegment.backgroundRefs.find(ref => ref.nodeType === "dayun");
    const luck = luckRef && year.dayunSegments.find(item => item.direction === branch.id && item.nodeRef.nodeId === luckRef.nodeId
      && item.startInstant <= startInstant && endExclusiveInstant <= item.endExclusiveInstant);
    const adult = monthlySegment.ageStage === "adult";
    const location = adult ? `日柱${day.ganZhi}下面的${day.branch}是夫妻宫` : `日柱${day.ganZhi}下面的字是${day.branch}`;
    const pair = `月支是${monthBranch}，${location}。`;
    const basis = pair + (relation === "branch_six_combination" ? `${day.branch}和${monthBranch}是六合。`
      : relation === "branch_six_clash" ? `${day.branch}和${monthBranch}是六冲。`
      : `${day.branch}和${monthBranch}没有构成六合或六冲。`);
    return [{ id: monthlySegment.id, startInstant, endExclusiveInstant, dayunGanZhi: luck?.ganZhi ?? null, basis }];
  });
  const gap = month.status === "before_birth" ? "这个月在出生之前，只能查看节令和日期。"
    : branch.gaps.length ? [...new Set(branch.gaps.map(item => item.message))].join(" ")
    : !periods.length ? "这个月没有可用的感情解读。" : null;
  return { id: month.monthId, label: month.label, ganZhi: month.ganZhi, stemTenGod: month.stemTenGod,
    startInstant: month.startInstant, endExclusiveInstant: month.endExclusiveInstant, periods, gap };
}

/** Project the already-verified year/month bridge once, without keeping a second copy of the underlying judgments. */
export function relationshipCalendar(revision: RevisionRecord, year: LocalAnnualYear, context: AnnualMonthContext): RelationshipCalendar | null {
  const binding = context.sourceBinding;
  if (binding.caseId !== revision.caseId || binding.revisionId !== revision.id || binding.chartResultHash !== revision.manifest.resultHash
    || context.year !== year.year || context.yearNodeRef?.nodeId !== year.transitNodeRef?.nodeId || context.yearGanZhi !== year.yearGanZhi
    || context.startInstant !== year.startInstant || context.endExclusiveInstant !== year.endExclusiveInstant) return null;
  const branches = new Map<AnnualDomainBranchId, CalendarMonth[]>();
  for (const month of context.months) for (const branch of month.branches) {
    const months = branches.get(branch.id) ?? [];
    months.push(projectMonth(revision, year, month, branch));
    branches.set(branch.id, months);
  }
  return { binding: context.sourceBinding, year: context.year, ganZhi: context.yearGanZhi, startInstant: context.startInstant,
    endExclusiveInstant: context.endExclusiveInstant, branches };
}

export function readRelationshipYear(revision: RevisionRecord, source: ReadingTimeSource | undefined,
  yearNumber: number, branchId: string): RelationshipYearReading | null {
  const annual = source?.annual;
  if (!source || !annual || annual.revisionId !== revision.id || annual.chartResultHash !== revision.manifest.resultHash
    || (branchId !== "locked" && branchId !== "forward" && branchId !== "backward")) return null;
  const year = annual.years.find(item => item.year === yearNumber);
  const includeHour = revision.input.timePrecision !== "unknown_hour" && revision.input.timePrecision !== "date_only";
  if (!year?.startInstant || !year.endExclusiveInstant || !year.yearGanZhi || !year.ownJudgment
    || year.ownJudgment.sourceBinding.includeHour !== includeHour || !year.judgmentSegments.some(item => item.branchId === branchId)) return null;
  const calendar = source.calendar;
  const bound = calendar && source.requestedYear === yearNumber && calendar.year === yearNumber && calendar.ganZhi === year.yearGanZhi
    && calendar.startInstant === year.startInstant && calendar.endExclusiveInstant === year.endExclusiveInstant
    && calendar.binding.caseId === revision.caseId && calendar.binding.revisionId === revision.id
    && calendar.binding.chartResultHash === revision.manifest.resultHash && calendar.binding.includeHour === includeHour;
  const index = source.index;
  const snapshot = index?.sourceSnapshot;
  const sameChart = snapshot?.caseId === revision.caseId && snapshot.revisionId === revision.id
    && snapshot.chartResultHash === revision.manifest.resultHash && snapshot.includeHour === includeHour;
  const months: RelationshipMonthReading[] = [];
  if (bound && sameChart && index && !source.loading && !source.error) {
    const conclusions = new Map(index.conclusions.filter(item => item.domain === "relationship" && item.scope.level === "month"
      && item.scope.year === yearNumber && item.scope.branchId === branchId).map(item => [item.stableId, item]));
    for (const month of calendar.branches.get(branchId) ?? []) {
      const periods = month.periods.flatMap(period => {
        const item = conclusions.get(`${revision.id}/month:${branchId}:${yearNumber}:${period.id}:relationship`);
        if (!item || item.scope.startInstant !== period.startInstant || item.scope.endExclusiveInstant !== period.endExclusiveInstant) return [];
        return [{ ...period, text: item.text, support: supportedMonthFacts(item, month, revision.facts.pillars.day), personal: item.origin === "personal" }];
      });
      const gap = periods.length === month.periods.length ? month.gap : "这个月有一段没有对应的感情原文。";
      months.push({ ...month, periods, gap });
    }
  }
  const stemTenGod = canonicalizeStrengthTenGod(LunarUtil.SHI_SHEN[revision.facts.pillars.day.stem + year.yearGanZhi[0]] ?? "");
  return { year: yearNumber, ganZhi: year.yearGanZhi, stemTenGod, startInstant: year.startInstant, endExclusiveInstant: year.endExclusiveInstant,
    periods: year.dayunSegments.filter(period => period.direction === branchId), months,
    monthsStatus: months.length ? "ready" : (source.requestedYear !== yearNumber || source.loading) ? "loading" : "unavailable" };
}
