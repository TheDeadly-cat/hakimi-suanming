import { beforeAll, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { buildBaziComprehensiveReading } from "../../../../packages/bazi-interpretation/src/comprehensive-reading";
import { buildLocalAnnualOutlookRange } from "./local-annual-outlook";
import { buildAnnualDomainReading, ANNUAL_DOMAIN_READING_VERSION } from "./local-annual-domain-reading";
import { buildReadingAnnualEvents } from "./local-annual-event-record";
import { buildReadingAnnualLifeStories } from "./annual-life-story";
import { buildReadingSynthesis } from "./local-reading-synthesis";
import { buildBriefReadingReport } from "./brief-reading-report";
import { prepareKeyMonthYear } from "./key-month-event-source";
import { appendReadingExplanationIndex, buildReadingExplanationIndex, readReadingExplanationIndex, type ReadingExplanationIndex, type ReadingRuleApplication } from "./reading-explanation-index";
import { attachReadingMonthHeadline, bindReadingMonthHeadline, buildReadingMonthPreview, MONTH_PREVIEW_BINDING_VERSION } from "./reading-month-preview";
import { ReadingMonthPreview } from "../components/reading-month-preview";
import { ReadingMonthChooser } from "../components/reading-month-chooser";
import { readingMonthNavigation } from "./reading-month-navigation";
import { monthGuidance } from "./reading-month-guidance";
import { ReadingPlainSummaryCard } from "../components/reading-plain-summary-card";
import { lookupConditionalContentRule } from "./conditional-content-rules";

let index: ReadingExplanationIndex;
const originals = new Map<string, { headline: string; domain: string }>();
const originalBindings = new Map<string, ReadingRuleApplication>();
async function prepare(date: string, time: string, sex: "male" | "unspecified") {
  const chart = await calculateChart({ schemaVersion: "1.0.0", calendarType: "gregorian", date, time,
    timePrecision: "exact_minute", timeZone: "Asia/Shanghai", sex, lunarLeapMonth: false,
    location: { label: "合成月度预览回归", latitude: null, longitude: null, precision: "unknown" }, sourceNote: "synthetic" }, WORKING_DEFAULT_RULE_PROFILE);
  const revision = storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: "11111111-1111-4111-8111-111111111111",
    caseId: "22222222-2222-4222-8222-222222222222", revisionNumber: 1, createdAt: "2026-10-29T00:00:00Z" });
  const assessment = buildBaziPreliminaryAssessment(revision), comprehensive = buildBaziComprehensiveReading(revision, assessment);
  const annual = await buildLocalAnnualOutlookRange(revision, assessment, 2028, 2028);
  const annualDomains = { version: ANNUAL_DOMAIN_READING_VERSION, revisionId: revision.id, chartResultHash: revision.manifest.resultHash,
    includeHour: assessment.sourceBinding.includeHour, startYear: 2028, endYear: 2028,
    years: annual.years.map(year => buildAnnualDomainReading({ revision, assessment, year })) };
  const annualEvents = buildReadingAnnualEvents({ revision, assessment, annual, annualDomains });
  const annualLifeStories = buildReadingAnnualLifeStories({ revision, assessment, annual, annualDomains, annualEvents });
  const synthesis = buildReadingSynthesis({ revision, assessment, comprehensive, annual });
  const keyMonthYears = [await prepareKeyMonthYear({ revision, assessment, annual, annualDomains, annualEvents, annualLifeStories }, 2028, [])];
  const report = buildBriefReadingReport(assessment, annual, { sourceRevision: revision, comprehensive, synthesis,
    annualDomains, annualEvents, annualLifeStories, keyMonthYears })!;
  const result = buildReadingExplanationIndex({ revision, assessment, report, synthesis, generatedAt: "2026-10-29T01:00:00Z" });
  return { result, revision, report, luck: annual.years[0]!.dayunSegments };
}
beforeAll(async () => {
  // The existing dual-direction Q07 fixture, limited to one year. Real producers
  // supply the months, domains and paths; there is no hand-written preview data.
  const { result, revision, report } = await prepare("1990-12-19", "11:42", "unspecified");
  index = result;
  for (const branch of report.plainReading!.outlook.branches) for (const year of branch.years) for (const segment of year.segments)
    for (const window of segment.monthWindows) for (const member of window.members) for (const topic of member.topics)
      {
        const key = `month:${branch.id}:${year.year}:${member.periodId}:${topic.domain}`;
        originals.set(`${revision.id}/${key}`, { headline: topic.text, domain: topic.title });
        originalBindings.set(`${revision.id}/${key}`, bindReadingMonthHeadline({ key, scope: { level: "month", year: year.year,
          branchId: branch.id, startInstant: member.startInstant, endExclusiveInstant: member.endExclusiveInstant }, domain: topic.domain,
          title: topic.title, headline: topic.text, sourceSubjects: topic.sourceSubjects, producerVersion: report.plainReading!.outlook.version }));
      }
}, 60_000);
const months = () => index.conclusions.filter(item => item.scope.level === "month");

