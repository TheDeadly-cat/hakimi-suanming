import { z } from "zod";
import { canonicalStringify } from "@hakimi/integrity";
import { transitNodeRefSchema, type RevisionRecord } from "@hakimi/contracts";
import { OUTLOOK_CLASSICAL_SOURCES, OUTLOOK_CLASSICAL_SOURCES_VERSION } from "../../../../packages/bazi-interpretation/src/outlook-classical-sources";
import { PRELIMINARY_CLASSIC_SOURCES } from "../../../../packages/bazi-interpretation/src/preliminary-assessment-sources";
import { buildMainRouteReading, type MainRouteReading } from "./main-route-reading";
import type { LocalAnnualOutlook } from "./local-annual-outlook";
import { buildReadingTimeline, type LocalReadingTimeline } from "./local-reading-timeline";
import { appendReadingExplanationIndex, readReadingExplanationIndex, validateReadingExplanationIndex, type ReadingExplanationIndex } from "./reading-explanation-index";
import { ReadingReportCapacityError } from "./local-reading-report-bundle";
import { matchesReadingOrigin, readingContextPeriod, verifyReadingContextBody } from "./local-reading-context";
import { ANNUAL_RELATIONSHIP_TIMING_SOURCES, ANNUAL_RELATIONSHIP_TIMING_SOURCES_VERSION } from "./annual-relationship-timing-sources";

export const MAIN_ROUTE_READING_REPORT_VERSION = "hakimi.main-route-reading-report/1" as const;
export const MAIN_ROUTE_READING_REPORT_MARKER = "<!-- hakimi.reading-report-bundle/main-route-v1 -->";
export const MAIN_ROUTE_READING_REPORT_TAG = "本机主走势阅读快照";
const family = "<!-- hakimi.reading-report-bundle/main-route";
const maxBytes = 8 * 1024 * 1024, utf8 = new TextEncoder();
const text = z.string().max(30_000), texts = z.array(text).max(2_500), id = text.min(1);
const year = z.number().int().min(1).max(9999), instant = z.string().datetime({ offset: true });
const branch = z.enum(["locked", "forward", "backward"]), sha = z.string().regex(/^[a-f0-9]{64}$/u);
const binding = z.object({ revisionId: z.string().uuid(), chartResultHash: sha, includeHour: z.boolean() }).strict();
const mainBinding = binding.extend({ caseId: z.string().uuid(), ruleProfileDigest: sha }).strict();
const target = z.object({ year, branchId: branch, startInstant: instant, endExclusiveInstant: instant }).strict();
const link = z.object({ year, nodeRef: transitNodeRefSchema, startInstant: instant, endExclusiveInstant: instant }).strict();
const timelineLink = link.extend({ caption: text, reason: text, lifeTheme: text, axisIds: texts, backgroundRefs: z.array(transitNodeRefSchema).max(100), conditions: texts, evidence: texts }).strict();
const gap = z.object({ year, branchId: branch, kind: z.enum(["unavailable_year", "missing_background", "missing_branch_coverage"]),
  startInstant: instant.nullable(), endExclusiveInstant: instant.nullable(), message: text, conditions: texts }).strict();
const turn = z.object({ id, kind: z.enum(["handover", "judgment_change"]), branchId: branch, atInstant: instant, year,
  headline: text, summary: text, before: timelineLink, after: timelineLink, conditions: texts, evidence: texts }).strict();
const stage = z.object({ id, sourceStageId: id, branchId: branch, startYear: year, endYear: year, startInstant: instant, endExclusiveInstant: instant,
  sourceStartInstant: instant, sourceEndExclusiveInstant: instant, state: z.enum(["favorable", "opportunity", "caution", "mixed", "theme", "unclear"]),
  caption: text, headline: text, summary: text, topic: text, primaryAxis: z.enum(["balance", "pattern", "seasonal"]).nullable(), target,
  yearLinks: z.array(link).min(1).max(100), conditions: texts, evidence: texts, sourceIds: texts, sourceVersions: texts }).strict();
const sourceStage = z.object({ id, branchId: branch, branchLabel: text, startYear: year, endYear: year, startInstant: instant, endExclusiveInstant: instant,
  caption: text, headline: text, summary: text, yearLinks: z.array(timelineLink).min(1).max(500), backgroundRefs: z.array(transitNodeRefSchema).max(100), conditions: texts, evidence: texts }).strict();
const note = z.object({ conclusionId: id, conclusionIds: texts.min(1), domain: z.enum(["career", "wealth", "relationship"]), domainLabel: text,
  direction: text.nullable(), directionLabel: text, text, target, sourceSubjects: texts, sourceVersions: texts, conditions: texts }).strict();
// Compatibility pins: readers deliberately do not import moving presentation constants.
const contextVersion = "hakimi.main-route-reading/0.2.4";
const presentationVersion = z.enum(["hakimi.main-route-reading/0.1.1", "hakimi.main-route-reading/0.2.0", "hakimi.main-route-reading/0.2.1", "hakimi.main-route-reading/0.2.2", "hakimi.main-route-reading/0.2.3", contextVersion]);
const modelSchema = z.object({ version: presentationVersion, sourceBinding: mainBinding, sourceVersions: texts,
  status: z.literal("ready"), range: z.object({ mode: z.enum(["year", "three_years", "ten_years"]), startYear: year, endYear: year,
    requestedStartYear: year, requestedEndYear: year, label: text, coverageNote: text.nullable() }).strict(),
  headline: text, summary: texts, keyCondition: text.nullable(), keyConditionPlain: text.nullable(), conditions: texts,
  branches: z.array(z.object({ id: branch, label: text }).strict()).min(1).max(2), selectedBranchId: branch, assumption: text.nullable(),
  stages: z.array(stage).min(1).max(100), gaps: z.array(gap).max(100), nextTurningPoint: turn.nullable(), turningPoints: z.array(turn).max(100),
  primaryYear: year, domainNotes: z.array(note).max(2_500), limitations: texts }).strict();
