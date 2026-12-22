import { canonicalStringify } from "@hakimi/integrity";
import type { RevisionRecord, TransitNodeRef } from "@hakimi/contracts";
import { LOCAL_ANNUAL_OUTLOOK_VERSION, type LocalAnnualOutlook } from "./local-annual-outlook";
import { LOCAL_OUTLOOK_JUDGMENT_VERSION, LOCAL_OUTLOOK_POLICY_VERSION, type LocalOutlookJudgment } from "./local-outlook-judgment";
import { buildReadingTimeline, type LocalReadingTimeline, type ReadingTimelineBranchId, type ReadingTimelineGap, type ReadingTimelineTurningPoint } from "./local-reading-timeline";
import { plainYearPeriods, plainYearTopic } from "./plain-year-overview";
import { matchesReadingOrigin } from "./local-reading-context";
import { readingDirectionLabel, readAnnualLifeHeading, validateReadingExplanationIndex, type ReadingExplanationIndex } from "./reading-explanation-index";

export const MAIN_ROUTE_READING_VERSION = "hakimi.main-route-reading/0.2.3" as const;
export const CONTEXT_MAIN_ROUTE_VERSION = "hakimi.main-route-reading/0.2.4" as const;
export const annualDomains = ["career", "wealth", "relationship"] as const;
export type MainRouteRange = "year" | "three_years" | "ten_years";
export type MainRouteState = "favorable" | "opportunity" | "caution" | "mixed" | "theme" | "unclear";
export interface MainRouteTarget { year: number; branchId: ReadingTimelineBranchId; startInstant: string; endExclusiveInstant: string }
export interface MainRouteStage {
  id: string; sourceStageId: string; branchId: ReadingTimelineBranchId;
  startYear: number; endYear: number; startInstant: string; endExclusiveInstant: string;
  sourceStartInstant: string; sourceEndExclusiveInstant: string;
  state: MainRouteState; caption: string; headline: string; summary: string; topic: string;
  primaryAxis: LocalOutlookJudgment["primaryAxis"]; target: MainRouteTarget;
  yearLinks: { year: number; nodeRef: TransitNodeRef; startInstant: string; endExclusiveInstant: string }[];
  conditions: string[]; evidence: string[]; sourceIds: string[]; sourceVersions: string[];
}
export interface MainRouteDomainNote {
  conclusionId: string; conclusionIds: string[]; domain: "career" | "wealth" | "relationship"; domainLabel: string;
  direction: string | null; directionLabel: string; text: string; target: MainRouteTarget;
  sourceSubjects: string[]; sourceVersions: string[]; conditions: string[];
}
export interface MainRouteReading {
  version: typeof MAIN_ROUTE_READING_VERSION | typeof CONTEXT_MAIN_ROUTE_VERSION;
  sourceBinding: { caseId: string; revisionId: string; chartResultHash: string; includeHour: boolean; ruleProfileDigest: string };
  sourceVersions: string[];
  status: "ready" | "choose_branch" | "unavailable";
  range: { mode: MainRouteRange; startYear: number | null; endYear: number | null; requestedStartYear: number | null; requestedEndYear: number | null; label: string; coverageNote: string | null };
  headline: string; summary: string[]; keyCondition: string | null; keyConditionPlain: string | null; conditions: string[];
  branches: { id: ReadingTimelineBranchId; label: string }[];
  selectedBranchId: ReadingTimelineBranchId | null; assumption: string | null;
  stages: MainRouteStage[]; gaps: ReadingTimelineGap[]; nextTurningPoint: ReadingTimelineTurningPoint | null;
  turningPoints: ReadingTimelineTurningPoint[]; primaryYear: number | null;
  domainNotes: MainRouteDomainNote[];
  limitations: string[];
}
export interface MainRouteReadingInput {
  revision: RevisionRecord; annual: LocalAnnualOutlook | null; timeline?: LocalReadingTimeline | null;
  includeHour?: boolean; selectedYear?: number; range?: MainRouteRange;
  branchId?: "locked" | "forward" | "backward";
  explanationIndex?: ReadingExplanationIndex | null;
}