it("retains the exact producer headline for every real month and distinguishes two months and domains without opening rows", () => {
  const before = JSON.stringify(index), actualMonths = months();
  expect(actualMonths.length).toBeGreaterThan(60);
  for (const item of actualMonths) {
    const preview = buildReadingMonthPreview(index, item);
    expect(preview.projectionState).toBe("producer_preview");
    expect(preview.meaning).toBe(originals.get(item.stableId)!.headline);
    expect(preview.domainLabel).toBe(originals.get(item.stableId)!.domain);
    expect(preview.scope).toEqual(item.scope);
    expect(preview.sourceConclusionId).toBe(item.stableId);
    expect([...item.evidence.ruleApplications.flatMap(rule => rule.limitations), ...item.evidence.limits]).toContain(preview.conditionSourceText);
    const forbidden = item.evidence.ruleApplications.flatMap(rule => lookupConditionalContentRule(rule.ruleId)?.forbiddenInferences ?? []);
    if (forbidden.some(text => preview.condition.includes(text))) expect(preview.condition).toMatch(/^不能据此认定/u);
  }
  const career = actualMonths.filter(item => item.scope.branchId === "forward" && item.domain === "career");
  const first = career[0]!, second = career.find(item => item.scope.startInstant !== first.scope.startInstant
    && originals.get(item.stableId)!.headline !== originals.get(first.stableId)!.headline)!;
  expect(second).toBeDefined();
  const wealth = actualMonths.find(item => item.scope.branchId === first.scope.branchId && item.scope.startInstant === first.scope.startInstant && item.domain === "wealth")!;
  expect(buildReadingMonthPreview(index, wealth).meaning).not.toBe(buildReadingMonthPreview(index, first).meaning);
  const view = render(<><ReadingMonthPreview index={index} conclusion={first} /><ReadingMonthPreview index={index} conclusion={second} /></>);
  expect(screen.getByText(originals.get(first.stableId)!.headline)).toBeTruthy();
  expect(screen.getByText(originals.get(second.stableId)!.headline)).toBeTruthy();
  expect(view.container.textContent).toContain("2028年");
  expect(view.container.textContent).toContain("顺行路径");
  expect(view.container.querySelectorAll(".reading-month-preview-condition")).toHaveLength(2);
  expect(view.container.textContent).not.toContain("跨18整段成人化");
  expect(JSON.stringify(index)).toBe(before);
});

