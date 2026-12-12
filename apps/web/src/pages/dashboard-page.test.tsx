import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SCHEMA_VERSION,
  migrateLegacySavedViewRecordV1,
  type BirthInput,
  type CaseBundle
} from "@hakimi/contracts";
import { calculateChart, calculateUnknownHourCandidates } from "@hakimi/bazi-core";
import { createDefaultResearchQuery } from "@hakimi/research-query";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { caseRepository, researchRepository } from "@hakimi/storage";
import { DashboardPage } from "./dashboard-page";
import { AppShell } from "../components/app-shell";
import { READING_NAVIGATION_STORAGE_KEY } from "../lib/reading-navigation-context";
import { LOCAL_READING_EDITION_VERSION } from "../lib/local-reading-version";
import { LOCAL_READING_SNAPSHOT_TAG } from "../lib/local-reading-record";
import { readAnnualLifeHeading, READING_EXPLANATION_INDEX_VERSION } from "../lib/reading-explanation-index";
import { MAIN_ROUTE_READING_VERSION } from "../lib/main-route-reading";
import * as mainRouteModule from "../lib/main-route-reading";
import * as monthPreparationModule from "../lib/reading-month-preparation";
import * as routerModule from "../lib/router";

const exactInput: BirthInput = {
  schemaVersion: "1.0.0",
  calendarType: "gregorian",
  date: "1995-08-18",
  time: "08:26",
  timePrecision: "exact_minute",
  timeZone: "Asia/Shanghai",
  sex: "male",
  lunarLeapMonth: false,
  location: { label: "", latitude: null, longitude: null, precision: "unknown" },
  sourceNote: ""
};

const unknownHourInput: BirthInput = {
  ...exactInput,
  time: null,
  timePrecision: "unknown_hour",
  sourceNote: "首页候选组测试"
};

function rememberReading(bundle: CaseBundle, overrides: { revisionId?: string; resultHash?: string; ruleProfileDigest?: string } = {}) {
  const revision = bundle.revisions.find(item => item.id === bundle.caseRecord.latestRevisionId)!;
  window.sessionStorage.setItem(READING_NAVIGATION_STORAGE_KEY, JSON.stringify({
    version: 1,
    identity: JSON.stringify([bundle.caseRecord.id, overrides.revisionId ?? revision.id,
      overrides.resultHash ?? revision.manifest.resultHash, overrides.ruleProfileDigest ?? revision.manifest.ruleProfileDigest,
      LOCAL_READING_EDITION_VERSION, READING_EXPLANATION_INDEX_VERSION, true]),
    selection: { topic: "wealth", year: 2030, branchId: "forward" },
    presentation: { view: "main", range: "three_years", mainRouteVersion: MAIN_ROUTE_READING_VERSION }
  }));
}