const unique = (values: readonly string[]) => [...new Set(values.filter(Boolean))];
const same = (left: unknown, right: unknown) => canonicalStringify(left) === canonicalStringify(right);
const labels: Record<MainRouteState, string> = {
  favorable: "较顺", opportunity: "有机会但有条件", caution: "较费力", mixed: "利弊交织", theme: "主题明确，顺逆未定", unclear: "暂未确定"
};
const steady: Record<MainRouteState, string> = {
  favorable: "整体较易推进。", opportunity: "有可推进的机会，能否落实仍取决于条件。", caution: "整体推进较费力。",
  mixed: "有推进窗口，同时仍受阻力牵制。", theme: "这一阶段主题明确，顺逆暂未确定。", unclear: "关键条件尚未明确，当前不能定下顺逆。"
};
const yearLabel = (start: number, end: number) => start === end ? `${start}年` : `${start}—${end}年`;
const isOpportunity = (state: MainRouteState) => state === "favorable" || state === "opportunity";
// Exclude explicit method/format declarations, not words such as “threshold”:
// an actual sensitivity condition comparing thresholds must remain intact.
const substantiveCondition = (condition: string) => !!condition.trim()
  && !/^(?:模型边界：|判断区间\s|个人解释仅从出生瞬时\s|日期按|本分支与|当前按|顺逆(?:未|尚未|方向)|按当前修订|若按(?:顺|逆)行)/u.test(condition)
  && !/^(?:结构规则为本地联合谓词|日主自身同类根与印星的根分别保留|原局合冲与三合、三会线索单列|未覆盖或条件不足不等于相反方向成立|负荷分界、根气代理、作用先后与轴优先级是版本化本地模型|合冲不自动合化或删除作用；未覆盖|出生月调候移用于岁运属于新增应用模型)/u.test(condition);
const judgmentSignature = (judgment: LocalOutlookJudgment) => ({ label: judgment.label, primaryAxis: judgment.primaryAxis,
  axes: judgment.axes.map(axis => ({ axis: axis.axis, pathId: axis.pathId, effect: axis.effect })).sort((a, b) => a.axis.localeCompare(b.axis)) });

function orderedAnnual(source: LocalAnnualOutlook): LocalAnnualOutlook {
  const result = structuredClone(source);
  result.years.sort((a, b) => a.year - b.year);
  for (const year of result.years) {
    year.judgmentSegments.sort((a, b) => a.branchId.localeCompare(b.branchId)
      || Date.parse(a.startInstant) - Date.parse(b.startInstant) || a.id.localeCompare(b.id));
    // A year's aggregate may deliberately contain axes from several segments.
    // Only a single segment selects one primary axis and must be unambiguous.
    for (const judgment of year.judgmentSegments.map(segment => segment.judgment)) {
      if (new Set(judgment.axes.map(axis => axis.axis)).size !== judgment.axes.length || new Set(judgment.axes.map(axis => axis.id)).size !== judgment.axes.length) {
        throw new Error("主走势原判断的作用轴重复，不能按数组顺序选择其中一项。");
      }
      judgment.axes.sort((a, b) => a.axis.localeCompare(b.axis));
    }
  }
  return result;
}

function unresolvedDirectionReason(revision: RevisionRecord): string {
  const rule = revision.ruleProfile.luckCycle;
  return revision.input.sex === "unspecified" && rule.directionRule === "year_stem_yinyang_and_gender" && rule.unknownValuePolicy === "require_manual_direction"
    ? "出生性别未填写；当前规则需要结合出生年的天干阴阳与性别确定大运顺序。"
    : "现有资料和规则不足以确认哪套路径适用。";
}

/** Known conditions have exact readings. For an unfamiliar sentence, describe
 * the producer's structured uncertainty without guessing what the text means. */