const axis = z.object({ id, axis: z.enum(["balance", "pattern", "seasonal"]), effect: z.enum(["assists", "obstructs", "mixed", "neutral", "unresolved"]),
  ruleId: id, pathId: text, summary: text, sourceIds: texts, evidence: texts, satisfiedConditions: texts, unresolvedConditions: texts, blockers: texts, rescues: texts,
  stemActions: z.record(z.string(), z.unknown()).optional(), taskLinks: z.record(z.string(), z.unknown()).optional() }).strict();
const judgment = z.object({ version: z.literal("hakimi.local-outlook-judgment/0.10.0"), policyVersion: z.literal("hakimi.outlook-model/0.8.0"),
  sourceBinding: binding, targetRef: transitNodeRefSchema, label: z.enum(["较顺", "有压力", "利弊并见", "条件性", "主题解读", "暂不可判"]),
  primaryAxis: z.enum(["balance", "pattern", "seasonal"]).nullable(), headline: text, summary: text,
  interval: z.object({ startInstant: instant, endExclusiveInstant: instant }).strict(), backgroundRefs: z.array(transitNodeRefSchema).max(100),
  axes: z.array(axis).max(3), conflicts: texts, conditions: texts, coverageGaps: texts, sourceIds: texts }).strict();
const segment = z.object({ id, branchId: branch, branchLabel: text, startInstant: instant, endExclusiveInstant: instant, judgment }).strict();
const sourceYear = z.object({ year, startInstant: instant.nullable(), endExclusiveInstant: instant.nullable(), transitNodeRef: transitNodeRefSchema.nullable(),
  judgmentSegments: z.array(segment).max(100) }).strict();
const sourceText = z.object({ id, title: text, url: text, locator: text, excerpt: text, interpretation: text }).strict();
const evidenceSchema = z.object({ annualVersion: z.literal("hakimi.local-annual-outlook/0.9.0"), timelineVersion: z.literal("hakimi.local-reading-timeline/0.3.0"),
  sourceTextVersion: z.literal("hakimi.outlook-classical-sources/0.4.0"), annualStartYear: year, annualEndYear: year,
  years: z.array(sourceYear).max(10), stages: z.array(sourceStage).min(1).max(100), turningPoints: z.array(turn).max(100), gaps: z.array(gap).max(100),
  sources: z.array(sourceText).max(500),
  supplementalSources: z.array(z.object({ catalogVersion: z.literal("hakimi.annual-relationship-timing-sources/0.1.0"),
    source: sourceText.extend({ provenance: z.record(z.string(), z.unknown()).optional() }).strict() }).strict()).max(100) }).strict();
const scopeSchema = z.object({ title: text, mode: z.enum(["year", "three_years", "ten_years"]), requestedStartYear: year, requestedEndYear: year,
  startYear: year, endYear: year, branchId: branch, branchLabel: text }).strict();
const sourceSchema = mainBinding.extend({ includeHour: z.literal(true), presentationVersion,
  reportVersion: id, explanationIndexVersion: z.literal("hakimi.reading-explanation-index/0.1.0"), sourceSnapshotSha256: sha,
  evidenceSha256: sha, modelSha256: sha, personalContextSha256: sha }).strict();
const metadata = { format: z.literal(MAIN_ROUTE_READING_REPORT_VERSION), kind: z.literal("main_route_reading"), reportId: z.string().uuid(),
  saveAttemptId: z.string().uuid(), createdAt: instant, caseName: z.string().min(1).max(80), source: sourceSchema, scope: scopeSchema };
const reportSchema = z.object({ ...metadata, model: modelSchema, index: z.custom<ReadingExplanationIndex>(), evidence: evidenceSchema, reading: z.string().min(1).max(maxBytes) }).strict();
const partSchema = z.object({ text: z.string().min(1).max(maxBytes), utf8Bytes: z.number().int().min(1).max(maxBytes), sha256: sha }).strict();
const envelopeSchema = z.object({ ...metadata, parts: z.object({ model: partSchema, index: partSchema, evidence: partSchema, reading: partSchema }).strict(), sha256: sha }).strict();
export type MainRouteReadingScope = z.infer<typeof scopeSchema>;
export type MainRouteReadingReport = z.infer<typeof reportSchema>;
export type MainRouteReadingEvidence = z.infer<typeof evidenceSchema>;