beforeEach(async () => {
  await caseRepository.clearAll();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(async () => {
  await caseRepository.clearAll();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("DashboardPage", () => {
  it("用当前人的实际阅读位置进入大运，并在首页区分早前保存的完整报告", async () => {
    const saved = await caseRepository.createCase({ alias: "小林", calculated: await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE) });
    const old = saved.revisions[0]!;
    await researchRepository.createResearchNote({ caseId: old.caseId, anchor: { kind: "revision", revisionId: old.id },
      lifecycle: "active", tags: [LOCAL_READING_SNAPSHOT_TAG], body: "先前的解读。",
      sourceRefs: ["hakimi.complete-reading-years/v1:2028-2037"] });
    const current = await caseRepository.addRevision(old.caseId,
      await calculateChart({ ...exactInput, date: "1995-08-19" }, WORKING_DEFAULT_RULE_PROFILE));
    rememberReading(current);
    render(<AppShell pathname="/"><DashboardPage /></AppShell>);
    const header = within(screen.getByRole("navigation", { name: "主导航" }));
    const link = await header.findByRole("link", { name: "大运流年" }, { timeout: 8_000 });
    expect(link.getAttribute("href")).toBe(`/cases/${old.caseId}/revisions/${current.caseRecord.latestRevisionId}#reading-outlook`);
    expect(await screen.findByRole("heading", { name: "小林 · 2028—2037年完整报告" }, { timeout: 8_000 })).toBeTruthy();
    expect(screen.getByRole("link", { name: "回到上次读到的地方", description: "小林 · 2030 年收入" })).toBeTruthy();
    expect(screen.getByText(/更改前的出生资料/).textContent).toContain("公历 1995-08-18 · 08:26");
    expect(screen.getByRole("region", { name: "最近保存" }).textContent).not.toContain("1995-08-19");
    expect(screen.getByRole("link", { name: "这个人的报告" }).getAttribute("href")).toBe(`/reports?case=${old.caseId}`);
    expect(screen.getByRole("link", { name: "用另一份出生资料" }).getAttribute("href")).toBe("/new");
  }, 20_000);
  it("重开首页直达最近保存的原文，选了人则只找这个人的报告", async () => {
    const birth = await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE);
    const a = await caseRepository.createCase({ alias: "阿禾", calculated: birth });
    const b = await caseRepository.createCase({ alias: "阿平", calculated: birth });
    const save = (person: CaseBundle) => researchRepository.createResearchNote({
      caseId: person.caseRecord.id, anchor: { kind: "revision", revisionId: person.revisions[0]!.id },
      lifecycle: "active", tags: [LOCAL_READING_SNAPSHOT_TAG], body: "当时保存的原文。", sourceRefs: []
    });
    const one = await save(a), two = await save(b);
    await caseRepository.database.researchNotes.update(one.id, { createdAt: "2025-01-01T00:00:00.000Z" });
    const route = (note: typeof one) => `/reports?case=${note.caseId}&report=${note.id}`;
    const view = render(<DashboardPage />);
    expect(await screen.findByRole("link", { name: "打开这份报告" }, { timeout: 8_000 })).toHaveProperty("pathname", "/reports");
    expect(screen.getByRole("link", { name: "打开这份报告" }).getAttribute("href")).toBe(route(two));
    expect(screen.getByRole("region", { name: "最近保存" }).textContent).toContain("出生资料 · 公历 1995-08-18 · 08:26");
    view.unmount();
    rememberReading(a);
    render(<DashboardPage />);
    await waitFor(() => expect(screen.getByRole("link", { name: "打开这份报告" }).getAttribute("href")).toBe(route(one)), { timeout: 8_000 });
    expect(screen.getByRole("link", { name: "先看一个例子" }).getAttribute("href")).toBe("/example");
    await caseRepository.trashCase(a.caseRecord.id);
    fireEvent(window, new Event("focus"));
    await screen.findByText(/上次阅读的资料已不可用/, {}, { timeout: 8_000 });
    expect(screen.queryByRole("link", { name: "打开这份报告" })).toBeNull();
  }, 20_000);
  it("最近更新的候选组保留独立入口，但不冒充已选阅读人物", async () => {
    const chart = await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE);
    const formal = await caseRepository.createCase({ alias: "正式首页盘", calculated: chart });
    const candidateSet = await calculateUnknownHourCandidates(unknownHourInput, WORKING_DEFAULT_RULE_PROFILE);
    const createdCandidate = await caseRepository.createCandidateSet({ alias: "首页待考", candidateSet });
    const candidate = { ...createdCandidate, updatedAt: "2099-08-01T00:00:00.000Z" };
    await caseRepository.database.candidateSets.put(candidate);
    const savedView = await researchRepository.createSavedView({
      name: "最近事业复盘",
      query: { ...createDefaultResearchQuery("cases"), text: "事业" }
    });

    render(<DashboardPage />);

    expect(await screen.findByRole("heading", { name: "继续上次的阅读" })).toBeTruthy();
    expect(await screen.findByRole("link", { name: /首页待考/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /首页待考/ }).getAttribute("href"))
      .toBe(`/candidate-sets/${candidate.id}`);
    expect(screen.getByText("2 条本地记录")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "回到上次读到的地方" })).toBeNull();
    expect(screen.getByRole("complementary", { name: "研究快捷入口" })).toBeTruthy();
    expect(screen.getByText("保存的研究筛选条件")).toBeTruthy();
    expect(screen.getByRole("link", { name: /最近事业复盘/ }).getAttribute("href"))
      .toBe(`/cases/research?view=${savedView.id}`);
    const chooser = screen.getByRole("region", { name: "继续上次的阅读" });
    expect(chooser.compareDocumentPosition(screen.getByText("工作台概览与资料统计")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("link", { name: "打开我的报告" }).classList.contains("primary-action")).toBe(true);
    expect(screen.getAllByRole("link").filter(link => link.classList.contains("primary-action"))).toHaveLength(1);
    fireEvent.click(screen.getByText("专业工具"));
    fireEvent.click(screen.getByText("导入资料与备份"));
    expect(screen.getByRole("link", { name: /CSV 批量导入/ }).getAttribute("href")).toBe("/cases?import=csv");
    expect(screen.getByRole("link", { name: /完整备份与恢复/ }).getAttribute("href")).toBe("/settings/data");
    expect(screen.queryByRole("img", { name: /72/ })).toBeNull();
    expect(screen.queryByText("紫微斗数")).toBeNull();
    expect(screen.queryByText("西洋星盘")).toBeNull();
    expect(screen.queryByText(/切换体系/)).toBeNull();

    const recentFormalAlias = screen.getByText("正式首页盘");
    expect(recentFormalAlias.closest("a")?.getAttribute("href"))
      .toBe(`/cases/${formal.caseRecord.id}/revisions/${formal.caseRecord.latestRevisionId}`);
    expect(await caseRepository.listCases()).toHaveLength(1);
  });

  it("上次明确阅读甲后，乙的编辑或更近更新时间不会替换首页人物", async () => {
    const chart = await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE);
    const personA = await caseRepository.createCase({ alias: "甲的档案", calculated: chart });
    const personB = await caseRepository.createCase({ alias: "乙的档案", calculated: chart });
    rememberReading(personA);
    await caseRepository.updateCaseMetadata(personB.caseRecord.id, { alias: "乙刚编辑的档案", tags: [], notes: "仅修改乙" });
    await caseRepository.database.cases.update(personB.caseRecord.id, { updatedAt: "2099-08-01T00:00:00.000Z" });
    render(<DashboardPage />);

    const selected = await screen.findByRole("region", { name: "甲的档案" });
    expect(within(selected).getByRole("link", { name: "回到上次读到的地方" }).getAttribute("href"))
      .toBe(`/cases/${personA.caseRecord.id}/revisions/${personA.caseRecord.latestRevisionId}`);
    expect(await screen.findByRole("link", { name: /乙刚编辑的档案/ })).toBeTruthy();
    expect(within(selected).queryByText("乙刚编辑的档案")).toBeNull();
  });

  it("同一人物新增资料后仍精确继续上次旧修订，不自动改为最新修订", async () => {
    const chart = await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE);
    const original = await caseRepository.createCase({ alias: "保留阅读位置", calculated: chart });
    rememberReading(original);
    const updated = await caseRepository.addRevision(original.caseRecord.id,
      await calculateChart({ ...exactInput, time: "10:26" }, WORKING_DEFAULT_RULE_PROFILE));
    render(<DashboardPage />);

    const selected = await screen.findByRole("region", { name: "保留阅读位置" });
    const link = within(selected).getByRole("link", { name: "回到上次读到的地方" });
    expect(link.getAttribute("href")).toBe(`/cases/${original.caseRecord.id}/revisions/${original.caseRecord.latestRevisionId}`);
    expect(link.getAttribute("href")).not.toContain(updated.caseRecord.latestRevisionId);
    expect(within(selected).getByText("这是上次查看的旧资料，不会自动切到新资料。")).toBeTruthy();
  });

  it.each([2026, 2030, 2045])("首页恢复 %s 年真实阅读管线，进入年度详情保留主线范围且仅按需准备该年月份", async selectedYear => {
    const original = await caseRepository.createCase({ alias: "首页真实管线合成盘", calculated: await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE) });
    rememberReading(original);
    const saved = JSON.parse(window.sessionStorage.getItem(READING_NAVIGATION_STORAGE_KEY)!);
    saved.selection = { topic: "summary", year: selectedYear, branchId: "locked" };
    saved.presentation.range = "year";
    window.sessionStorage.setItem(READING_NAVIGATION_STORAGE_KEY, JSON.stringify(saved));
    const build = vi.spyOn(mainRouteModule, "buildMainRouteReading");
    const navigate = vi.spyOn(routerModule, "navigate").mockImplementation(() => {});
    const createPreparation = monthPreparationModule.createReadingMonthPreparation;
    const allMonths: ReturnType<typeof vi.fn>[] = [];
    const preparedYears: number[] = [];
    vi.spyOn(monthPreparationModule, "createReadingMonthPreparation").mockImplementation((years, prepare) => {
      const preparation = createPreparation(years, year => { preparedYears.push(year); return prepare(year); });
      const all = vi.fn(preparation.all); allMonths.push(all);
      return { ...preparation, all };
    });
    render(<DashboardPage />);
    const preview = await screen.findByText("在这里翻看年份");
    expect(build).not.toHaveBeenCalled();
    expect(document.querySelector(".reading-main-route")).toBeNull();
    fireEvent.click(preview);
    await screen.findByRole("heading", { name: `首页真实管线合成盘的${selectedYear}年` }, { timeout: 45_000 });
    const topics = document.querySelector(".reading-annual-domains")!;
    expect([...topics.querySelectorAll("strong")].map(item => item.textContent)).toEqual(["工作", "收入", "感情"]);
    fireEvent.change(screen.getByLabelText("查看范围"), { target: { value: "three_years" } });
    const action = await screen.findByRole("button", { name: new RegExp(`看 ${selectedYear} 年重点`) }, { timeout: 45_000 });
    const input = build.mock.calls.at(-1)![0];
    const result = build.mock.results.at(-1)!.value as mainRouteModule.MainRouteReading;
    expect(input.revision.id).toBe(original.caseRecord.latestRevisionId);
    expect(input.explanationIndex?.sourceSnapshot.caseId).toBe(original.caseRecord.id);
    expect(new Set(input.explanationIndex!.conclusions.filter(item => item.scope.year === selectedYear && item.scope.level === "year")
      .map(item => item.domain))).toEqual(new Set(["career", "wealth", "relationship"]));
    expect(screen.getByRole("heading", { name: result.summary[0] })).toBeTruthy();
    const card = document.querySelector(".reading-main-route")!;
    expect(card.compareDocumentPosition(document.querySelector(".dashboard-overview-tools")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card.compareDocumentPosition(document.querySelector(".dashboard-grid")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "读懂命局，看见岁运变化" })).toBeNull();
    expect(screen.getByText("工作台概览与资料统计").closest("details")!.open).toBe(false);
    expect(screen.getByRole("link", { name: "回到上次读到的地方" }).textContent).toContain(`${selectedYear} 年起的三年走势`);
    expect(result.range.label).toBe(`${selectedYear}—${selectedYear + 2}年`);
    expect(within(card as HTMLElement).getByLabelText("查看范围")).toHaveProperty("value", "three_years");
    expect(result.domainNotes.length).toBeGreaterThanOrEqual(3);
    if (selectedYear === 2026) {
      const first = result.stages[0]!.target;
      const actualHeadings = input.explanationIndex!.conclusions.filter(item => item.scope.level === "year" && item.scope.year === first.year
        && item.scope.startInstant === first.startInstant && item.scope.endExclusiveInstant === first.endExclusiveInstant
        && item.scope.branchId === first.branchId && item.origin === "calculated").map(readAnnualLifeHeading).filter(Boolean);
      expect(actualHeadings.length).toBeGreaterThan(0);
      const overview = (card.querySelector("h2")?.textContent ?? "") + card.querySelector(".reading-main-route-summary")!.textContent;
      expect(result.summary[0]).toMatch(/^2026年2月起，要担的责任可能更多，做事也更费劲。/u);
      for (const heading of actualHeadings) {
        const originalOrDated = heading!.replace(/^这段时间/u, "");
        expect(overview).toContain(originalOrDated);
      }
      expect(result.summary.join(" ")).not.toMatch(/收入(?:阻力|压力)|感情(?:看不清|信息不足)/);
    }
    expect(allMonths.length).toBeGreaterThan(0);
    expect(allMonths.every(all => all.mock.calls.length === 0)).toBe(true);
    expect(new Set(preparedYears)).toEqual(new Set([selectedYear]));
    fireEvent.click(within(card as HTMLElement).getByRole("button", { name: /^收入$/ }));
    const domainHandoff = JSON.parse(window.sessionStorage.getItem(READING_NAVIGATION_STORAGE_KEY)!);
    expect(domainHandoff.identity).toBe(saved.identity);
    expect(domainHandoff.selection).toMatchObject({ topic: "wealth", branchId: "locked", year: selectedYear });
    expect(domainHandoff.presentation.fromMain).toEqual({ startYear: selectedYear, domainYear: selectedYear, branchId: "locked", domain: "wealth" });
    expect(navigate).toHaveBeenCalledExactlyOnceWith(`/cases/${original.caseRecord.id}/revisions/${original.caseRecord.latestRevisionId}`);
    navigate.mockClear();
    fireEvent.click(action);
    const selected = JSON.parse(window.sessionStorage.getItem(READING_NAVIGATION_STORAGE_KEY)!);
    expect(selected.identity).toBe(saved.identity);
    expect(selected.selection).toMatchObject({ topic: "summary", year: selectedYear, branchId: "locked" });
    expect(selected.presentation).toMatchObject({ view: "main", range: "three_years", mainRouteVersion: MAIN_ROUTE_READING_VERSION,
      detail: { kind: "year", year: selectedYear } });
    expect(within(card as HTMLElement).getByLabelText("查看范围")).toHaveProperty("value", "three_years");
    expect(within(card as HTMLElement).getByText(`${selectedYear}—${selectedYear + 2}年`, { exact: true })).toBeTruthy();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(`/cases/${original.caseRecord.id}/revisions/${original.caseRecord.latestRevisionId}`);
    expect(screen.queryByRole("button", { name: /保存完整报告|保存.*主线/ })).toBeNull();
    window.sessionStorage.clear();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("synthetic unavailable tab storage"); });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`看 ${selectedYear} 年重点`) }));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert").textContent).toContain("浏览器没有保留这次阅读位置");
  }, 60_000);

  it("切到乙后迟到的甲读取不能覆盖首页当前人物", async () => {
    const chart = await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE);
    const personA = await caseRepository.createCase({ alias: "迟到的甲", calculated: chart });
    const personB = await caseRepository.createCase({ alias: "当前的乙", calculated: chart });
    rememberReading(personA);
    let releaseA!: (value: CaseBundle) => void;
    const delayedA = new Promise<CaseBundle>(resolve => { releaseA = resolve; });
    const getCase = caseRepository.getCase.bind(caseRepository);
    const read = vi.spyOn(caseRepository, "getCase").mockImplementation(id => id === personA.caseRecord.id ? delayedA : getCase(id));
    render(<DashboardPage />);
    await waitFor(() => expect(read).toHaveBeenCalledWith(personA.caseRecord.id));
    rememberReading(personB);
    fireEvent(window, new Event("focus"));
    const selected = await screen.findByRole("region", { name: "当前的乙" });
    await act(async () => { releaseA(personA); await delayedA; });
    expect(within(selected).getByRole("link", { name: "回到上次读到的地方" }).getAttribute("href"))
      .toBe(`/cases/${personB.caseRecord.id}/revisions/${personB.caseRecord.latestRevisionId}`);
    expect(screen.queryByRole("region", { name: "迟到的甲" })).toBeNull();
  });

  it.each(["revision", "result", "profile", "deleted", "malformed"] as const)("失效上下文 %s 要求重选，不能改用最近人物", async reason => {
    const chart = await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE);
    const original = await caseRepository.createCase({ alias: "原先的人", calculated: chart });
    await caseRepository.createCase({ alias: "另一个人", calculated: chart });
    rememberReading(original, reason === "revision" ? { revisionId: crypto.randomUUID() }
      : reason === "result" ? { resultHash: "f".repeat(64) }
        : reason === "profile" ? { ruleProfileDigest: "f".repeat(64) } : {});
    if (reason === "deleted") await caseRepository.trashCase(original.caseRecord.id);
    if (reason === "malformed") window.sessionStorage.setItem(READING_NAVIGATION_STORAGE_KEY, "not-json");
    render(<DashboardPage />);

    const selected = await screen.findByRole("region", { name: "继续上次的阅读" }, { timeout: 8_000 });
    expect(within(selected).getByText(/上次阅读的资料已不可用/)).toBeTruthy();
    expect(within(selected).getByRole("link", { name: "打开我的报告" }).getAttribute("href")).toBe("/reports");
    expect(screen.queryByRole("link", { name: "回到上次读到的地方" })).toBeNull();
  });

  it("回到首页时重新核对已删除的人物，撤下旧的继续入口", async () => {
    const original = await caseRepository.createCase({ alias: "后来删除的人", calculated: await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE) });
    rememberReading(original);
    render(<DashboardPage />);
    expect(await screen.findByRole("link", { name: "回到上次读到的地方" })).toBeTruthy();
    await caseRepository.trashCase(original.caseRecord.id);
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(screen.queryByRole("link", { name: "回到上次读到的地方" })).toBeNull());
    expect(await screen.findByText(/上次阅读的资料已不可用/)).toBeTruthy();
  });

  it("续读只显示有效年份和已知主题，不把保存位置中的任意文本显示出来", async () => {
    const person = await caseRepository.createCase({ alias: "小林", calculated: await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE) });
    rememberReading(person);
    const saved = JSON.parse(window.sessionStorage.getItem(READING_NAVIGATION_STORAGE_KEY)!);
    saved.selection = { topic: "relationship", year: 2028, monthId: "未核实的月份" };
    window.sessionStorage.setItem(READING_NAVIGATION_STORAGE_KEY, JSON.stringify(saved));
    render(<DashboardPage />);
    expect(await screen.findByRole("link", { name: "回到上次读到的地方", description: "小林 · 2028 年感情" })).toBeTruthy();
    expect(screen.queryByText(/未核实的月份/)).toBeNull();
    saved.selection = { topic: "陌生主题", year: 9999 };
    window.sessionStorage.setItem(READING_NAVIGATION_STORAGE_KEY, JSON.stringify(saved));
    fireEvent(window, new Event("focus"));
    expect(await screen.findByRole("link", { name: "回到上次读到的地方", description: "小林" })).toBeTruthy();
    expect(screen.queryByText(/陌生主题|9999 年/)).toBeNull();
  });

  it.each(["report", "index", "main-route", "missing-main-route", "hour"] as const)("拒绝 %s 展示范围或版本已经变化的首页续读上下文", async reason => {
    const original = await caseRepository.createCase({ alias: "旧显示版本的人", calculated: await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE) });
    rememberReading(original);
    const saved = JSON.parse(window.sessionStorage.getItem(READING_NAVIGATION_STORAGE_KEY)!);
    const identity = JSON.parse(saved.identity);
    if (reason === "report") identity[4] = "old-report-version";
    if (reason === "index") identity[5] = "old-index-version";
    if (reason === "hour") identity[6] = false;
    if (reason === "main-route") saved.presentation.mainRouteVersion = "old-main-route-version";
    if (reason === "missing-main-route") delete saved.presentation.mainRouteVersion;
    saved.identity = JSON.stringify(identity);
    window.sessionStorage.setItem(READING_NAVIGATION_STORAGE_KEY, JSON.stringify(saved));
    render(<DashboardPage />);
    expect(await screen.findByText(/上次阅读的资料已不可用/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "回到上次读到的地方" })).toBeNull();
  });

  it("人物读取失败时保留重选入口，不猜选最近更新的人", async () => {
    const original = await caseRepository.createCase({ alias: "不可读的人", calculated: await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE) });
    rememberReading(original);
    vi.spyOn(caseRepository, "getCase").mockRejectedValueOnce(new Error("read unavailable"));
    render(<DashboardPage />);
    expect(await screen.findByText(/上次阅读的资料已不可用/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "回到上次读到的地方" })).toBeNull();
  });

  it("首次访问可以新建自己的解读、直接看年度示例或试读小禾的桃花解读", async () => {
    render(<DashboardPage />);

    expect(await screen.findByRole("heading", { name: "读一读你的八字" })).toBeTruthy();
    const start = screen.getByRole("link", { name: "先看一个例子" });
    expect(start.getAttribute("href")).toBe("/example");
    expect(start.textContent).toContain("小林的年度解读");
    const own = screen.getByRole("link", { name: "用我的出生资料" });
    expect(screen.getAllByRole("link").filter(link => link.classList.contains("primary-action"))).toEqual([own]);
    expect(own.getAttribute("href")).toBe("/new");
    const excerpt = screen.getByRole("article", { name: "“桃花”是什么意思？" });
    expect(within(excerpt).getByText(/小禾的八字里，出生那一天带“桃花”/)).toBeTruthy();
    expect(within(excerpt).getByRole("link", { name: "读小禾的例子" }).getAttribute("href")).toBe("/example?sample=day-stars");
    expect(screen.getByRole("link", { name: /CSV/ }).closest("details")!.open).toBe(false);
    expect(start.compareDocumentPosition(screen.getByText("工作台概览与资料统计")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("保存的研究筛选条件").closest("details")).toHaveProperty("open", false);
    fireEvent.click(screen.getByText("专业工具"));
    expect(screen.getByRole("navigation", { name: "命盘与依据" }).closest("details")!.open).toBe(true);
    expect(screen.queryByText(/migrationId|LIBRARY \/ LOCAL/)).toBeNull();
    expect(screen.getByText("导入资料与备份").closest("details")!.open).toBe(false);
    fireEvent.click(screen.getByText("导入资料与备份"));
    expect(screen.getByRole("link", { name: /CSV 批量导入/ }).getAttribute("href")).toBe("/cases?import=csv");
    expect(screen.getByRole("link", { name: /CSV/ }).closest("details")!.open).toBe(true);
    expect(await screen.findByText("在专业研究检索中保存常用条件后，会出现在这里。")).toBeTruthy();
  });

  it("示例直接展示可切换专题的解读，不建立档案或改动上次阅读位置", async () => {
    const { default: ExampleReadingPage } = await import("./example-reading-page");
    const previous = "读者自己的阅读位置";
    window.sessionStorage.setItem(READING_NAVIGATION_STORAGE_KEY, previous);
    const readNotes = vi.spyOn(researchRepository, "listResearchNotesByCase");
    render(<ExampleReadingPage />);
    const income = await screen.findByRole("button", { name: "收入" }, { timeout: 45_000 });
    expect(screen.getByRole("heading", { name: /^小林的\d{4}年$/ })).toBeTruthy();
    expect(screen.getByText(/虚构.*小林|小林.*虚构/)).toBeTruthy();
    fireEvent.click(income);
    expect(await screen.findByRole("heading", { name: /年 · 财运/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "用我的出生资料" }).getAttribute("href")).toBe("/new");
    expect(screen.queryByRole("button", { name: /保存当前阅读范围/ })).toBeNull();
    expect(document.querySelector('a[href^="/cases/"]')).toBeNull();
    expect(window.sessionStorage.getItem(READING_NAVIGATION_STORAGE_KEY)).toBe(previous);
    expect(await caseRepository.database.cases.count()).toBe(0);
    expect(readNotes).not.toHaveBeenCalled();
  }, 60_000);

  it("案例索引读取失败时首页先显示恢复入口，确认重读为空后才开放首次建档", async () => {
    vi.spyOn(caseRepository, "listResearchSubjectsPage").mockRejectedValueOnce(new Error("synthetic index unavailable"));
    render(<DashboardPage />);
    const unavailable = await screen.findByRole("region", { name: "资料暂时打不开" });
    expect(unavailable.compareDocumentPosition(screen.getByText("工作台概览与资料统计")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "读一读你的八字" })).toBeNull();
    expect(screen.queryByRole("link", { name: "用我的出生资料" })).toBeNull();
    expect(within(unavailable).getByRole("link", { name: "先看一个例子" }).getAttribute("href")).toBe("/example");
    const retry = within(unavailable).getByRole<HTMLButtonElement>("button", { name: "重试" });
    await waitFor(() => expect(retry.disabled).toBe(false));
    fireEvent.click(retry);
    expect(await screen.findByRole("heading", { name: "读一读你的八字" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "用我的出生资料" }).getAttribute("href")).toBe("/new");
  });

  it("旧保存视图只显示待审核迁移并保持精确 UUID 路由", async () => {
    const legacy = {
      schemaVersion: SCHEMA_VERSION,
      id: crypto.randomUUID(),
      name: "旧事业视图",
      query: "事业",
      filters: { arbitrary: { includeArchived: true } },
      sort: { field: "updatedAt" as const, direction: "desc" as const },
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z"
    };
    await caseRepository.database.savedViews.put(migrateLegacySavedViewRecordV1(legacy));

    render(<DashboardPage />);

    expect(await screen.findByText(/八字 · 待审核迁移/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /旧事业视图/ }).getAttribute("href"))
      .toBe(`/cases/research?view=${legacy.id}`);
  });

  it("最近视图摘要不一致时单独失败关闭而不遮蔽工作台", async () => {
    const view = await researchRepository.createSavedView({
      name: "不得近似恢复",
      query: createDefaultResearchQuery("cases")
    });
    const raw = await caseRepository.database.savedViews.get(view.id);
    if (!raw || raw.state !== "ready") throw new Error("expected ready SavedView fixture");
    await caseRepository.database.savedViews.put({
      ...raw,
      query: { ...raw.query, text: "摘要外改写" }
    } as typeof raw);

    render(<DashboardPage />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("没有执行或近似恢复任何查询");
    expect(screen.queryByRole("link", { name: /不得近似恢复/ })).toBeNull();
    expect(await screen.findByRole("heading", { name: "等待第一条记录" })).toBeTruthy();
  });

  it("存在本地记录但从未确认完整备份时显示备份健康警告", async () => {
    const chart = await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE);
    await caseRepository.createCase({ alias: "待备份盘", calculated: chart });

    render(<DashboardPage />);

    expect(await screen.findByRole("heading", { name: "备份记录" })).toBeTruthy();
    expect(screen.getByText("尚未确认完整备份")).toBeTruthy();
    expect(screen.getByRole("link", { name: /导出完整备份/ }).getAttribute("href")).toBe("/settings/data");
  });

  it("已确认完整备份后显示上次备份时间而非警告", async () => {
    const chart = await calculateChart(exactInput, WORKING_DEFAULT_RULE_PROFILE);
    await caseRepository.createCase({ alias: "已备份盘", calculated: chart });
    window.localStorage.setItem(
      "hakimi:backup-health:v1:lastFullBackupExportedAt",
      new Date().toISOString()
    );

    render(<DashboardPage />);

    expect(await screen.findByRole("heading", { name: "备份记录" })).toBeTruthy();
    expect(screen.getByText(/上次完整备份导出记录：/)).toBeTruthy();
    expect(screen.queryByText("尚未确认完整备份")).toBeNull();
  });
});