function plainKeyCondition(judgment: LocalOutlookJudgment | undefined, condition: string | null): string | null {
  if (!judgment || !condition || judgment.version !== LOCAL_OUTLOOK_JUDGMENT_VERSION || judgment.policyVersion !== LOCAL_OUTLOOK_POLICY_VERSION) return null;
  const primary = judgment.axes.find(axis => axis.axis === judgment.primaryAxis);
  if (!primary) return null;
  if (primary.unresolvedConditions.includes(condition)) {
    if (condition === "财食/承接的0.8、1.0、1.2替代分界不一致；主句沿1.0本地模型，轻重分歧保留为条件。")
      return "换一种衡量方式，事情要花多少力气就会有不同判断。先看看新增的任务和手头的帮助是否相称。";
    if (condition === "救应已识别具体对象与根气，但强度、先后及是否完全奏效未由出现次数证明。")
      return "有可能缓和困难的办法，还要看这种帮助何时到位、能帮到哪一步。";
    return {
      balance: "新增的事情要花多少力气，自己能得到多少帮助，这两面还需要核对。",
      pattern: "眼前的要求和能用上的帮助怎样配合，还需要核对，暂时不能把结果说定。",
      seasonal: "这一段还需要核对，原先缺少的条件是否已经补齐，以及它现在能起多大作用。"
    }[primary.axis];
  }
  if (!primary.blockers.includes(condition)) return null;
  const backgroundControl = /^(?:大运|流年|节令月)([甲乙丙丁戊己庚辛壬癸])[子丑寅卯辰巳午未申酉戌亥]透\1可克(?:年|月|时)柱透[甲乙丙丁戊己庚辛壬癸]；原已保护的(?:正印|偏印|食神|伤官|正财|偏财|正官|七杀|比肩|劫财)支点受到牵连，进入本段持续条件。$/u;
  if (!backgroundControl.test(condition)) return "这段解读单独讨论了进度会不会受影响。具体适用的情况，还需要核对。";
  if (/原已保护的(?:比肩|劫财)支点/u.test(condition)) return "原先有人能搭把手，现在未必帮得上。";
  return "原先能借上的力，现在未必借得上。";
}

function stateFor(judgment: LocalOutlookJudgment, periodGroup: ReturnType<typeof plainYearPeriods>[number]["group"]): MainRouteState {
  if (periodGroup !== "unclear") return periodGroup;
  const primary = judgment.axes.find(axis => axis.axis === judgment.primaryAxis);
  return judgment.label === "主题解读" || primary?.effect === "neutral" ? "theme" : "unclear";
}

/** This is a qualitative projection of the producer's categories, not a new
 * ranking. A change is described only between adjacent, computed intervals. */
function mainSentence(stages: MainRouteStage[], gaps: ReadingTimelineGap[]): string {
  const first = stages[0];
  if (!first) return "这段时间还没有可用判断。";
  const coverageGaps = gaps.filter(gap => gap.kind !== "missing_background");
  if (coverageGaps.length) return `已算出的首段${labels[first.state]}；所选范围有结果缺口，暂不连成完整走势。`;
  const changed = stages.find(stage => stage.state !== first.state);
  if (!changed) return first.state === "theme"
    ? `${new Set(stages.map(stage => stage.topic)).size > 1 ? "首段" : "这一阶段"}以${first.topic}为主，${new Set(stages.map(stage => stage.topic)).size > 1 ? "后续主题有变化；各段" : ""}顺逆暂未确定。`
    : steady[first.state];
  const changedIndex = stages.indexOf(changed);
  if (stages[changedIndex - 1]!.endExclusiveInstant !== changed.startInstant) return `前段${labels[first.state]}；后段${labels[changed.state]}，两段之间未形成连续覆盖。`;
  const last = stages.at(-1)!;
  let text: string;
  if (first.state === "caution" && isOpportunity(changed.state)) text = "先费力，随后出现改善窗口";
  else if (isOpportunity(first.state) && changed.state === "caution") text = "前段有推进机会，随后阻力增加";
  else text = `前段${labels[first.state]}，随后${labels[changed.state]}`;
  // A middle improvement must not hide a later reversal. This does not smooth
  // or discard any stage: the complete, original interval list remains below.
  if (last !== changed && last.state !== changed.state) text += `，后段${labels[last.state]}`;
  return `${text}。`;
}

