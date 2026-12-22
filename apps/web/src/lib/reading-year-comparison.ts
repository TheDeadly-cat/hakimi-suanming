import type { LocalAnnualOutlook, LocalAnnualYear } from "./local-annual-outlook";
import { annualDomains, type MainRouteReading } from "./main-route-reading";
import { readAnnualLifeHeading, type ReadingConclusion, type ReadingExplanationIndex } from "./reading-explanation-index";
import { readAnnualWordEvidence, type AnnualWordEvidence } from "./annual-word-evidence";
import { insufficientMoney } from "./annual-money-display";
import { matchesReadingOrigin } from "./local-reading-context";
import { insufficientRelationship } from "./annual-relationship-display";

export type YearDomain = typeof annualDomains[number];
export type ComparisonPassage = { item: ReadingConclusion; heading: string };
export type ComparisonSegment = {
  start: string; end: string; luck: string | null;
  passages: Partial<Record<YearDomain, ComparisonPassage>>;
};
export type ComparisonYear = { year: number; ganZhi: string; segments: ComparisonSegment[] };

export function comparisonTime(instant: string) {
  return new Date(Date.parse(instant) + 8 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");
}

function matchingLuck(year: LocalAnnualYear, segment: LocalAnnualYear["judgmentSegments"][number]) {
  const background = segment.judgment.backgroundRefs.find(ref => ref.nodeType === "dayun");
  if (!background) return null;
  const luck = year.dayunSegments.find(p => p.direction === segment.branchId && p.nodeRef.nodeId === background.nodeId
    && p.startInstant === segment.startInstant && p.endExclusiveInstant === segment.endExclusiveInstant
    && p.sourceStartInstant <= segment.startInstant && segment.endExclusiveInstant <= p.sourceEndExclusiveInstant);
  return luck?.ganZhi ?? null;
}

/** Read only the already computed live years. A missing month, path or saved
 * literal cannot supply a judgement for another interval. */
export function comparisonYears(model: MainRouteReading, annual?: LocalAnnualOutlook | null, index?: ReadingExplanationIndex): ComparisonYear[] {
  const binding = model.sourceBinding, source = index?.sourceSnapshot;
  if (model.status !== "ready" || !model.selectedBranchId || !annual || !index || !source
    || source.caseId !== binding.caseId || source.revisionId !== binding.revisionId || source.chartResultHash !== binding.chartResultHash
    || source.ruleProfileDigest !== binding.ruleProfileDigest || source.includeHour !== binding.includeHour
    || annual.revisionId !== binding.revisionId || annual.chartResultHash !== binding.chartResultHash) return [];
  const candidates = index.conclusions.filter(item => item.scope.level === "year" && item.scope.branchId === model.selectedBranchId
    && matchesReadingOrigin(source, item) && item.stableId.startsWith(binding.revisionId + "/"));
  const available = annual.years.filter(y => model.range.mode === "year" || (model.range.startYear !== null && model.range.endYear !== null
    && y.year >= model.range.startYear && y.year <= model.range.endYear));
  return available.flatMap(year => {
    if (!year.yearGanZhi || !year.startInstant || !year.endExclusiveInstant) return [];
    const periods = year.judgmentSegments.filter(s => s.branchId === model.selectedBranchId)
      .sort((a,b) => a.startInstant.localeCompare(b.startInstant));
    if (periods[0]?.startInstant !== year.startInstant || periods.at(-1)?.endExclusiveInstant !== year.endExclusiveInstant
      || periods.some((s,i) => s.startInstant >= s.endExclusiveInstant || (i > 0 && s.startInstant !== periods[i - 1]!.endExclusiveInstant))) return [];
    const segments = periods.map(segment => {
      const start = segment.startInstant, end = segment.endExclusiveInstant;
      const passages: ComparisonSegment["passages"] = {};
      for (const domain of annualDomains) {
        const matching = candidates.filter(c => c.scope.year === year.year && c.domain === domain
          && c.scope.startInstant === start && c.scope.endExclusiveInstant === end);
        const item = matching[0];
        if (!item || matching.length !== 1 || item.evidence.annualWords && item.evidence.annualWords.yearGanZhi !== year.yearGanZhi) continue;
        const heading = readAnnualLifeHeading(item);
        if (heading) passages[domain] = { item, heading };
      }
      return { start, end, luck: matchingLuck(year, segment), passages };
    });
    if (!segments.some(s => annualDomains.some(domain => s.passages[domain]))) return [];
    return [{ year: year.year, ganZhi: year.yearGanZhi, segments }];
  }).sort((a, b) => a.year - b.year);
}

export function handoverSentence(year: ComparisonYear) {
  const [before, after] = year.segments;
  if (!before?.luck || !after?.luck || before.end !== after.start || before.luck === after.luck || year.segments.length !== 2) return null;
  const time = comparisonTime(after.start);
  return `${time.slice(0, 4)}年${Number(time.slice(5, 7))}月${Number(time.slice(8, 10))}日 ${time.slice(11)}（北京时间），从${before.luck}大运转入${after.luck}大运。`;
}

// Short descriptions of the questions actually raised in the printed income
// reading. Never derive an expense from the presence of a ten-god alone.
function sharedCostQuestion(year: ComparisonYear) {
  const topics = year.segments.map(s => {
    const entry = s.passages.wealth;
    if (!entry) return;
    const anchors = entry.item.evidence.annualWords?.anchors.filter(a => a.position === "annual") ?? [];
    const has = (word: string, part: "hidden" | "stem") => anchors.some(a => a.word === word && a.part === part);
    if (has("劫财", "hidden") && /垫付|垫一部分/u.test(entry.heading)) return "谁先垫钱";
    if (has("比肩", "hidden") && entry.heading.includes("分摊")) return "共同开销怎么分";
    if (has("劫财", "stem") && entry.heading.includes("分到自己手里")) return "合伙挣的钱自己能拿多少";
    if (has("比肩", "stem") && entry.heading.includes("多做的那部分")) return "多做的那份工有没有额外报酬";
  });
  return topics.every(topic => topic === topics[0]) ? topics[0] : undefined;
}

export function yearIntroduction(year: ComparisonYear, previous?: ComparisonYear) {
  const change = handoverSentence(year);
  if (change) return change;
  const first = year.segments[0];
  if (!first || year.segments.length > 1) return "";
  const { career, wealth, relationship } = first.passages;
  if (career && wealth && (wealth.heading === insufficientMoney
    || wealth.item.evidence.support.includes("no specific income event or applicable financial actor")) && relationship
    && (relationship.item.evidence.support.includes("no annual trigger; monthly triggers remain independent")
      || comparableText(relationship.heading, year.year) === insufficientRelationship)) {
    return "这一年主要看工作。收入和感情还缺少明确的线索。";
  }
  if (previous && previous.year === year.year - 1) {
    const last = sharedCostQuestion(previous), next = sharedCostQuestion(year);
    if (last && next && last !== next) return `${previous.year}年讲的是${last}，${year.year}年要看${next}。`;
  }
  return first.luck ? `这一年走${first.luck}大运，流年是${year.ganZhi}。` : `这一年的流年是${year.ganZhi}。`;
}

export function comparableText(value: string, year: number) {
  return value.replace(new RegExp(`^(?:${year}年|今年|这段时间)[，、]?`, "u"), "");
}

export function matchingSummary(a: ComparisonYear, b: ComparisonYear, domain: YearDomain) {
  const headings = (y: ComparisonYear) => y.segments.map(s => {
    const part = s.passages[domain];
    return part ? comparableText(part.heading, y.year) : null;
  });
  const all = [...headings(a), ...headings(b)];
  return all.length > 0 && all.every(line => line && line === all[0]);
}

export function nearestComparison(years: readonly ComparisonYear[], selected: number) {
  return years.find(y => y.year === selected - 1) ?? years.find(y => y.year === selected + 1);
}

export type ComparisonClue = { label: string; evidence: AnnualWordEvidence };

// A year can have identical short headings either side of a change in luck.
// Compare verified positions, never infer the reason from the heading alone.
export function comparisonClues(year: ComparisonYear, domain: YearDomain, index: ReadingExplanationIndex) {
  return year.segments.map(segment => {
    const passage = segment.passages[domain];
    const item = passage?.item;
    const clues = new Map<string, ComparisonClue>();
    if (item && item.domain === domain && item.scope.year === year.year && item.scope.startInstant === segment.start
      && item.scope.endExclusiveInstant === segment.end && item.evidence.annualWords?.yearGanZhi === year.ganZhi
      && readAnnualLifeHeading(item) === passage.heading) {
      for (const evidence of readAnnualWordEvidence(index, item)) {
        const moving = evidence.marks.find(mark => mark.position === "annual" || mark.position === "dayun");
        if (!moving) continue; // Do not promote an unchanging natal word to a new event.
        const luck = evidence.pillars.find(pillar => pillar.position === "dayun");
        if (moving.position === "dayun" && (!luck || luck.ganZhi !== segment.luck)) continue;
        const { word } = evidence;
        const label = moving.position === "dayun" ? `${luck!.ganZhi}大运 · ${word}`
          : moving.part === "hidden" ? `${year.ganZhi[1]}中藏${moving.char} · ${word}`
          : moving.part === "branch" && word.includes("与") ? `日支${word[0]}与流年${moving.char}无六合、六冲`
          : moving.part === "branch" ? `流年地支 · ${word}`
          : word.length === 3 ? `流年天干 · ${word}` : `流年天干${moving.char} · ${word}`;
        const key = JSON.stringify([word, evidence.marks, luck?.ganZhi]);
        if (!clues.has(key)) clues.set(key, { label, evidence });
      }
    }
    return { segment, clues };
  });
}
