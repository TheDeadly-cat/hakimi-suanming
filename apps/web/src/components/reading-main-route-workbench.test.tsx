import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { calculateChart } from "@hakimi/bazi-core";
import { caseRecordSchema, storedRevisionRecordSchema, type RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { buildLocalAnnualOutlook, type LocalAnnualOutlook } from "../lib/local-annual-outlook";
import { buildReadingTimeline } from "../lib/local-reading-timeline";
import { buildMainRouteReading } from "../lib/main-route-reading";
import type { LocalOutlookJudgment } from "../lib/local-outlook-judgment";
import { READING_EXPLANATION_INDEX_VERSION, unassessedReadingTime, validateReadingExplanationIndex,
  type ReadingConclusion, type ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { READING_NAVIGATION_STORAGE_KEY, writeReadingNavigation, writeReadingOverviewNavigation,
  readReadingOverviewNavigation } from "../lib/reading-navigation-context";
import { ReadingExplanationWorkbench } from "./reading-explanation-workbench";
import { ReadingAnnualDomainBasis } from "./reading-annual-basis";
import { describeScopedReadingScope } from "../lib/scoped-reading-report";
import { DashboardMainRoute } from "./dashboard-main-route";
import type { MainRoutePreviewInput } from "./local-reading-container";

const previewFixture = vi.hoisted(() => ({ source: null as MainRoutePreviewInput | null }));
// The same real chart/annual/timeline/index fixture feeds both real navigation
// surfaces. Only the dashboard's async producer boundary is supplied directly;
// its card actions, session context, router and reader handlers remain real.
vi.mock("./local-reading-container", () => ({ LocalReadingContainer: ({ renderMainRoutePreview }: {
  renderMainRoutePreview?: (source: MainRoutePreviewInput) => ReactNode;
}) => previewFixture.source ? renderMainRoutePreview?.(previewFixture.source) : null }));

type State = "caution" | "opportunity" | "favorable";
let revision: RevisionRecord, nextRevision: RevisionRecord, uncertain: RevisionRecord;
let annual: LocalAnnualOutlook, nextAnnual: LocalAnnualOutlook, parallelAnnual: LocalAnnualOutlook;
async function makeRevision(id: string, sex: "male" | "unspecified", time = "08:26") {
  const chart = await calculateChart({ schemaVersion: "1.0.0", calendarType: "gregorian", date: "1995-08-18", time,
    timePrecision: "exact_minute", timeZone: "Asia/Shanghai", sex, lunarLeapMonth: false,
    location: { label: "Synthetic main-route integration", latitude: null, longitude: null, precision: "unknown" },
    sourceNote: "Synthetic UI input; no real participant or prediction evidence." }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id,
    caseId: "22222222-2222-4222-8222-222222222222", revisionNumber: time === "08:26" ? 1 : 2,
    createdAt: "2026-11-07T00:00:00.000Z" });
}
beforeAll(async () => {
  [revision, nextRevision, uncertain] = await Promise.all([
    makeRevision("11111111-1111-4111-8111-111111111111", "male"),
    makeRevision("33333333-3333-4333-8333-333333333333", "male", "10:26"),
    makeRevision("44444444-4444-4444-8444-444444444444", "unspecified")
  ]);
  [annual, nextAnnual, parallelAnnual] = await Promise.all([revision, nextRevision, uncertain]
    .map(item => buildLocalAnnualOutlook(item, buildBaziPreliminaryAssessment(item), 2026)));
});
beforeEach(() => window.sessionStorage.removeItem(READING_NAVIGATION_STORAGE_KEY));
afterEach(() => vi.restoreAllMocks());

// Preserve real computed node identities, branch coverage and handover instants.
// Only qualitative directions are explicit synthetic UI scenarios, not claims
// about the person's future or a replacement implementation of the producers.
function setDirection(judgment: LocalOutlookJudgment, state: State) {
  judgment.primaryAxis = "pattern";
  judgment.label = state === "caution" ? "有压力" : state === "opportunity" ? "条件性" : "较顺";
  judgment.headline = `合成显示场景：${state}`;
  judgment.summary = `合成原判断：${state}；仍保留实际区间。`;
  judgment.conditions = ["合成条件：原有支持能否持续仍需核实。"];
  judgment.conflicts = [];
  for (const axis of judgment.axes) {
    axis.effect = axis.axis !== "pattern" ? "neutral" : state === "caution" ? "obstructs" : "assists";
    axis.summary = `合成${axis.axis}主轴原文：${axis.effect}`;
    axis.unresolvedConditions = state === "opportunity" && axis.axis === "pattern" ? judgment.conditions : [];
  }
}
function scenario(base = annual, state: (year: number, branch: string, part: number) => State = year => year === 2026 ? "caution" : year === 2030 ? "favorable" : "opportunity") {
  const copy = structuredClone(base);
  for (const year of copy.years) year.judgmentSegments.forEach((segment, part) => setDirection(segment.judgment, state(year.year, segment.branchId, part)));
  return copy;
}
function indexFor(source: LocalAnnualOutlook, sourceRevision = revision): ReadingExplanationIndex {
  const first = source.years[0]!.judgmentSegments[0]!;
  const versions = [source.version, first.judgment.version, first.judgment.policyVersion];
  const item = (key: string, domain: ReadingConclusion["domain"], scope: ReadingConclusion["scope"], label: string, text: string): ReadingConclusion => ({
    stableId: `${sourceRevision.id}/${key}`, domain, scope, label, text, direction: null, origin: "calculated",
    sourceSubjects: [`synthetic-ui:${key}`], sourceVersions: versions, personalTextIds: [],
    evidence: { facts: [], support: [], limits: ["仅供界面与范围核对，不代表真实预测。"], unknowns: [], citations: [], ruleApplications: [] }
  });
  const natal: ReadingConclusion["scope"] = { level: "natal", year: null, branchId: null, startInstant: null, endExclusiveInstant: null };
  const conclusions = [
    item("natal:pattern", "natal", natal, "本命专属解释", "本命专属原文，不得冒充年度走势。"),
    item("natal:career", "career", natal, "本命事业解释", "本命事业原文只用于本命理解。"),
    ...source.years.flatMap(year => year.judgmentSegments.flatMap((segment, part) => (["career", "wealth"] as const).map(domain =>
      item(`year:${segment.branchId}:${year.year}:${part}:${domain}`, domain,
        { level: "year", year: year.year, branchId: segment.branchId, startInstant: segment.startInstant, endExclusiveInstant: segment.endExclusiveInstant },
        `${year.year}年 · ${segment.branchId} · 第${part + 1}段 · ${domain}`,
        `修订${sourceRevision.revisionNumber}独立原文：${year.year}/${segment.branchId}/${part}/${domain}。`))))
  ];
  return validateReadingExplanationIndex({ version: READING_EXPLANATION_INDEX_VERSION, generatedAt: "2026-11-07T00:00:00.000Z",
    sourceSnapshot: { caseId: sourceRevision.caseId, revisionId: sourceRevision.id, chartResultHash: sourceRevision.manifest.resultHash, includeHour: true,
      input: sourceRevision.input, ruleProfile: sourceRevision.ruleProfile, ruleProfileDigest: sourceRevision.manifest.ruleProfileDigest,
      timeCalibration: sourceRevision.timeCalibration,
      engineVersions: { engine: sourceRevision.manifest.engine, timeZoneDatabase: sourceRevision.manifest.timeZoneDatabase ?? null },
      context: null, sourceVersions: versions, reportVersion: "synthetic-main-route-integration/1", inputRecordedAt: sourceRevision.createdAt },
    conclusions, sources: [], citationBindings: [], uncertainty: unassessedReadingTime(sourceRevision), limitations: ["合成界面验收，不是真人理解记录。"] });
}
function propsFor(source: LocalAnnualOutlook, sourceRevision = revision) {
  return { index: indexFor(source, sourceRevision), revision: sourceRevision, records: [],
    mainRouteSource: { caseName: "合成当前人物", annual: source, timeline: buildReadingTimeline({ revision: sourceRevision, annual: source }), includeHour: true } };
}
const main = () => within(document.querySelector<HTMLElement>(".reading-main-route")!);
const viewStages = () => fireEvent.click(screen.getByRole("button", { name: "看阶段变化" }));
const detail = () => screen.getByRole("region", { name: "所选年份原结论" });
const detailIds = () => [...detail().querySelectorAll<HTMLElement>("[data-route-conclusion]")].map(node => node.dataset.routeConclusion);
const localTime = (value: string) => new Date(Date.parse(value) + 8 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");

describe("main-route integration in the reading workbench", () => {
  it("从年度页直接调取往年，快捷范围按日历年划分，年份与跨度一次生效", () => {
    const onRequestYear = vi.fn();
    const now = new Date().getFullYear();
    render(<ReadingExplanationWorkbench {...propsFor(scenario())} onRequestYear={onRequestYear} example />);
    const start = () => main().getByLabelText("起始年份") as HTMLSelectElement;
    const quick = () => main().getByLabelText("快捷范围") as HTMLSelectElement;
    const choose = (value: string) => fireEvent.change(quick(), {target: {value}});
    expect(start().options).toHaveLength(201);
    expect(start().options[0]?.value).toBe("1900");
    expect(start().options[200]?.value).toBe("2100");
    fireEvent.change(start(), {target: {value: "2018"}});
    expect(onRequestYear).toHaveBeenLastCalledWith(2018);
    expect(quick().textContent).toContain(`过去三年 · ${now - 3}—${now - 1}年`);
    choose("过去三年");
    expect(start().value).toBe(String(now - 3));
    expect(main().getByLabelText("查看范围")).toHaveProperty("value", "three_years");
    choose("未来三年");
    expect(start().value).toBe(String(now + 1));
    expect(main().getByLabelText("查看范围")).toHaveProperty("value", "three_years");
    choose("未来十年");
    expect(start().value).toBe(String(now + 1));
    expect(main().getByLabelText("查看范围")).toHaveProperty("value", "ten_years");
    expect(onRequestYear).toHaveBeenLastCalledWith(now + 1, 10);
    choose("今年");
    expect(start().value).toBe(String(now));
    expect(onRequestYear).toHaveBeenLastCalledWith(now);
  });

  it("先读十年全段和中间转折，首段原文与逐年专题仍归到各自年份", () => {
    const source = scenario(annual, y => y < 2029 || y >= 2032 ? "caution" : "favorable");
    const props = propsFor(source);
    for (const item of props.index.conclusions.filter(item => item.scope.year === 2028 && item.domain === "career"))
      item.label = "2028年 · 学习与活动";
    const model = buildMainRouteReading({ revision, annual: source, selectedYear: 2026, range: "ten_years", explanationIndex: props.index });
    render(<ReadingExplanationWorkbench {...props} example />);
    viewStages();
    fireEvent.change(main().getByLabelText("查看范围"), { target: { value: "ten_years" } });
    fireEvent.change(main().getByLabelText("起始年份"), { target: { value: "2026" } });
    expect(main().getByRole("heading", {level: 2, name: model.headline})).toBeTruthy();
    const changes = main().getByRole("group", {name: "各阶段起点与变化"});
    expect(changes.textContent).toMatch(/2026年.*较费力.*2029年.*较顺.*2032年.*较费力/u);
    const first = main().getByRole("heading", {level: 3, name: model.summary[0]});
    expect(changes.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const rail = within(main().getByRole("group", {name: "逐年对照"}));
    const topics = within(main().getByRole("group", {name: "按专题对照"}));
    fireEvent.click(rail.getByRole("button", {name: /^2028年/}));
    fireEvent.click(topics.getByRole("button", {name: "学习与活动"}));
    expect(document.querySelectorAll('.years-topic > strong')).toHaveLength(2);
    expect([...document.querySelectorAll('.years-topic > strong')].every(node => node.textContent === "学习与活动")).toBe(true);
    fireEvent.click(rail.getByRole("button", {name: /^2029年/}));
    expect(topics.getByRole("button", {name: "工作"}).getAttribute("aria-pressed")).toBe("true");
  });

  it("逐年对照的选择控制年度重点、专题与保存对象，返回后仍保留原范围", () => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const props = propsFor(scenario()), onSelectionChange = vi.fn(), onMainRouteSelectionChange = vi.fn();
    render(<ReadingExplanationWorkbench {...props} example onSelectionChange={onSelectionChange}
      onMainRouteSelectionChange={onMainRouteSelectionChange} />);
    viewStages();
    const selectYear = () => within(main().getByRole("group", { name: "逐年对照" })).getByRole("button", { name: /^2027年/ });
    fireEvent.click(selectYear());
    expect(main().queryByRole("button", { name: "看 2026 年重点" })).toBeNull();
    fireEvent.click(main().getByRole("button", { name: "看 2027 年重点" }));
    expect(detailIds()).toHaveLength(2);
    expect(detailIds().every(id => id?.includes(":2027:"))).toBe(true);
    fireEvent.click(within(detail()).getByRole("button", { name: "收起详情" }));
    const nav = main().getByRole("navigation", { name: "2027 年领域解读" });
    fireEvent.click(within(nav).getByRole("button", { name: "事业" }));
    expect(onSelectionChange.mock.lastCall![0]).toMatchObject({ topic: "career", year: 2027, isReady: true });
    fireEvent.click(screen.getByRole("button", { name: "返回刚才的综合走势" }));
    expect(selectYear().getAttribute("aria-pressed")).toBe("true");
    expect(onMainRouteSelectionChange.mock.lastCall![0].model.range).toMatchObject({ startYear: 2026, endYear: 2028 });
    fireEvent.click(screen.getByRole("button", { name: "收入与开支" }));
    expect(onSelectionChange.mock.lastCall![0]).toMatchObject({ topic: "wealth", year: 2027 });
    fireEvent.click(screen.getByRole("button", { name: "返回刚才的综合走势" }));
    fireEvent.change(main().getByLabelText("起始年份"), { target: { value: "2030" } });
    expect(main().getByRole("button", { name: "看 2030 年重点" })).toBeTruthy();
  });

  it("keeps the prior relationship sentence and year together if the requested month's sources fail", () => {
    const props = propsFor(scenario());
    const sample = props.index.conclusions.find(item => item.domain === "career" && item.scope.year === 2026)!;
    const sentiment = { ...sample, domain: "relationship" as const, stableId: sample.stableId.replace(/career$/u, "relationship"),
      label: "2026年 · 感情", text: "合成的原年感情句。" };
    const index = { ...props.index, conclusions: [...props.index.conclusions, sentiment] };
    const source = { requestedYear: 2026, annual: props.mainRouteSource.annual, calendar: null, index, loading: false, error: null };
    const onRequestYear = vi.fn();
    const originalState = window.history.state;
    try {
      const view = render(<ReadingExplanationWorkbench {...props} index={index} onRequestYear={onRequestYear} timeReadingSource={source} />);
      fireEvent.click(main().getByRole("button", { name: "感情" }));
      fireEvent.change(screen.getByRole("combobox", { name: "年份" }), { target: { value: "2027" } });
      expect(onRequestYear).toHaveBeenLastCalledWith(2027);
      view.rerender(<ReadingExplanationWorkbench {...props} index={props.index} onRequestYear={onRequestYear}
        timeReadingSource={{ ...source, requestedYear: 2027, error: "未取得月份" }} />);
      expect(screen.getByRole("combobox", { name: "年份" })).toHaveProperty("value", "2026");
      expect(document.querySelector(".reading-summary-explanation")?.textContent).toContain("合成的原年感情句");
      expect(screen.getByText("2027年的资料暂未齐全，仍显示2026年的感情原文。")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "重新读取 2027 年" }));
      expect(onRequestYear).toHaveBeenCalledTimes(2);
    } finally { window.history.replaceState(originalState, ""); }
  });
  it("focuses the reading when a keyboard reader switches chapters from the end of the year", async () => {
    const user = userEvent.setup();
    render(<ReadingExplanationWorkbench {...propsFor(scenario())} />);
    const selectChapter = async (name: string) => {
      within(screen.getByRole("navigation", { name: "人物解读" })).getByRole("button", { name }).focus();
      await user.keyboard("{Enter}");
    };
    await selectChapter("看阶段变化");
    expect(document.activeElement).toBe(main().getByRole("heading", { level: 2 }));
    await selectChapter("看今年");
    expect(document.activeElement).toBe(main().getByRole("heading", { name: "合成当前人物的2026年" }));
    await selectChapter("看懂自己");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "合成当前人物平时怎么做事" }));
  });
  it("U18 retains the explicitly selected range when changing the main route's start year", () => {
    render(<ReadingExplanationWorkbench {...propsFor(scenario())} />);
    viewStages();
    fireEvent.change(main().getByLabelText("起始年份"), { target: { value: "2030" } });
    expect(main().getByLabelText("查看范围")).toHaveProperty("value", "three_years");
    expect(main().getByText("2030—2032年", { exact: true })).toBeTruthy();
    fireEvent.change(main().getByLabelText("查看范围"), { target: { value: "ten_years" } });
    fireEvent.change(main().getByLabelText("起始年份"), { target: { value: "2029" } });
    expect(main().getByLabelText("查看范围")).toHaveProperty("value", "ten_years");
    fireEvent.change(main().getByLabelText("查看范围"), { target: { value: "year" } });
    fireEvent.change(main().getByLabelText("起始年份"), { target: { value: "2030" } });
    expect(main().getByLabelText("查看范围")).toHaveProperty("value", "year");
    expect(main().getByRole("heading", { name: "合成当前人物的2030年" })).toBeTruthy();
  });

  it.each([0, 1])("U18 returns from dashboard stage %s through months to the original backward three-year route", async stageIndex => {
    const source = scenario(parallelAnnual, (year, branch) => branch === "forward" || year !== 2030 ? "caution" : "favorable");
    const props = propsFor(source, uncertain), onRequestYear = vi.fn();
    writeReadingNavigation(props.index, uncertain, { topic: "summary", year: 2030, branchId: "backward" });
    writeReadingOverviewNavigation(props.index, uncertain, { view: "main", range: "three_years" });
    const caseRecord = caseRecordSchema.parse({ schemaVersion: "1.0.0", recordVersion: 2, id: uncertain.caseId,
      alias: "合成 U18 人物B", tags: [], notes: "synthetic", favorite: false, deletedAt: null,
      createdAt: uncertain.createdAt, updatedAt: uncertain.createdAt, latestRevisionId: uncertain.id, revisionCount: 1 });
    const href = `/cases/${uncertain.caseId}/revisions/${uncertain.id}`;
    const oldHref = window.location.pathname + window.location.search + window.location.hash;
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    previewFixture.source = { ...props.mainRouteSource, revision: uncertain, index: props.index,
      loading: false, error: null, onRequestYear };
    try {
      // Reopening first verifies the real reader restoration before its homepage
      // counterpart reads the same context and produces the exact detail handoff.
      render(<ReadingExplanationWorkbench {...props} onRequestYear={onRequestYear} />);
      expect(main().getByText("2030—2032年", { exact: true })).toBeTruthy();
      cleanup();
      render(<DashboardMainRoute caseRecord={caseRecord} revision={uncertain} href={href} />);
      await screen.findByText("2030—2032年", { exact: true });
      const stages = within(main().getByRole("list", { name: "按实际时间排列的阶段与缺口" })).getAllByRole("button");
      expect(stages.length).toBeGreaterThan(1);
      fireEvent.click(stages[stageIndex]!);
      expect(window.location.pathname).toBe(href);
      cleanup();
      render(<ReadingExplanationWorkbench {...props} onRequestYear={onRequestYear} />);
      const ids = detailIds(), targetYear = stageIndex === 0 ? 2030 : 2031;
      expect(ids.length).toBeGreaterThan(0);
      expect(ids.every(id => id?.startsWith(uncertain.id) && id.includes(":backward:"))).toBe(true);
      fireEvent.click(within(detail()).getByRole("button", { name: `看 ${targetYear} 年月份` }));
      expect(onRequestYear).toHaveBeenLastCalledWith(targetYear);
      expect(screen.getByLabelText("年份", { exact: true })).toHaveProperty("value", String(targetYear));
      fireEvent.click(screen.getByRole("button", { name: "返回刚才的综合走势" }));
      expect(main().getByLabelText("查看范围")).toHaveProperty("value", "three_years");
      expect(main().getByLabelText("起始年份")).toHaveProperty("value", "2030");
      expect(main().getByLabelText("查看路径")).toHaveProperty("value", "backward");
      expect(main().getByText("2030—2032年", { exact: true })).toBeTruthy();
      expect(detailIds()).toEqual(ids);
      expect(readReadingOverviewNavigation(props.index, uncertain)).toMatchObject({ range: "three_years", detail: { kind: "stage", year: targetYear } });
      cleanup();
      render(<ReadingExplanationWorkbench {...props} onRequestYear={onRequestYear} />);
      expect(main().getByText("2030—2032年", { exact: true })).toBeTruthy();
      expect(detailIds()).toEqual(ids);
    } finally { previewFixture.source = null; scroll.mockRestore(); window.history.replaceState(null, "", oldHref); }
  });

  it.each(["year", "later-stage"] as const)("keeps the %s detail's domain save bound to its year while preserving the main window", mode => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const source = scenario(parallelAnnual, (year, branch) => branch === "forward" || year !== 2030 ? "caution" : "favorable");
    const props = propsFor(source, uncertain), onSelectionChange = vi.fn(), onRequestYear = vi.fn();
    writeReadingNavigation(props.index, uncertain, { topic: "summary", year: 2030, branchId: "backward" });
    writeReadingOverviewNavigation(props.index, uncertain, { view: "main", range: "three_years" });
    const view = render(<ReadingExplanationWorkbench {...props} onSelectionChange={onSelectionChange} onRequestYear={onRequestYear} />);
    if (mode === "year") fireEvent.click(main().getByRole("button", { name: "看 2030 年重点" }));
    else fireEvent.click(within(main().getByRole("list", { name: "按实际时间排列的阶段与缺口" })).getAllByRole("button")[1]!);
    const targetYear = mode === "year" ? 2030 : 2031, expectedIds = detailIds();
    expect(onRequestYear).toHaveBeenLastCalledWith(targetYear);
    expect(main().getByText("2030—2032年", { exact: true })).toBeTruthy();
    // An onRequestYear-driven container refresh may replace the evidence index
    // while preparing that year's months. Same identity must retain both views.
    view.rerender(<ReadingExplanationWorkbench {...props} loading onSelectionChange={onSelectionChange} onRequestYear={onRequestYear} />);
    view.rerender(<ReadingExplanationWorkbench {...props} index={{ ...props.index, generatedAt: "2026-11-08T00:00:00.000Z" }}
      onSelectionChange={onSelectionChange} onRequestYear={onRequestYear} />);
    expect(detailIds()).toEqual(expectedIds);
    fireEvent.click(screen.getByRole("button", { name: "收入与开支" }));
    const selection = onSelectionChange.mock.lastCall![0];
    expect(selection).toMatchObject({ topic: "wealth", year: targetYear, branchId: "backward", isReady: true });
    const scope = describeScopedReadingScope(props.index, selection);
    expect(scope.selection).toMatchObject({ kind: "domain", domain: "wealth", year: targetYear, branchId: "backward" });
    expect(scope.conclusionIds.every(id => props.index.conclusions.some(item => item.stableId === id && item.scope.year === targetYear
      && item.scope.branchId === "backward" && item.domain === "wealth"))).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "返回刚才的综合走势" }));
    expect(main().getByText("2030—2032年", { exact: true })).toBeTruthy();
    expect(detailIds()).toEqual(expectedIds);
  });

  it("names the actual missing direction input and offers the matching revision edit route", () => {
    const props = propsFor(scenario(parallelAnnual, (_year, branch) => branch === "forward" ? "caution" : "favorable"), uncertain);
    render(<ReadingExplanationWorkbench {...props} mainRouteSource={{ ...props.mainRouteSource, canEdit: true }} />);
    expect(document.querySelector(".reading-main-route")?.textContent).toContain("出生性别未填写");
    expect(main().getByRole("link", { name: "补充资料" }).getAttribute("href"))
      .toBe(`/cases/${uncertain.caseId}/revisions/${uncertain.id}/revise?focus=sex`);
    expect(screen.queryByRole("button", { name: /看 \d+ 年重点/ })).toBeNull();
  });

  it("returns from a dashboard annual topic to the validated person's original window and branch", () => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const props = propsFor(scenario(parallelAnnual), uncertain);
    writeReadingNavigation(props.index, uncertain, { topic: "wealth", year: 2031, branchId: "backward" });
    writeReadingOverviewNavigation(props.index, uncertain, { view: "main", range: "three_years",
      fromMain: { startYear: 2030, domainYear: 2031, branchId: "backward", domain: "wealth" } });
    render(<ReadingExplanationWorkbench {...props} />);
    expect(screen.getByLabelText("年份", { exact: true })).toHaveProperty("value", "2031");
    fireEvent.click(screen.getByRole("button", {name: "返回刚才的综合走势"}));
    expect(main().getByText("2030—2032年", {exact: true})).toBeTruthy();
    expect(main().getByLabelText("查看路径")).toHaveProperty("value", "backward");
  });

  it("returns from months to the same main range, branch, detail and reading position", () => {
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const originalScrollY = Object.getOwnPropertyDescriptor(window, "scrollY");
    Object.defineProperty(window, "scrollY", { configurable: true, value: 720 });
    try {
      render(<ReadingExplanationWorkbench {...propsFor(scenario())} />);
      viewStages();
      fireEvent.click(main().getByRole("button", { name: "查看转折前后" }));
      const originalIds = detailIds();
      fireEvent.click(within(detail()).getByRole("button", { name: "看 2026 年月份" }));
      expect(document.querySelector(".reading-main-route")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "返回刚才的综合走势" }));
      expect(main().getByText("2026—2028年", { exact: true })).toBeTruthy();
      expect(detailIds()).toEqual(originalIds);
      expect(scroll).toHaveBeenLastCalledWith({ top: 720, behavior: "instant" });
    } finally {
      if (originalScrollY) Object.defineProperty(window, "scrollY", originalScrollY);
      scroll.mockRestore();
    }
  });

  it("restores a source-validated cross-year turning detail after remount", () => {
    const props = propsFor(scenario());
    render(<ReadingExplanationWorkbench {...props} />);
    viewStages();
    fireEvent.click(main().getByRole("button", { name: "查看转折前后" }));
    const expected = detailIds();
    cleanup();
    render(<ReadingExplanationWorkbench {...props} />);
    expect(within(detail()).getByRole("heading", { name: "转折前后" })).toBeTruthy();
    expect(detailIds()).toEqual(expected);
  });

  it("opens the selected year with its own domain readings before offering the multi-year route", () => {
    render(<ReadingExplanationWorkbench {...propsFor(scenario())} />);
    expect(main().getByRole("heading", { name: "合成当前人物的2026年" })).toBeTruthy();
    const reading = document.querySelector(".reading-annual-domains")!;
    const chapterLinks = screen.getByRole("navigation", { name: "人物解读" });
    expect(reading.compareDocumentPosition(chapterLinks) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(main().getByRole("button", { name: "工作" }).textContent).toContain("2026/locked/0/career");
    expect(main().getByRole("button", { name: "收入" }).textContent).toContain("2026/locked/0/wealth");
    expect(main().queryByRole("button", { name: "感情" })).toBeNull();
    expect(main().getByText("这段时间暂无解读。")).toBeTruthy();
    viewStages();
    expect(main().getByRole("heading", { name: /办事可能比平时费劲。$/u })).toBeTruthy();
    expect(main().getByText("2026—2028年", { exact: true })).toBeTruthy();
    expect(main().getByLabelText("查看范围")).toHaveProperty("value", "three_years");
    expect(screen.queryByText("本命专属原文，不得冒充年度走势。")).toBeNull();
    const card = document.querySelector(".reading-main-route")!;
    expect(card.compareDocumentPosition(screen.getByRole("button", { name: "事业发展" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the same topic and branch when stepping through years and returns to the starting year", () => {
    const props = propsFor(scenario()), onRequestYear = vi.fn();
    render(<ReadingExplanationWorkbench {...props} onRequestYear={onRequestYear} />);
    fireEvent.click(main().getByRole("button", { name: "收入" }));
    fireEvent.click(screen.getByRole("button", { name: "下一年" }));
    const results = within(document.querySelector<HTMLElement>(".reading-explanation-results")!);
    expect(results.getByText(/2027\/locked\/0\/wealth/)).toBeTruthy();
    expect(results.queryByText(/2026\/locked\/0\/wealth/)).toBeNull();
    expect(onRequestYear).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "返回刚才的综合走势" }));
    expect(main().getByLabelText("起始年份")).toHaveProperty("value", "2026");
    fireEvent.click(main().getByRole("button", { name: "上一年" }));
    expect(onRequestYear).toHaveBeenCalledExactlyOnceWith(2025);
    expect(main().queryByRole("button", { name: "收入" })).toBeNull();
  });

  it("distinguishes both sides of a split year and keeps the reader's actual life-stage labels", () => {
    const props = propsFor(scenario());
    for (const item of props.index.conclusions.filter(item => item.scope.year === 2028 && item.domain === "career"))
      item.label = "2028年 · 学习与活动";
    render(<ReadingExplanationWorkbench {...props} />);
    fireEvent.change(main().getByLabelText("起始年份"), { target: { value: "2028" } });
    const learning = main().getByRole("button", { name: "学习与活动" });
    expect(learning.textContent).toMatch(/月\d+日起，修订1独立原文：2028\/locked\/0\/career/u);
    expect(learning.textContent).toMatch(/月\d+日起，修订1独立原文：2028\/locked\/1\/career/u);
    expect(main().queryByRole("button", { name: "工作" })).toBeNull();
    expect(main().getByText("更多读法").closest("details")).toHaveProperty("open", false);
    expect(main().getByRole("heading", { name: "合成当前人物的2028年" })).toBeTruthy();
  });

  it("changes the actual main sentence and range with 2030 and clears the previously opened details", () => {
    const onRequestYear = vi.fn();
    render(<ReadingExplanationWorkbench {...propsFor(scenario(annual, year => year === 2026 ? "caution" : year >= 2030 ? "favorable" : "opportunity"))} onRequestYear={onRequestYear} />);
    viewStages();
    const yearButton = main().getByRole("button", { name: "看 2026 年重点" });
    yearButton.focus();
    fireEvent.click(yearButton);
    expect(within(detail()).getByRole("heading", { name: "2026 年重点" })).toBeTruthy();
    expect(onRequestYear).toHaveBeenLastCalledWith(2026);
    expect(main().getByRole("region", { name: "所选年份原结论" })).toBe(detail());
    fireEvent.click(within(detail()).getByRole("button", { name: "收起详情" }));
    expect(document.activeElement).toBe(yearButton);
    fireEvent.click(yearButton);
    fireEvent.change(main().getByLabelText("起始年份"), { target: { value: "2030" } });
    expect(main().getByRole("heading", { name: /办事可能比较顺手。$/u })).toBeTruthy();
    expect(main().getByText("2030—2032年", { exact: true })).toBeTruthy();
    expect(main().getByLabelText("查看范围")).toHaveProperty("value", "three_years");
    expect(screen.queryByRole("region", { name: "所选年份原结论" })).toBeNull();
    fireEvent.click(main().getByRole("button", { name: "看 2030 年重点" }));
    expect(detailIds().every(id => id?.includes(":2030:"))).toBe(true);
    expect(detailIds()).toHaveLength(2);
    expect(onRequestYear).toHaveBeenLastCalledWith(2030);
  });

  it("keeps whole-route snapshot saving distinct from the existing scope save", () => {
    const onSave = vi.fn(), onSelectionChange = vi.fn(), onMainRouteSelectionChange = vi.fn();
    render(<ReadingExplanationWorkbench {...propsFor(scenario())} onSelectionChange={onSelectionChange}
      onMainRouteSelectionChange={onMainRouteSelectionChange}
      saveMainRouteAction={<button>保存测试主走势</button>}
      saveScopeAction={<button onClick={onSave}>保存测试范围</button>} />);
    viewStages();
    expect(screen.queryByRole("button", { name: "保存测试范围" })).toBeNull();
    expect(screen.getByRole("button", { name: "保存测试主走势" })).toBeTruthy();
    expect(onSelectionChange.mock.lastCall?.[0].isReady).toBe(false);
    expect(onMainRouteSelectionChange.mock.lastCall?.[0]).toMatchObject({ isReady: true, model: { range: { mode: "three_years" } } });
    const timeline = main().getByRole("list", { name: "按实际时间排列的阶段与缺口" });
    expect(main().getByRole("button", { name: "保存测试主走势" }).compareDocumentPosition(timeline) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "本命理解" }));
    expect(document.querySelector(".reading-main-route")).toBeNull();
    expect(screen.queryByRole("button", { name: "保存测试主走势" })).toBeNull();
    expect(onMainRouteSelectionChange.mock.lastCall?.[0]).toEqual({ model: null, isReady: false });
    expect(onSelectionChange.mock.lastCall?.[0]).toMatchObject({ topic: "summary", isReady: true });
    fireEvent.click(screen.getByRole("button", { name: "保存测试范围" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "综合走势" }));
    expect(screen.queryByRole("button", { name: "保存测试范围" })).toBeNull();
    expect(onSelectionChange.mock.lastCall?.[0].isReady).toBe(false);
  });

  it("keeps annual evidence on the right side of a handover and preserves the older interval's original support", async () => {
    const source = scenario(parallelAnnual), index = structuredClone(indexFor(source, uncertain));
    const year = source.years.find(item => item.judgmentSegments.filter(segment => segment.branchId === "backward").length === 2)!;
    const segments = year.judgmentSegments.filter(segment => segment.branchId === "backward").sort((a, b) => a.startInstant.localeCompare(b.startInstant));
    for (const item of index.conclusions.filter(item => item.domain === "career" && item.scope.year === year.year)) {
      const evidence = item.evidence;
      if (item.scope.branchId !== "backward") {
        evidence.facts = ["另一条假设的依据"];
        evidence.annualExplanation = "另一条假设的生活例子";
      } else if (item.scope.startInstant === segments[0]!.startInstant) {
        evidence.facts = ["交运前这一段的依据"];
        evidence.annualExplanation = "只适用于交运之前的讲解";
      } else {
        evidence.facts = ["同时保留较长期的压力背景，不能只读眼前有利作用。"];
        evidence.support = ["交运后旧记录的原始依据"];
      }
    }
    expect(index.conclusions.some(item => item.scope.branchId === "forward" && item.evidence.facts.includes("另一条假设的依据"))).toBe(true);
    const model = buildMainRouteReading({ revision: uncertain, annual: source, selectedYear: year.year,
      branchId: "backward", range: "year", explanationIndex: index });
    const view = render(<ReadingAnnualDomainBasis model={model} index={index} domain="career" />);
    expect(screen.getByText("只适用于交运之前的讲解")).toBeTruthy();
    expect(view.container.querySelectorAll(".reading-annual-explanation")).toHaveLength(1);
    expect(screen.queryByText("另一条假设的生活例子")).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByText("看工作依据"));
    const intervalPanel = (n: number) => within(screen.getByRole("heading", { name: new RegExp(`^${localTime(segments[n]!.startInstant)} 起`) }).parentElement!);
    expect(intervalPanel(0).getByText("交运前这一段的依据")).toBeTruthy();
    expect(intervalPanel(1).queryByText("交运前这一段的依据")).toBeNull();
    expect(intervalPanel(1).getByText("这份报告没有单独记下这句话用到了哪些字。")).toBeTruthy();
    await user.click(intervalPanel(1).getByText("核对这段原文和出处"));
    expect(intervalPanel(1).getByText("交运后旧记录的原始依据")).toBeTruthy();
    expect(intervalPanel(0).queryByText("交运后旧记录的原始依据")).toBeNull();
    expect(screen.queryByText("另一条假设的依据")).toBeNull();
    const otherPerson = { ...index, sourceSnapshot: { ...index.sourceSnapshot, caseId: crypto.randomUUID() } };
    view.rerender(<ReadingAnnualDomainBasis model={model} index={otherPerson} domain="career" />);
    expect(view.container.querySelector(".reading-annual-explanation")).toBeNull();
    expect(screen.getAllByText("这份报告没有记下这段的工作依据。")).toHaveLength(2);
    expect(screen.queryByText("交运前这一段的依据")).toBeNull();
    expect(screen.queryByText("交运后旧记录的原始依据")).toBeNull();
  });

  it("opens both actual intervals of a same-year turn with their independently bound conclusions", () => {
    const source = scenario(annual, (year, _branch, part) => year === 2028 && part === 0 ? "caution" : "opportunity");
    const props = propsFor(source), segments = source.years.find(year => year.year === 2028)!.judgmentSegments;
    expect(segments).toHaveLength(2);
    render(<ReadingExplanationWorkbench {...props} />);
    viewStages();
    fireEvent.change(main().getByLabelText("起始年份"), { target: { value: "2028" } });
    expect(main().getByRole("heading", { name: /办事可能比平时费劲。$/u })).toBeTruthy();
    fireEvent.click(main().getByRole("button", { name: "查看转折前后" }));
    expect(detailIds()).toEqual(props.index.conclusions.filter(item => item.scope.year === 2028).map(item => item.stableId));
    for (const segment of segments) expect(detail().textContent).toContain(`${localTime(segment.startInstant)}起至${localTime(segment.endExclusiveInstant)}前`);
    expect(detail().textContent).not.toContain("2027/locked/");
  });

  it("keeps the previous and following years together when the selected turn crosses a year boundary", () => {
    const props = propsFor(scenario()), turningPoint = props.mainRouteSource.timeline.turningPoints.find(turn => turn.before.year === 2026 && turn.after.year === 2027)!;
    expect(turningPoint).toBeDefined();
    render(<ReadingExplanationWorkbench {...props} />);
    viewStages();
    fireEvent.click(main().getByRole("button", { name: "查看转折前后" }));
    expect(detailIds()).toEqual(props.index.conclusions.filter(item => item.scope.year === 2026 || item.scope.year === 2027).map(item => item.stableId));
    for (const period of [turningPoint.before, turningPoint.after]) expect(detail().textContent).toContain(`${localTime(period.startInstant)}起至${localTime(period.endExclusiveInstant)}前`);
    expect(detailIds().some(id => id?.includes(":2028:"))).toBe(false);
  });

  it("opens every original year link belonging to a multi-year stage rather than only its first year", () => {
    const props = propsFor(scenario(annual, () => "caution"));
    const stage = props.mainRouteSource.timeline.stages[0]!;
    const links = stage.yearLinks.filter(link => link.year <= 2028);
    expect(new Set(links.map(link => link.year)).size).toBeGreaterThan(1);
    render(<ReadingExplanationWorkbench {...props} />);
    viewStages();
    fireEvent.click(within(main().getByRole("list", { name: "按实际时间排列的阶段与缺口" })).getAllByRole("button")[0]!);
    const expected = props.index.conclusions.filter(item => links.some(link => item.scope.year === link.year
      && item.scope.startInstant === link.startInstant && item.scope.endExclusiveInstant === link.endExclusiveInstant));
    expect(detailIds()).toEqual(expected.map(item => item.stableId));
    for (const link of links) expect(detail().textContent).toContain(`${localTime(link.startInstant)}起至${localTime(link.endExclusiveInstant)}前`);
  });

  it("restores the selected range, year and parallel branch for the same identity after remount", () => {
    const props = propsFor(scenario(parallelAnnual, (_year, branch) => branch === "forward" ? "caution" : "favorable"), uncertain);
    render(<ReadingExplanationWorkbench {...props} />);
    fireEvent.click(main().getByText("专业查看 · 比较两种假设"));
    const assumptions = main().getByRole("group", { name: "先选一条假设路径来查看" });
    fireEvent.click(within(assumptions).getByRole("button", { name: /逆行/ }));
    fireEvent.change(main().getByLabelText("起始年份"), { target: { value: "2030" } });
    fireEvent.change(main().getByLabelText("查看范围"), { target: { value: "ten_years" } });
    expect(main().getByRole("heading", { name: /办事可能比较顺手。$/u })).toBeTruthy();
    cleanup();
    render(<ReadingExplanationWorkbench {...props} />);
    expect(main().getByLabelText("起始年份")).toHaveProperty("value", "2030");
    expect(main().getByLabelText("查看范围")).toHaveProperty("value", "ten_years");
    expect(main().getByLabelText("查看路径")).toHaveProperty("value", "backward");
    expect(main().getByText("按逆行假设")).toBeTruthy();
    expect(main().getByRole("heading", { name: /办事可能比较顺手。$/u })).toBeTruthy();
  });

  it("discards prior details and reading preferences when the birth revision changes", () => {
    const first = propsFor(scenario()), changed = propsFor(scenario(nextAnnual, () => "favorable"), nextRevision);
    const view = render(<ReadingExplanationWorkbench {...first} />);
    viewStages();
    fireEvent.change(main().getByLabelText("起始年份"), { target: { value: "2030" } });
    fireEvent.click(main().getByRole("button", { name: "看 2030 年重点" }));
    expect(detail().textContent).toContain("修订1独立原文");
    view.rerender(<ReadingExplanationWorkbench {...changed} />);
    expect(screen.queryByRole("region", { name: "所选年份原结论" })).toBeNull();
    expect(main().getByLabelText("起始年份")).toHaveProperty("value", "2026");
    expect(main().getByLabelText("查看范围")).toHaveProperty("value", "year");
    expect(view.container.textContent).not.toContain("修订1独立原文");
    expect(main().getByRole("heading", { name: "合成当前人物的2026年" })).toBeTruthy();
    fireEvent.click(main().getByText("为什么这样判断 · 条件与依据"));
    fireEvent.click(main().getByRole("button", { name: "看 2026 年重点" }));
    expect(detail().textContent).toContain("修订2独立原文");
    expect(detailIds().every(id => id?.startsWith(nextRevision.id))).toBe(true);
  });
});