function domainNotes(index: ReadingExplanationIndex | null | undefined, input: MainRouteReadingInput,
  stages: MainRouteStage[], branchId: ReadingTimelineBranchId | null): MainRouteDomainNote[] {
  if (!index) return [];
  const checked = validateReadingExplanationIndex(index), source = checked.sourceSnapshot, revision = input.revision;
  const includeHour = revision.input.timePrecision !== "unknown_hour" && revision.input.timePrecision !== "date_only";
  if (source.caseId !== revision.caseId || source.revisionId !== revision.id || source.chartResultHash !== revision.manifest.resultHash
    || source.includeHour !== includeHour || source.ruleProfileDigest !== revision.manifest.ruleProfileDigest
    || !same(source.ruleProfile, revision.ruleProfile) || !same(source.input, revision.input)
    || !same(source.engineVersions, { engine: revision.manifest.engine, timeZoneDatabase: revision.manifest.timeZoneDatabase ?? null })) {
    throw new Error("主走势的领域依据不属于当前人物、修订或规则版本。");
  }
  const currentVersions = [LOCAL_ANNUAL_OUTLOOK_VERSION, LOCAL_OUTLOOK_JUDGMENT_VERSION, LOCAL_OUTLOOK_POLICY_VERSION];
  const assertVersions = (versions: string[]) => {
    for (const current of currentVersions) if (versions.some(version => version.startsWith(`${current.slice(0, current.lastIndexOf("/"))}/`) && version !== current)) {
      throw new Error("主走势的领域依据混用了旧判断版本。");
    }
  };
  assertVersions(source.sourceVersions);
  const domainNames = { career: "事业", wealth: "收入", relationship: "感情" };
  const notes: MainRouteDomainNote[] = checked.conclusions.flatMap(conclusion => {
    const scope = conclusion.scope;
    if (conclusion.origin === "personal" || scope.level !== "year" || scope.branchId !== branchId
      || !(conclusion.domain in domainNames)) return [];
    const link = stages.flatMap(stage => stage.yearLinks).find(item => item.year === scope.year
      && item.startInstant === scope.startInstant && item.endExclusiveInstant === scope.endExclusiveInstant);
    if (!link) return []; // Never borrow a neighboring interval, natal text, or another branch.
    if (!matchesReadingOrigin(source, conclusion)) throw new Error("年度解读和生活背景记录不一致，请重新读取背景。");
    assertVersions(conclusion.sourceVersions);
    const domain = conclusion.domain as keyof typeof domainNames;
    return [{ conclusionId: conclusion.stableId, conclusionIds: [conclusion.stableId], domain, domainLabel: domainNames[domain], direction: conclusion.direction,
      directionLabel: readingDirectionLabel(conclusion.direction), text: conclusion.text,
      target: { year: link.year, branchId: branchId!, startInstant: link.startInstant, endExclusiveInstant: link.endExclusiveInstant },
      sourceSubjects: [...conclusion.sourceSubjects], sourceVersions: [...conclusion.sourceVersions],
      conditions: unique([...conclusion.evidence.limits, ...conclusion.evidence.unknowns]) }];
  });
  const grouped = new Map<string, MainRouteDomainNote>();
  const meaning = (note: MainRouteDomainNote) => ({ direction: note.direction, text: note.text,
    sourceSubjects: unique(note.sourceSubjects).sort(), sourceVersions: unique(note.sourceVersions).sort(), conditions: unique(note.conditions).sort() });
  for (const note of notes.sort((a, b) => a.conclusionId.localeCompare(b.conclusionId))) {
    const key = canonicalStringify({ domain: note.domain, target: note.target }), previous = grouped.get(key);
    if (previous) {
      if (!same(meaning(previous), meaning(note))) throw new Error("主走势同一领域和时段存在不同原结论，不能按数组顺序或重复数量选择。");
      previous.conclusionIds.push(note.conclusionId);
    } else grouped.set(key, note);
  }
  return [...grouped.values()].sort((a, b) => a.target.year - b.target.year || Date.parse(a.target.startInstant) - Date.parse(b.target.startInstant)
    || a.domain.localeCompare(b.domain));
}