it("keeps two real branch identities separate even when their original headlines match, and rejects a borrowed binding", () => {
  const actualMonths = months();
  const pair = actualMonths.flatMap(a => actualMonths.filter(b => a.scope.branchId === "forward" && b.scope.branchId === "backward"
    && a.scope.startInstant === b.scope.startInstant && a.domain === b.domain).map(b => [a, b] as const))[0]!;
  expect(pair).toBeDefined();
  const forward = buildReadingMonthPreview(index, pair[0]), backward = buildReadingMonthPreview(index, pair[1]);
  expect(forward.scopeLabel).toContain("顺行路径");
  expect(backward.scopeLabel).toContain("逆行路径");
  expect(forward.sourceConclusionId).not.toBe(backward.sourceConclusionId);
  expect(forward.meaning).toBe(originals.get(pair[0].stableId)!.headline);
  expect(backward.meaning).toBe(originals.get(pair[1].stableId)!.headline);
  const target = pair[0];
  try {
    attachReadingMonthHeadline(target, originalBindings.get(pair[1].stableId)!);
    const result = buildReadingMonthPreview(index, target);
    expect(result.projectionState).toBe("original_required");
    expect(result.meaning).toBe(target.text);
  } finally { attachReadingMonthHeadline(target, originalBindings.get(target.stableId)!); }
});

it.each(["old-index", "producer", "snapshot", "conclusion-version", "conflicting-version", "rule-id", "duplicate", "year", "domain", "interval", "headline"])(
  "fails closed to the complete original with an invalid %s binding", change => {
    const target = months()[0]!, original = structuredClone(target), versions = [...index.sourceSnapshot.sourceVersions];
    const rule = structuredClone(originalBindings.get(target.stableId)!);
    try {
      if (change === "producer") rule.provenance!.producerVersion = "hakimi.plain-ten-year-reading/99.0.0";
      if (change === "snapshot") index.sourceSnapshot.sourceVersions = versions.filter(v => v !== "hakimi.concrete-period-prose/0.4.2");
      if (change === "conclusion-version") target.sourceVersions = target.sourceVersions.filter(v => v !== "hakimi.concrete-period-prose/0.4.2");
      if (change === "conflicting-version") target.sourceVersions.push("hakimi.concrete-period-prose/99.0.0");
      if (change === "rule-id") rule.ruleId = "another-selector";
      if (change === "duplicate") rule.provenance!.factRefs.push(rule.provenance!.factRefs[0]!);
      if (change === "year") target.scope.year = 2029;
      if (change === "domain") target.domain = target.domain === "wealth" ? "career" : "wealth";
      if (change === "interval") target.scope.startInstant = "2028-01-01T00:00:00Z";
      if (change === "headline") rule.decision = "这不是该月份的原提要";
      attachReadingMonthHeadline(target, change === "old-index" ? null : rule);
      expect(buildReadingMonthPreview(index, target).projectionState).toBe("original_required");
      expect(buildReadingMonthPreview(index, target).meaning).toBe(target.text);
    } finally {
      Object.assign(target, original); index.sourceSnapshot.sourceVersions = versions;
      attachReadingMonthHeadline(target, originalBindings.get(target.stableId)!);
    }
  });

it("keeps personal originals intact and never projects a natal or yearly statement as a month", () => {
  const copy = structuredClone(index), target = copy.conclusions.find(item => item.scope.level === "month")!;
  target.origin = "personal";
  target.text = "个人原文；即使有同名模板也不要替换。\n\n第二段也保留。";
  expect(buildReadingMonthPreview(copy, target)).toMatchObject({ projectionState: "personal_original", meaning: target.text,
    condition: "个人原文不作为自动计算或已核实的事实。" });
  expect(() => buildReadingMonthPreview(copy, copy.conclusions.find(item => item.scope.level === "natal")!)).toThrow("原月份");
  expect(() => buildReadingMonthPreview(copy, copy.conclusions.find(item => item.scope.level === "year")!)).toThrow("原月份");
  expect(() => buildReadingMonthPreview(index, { ...months()[0]! })).toThrow("当前索引");
});