const same = (a: unknown, b: unknown) => canonicalStringify(a) === canonicalStringify(b);
const unique = <T,>(values: readonly T[]) => [...new Set(values)];
const digest = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", utf8.encode(value))), byte => byte.toString(16).padStart(2, "0")).join("");
function fail(message = "这份主走势快照未通过完整校验，原记录仍保留。"): never { throw new Error(message); }
function assertJson(value: unknown, seen = new Set<object>()): void {
  if (value === null || typeof value === "boolean") return;
  if (typeof value === "string") { if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value)) fail(); return; }
  if (typeof value === "number") { if (!Number.isFinite(value)) fail(); return; }
  if (typeof value !== "object" || seen.has(value)) fail();
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) fail();
  seen.add(value); for (const [key, item] of Object.entries(value)) { assertJson(key, seen); assertJson(item, seen); } seen.delete(value);
}
function freeze<T>(value: T): T { if (value && typeof value === "object") { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
function distinct(values: readonly unknown[]): void { if (new Set(values.map(value => canonicalStringify(value))).size !== values.length) fail("主走势快照含重复编号或区间，原记录仍保留。"); }
function interval(start: string, end: string): void { if (Date.parse(start) >= Date.parse(end)) fail(); }
const basicLink = ({ year, nodeRef, startInstant, endExclusiveInstant }: z.infer<typeof link>) => ({ year, nodeRef, startInstant, endExclusiveInstant });
// Pinned v1 meaning checks, deliberately independent of live display helpers.
const captions = { favorable: "较顺", opportunity: "有机会但有条件", caution: "较费力", mixed: "利弊交织", theme: "主题明确，顺逆未定", unclear: "暂未确定" };
function frozenState(j: z.infer<typeof judgment>): keyof typeof captions {
  if (j.label === "较顺") return "favorable";
  if (j.label === "有压力") return "caution";
  if (j.label === "利弊并见") return "mixed";
  const effect = j.axes.find(axis => axis.axis === j.primaryAxis)?.effect;
  if (effect === "mixed") return "mixed";
  if (effect === "obstructs") return "caution";
  if (j.label === "主题解读" || effect === "neutral") return "theme";
  return effect === "assists" ? "opportunity" : "unclear";
}
function frozenHeadline(model: MainRouteReadingReport["model"]): string {
  const first = model.stages[0]!;
  if (model.gaps.some(gap => gap.kind !== "missing_background")) return `已算出的首段${captions[first.state]}；所选范围有结果缺口，暂不连成完整走势。`;
  const changed = model.stages.find(stage => stage.state !== first.state);
  if (!changed) {
    if (first.state === "theme") { const different = new Set(model.stages.map(stage => stage.topic)).size > 1;
      return `${different ? "首段" : "这一阶段"}以${first.topic}为主，${different ? "后续主题有变化；各段" : ""}顺逆暂未确定。`; }
    return { favorable: "整体较易推进。", opportunity: "有可推进的机会，能否落实仍取决于条件。", caution: "整体推进较费力。",
      mixed: "有推进窗口，同时仍受阻力牵制。", unclear: "关键条件尚未明确，当前不能定下顺逆。" }[first.state];
  }
  if (model.stages[model.stages.indexOf(changed) - 1]!.endExclusiveInstant !== changed.startInstant) return `前段${captions[first.state]}；后段${captions[changed.state]}，两段之间未形成连续覆盖。`;
  const opportunity = (state: string) => state === "favorable" || state === "opportunity";
  let sentence = first.state === "caution" && opportunity(changed.state) ? "先费力，随后出现改善窗口"
    : opportunity(first.state) && changed.state === "caution" ? "前段有推进机会，随后阻力增加" : `前段${captions[first.state]}，随后${captions[changed.state]}`;
  const last = model.stages.at(-1)!;
  if (last !== changed && last.state !== changed.state) sentence += `，后段${captions[last.state]}`;
  return sentence + "。";
}

export function describeMainRouteReadingScope(model: Pick<MainRouteReading, "status" | "sourceBinding" | "selectedBranchId" | "range" | "stages" | "branches">): MainRouteReadingScope {
  if (model.status !== "ready" || !model.sourceBinding.includeHour || !model.selectedBranchId || model.selectedBranchId === "unresolved"
    || !model.stages.length) fail("请先选择能查看的年份范围和路径。");
  const branchLabel = model.branches.find(item => item.id === model.selectedBranchId)?.label;
  if (!branchLabel) fail();
  return scopeSchema.parse({ title: `${model.range.label} · ${branchLabel}`, mode: model.range.mode,
    requestedStartYear: model.range.requestedStartYear, requestedEndYear: model.range.requestedEndYear, startYear: model.range.startYear,
    endYear: model.range.endYear, branchId: model.selectedBranchId, branchLabel });
}

/** Historical text renderer. Every displayed sentence comes from this snapshot. */
export function describeMainRouteReadingReport(report: Pick<MainRouteReadingReport, "caseName" | "createdAt" | "source" | "scope" | "model" | "index" | "evidence">): string {
  const { model } = report;
  const lines = [model.range.mode === "year" ? "# 已保存的年度解读" : "# 已保存的多年主走势", "", `人物：${report.caseName}`, `范围：${report.scope.title}`, `保存时间：${report.createdAt}`,
    `资料修订：${report.source.revisionId}`, `展示版本：${model.version}`, `请求年份：${report.scope.requestedStartYear}—${report.scope.requestedEndYear}`,
    `实际覆盖：${report.scope.startYear}—${report.scope.endYear}`, "", "## 保存时的主判断",
    ...(model.version === contextVersion ? [readingContextPeriod(report.index.sourceSnapshot)] : []),
    ...((model.version === "hakimi.main-route-reading/0.2.2" || model.version === "hakimi.main-route-reading/0.2.3" || model.version === contextVersion) ? [...model.summary, "", "整个时段的综合判断", model.headline] : [model.headline, ...model.summary]),
    ...(model.assumption ? [model.assumption] : []), ...(model.range.coverageNote ? [model.range.coverageNote] : []),
    ...(model.keyCondition ? [`关键条件原文：${model.keyCondition}`] : []), ...(model.keyConditionPlain ? [`关键条件白话：${model.keyConditionPlain}`] : []),
    "", "## 完整阶段"];
  for (const stage of model.stages) lines.push("", `${stage.startYear}—${stage.endYear} · ${stage.caption}`, `${stage.startInstant} 至 ${stage.endExclusiveInstant}前`,
    stage.headline, stage.summary, stage.topic, ...stage.conditions.map(item => `条件：${item}`), ...stage.evidence.map(item => `依据：${item}`),
    `来源：${stage.sourceIds.join("、")}`, `来源版本：${stage.sourceVersions.join("、")}`);
  lines.push("", "## 全部转折");
  for (const point of model.turningPoints) lines.push(point.headline, point.summary, `${point.atInstant} · ${point.kind}`,
    `前段：${point.before.startInstant} 至 ${point.before.endExclusiveInstant}前；${point.before.caption}；${point.before.reason}`,
    `后段：${point.after.startInstant} 至 ${point.after.endExclusiveInstant}前；${point.after.caption}；${point.after.reason}`, ...point.conditions, ...point.evidence);
  lines.push("", "## 缺口与条件", ...model.gaps.flatMap(item => [`${item.year}年：${item.message}`, `${item.startInstant ?? "未确定起点"} 至 ${item.endExclusiveInstant ?? "未确定终点"}`, ...item.conditions]), ...model.conditions,
    "", "## 领域原文", ...model.domainNotes.flatMap(item => [`${item.target.year}年 · ${item.domainLabel} · ${item.directionLabel}`,
      `${item.target.startInstant} 至 ${item.target.endExclusiveInstant}前`, item.text, ...item.conditions, `结论编号：${item.conclusionIds.join("、")}`]),
    "", "## 原结论及引用", ...report.index.conclusions.flatMap(item => [item.label, ...(item.evidence.annualExplanation ? [item.evidence.annualExplanation] : []), item.text, ...item.evidence.facts, ...item.evidence.support,
      ...item.evidence.limits, ...item.evidence.unknowns, ...item.evidence.ruleApplications.flatMap(rule => [rule.title, rule.decision, ...rule.support, ...rule.limitations])]),
    ...unique([...report.index.sources, ...report.evidence.sources].map(item => `${item.title}\n${item.locator}\n${item.url}\n${item.excerpt}\n${item.interpretation}`)),
    "", "## 保存时的限制", ...model.limitations, "", "本快照保留上述保存时文字、完整阶段与依据；再次打开不会按当前规则重算或覆盖。未纳入月份和其他顺逆路径。");
  return lines.join("\n");
}

/** Structural and source closure checks only. Never call a live reading producer. */
export function validateMainRouteReadingReport(raw: unknown): MainRouteReadingReport {
  assertJson(raw);
  const report = reportSchema.parse(raw), index = validateReadingExplanationIndex(report.index);
  report.index = index;
  const { model, source, evidence, scope } = report, snapshot = index.sourceSnapshot;
  if (!same(scope, describeMainRouteReadingScope(model)) || !same(model.sourceBinding, { caseId: source.caseId, revisionId: source.revisionId,
    chartResultHash: source.chartResultHash, includeHour: source.includeHour, ruleProfileDigest: source.ruleProfileDigest })
    || !snapshot.includeHour || snapshot.caseId !== source.caseId || snapshot.revisionId !== source.revisionId || snapshot.chartResultHash !== source.chartResultHash
    || snapshot.ruleProfileDigest !== source.ruleProfileDigest || snapshot.reportVersion !== source.reportVersion || index.version !== source.explanationIndexVersion
    || model.version !== source.presentationVersion || Date.parse(report.createdAt) < Date.parse(index.generatedAt) || Date.parse(report.createdAt) < Date.parse(snapshot.inputRecordedAt)
    || ["date_only", "unknown_hour"].includes(String(snapshot.input.timePrecision))) fail();
  const contextual = model.version === contextVersion;
  if (scope.mode === "year" && model.version !== "hakimi.main-route-reading/0.2.3" && !contextual) fail();
  if (contextual && (!index.conclusions.length || index.conclusions.some(item => item.origin !== "contextual"))) fail();
  const count = { year: 1, three_years: 3, ten_years: 10 }[scope.mode];
  if (scope.requestedEndYear !== scope.requestedStartYear + count - 1 || scope.startYear !== Math.max(scope.requestedStartYear, evidence.annualStartYear)
    || scope.endYear !== Math.min(scope.requestedEndYear, evidence.annualEndYear) || scope.startYear > scope.endYear) fail();
  if (snapshot.input.sex === "unspecified" ? scope.branchId === "locked" || !model.assumption : scope.branchId !== "locked" || model.assumption !== null) fail();
  const label = scope.startYear === scope.endYear ? `${scope.startYear}年` : `${scope.startYear}—${scope.endYear}年`;
  if (model.range.label !== label || model.range.coverageNote !== (scope.startYear !== scope.requestedStartYear || scope.endYear !== scope.requestedEndYear
    ? `当前报告在所选范围只覆盖${label}，其余年份未补算。` : null)) fail();
  const branches = snapshot.input.sex === "unspecified" ? [{ id: "forward", label: "若按顺行" }, { id: "backward", label: "若按逆行" }]
    : [{ id: "locked", label: "按当前修订的起运方向" }];
  if (!same(model.branches, branches) || model.assumption !== (scope.branchId === "locked" ? null : `按${scope.branchId === "forward" ? "顺行" : "逆行"}假设`)) fail();
  const pinned = [model.version, evidence.annualVersion, evidence.timelineVersion, "hakimi.local-outlook-judgment/0.10.0", "hakimi.outlook-model/0.8.0"];
  if (!same(model.sourceVersions, unique([model.version, evidence.timelineVersion, evidence.annualVersion,
    "hakimi.local-outlook-judgment/0.10.0", "hakimi.outlook-model/0.8.0", ...snapshot.sourceVersions]))) fail();
  for (const versions of [model.sourceVersions, snapshot.sourceVersions, ...index.conclusions.map(item => item.sourceVersions)]) {
    for (const pin of pinned) if (versions.some(value => value.startsWith(pin.slice(0, pin.lastIndexOf("/") + 1)) && value !== pin)) fail();
  }
  const assertRef = (ref: z.infer<typeof transitNodeRefSchema>) => { if (ref.revisionId !== source.revisionId || ref.chartResultHash !== source.chartResultHash || ref.ruleProfileDigest !== source.ruleProfileDigest) fail(); };
  distinct(model.stages.map(item => item.id)); distinct(model.turningPoints.map(item => item.id)); distinct(model.branches.map(item => item.id));
  distinct(model.gaps.map(({ year, branchId, kind, startInstant, endExclusiveInstant }) => ({ year, branchId, kind, startInstant, endExclusiveInstant })));
  distinct(evidence.years.map(item => item.year)); distinct(evidence.stages.map(item => item.id)); distinct(evidence.sources.map(item => item.id));
  distinct(evidence.supplementalSources.map(item => item.source.id));
  for (const item of evidence.supplementalSources) {
    const { provenance: ignored, ...sourceText } = item.source; void ignored;
    if (!index.sources.some(source => same(source, sourceText))) fail("主走势补充来源与冻结领域引用不一致，原记录仍保留。");
  }
  for (const item of evidence.stages) {
    interval(item.startInstant, item.endExclusiveInstant);
    for (const link of item.yearLinks) { assertRef(link.nodeRef); link.backgroundRefs.forEach(assertRef); interval(link.startInstant, link.endExclusiveInstant); }
  }
  const allSegments = evidence.years.flatMap(item => item.judgmentSegments.map(segment => ({ year: item.year, segment })));
  distinct(allSegments.map(item => item.segment.id));
  for (const sourceYear of evidence.years) {
    if (sourceYear.year < scope.startYear || sourceYear.year > scope.endYear) fail();
    if (sourceYear.transitNodeRef) { assertRef(sourceYear.transitNodeRef); if (sourceYear.transitNodeRef.nodeType !== "year") fail(); }
    for (const item of sourceYear.judgmentSegments) {
      interval(item.startInstant, item.endExclusiveInstant);
      if (item.branchId !== scope.branchId || !sourceYear.startInstant || !sourceYear.endExclusiveInstant || !sourceYear.transitNodeRef
        || Date.parse(item.startInstant) < Date.parse(sourceYear.startInstant) || Date.parse(item.endExclusiveInstant) > Date.parse(sourceYear.endExclusiveInstant)) fail();
      const j = item.judgment;
      if (!same(j.sourceBinding, { revisionId: source.revisionId, chartResultHash: source.chartResultHash, includeHour: true }) || !same(j.targetRef, sourceYear.transitNodeRef)
        || !same(j.interval, { startInstant: item.startInstant, endExclusiveInstant: item.endExclusiveInstant })) fail();
      distinct(j.axes.map(item => item.id)); distinct(j.axes.map(item => item.axis)); j.backgroundRefs.forEach(assertRef);
      if (j.axes.some(axis => axis.sourceIds.some(id => !j.sourceIds.includes(id)))) fail();
    }
  }
  const usedSegments: string[] = [];
  for (const item of model.stages) {
    const original = evidence.stages.find(value => value.id === item.sourceStageId);
    if (!original || original.branchId !== scope.branchId || item.branchId !== scope.branchId || item.sourceStartInstant !== original.startInstant
      || item.sourceEndExclusiveInstant !== original.endExclusiveInstant) fail();
    const links = original.yearLinks.filter(value => value.year >= scope.startYear && value.year <= scope.endYear);
    if (!same(item.yearLinks, links.map(basicLink)) || !links.length) fail();
    const first = links[0]!, last = links.at(-1)!;
    if (item.id !== `${original.id}:${first.year}-${last.year}` || item.startYear !== first.year || item.endYear !== last.year || item.startInstant !== first.startInstant
      || item.endExclusiveInstant !== last.endExclusiveInstant || !same(item.target, { year: first.year, branchId: scope.branchId, startInstant: first.startInstant, endExclusiveInstant: first.endExclusiveInstant })) fail();
    const judgments = links.map(link => {
      assertRef(link.nodeRef); link.backgroundRefs.forEach(assertRef);
      const found = allSegments.find(value => value.year === link.year && value.segment.startInstant === link.startInstant && value.segment.endExclusiveInstant === link.endExclusiveInstant);
      if (!found || !same(found.segment.judgment.targetRef, link.nodeRef) || !same(found.segment.judgment.backgroundRefs, link.backgroundRefs)) fail();
      usedSegments.push(found.segment.id); return found.segment.judgment;
    });
    if (item.state !== frozenState(judgments[0]!) || item.caption !== captions[item.state]
      || item.headline !== judgments[0]!.headline || item.summary !== judgments[0]!.summary || item.primaryAxis !== judgments[0]!.primaryAxis
      || !same(item.conditions, unique(judgments.flatMap(value => [...value.conditions, ...value.conflicts])))
      || !same(item.sourceIds, unique(judgments.flatMap(value => value.sourceIds))) || !same(item.evidence, unique(links.flatMap(value => value.evidence)))
      || !same(item.sourceVersions, unique(judgments.flatMap(value => [value.version, value.policyVersion])))) fail();
  }
  distinct(usedSegments);
  if (model.headline !== frozenHeadline(model)) fail("主走势主句与冻结阶段的原判断不一致，原记录仍保留。");
  if (!same([...usedSegments].sort(), allSegments.map(item => item.segment.id).sort()) || !same(evidence.stages.map(item => item.id).sort(), model.stages.map(item => item.sourceStageId).sort())
    || !same(model.turningPoints, evidence.turningPoints) || !same(model.gaps, evidence.gaps)
    || model.primaryYear !== model.stages[0]!.target.year || (model.nextTurningPoint && !model.turningPoints.some(item => same(item, model.nextTurningPoint)))) fail();
  const modelLinks = model.stages.flatMap(item => item.yearLinks);
  for (let i = 1; i < modelLinks.length; i++) if (Date.parse(modelLinks[i - 1]!.endExclusiveInstant) > Date.parse(modelLinks[i]!.startInstant)) fail();
  const frozenLinks = evidence.stages.flatMap(stage => stage.yearLinks).filter(link => link.year >= scope.startYear && link.year <= scope.endYear);
  const judgmentFor = (period: z.infer<typeof link>) => allSegments.find(value => value.year === period.year
    && value.segment.startInstant === period.startInstant && value.segment.endExclusiveInstant === period.endExclusiveInstant)!.segment.judgment;
  const axesSignature = (j: z.infer<typeof judgment>) => j.axes.map(axis => ({ axis: axis.axis, pathId: axis.pathId, effect: axis.effect })).sort((a, b) => a.axis.localeCompare(b.axis));
  const captionFor = (j: z.infer<typeof judgment>) => j.label !== "条件性" ? j.label : j.headline.includes("：") ? j.headline.slice(j.headline.indexOf("：") + 1) : j.headline;
  const expectedTurns: string[] = [];
  for (let i = 1; i < modelLinks.length; i++) {
    const before = modelLinks[i - 1]!, after = modelLinks[i]!;
    if (before.endExclusiveInstant !== after.startInstant || after.year - before.year > 1) continue;
    const previous = judgmentFor(before), current = judgmentFor(after);
    const handover = !same(previous.backgroundRefs, current.backgroundRefs) && current.backgroundRefs.some(ref => ref.startInstant === after.startInstant);
    const change = !same(axesSignature(previous), axesSignature(current)) || captionFor(previous) !== captionFor(current);
    if (!handover && !change) continue;
    const id = `turn:${scope.branchId}:${after.startInstant}`, point = model.turningPoints.find(point => point.id === id);
    const beforeSource = frozenLinks.find(link => same(basicLink(link), before)), afterSource = frozenLinks.find(link => same(basicLink(link), after));
    if (!point || point.kind !== (handover ? "handover" : "judgment_change") || point.year !== after.year
      || !same(point.before, beforeSource) || !same(point.after, afterSource) || !same(point.conditions, unique([...point.before.conditions, ...point.after.conditions]))) {
      fail("主走势快照缺少原区间的完整转折，原记录仍保留。");
    }
    expectedTurns.push(id);
  }
  if (!same(expectedTurns, model.turningPoints.map(point => point.id))) fail("主走势快照的转折范围与原区间不一致，原记录仍保留。");
  const signature = (j: z.infer<typeof judgment>) => ({ label: j.label, primaryAxis: j.primaryAxis, axes: axesSignature(j) });
  const next = model.turningPoints.find(point => !same(signature(judgmentFor(point.before)), signature(judgmentFor(point.after)))) ?? null;
  if (!same(next, model.nextTurningPoint)) fail();
  const withoutBackground = allSegments.filter(({ segment }) => !segment.judgment.backgroundRefs.length)
    .map(({ year, segment }) => ({ year, startInstant: segment.startInstant, endExclusiveInstant: segment.endExclusiveInstant }));
  const backgroundGaps = model.gaps.filter(gap => gap.kind === "missing_background").map(({ year, startInstant, endExclusiveInstant }) => ({ year, startInstant, endExclusiveInstant }));
  if (!same(withoutBackground.map(item => canonicalStringify(item)).sort(), backgroundGaps.map(item => canonicalStringify(item)).sort())) fail();
  for (let y = scope.startYear; y <= scope.endYear; y++) {
    const sourceYear = evidence.years.find(item => item.year === y), links = modelLinks.filter(item => item.year === y), gaps = model.gaps.filter(item => item.year === y && item.kind !== "missing_background");
    if (!links.length) { if (!gaps.some(item => item.kind === "unavailable_year" || item.kind === "missing_branch_coverage")) fail(); continue; }
    if (!sourceYear?.startInstant || !sourceYear.endExclusiveInstant) fail();
    const coverage = [...links, ...gaps].sort((a, b) => Date.parse(a.startInstant ?? "") - Date.parse(b.startInstant ?? ""));
    let cursor = sourceYear.startInstant;
    for (const item of coverage) { if (!item.startInstant || !item.endExclusiveInstant || Date.parse(item.startInstant) !== Date.parse(cursor)) fail(); interval(item.startInstant, item.endExclusiveInstant); cursor = item.endExclusiveInstant; }
    if (Date.parse(cursor) !== Date.parse(sourceYear.endExclusiveInstant)) fail();
  }
  for (const item of model.gaps) if (item.branchId !== scope.branchId || item.year < scope.startYear || item.year > scope.endYear) fail();
  for (const item of model.turningPoints) if (item.branchId !== scope.branchId || item.atInstant !== item.after.startInstant || item.before.endExclusiveInstant !== item.after.startInstant
    || !modelLinks.some(link => same(link, basicLink(item.before))) || !modelLinks.some(link => same(link, basicLink(item.after)))) fail();
  const noteIds: string[] = [];
  for (const item of model.domainNotes) {
    const directionLabel = item.direction === null ? "未单列倾向" : ({ favorable: "支持较多", pressured: "阻力较多", mixed: "支持和阻力并存",
      neutral: "暂无明确倾向", unknown: "信息不足，尚不能判断" } as Record<string, string>)[item.direction] ?? "此项倾向未能识别，请查看原结论";
    if (item.directionLabel !== directionLabel || item.domainLabel !== { career: "事业", wealth: "收入", relationship: "感情" }[item.domain]) fail();
    if (item.conclusionId !== item.conclusionIds[0] || item.target.branchId !== scope.branchId || !modelLinks.some(link => link.year === item.target.year
      && link.startInstant === item.target.startInstant && link.endExclusiveInstant === item.target.endExclusiveInstant)) fail();
    for (const id of item.conclusionIds) {
      const original = index.conclusions.find(value => value.stableId === id); noteIds.push(id);
      if (!original || (contextual ? !matchesReadingOrigin(snapshot, original) : original.origin !== "calculated")
        || original.domain !== item.domain || original.scope.level !== "year" || original.scope.branchId !== scope.branchId
        || original.scope.year !== item.target.year || original.scope.startInstant !== item.target.startInstant || original.scope.endExclusiveInstant !== item.target.endExclusiveInstant
        || original.text !== item.text || original.direction !== item.direction || !same(unique(original.sourceSubjects).sort(), unique(item.sourceSubjects).sort())
        || !same(unique(original.sourceVersions).sort(), unique(item.sourceVersions).sort()) || !same(unique([...original.evidence.limits, ...original.evidence.unknowns]).sort(), unique(item.conditions).sort())) fail();
    }
  }
  distinct(noteIds);
  if (!same(noteIds.sort(), index.conclusions.map(item => item.stableId).sort())) fail();
  const needed = unique(index.conclusions.flatMap(item => [...item.evidence.citations, ...item.evidence.ruleApplications.flatMap(rule => rule.sourceIds)])).sort();
  if (!same(needed, index.sources.map(item => item.id).sort())) fail("主走势领域依据的来源闭包不完整，原记录仍保留。");
  if (!same(unique(model.stages.flatMap(item => item.sourceIds)).sort(), evidence.sources.map(item => item.id).sort())) fail("主走势年度原判断的来源闭包不完整，原记录仍保留。");
  if (report.reading !== describeMainRouteReadingReport(report)) fail("主走势阅读文字与冻结原文不一致，原记录仍保留。");
  return report;
}

export async function buildMainRouteReadingReport(input: { revision: RevisionRecord; caseName: string; index: ReadingExplanationIndex; model: MainRouteReading;
  annual: LocalAnnualOutlook; timeline?: LocalReadingTimeline | null; reportId: string; saveAttemptId: string; createdAt: string }): Promise<MainRouteReadingReport> {
  assertJson(input.model); assertJson(input.annual); assertJson(input.index);
  const scope = describeMainRouteReadingScope(input.model), checked = validateReadingExplanationIndex(structuredClone(input.index)), snapshot = checked.sourceSnapshot, revision = input.revision;
  if (snapshot.caseId !== revision.caseId || snapshot.revisionId !== revision.id || snapshot.chartResultHash !== revision.manifest.resultHash
    || snapshot.ruleProfileDigest !== revision.manifest.ruleProfileDigest || !same(snapshot.input, revision.input) || !same(snapshot.ruleProfile, revision.ruleProfile)
    || !same(snapshot.timeCalibration, revision.timeCalibration) || !same(snapshot.engineVersions, { engine: revision.manifest.engine, timeZoneDatabase: revision.manifest.timeZoneDatabase ?? null })) fail();
  const timeline = buildReadingTimeline({ revision, annual: input.annual });
  const actual = buildMainRouteReading({ revision, annual: input.annual, timeline: input.timeline, selectedYear: scope.requestedStartYear, range: scope.mode,
    branchId: scope.branchId, explanationIndex: input.index });
  if (!same(actual, input.model)) fail("当前主走势与人物、范围或原结论已不一致，未保存另一份内容。");
  const model = modelSchema.parse(input.model), selectedIds = new Set(model.domainNotes.flatMap(item => item.conclusionIds));
  if (model.version === contextVersion && !await verifyReadingContextBody(snapshot)) fail("生活背景与原记录不一致，本次未保存。");
  const conclusions = checked.conclusions.filter(item => selectedIds.has(item.stableId));
  const required = new Set(conclusions.flatMap(item => [...item.evidence.citations, ...item.evidence.ruleApplications.flatMap(rule => rule.sourceIds)]));
  // The live index retains annual rule references even when its smaller natal
  // catalog omits the annual relationship source. Resolve only those precise
  // missing IDs from that producer's catalog. Preserve the original index
  // identity, conclusions, source versions and model; record the added catalog
  // and its provenance separately, never fabricate or weaken source closure.
  const available = new Set(checked.sources.map(item => item.id));
  const supplementalSources = ANNUAL_RELATIONSHIP_TIMING_SOURCES.filter(item => required.has(item.id) && !available.has(item.id))
    .map(source => ({ catalogVersion: ANNUAL_RELATIONSHIP_TIMING_SOURCES_VERSION, source: structuredClone(source) }));
  const index = validateReadingExplanationIndex({ ...checked, conclusions, sources: [...checked.sources.filter(item => required.has(item.id)),
    ...supplementalSources.map(({ source: { id, title, url, locator, excerpt, interpretation } }) => ({ id, title, url, locator, excerpt, interpretation }))],
    citationBindings: checked.citationBindings.filter(item => selectedIds.has(item.conclusionId)) });
  const stageIds = new Set(model.stages.map(item => item.sourceStageId)), sourceIds = new Set(model.stages.flatMap(item => item.sourceIds));
  const evidence = evidenceSchema.parse(structuredClone({ annualVersion: input.annual.version, timelineVersion: timeline.version, sourceTextVersion: OUTLOOK_CLASSICAL_SOURCES_VERSION,
    annualStartYear: input.annual.startYear, annualEndYear: input.annual.endYear,
    years: input.annual.years.filter(item => item.year >= scope.startYear && item.year <= scope.endYear).map(item => ({ year: item.year, startInstant: item.startInstant,
      endExclusiveInstant: item.endExclusiveInstant, transitNodeRef: item.transitNodeRef, judgmentSegments: item.judgmentSegments.filter(segment => segment.branchId === scope.branchId) })),
    stages: timeline.stages.filter(item => stageIds.has(item.id)), turningPoints: model.turningPoints, gaps: model.gaps, supplementalSources,
    sources: [...new Map([...PRELIMINARY_CLASSIC_SOURCES, ...OUTLOOK_CLASSICAL_SOURCES, ...checked.sources].map(item => [item.id, item])).values()]
      .filter(item => sourceIds.has(item.id)).map(({ id, title, url, locator, excerpt, interpretation }) => ({ id, title, url, locator, excerpt, interpretation })) }));
  const [sourceSnapshotSha256, personalContextSha256, modelSha256, evidenceSha256] = await Promise.all([digest(canonicalStringify(snapshot)), digest(canonicalStringify(snapshot.context)), digest(canonicalStringify(model)), digest(canonicalStringify(evidence))]);
  const source = { ...model.sourceBinding, includeHour: true as const, presentationVersion: model.version, reportVersion: snapshot.reportVersion,
    explanationIndexVersion: index.version, sourceSnapshotSha256, personalContextSha256, modelSha256, evidenceSha256 };
  const base = { format: MAIN_ROUTE_READING_REPORT_VERSION, kind: "main_route_reading" as const, reportId: input.reportId, saveAttemptId: input.saveAttemptId,
    createdAt: input.createdAt, caseName: input.caseName, source, scope, model, index, evidence };
  return freeze(validateMainRouteReadingReport({ ...base, reading: describeMainRouteReadingReport(base) }));
}

export function isMainRouteReadingReport(value: string): boolean { return value.startsWith(family) || value.startsWith(`\ufeff${family}`); }
async function verifyHashes(report: MainRouteReadingReport): Promise<void> {
  if (report.model.version === contextVersion && !await verifyReadingContextBody(report.index.sourceSnapshot)) fail();
  const values = await Promise.all([digest(canonicalStringify(report.index.sourceSnapshot)), digest(canonicalStringify(report.index.sourceSnapshot.context)),
    digest(canonicalStringify(report.model)), digest(canonicalStringify(report.evidence))]);
  if (!same(values, [report.source.sourceSnapshotSha256, report.source.personalContextSha256, report.source.modelSha256, report.source.evidenceSha256])) fail();
}
async function part(value: string) { const utf8Bytes = utf8.encode(value).byteLength; if (utf8Bytes > maxBytes) throw new ReadingReportCapacityError(); return { text: value, utf8Bytes, sha256: await digest(value) }; }
export async function encodeMainRouteReadingReport(raw: MainRouteReadingReport): Promise<string> {
  if (utf8.encode(JSON.stringify(raw)).byteLength > maxBytes) throw new ReadingReportCapacityError();
  const report = validateMainRouteReadingReport(raw); await verifyHashes(report);
  const { model, index, evidence, reading, ...metadata } = report;
  const [modelPart, indexPart, evidencePart, readingPart] = await Promise.all([part(JSON.stringify(model)), part(appendReadingExplanationIndex("", index)), part(JSON.stringify(evidence)), part(reading)]);
  const body = { ...metadata, parts: { model: modelPart, index: indexPart, evidence: evidencePart, reading: readingPart } };
  const result = `${MAIN_ROUTE_READING_REPORT_MARKER}\n${JSON.stringify({ ...body, sha256: await digest(JSON.stringify(body)) })}`;
  if (utf8.encode(result).byteLength > maxBytes) throw new ReadingReportCapacityError(); return result;
}

/** Reserved unknown/damaged versions throw; old unrelated notes are left alone. */
export async function decodeMainRouteReadingReport(value: string): Promise<MainRouteReadingReport | null> {
  if (!isMainRouteReadingReport(value)) return null;
  try {
    if (!value.startsWith(`${MAIN_ROUTE_READING_REPORT_MARKER}\n`) || value.length > maxBytes || utf8.encode(value).byteLength > maxBytes) fail();
    const payload = value.slice(MAIN_ROUTE_READING_REPORT_MARKER.length + 1), raw: unknown = JSON.parse(payload); assertJson(raw);
    const parsed = envelopeSchema.parse(raw); if (JSON.stringify(raw) !== payload || !same(raw, parsed)) fail();
    const { sha256, parts, ...metadata } = parsed;
    if (await digest(JSON.stringify({ ...metadata, parts })) !== sha256) fail();
    for (const content of Object.values(parts)) if (utf8.encode(content.text).byteLength !== content.utf8Bytes || await digest(content.text) !== content.sha256) fail();
    const model: unknown = JSON.parse(parts.model.text), evidence: unknown = JSON.parse(parts.evidence.text), index = readReadingExplanationIndex(parts.index.text);
    if (!index || appendReadingExplanationIndex("", index) !== parts.index.text || JSON.stringify(model) !== parts.model.text || JSON.stringify(evidence) !== parts.evidence.text) fail();
    const report = validateMainRouteReadingReport({ ...metadata, model, index, evidence, reading: parts.reading.text });
    await verifyHashes(report); return freeze(report);
  } catch { return fail(); }
}