function firstPeriodSummary(notes: MainRouteDomainNote[], first: MainRouteStage,
  year: LocalAnnualOutlook["years"][number], index?: ReadingExplanationIndex | null): string[] {
  const scoped = notes.filter(note => same(note.target, first.target));
  const lines: string[] = [];
  for (const domain of ["career", "wealth", "relationship"] as const) {
    const note = scoped.find(item => item.domain === domain);
    if (!note) continue;
    const original = index?.conclusions.find(item => item.stableId === note.conclusionId);
    const heading = original && readAnnualLifeHeading(original);
    let line = heading?.trim();
    if (!line && note.domain === "career" && original?.label === `${first.target.year}年 · 事业`) {
      if (note.direction === "favorable") {
        line = "工作上的事比较好推进。";
      } else if (note.direction === "pressured") {
        line = "工作上的事办起来可能比较费劲。";
      }
    }
    // A broad financial direction doesn't say whether income or spending changed.
    // Likewise, an unknown relationship direction doesn't establish a quiet year.
    if (line) lines.push(/[。！？]$/u.test(line) ? line : line + "。");
  }
  if (!lines.length) {
    const general: Record<MainRouteState, string> = {
      favorable: "这段时间办事可能比较顺手。", caution: "这段时间办事可能比平时费劲。",
      opportunity: "有些事有机会往前走，还得看手上的条件。", mixed: "有些事能往前走，有些地方还会卡住。",
      theme: "这段时间做事顺不顺，现在还说不准。", unclear: "这段时间会怎么样，现在还说不准。"
    };
    lines.push(general[first.state]);
  }
  const start = new Date(Date.parse(first.target.startInstant) + 8 * 3_600_000);
  const startMonth = `${start.getUTCFullYear()}年${start.getUTCMonth() + 1}月`;
  let period = `${startMonth}起`;
  if (year.startInstant !== first.target.startInstant || year.endExclusiveInstant !== first.target.endExclusiveInstant) {
    const end = new Date(Date.parse(first.target.endExclusiveInstant) + 8 * 3_600_000);
    const endYear = end.getUTCFullYear() === start.getUTCFullYear() ? "" : `${end.getUTCFullYear()}年`;
    period = `${startMonth}${start.getUTCDate()}日到${endYear}${end.getUTCMonth() + 1}月${end.getUTCDate()}日这段时间`;
  }
  // The date already supplies “这段时间” in the opening sentence.
  const opening = lines[0]!.replace(/^工作上，这段时间/u, "工作上").replace(/^这段时间/u, "");
  lines[0] = `${period}，${opening}`;
  return lines;
}

// Freeze what the reader sees. A year can have two different interpretations
// on either side of a handover, even when its overall direction is unchanged.
function annualSummary(notes: MainRouteDomainNote[], index: ReadingExplanationIndex, year: LocalAnnualOutlook["years"][number],
  branch: ReadingTimelineBranchId): string[] {
  const conclusions = new Map(index.conclusions.map(item => [item.stableId, item]));
  const periods = year.judgmentSegments.filter(segment => segment.branchId === branch)
    .sort((a, b) => a.startInstant.localeCompare(b.startInstant));
  const commonNames: Record<string, string> = { 事业: "工作", 财运: "收入", 感情: "感情" };
  return annualDomains.map(domain => {
    const matching = notes.filter(note => note.domain === domain && note.target.year === year.year);
    const name = matching.length ? conclusions.get(matching[0]!.conclusionId)?.label.split(" · ") : undefined;
    const label = name?.length === 2 ? commonNames[name[1]!] ?? name[1]!
      : { career: "工作", wealth: "收入", relationship: "感情" }[domain];
    const passages = periods.map(period => {
      const note = matching.find(item => item.target.startInstant === period.startInstant && item.target.endExclusiveInstant === period.endExclusiveInstant);
      const item = note && conclusions.get(note.conclusionId);
      let line = item && readAnnualLifeHeading(item);
      if (!line && item?.domain === "career" && item.label === `${year.year}年 · 事业`) {
        if (item.direction === "favorable") line = "工作上的事比较好推进。";
        if (item.direction === "pressured") line = "工作上的事办起来可能比较费劲。";
      }
      // Older sources may have only a detailed paragraph. Its full wording
      // stays available in the topic; a clipped half-sentence can lose a condition.
      const shortOriginal = item && item.text.length <= 90 && !/[\r\n]|(?:透干|藏干|日主|用神|食伤|格局|收入压力)/u.test(item.text) ? item.text : "";
      return { start: period.startInstant, text: line || shortOriginal || (item ? "这段的详细解读见原文。" : "这段时间暂无解读。") };
    });
    const different = unique(passages.map(item => item.text)).length > 1;
    const lines = passages.filter((item, i) => i === 0 || item.text !== passages[i - 1]!.text).map(item => {
      if (!different) return item.text;
      const start = new Date(Date.parse(item.start) + 8 * 3_600_000);
      return `${start.getUTCMonth() + 1}月${start.getUTCDate()}日起，${item.text}`;
    });
    return label + "：" + (lines.join("\n") || "这年暂无解读。");
  });
}