it("round trips the existing wire contract and presents an unmatched card by its original title, scope and action", () => {
  const restored = readReadingExplanationIndex(appendReadingExplanationIndex("合成阅读原文", index))!;
  expect(restored).toEqual(index);
  expect(JSON.stringify(index)).not.toContain(MONTH_PREVIEW_BINDING_VERSION);
  const target = restored.conclusions.find(item => item.scope.level === "month")!;
  expect(buildReadingMonthPreview(restored, target).projectionState).toBe("original_required");
  expect(buildReadingMonthPreview(restored, target).meaning).toBe(target.text);
  const open = vi.fn();
  const view = render(<ReadingPlainSummaryCard index={restored} conclusion={target} onOpen={open} />);
  expect(screen.getByRole("heading", { name: target.label })).toBeTruthy();
  expect(screen.getByText("原文阅读")).toBeTruthy();
  expect(view.container.textContent).toContain("2028年");
  expect(view.container.textContent).toContain("顺行路径");
  fireEvent.click(screen.getByRole("button", { name: "查看原文及条件" }));
  expect(open).toHaveBeenCalledOnce();
});

it("keeps twelve term months and both sides of a real handover, without reusing another topic's conditions", async () => {
  const { result, luck } = await prepare("1995-08-18", "08:26", "male");
  const all = result.conclusions.filter(item => item.scope.level === "month");
  const source = JSON.stringify(result);
  const nav = readingMonthNavigation(all, undefined, luck);
  expect(all).toHaveLength(39);
  expect(nav.months).toHaveLength(12);
  const split = nav.months.filter(month => month.handover);
  expect(split).toHaveLength(1);
  const [before, after] = split[0]!.periods;
  expect(split[0]!.label).toBe("大雪月");
  expect(before!.end).toBe(after!.start);
  expect(before!.luck).not.toBe(after!.luck);
  expect(nav.months.flatMap(month => month.periods.flatMap(part => part.items))).toEqual(all);
  for (const item of all) {
    const preview = buildReadingMonthPreview(result, item);
    expect(preview.condition).not.toMatch(/[a-z]/iu);
    if (item.domain === "relationship") expect(preview.condition).not.toMatch(/工作|事业|升职|工资|收入/u);
    expect(readingMonthNavigation(all, item.stableId, luck).period?.items).toContain(item);
  }
  const income = before!.items.find(item => item.domain === "wealth")!;
  const later = after!.items.find(item => item.domain === "wealth")!;
  const onChange = vi.fn();
  const view = render(<ReadingMonthChooser navigation={readingMonthNavigation(all, income.stableId, luck)}
    topicId={income.stableId} onChange={onChange} />);
  expect(view.container.querySelectorAll(".reading-month-grid button")).toHaveLength(12);
  expect(screen.getByRole("button", { name: /交运前/u }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByLabelText("月份与领域")).toHaveProperty("value", income.stableId);
  expect(screen.getAllByRole("option")).toHaveLength(4);
  fireEvent.click(screen.getByRole("button", { name: /交运后/u }));
  expect(onChange).toHaveBeenLastCalledWith(after!.items[0]!.stableId, later.stableId);
  expect(readingMonthNavigation(all).months.some(month => month.handover)).toBe(false);
  expect(JSON.stringify(result)).toBe(source);
}, 60_000);

it("separates simultaneous branches and keeps a complete period when selecting a specific term", () => {
  const all = months();
  const result = readingMonthNavigation(all);
  expect(result.months).toHaveLength(24);
  for (const month of result.months) {
    expect(new Set(month.periods.flatMap(part => part.items.map(item => item.scope.branchId))).size).toBe(1);
    expect(month.periods.every(part => part.items.length === 3)).toBe(true);
  }
});

it("uses the producer's age and background titles in daily examples instead of assuming paid employment", () => {
  const task = "方案表达与改法试用是重点";
  expect(monthGuidance("career", "学习与活动", task).opening).toContain("作业");
  expect(monthGuidance("career", "求职与准备", task).opening).toContain("简历");
  expect(monthGuidance("career", "经验与日常活动", task).opening).toContain("兴趣活动");
  expect(monthGuidance("wealth", "时间与用品", "试做、改版和追加材料的花费是重点").opening).toContain("活动用品");
  expect(monthGuidance("relationship", "旧事交接与新的联系", "后续联系").condition).toContain("不等于双方愿意复合");
});