export function buildMainRouteReading(input: MainRouteReadingInput): MainRouteReading {
  const { revision, timeline: supplied } = input;
  const annual = input.annual ? orderedAnnual(input.annual) : null;
  if (!annual) {
    const includeHour = revision.input.timePrecision !== "unknown_hour" && revision.input.timePrecision !== "date_only";
    const mode = input.range ?? "three_years", year = input.selectedYear ?? null;
    if ((year !== null && (!Number.isSafeInteger(year) || year < 1 || year > 9999))
      || !["year", "three_years", "ten_years"].includes(mode)
      || (input.includeHour !== undefined && input.includeHour !== includeHour)) throw new Error("主走势查看范围或时柱范围无效。");
    return { version: MAIN_ROUTE_READING_VERSION,
      sourceBinding: { caseId: revision.caseId, revisionId: revision.id, chartResultHash: revision.manifest.resultHash, includeHour, ruleProfileDigest: revision.manifest.ruleProfileDigest },
      sourceVersions: [MAIN_ROUTE_READING_VERSION], status: "unavailable",
      range: { mode, startYear: null, endYear: null, requestedStartYear: year, requestedEndYear: year === null ? null : year + ({ year: 1, three_years: 3, ten_years: 10 }[mode]) - 1,
        label: year === null ? "等待年度结果" : `${year}年起 · 年度结果未载入`, coverageNote: "年度结果尚未载入，不用本命解释替代。" },
      headline: "这段时间还没有可用判断。", summary: ["年度结果载入后，再显示同一人物和范围的主判断。"], keyCondition: null, keyConditionPlain: null, conditions: [], branches: [],
      selectedBranchId: null, assumption: null, stages: [], gaps: [], nextTurningPoint: null, turningPoints: [], primaryYear: null, domainNotes: [], limitations: [] };
  }
  if (annual.version !== LOCAL_ANNUAL_OUTLOOK_VERSION) throw new Error("主走势不接受未支持的年度展示来源版本。");
  // Reuse the production validator/grouping, which checks every judgment's
  // revision, policy, target, interval, branch and background. No new horoscope
  // calculation or month preparation happens in this display layer.
  const timeline = buildReadingTimeline({ revision, annual });
  if (input.includeHour !== undefined && input.includeHour !== timeline.sourceBinding.includeHour) throw new Error("主走势时柱范围与当前资料不一致。");
  if (supplied && (supplied.version !== timeline.version || !same(supplied.sourceBinding, timeline.sourceBinding)
    || supplied.startYear !== timeline.startYear || supplied.endYear !== timeline.endYear
    || !same(supplied.stages, timeline.stages) || !same(supplied.turningPoints, timeline.turningPoints) || !same(supplied.gaps, timeline.gaps))) {
    throw new Error("主走势时间线与当前年度原结论不一致。");
  }
  const mode = input.range ?? "three_years", start = input.selectedYear ?? annual.startYear;
  if (!Number.isSafeInteger(start) || start < 1 || start > 9999 || !["year", "three_years", "ten_years"].includes(mode)) throw new Error("主走势查看范围无效。");
  const requestedEnd = start + ({ year: 1, three_years: 3, ten_years: 10 }[mode]) - 1;
  const intersects = start <= annual.endYear && requestedEnd >= annual.startYear;
  const startYear = intersects ? Math.max(start, annual.startYear) : start;
  const endYear = intersects ? Math.min(requestedEnd, annual.endYear) : requestedEnd;
  const range = { mode, startYear, endYear, requestedStartYear: start, requestedEndYear: requestedEnd, label: yearLabel(startYear, endYear),
    coverageNote: !intersects ? `${yearLabel(start, requestedEnd)}没有已计算的年度结果。`
      : startYear !== start || endYear !== requestedEnd ? `当前报告在所选范围只覆盖${yearLabel(startYear, endYear)}，其余年份未补算。` : null };
  const branches = timeline.branches.map(branch => ({ id: branch.id, label: branch.label }));
  const chosen = input.branchId ?? (branches.length === 1 ? branches[0]!.id : null);
  if (chosen !== null && !branches.some(branch => branch.id === chosen)) throw new Error("主走势所选分支不属于当前资料。");
  const stages: MainRouteStage[] = chosen === null ? [] : timeline.stages.filter(stage => stage.branchId === chosen).flatMap(stage => {
    const links = stage.yearLinks.filter(link => link.year >= startYear && link.year <= endYear);
    if (!links.length) return [];
    const first = links[0]!, last = links.at(-1)!, year = annual.years.find(item => item.year === first.year)!;
    const segment = year.judgmentSegments.find(item => item.branchId === chosen && item.startInstant === first.startInstant && item.endExclusiveInstant === first.endExclusiveInstant)!;
    const period = plainYearPeriods(year).find(item => item.segmentId === segment.id && item.branchId === chosen)!;
    const judgment = segment.judgment, state = stateFor(judgment, period.group);
    const judgments = links.map(link => annual.years.find(item => item.year === link.year)!.judgmentSegments.find(item =>
      item.branchId === chosen && item.startInstant === link.startInstant && item.endExclusiveInstant === link.endExclusiveInstant)!.judgment);
    return [{ id: `${stage.id}:${first.year}-${last.year}`, sourceStageId: stage.id, branchId: chosen,
      startYear: first.year, endYear: last.year, startInstant: first.startInstant, endExclusiveInstant: last.endExclusiveInstant,
      sourceStartInstant: stage.startInstant, sourceEndExclusiveInstant: stage.endExclusiveInstant,
      state, caption: labels[state], headline: judgment.headline, summary: judgment.summary,
      topic: plainYearTopic({ ...year, ownJudgment: judgment, judgmentSegments: [segment] }), primaryAxis: judgment.primaryAxis,
      target: { year: first.year, branchId: chosen, startInstant: first.startInstant, endExclusiveInstant: first.endExclusiveInstant },
      yearLinks: links.map(link => ({ year: link.year, nodeRef: structuredClone(link.nodeRef), startInstant: link.startInstant, endExclusiveInstant: link.endExclusiveInstant })),
      conditions: unique(judgments.flatMap(item => [...item.conditions, ...item.conflicts])), evidence: unique(links.flatMap(link => link.evidence)),
      sourceIds: unique(judgments.flatMap(item => item.sourceIds)), sourceVersions: unique(judgments.flatMap(item => [item.version, item.policyVersion])) }];
  });
  const gaps = intersects ? timeline.gaps.filter(gap => (chosen === null || gap.branchId === chosen) && gap.year >= startYear && gap.year <= endYear).map(gap => structuredClone(gap))
    : Array.from({ length: endYear - startYear + 1 }, (_, index): ReadingTimelineGap => ({ year: startYear + index, branchId: chosen ?? "unresolved", kind: "unavailable_year",
      startInstant: null, endExclusiveInstant: null, message: `${startYear + index}年不在当前已计算范围内。`, conditions: ["未使用本命或相邻年份替代。"] }));
  const turningPoints = chosen === null ? [] : timeline.turningPoints.filter(point => point.branchId === chosen && point.year >= startYear && point.year <= endYear
    && stages.some(stage => stage.yearLinks.some(link => link.startInstant === point.before.startInstant && link.endExclusiveInstant === point.before.endExclusiveInstant))
    && stages.some(stage => stage.yearLinks.some(link => link.startInstant === point.after.startInstant && link.endExclusiveInstant === point.after.endExclusiveInstant))).map(point => structuredClone(point));
  // Keep an unchanged handover as a real source boundary, but do not present it
  // as the next change in judgment. This compares the producer's own decisions,
  // not their wording, counts of findings, or an invented numeric trend score.
  const nextTurningPoint = turningPoints.find(point => {
    const sourceFor = (link: ReadingTimelineTurningPoint["before"]) => annual.years.find(year => year.year === link.year)!.judgmentSegments.find(segment =>
      segment.branchId === point.branchId && segment.startInstant === link.startInstant && segment.endExclusiveInstant === link.endExclusiveInstant)!.judgment;
    return !same(judgmentSignature(sourceFor(point.before)), judgmentSignature(sourceFor(point.after)));
  }) ?? null;
  const notes = domainNotes(input.explanationIndex, input, stages, chosen), first = stages[0];
  const firstYear = first && annual.years.find(year => year.year === first.target.year)!;
  const firstSource = first && firstYear!.judgmentSegments.find(segment => segment.branchId === chosen && segment.startInstant === first.startInstant)!.judgment;
  const primary = firstSource?.axes.find(axis => axis.axis === firstSource.primaryAxis);
  const substantive = primary?.unresolvedConditions.filter(substantiveCondition) ?? [];
  const conditions = unique([...(chosen && chosen !== "locked" ? [`当前按${chosen === "forward" ? "顺行" : "逆行"}假设阅读，另一分支仍然保留，未认定本分支更可能。`] : []),
    ...gaps.map(gap => `${gap.year}年：${gap.message}`), ...substantive, ...(firstSource?.conflicts ?? []), ...stages.flatMap(stage => stage.conditions)]);
  // The producer already chose its primary axis and ordered its conditions.
  // Keep that order and whole sentences; branch/range metadata is displayed in
  // its own fields and must not hide a negation or substantive limitation here.
  const keyCondition = substantive[0] ?? primary?.blockers.find(substantiveCondition)
    ?? firstSource?.conflicts.find(substantiveCondition) ?? firstSource?.conditions.find(substantiveCondition)
    ?? firstSource?.coverageGaps.find(substantiveCondition)
    ?? (firstSource ? "这段原判断未单列可用于核实的条件；暂不能说明哪些资料会改变这条路线。"
      : chosen === null ? unresolvedDirectionReason(revision) : gaps[0]?.message ?? null);
  let headline = mainSentence(stages, gaps);
  if (chosen === null) {
    let differenceYear: number | null = null;
    for (const year of annual.years.filter(item => item.year >= startYear && item.year <= endYear)) {
      const periods = plainYearPeriods(year);
      if (periods.some(a => periods.some(b => a.branchId !== b.branchId && Date.parse(a.startInstant) < Date.parse(b.endExclusiveInstant)
        && Date.parse(b.startInstant) < Date.parse(a.endExclusiveInstant) && a.group !== b.group))) { differenceYear = year.year; break; }
    }
    headline = differenceYear === null ? "资料方向尚未确定，请先选择要查看的假设。" : `从${differenceYear}年起，不同资料假设的主判断出现分歧。`;
  }
  const summary = first && mode === "year" && input.explanationIndex ? annualSummary(notes, input.explanationIndex, firstYear!, chosen!)
    : first ? firstPeriodSummary(notes, first, firstYear!, input.explanationIndex)
    : [chosen === null ? unresolvedDirectionReason(revision) : "请选择已有年度结果的年份。"];
  const conditionPlain = plainKeyCondition(firstSource, keyCondition) ?? (keyCondition && first
    ? firstSource?.conflicts.includes(keyCondition) ? "几种判断给出的方向有出入。这段时间会怎样发展，还要看哪一项条件能落实。"
      : firstSource?.coverageGaps.includes(keyCondition) ? "这段判断缺少部分资料。资料补齐后，结论还可能改变。"
        : keyCondition.startsWith("这段原判断未单列") ? "这段解读还没有指出，哪些具体条件会改变它。"
          : "这段判断还有一个条件需要核对。点开下方的依据，可以读到它的完整说明。"
    : null);
  const selectedIds = new Set(notes.flatMap(note => note.conclusionIds));
  const version = input.explanationIndex?.conclusions.some(c => c.origin === "contextual" && selectedIds.has(c.stableId))
    ? CONTEXT_MAIN_ROUTE_VERSION : MAIN_ROUTE_READING_VERSION;
  return { version, sourceBinding: { caseId: revision.caseId, ...timeline.sourceBinding, ruleProfileDigest: revision.manifest.ruleProfileDigest },
    sourceVersions: unique([version, timeline.version, ...timeline.sourceVersions, ...(input.explanationIndex?.sourceSnapshot.sourceVersions ?? [])]),
    status: chosen === null ? "choose_branch" : first ? "ready" : "unavailable", range, headline, summary, keyCondition,
    keyConditionPlain: conditionPlain, conditions,
    branches, selectedBranchId: chosen, assumption: chosen && chosen !== "locked" ? `按${chosen === "forward" ? "顺行" : "逆行"}假设` : null,
    stages, gaps, turningPoints, nextTurningPoint, primaryYear: first?.target.year ?? null, domainNotes: notes,
    limitations: unique([...timeline.limitations, ...annual.limitations, "本次主判断是当前规则支持的定性路线，不是现实事件概率。", "主走势快照保存所选时间范围的主判断与年度依据；月份详情须另按明确范围保存。"])
  };
}
