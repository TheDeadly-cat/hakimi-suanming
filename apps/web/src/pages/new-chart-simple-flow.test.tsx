import { validateScopedReadingBackup } from "../lib/scoped-reading-record";
import { fourPillars } from "../lib/reverse-birth-lookup";
import { birthReadingProbes } from "../lib/birth-reading-probes";
import { verifyTimeObservation } from "../lib/reported-time-window";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as bazi from "@hakimi/bazi-core";
import { caseRepository, CaseRepository, ResearchDatabase, researchRepository } from "@hakimi/storage";
import { LOCAL_READING_SNAPSHOT_TAG } from "../lib/local-reading-record";
import { applyPreparedFullBackup, createFullBackup, createFullBackupArchive, prepareFullBackupFileImport } from "@hakimi/backup";
import { prepareCandidateMainRoutes } from "../lib/candidate-main-route";
import * as rulePacks from "../lib/active-rule-pack";
import { NewChartPage } from "./new-chart-page";

async function openSimple() {
  const loading = vi.spyOn(rulePacks, "loadActiveRulePackContext");
  try {
    const view = render(<NewChartPage presentation="simple" />);
    expect(loading).toHaveBeenCalledTimes(1);
    await act(async () => { await loading.mock.results[0]!.value; });
    expect(screen.queryByText("正在准备排盘")).toBeNull();
    return view;
  } finally {
    loading.mockRestore();
  }
}

function enterBirth(date = "1995-08-18", time = "08:26") {
  fireEvent.change(screen.getByLabelText(/出生日期/), { target: { value: date } });
  fireEvent.change(screen.getByLabelText(/出生时间/), { target: { value: time } });
}

async function generateExact() {
  fireEvent.click(screen.getByRole("button", { name: "核对出生资料" }));
  await screen.findByRole("heading", { name: "命盘已生成" });
}

beforeEach(async () => {
  await caseRepository.clearAll();
  window.history.replaceState({}, "", "/new");
  window.scrollTo = vi.fn();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await caseRepository.clearAll();
});

describe("新建命盘的简化主流程", () => {
  it.each([
    ["", "", "我的命盘 · 1995-08-19"],
    ["小林", "小林", "小林"],
    ["小林", "阿林", "阿林"],
    ["小林", "", "我的命盘 · 1995-08-19"]
  ])("更正生日时原称呼「%s」改成「%s」，保存为「%s」，保留旧记录和原文", async (name, requested, expected) => {
    const view = await openSimple();
    enterBirth();
    fireEvent.change(screen.getByLabelText(/怎么称呼你/), { target: { value: name } });
    await generateExact();
    fireEvent.click(screen.getByRole("button", { name: "保存出生资料，看解读" }));
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/cases\/[^/]+\/revisions\/[^/]+$/));
    view.unmount();
    const [person] = await caseRepository.listCases();
    const first = await caseRepository.getRevision(person!.latestRevisionId);
    const saved = await researchRepository.createResearchNote({ caseId: person!.id,
      anchor: { kind: "revision", revisionId: first!.id }, body: "当时生日是 18 日。", tags: [LOCAL_READING_SNAPSHOT_TAG],
      sourceRefs: [], lifecycle: "active" });
    render(<NewChartPage presentation="simple" caseId={person!.id} revisionId={first!.id} />);
    await screen.findByRole("heading", { name: "修改出生资料" });
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const nickname = screen.getByLabelText(/怎么称呼你/);
    expect(nickname).toHaveProperty("value", name);
    expect(nickname).toHaveProperty("disabled", false);
    fireEvent.change(nickname, { target: { value: requested } });
    fireEvent.change(screen.getByLabelText(/出生日期/), { target: { value: "1995-08-19" } });
    await generateExact();
    expect(screen.getByText(/保存后请在/).textContent).toContain(expected);
    expect(screen.getByText(/1995年8月19日/).textContent).not.toContain("1995-08-18");
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
    await waitFor(() => expect(window.location.pathname).not.toContain(first!.id));
    const latest = (await caseRepository.getCase(person!.id))!;
    expect(latest.caseRecord.alias).toBe(expected);
    expect(latest.revisions).toHaveLength(2);
    expect(latest.revisions[0]).toEqual(first);
    expect(latest.revisions[1]!.input.date).toBe("1995-08-19");
    expect(await researchRepository.getResearchNote(saved.id)).toEqual(saved);
  });
  it("空白表单不要求名称，真实计算仅预览，显式保存后打开该精确修订", async () => {
    const calculate = vi.spyOn(bazi, "calculateChart");
    const create = vi.spyOn(caseRepository, "createCase");
    await openSimple();

    expect(screen.getByRole("heading", { name: "你的出生资料", level: 1 })).toBeTruthy();
    expect(screen.queryByRole("list", { name: "排盘步骤" })).toBeNull();
    expect(screen.getByText("更多填写选项").parentElement).toHaveProperty("open", false);
    expect(screen.getByRole("button", { name: "核对出生资料" }).compareDocumentPosition(
      screen.getByRole("button", { name: "只有旧纸盘？用四柱找生日" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByLabelText(/怎么称呼你（可选）/)).toHaveProperty("value", "");
    expect(screen.getByLabelText(/怎么称呼你（可选）/)).toHaveProperty("required", false);
    expect(screen.getByLabelText(/怎么称呼你（可选）/).closest("details")).toBeNull();
    expect(screen.getByRole("combobox", { name: "出生地时区" })).toHaveProperty("value", "Asia/Shanghai");
    for (const label of ["标签与备注（可选）", "经纬度与太阳时对照（可选）", "时间校准与换日规则（通常无需更改）"]) {
      expect(screen.getByText(label).closest("details")).toHaveProperty("open", false);
    }
    enterBirth();
    await generateExact();

    expect(calculate).toHaveBeenCalledTimes(1);
    const generated = await calculate.mock.results[0]!.value;
    expect(create).not.toHaveBeenCalled();
    expect(await caseRepository.listCases()).toEqual([]);
    expect(window.location.pathname).toBe("/new");
    fireEvent.click(screen.getByRole("button", { name: "保存出生资料，看解读" }));
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/cases\/[^/]+\/revisions\/[^/]+$/));

    expect(create).toHaveBeenCalledTimes(1);
    const records = await caseRepository.listCases();
    expect(records).toHaveLength(1);
    expect(records[0]!.alias).toBe("我的命盘 · 1995-08-18");
    const bundle = await caseRepository.getCase(records[0]!.id);
    expect(bundle!.revisions).toHaveLength(1);
    const saved = bundle!.revisions[0]!;
    expect(saved.input).toEqual(generated.input);
    expect(saved.input).toMatchObject({ date: "1995-08-18", time: "08:26", timeZone: "Asia/Shanghai", sex: "unspecified" });
    expect(saved.manifest.resultHash).toBe(generated.manifest.resultHash);
    expect(saved.manifest.ruleProfileDigest).toBe(generated.manifest.ruleProfileDigest);
    expect(window.location.pathname).toBe(`/cases/${records[0]!.id}/revisions/${saved.id}`);
  });

  it.each([["00", "癸卯 乙丑 戊戌 庚申"], ["06", "癸卯 乙丑 戊戌 庚申"], ["07", "甲辰 丙寅 戊戌 庚申"]])(
    "记录的交节秒数 %s 决定四柱，只保存明确补充的秒数", async (second, expected) => {
      await openSimple();
      enterBirth("2024-02-04", "16:27");
      fireEvent.click(screen.getByRole("button", { name: "核对出生资料" }));
      const seconds = await screen.findByLabelText("补填秒数（选填）", {}, { timeout: 8000 });
      expect(screen.queryByText("命盘已生成")).toBeNull();
      expect(screen.queryByRole("button", { name: "保存出生资料，看解读" })).toBeNull();
      fireEvent.change(seconds, { target: { value: second } });
      expect(screen.getByLabelText(/^出生时间/)).toHaveProperty("value", "16:27:" + second);
      await generateExact();
      fireEvent.click(screen.getByRole("button", { name: "保存出生资料，看解读" }));
      await waitFor(() => expect(window.location.pathname).toContain("/revisions/"));
      const revision = await caseRepository.getRevision(window.location.pathname.split("/").pop()!);
      expect(revision!.input).toMatchObject({ time: "16:27:" + second, timePrecision: "exact_second" });
      expect(fourPillars(revision!.facts.pillars)).toBe(expected);
    }, 15_000);

  it("交节分钟保留原始钟表分钟，重开及恢复后两段都有独立的示例和走势", async () => {
    await openSimple();
    enterBirth("2024-02-04", "16:27");
    fireEvent.click(screen.getByRole("button", { name: "核对出生资料" }));
    const review = await screen.findByRole("region", { name: "核对出生时段" }, { timeout: 8000 });
    expect(review.textContent).toContain("16:27:00—16:27:07");
    expect(review.textContent).toContain("16:27:07—16:28:00");
    fireEvent.click(screen.getByRole("button", { name: "保存两种可能，看候选命盘" }));
    await waitFor(() => expect(window.location.pathname).toContain("/candidate-sets/"), { timeout: 5000 });
    const saved = await caseRepository.getCandidateSet(window.location.pathname.split("/").pop()!);
    expect(saved!.candidateSet.input).toMatchObject({ time: null, timePrecision: "unknown_hour" });
    expect(await caseRepository.listCases()).toHaveLength(0);
    await expect(verifyTimeObservation({ ...saved!, notes: saved!.notes.replace("16:27", "16:28") })).rejects.toThrow();
    const options = { appVersion: "0.1.0-minute-boundary" };
    const backup = createFullBackupArchive(await createFullBackup(caseRepository, options));
    const database = new ResearchDatabase("minute-restore-" + crypto.randomUUID(), { targetSchema: 13, releaseWritesLocked: false });
    try {
      const repo = new CaseRepository(database);
      await applyPreparedFullBackup(repo, await prepareFullBackupFileImport(repo, backup, options));
      const restored = (await repo.getCandidateSet(saved!.id))!;
      expect(restored).toEqual(saved);
      const bound = (await verifyTimeObservation(restored))!;
      expect(bound.observation.minute).toEqual({ time: "16:27", choice: "unique" });
      const probes = await birthReadingProbes(restored.candidateSet, bound.observation);
      expect(probes.map(probe => fourPillars(probe.variants[0]!.chart.facts.pillars))).toEqual(["癸卯 乙丑 戊戌 庚申", "甲辰 丙寅 戊戌 庚申"]);
      const routes = await prepareCandidateMainRoutes(restored, { startYear: 2030, endYear: 2032 });
      expect(routes.checkedProbeCount).toBe(2);
      expect(routes.checkedRouteCount).toBe(4);
      expect(new Set(routes.outcomes.map(o => o.source.chartResultHash))).toEqual(new Set(probes.map(p => p.variants[0]!.chartResultHash)));
      expect(restored).toEqual(saved);
    } finally {
      await database.delete();
    }
  }, 30_000);

  it("未知时辰直接生成并显式保存独立候选组，不虚填时间或建立主盘", async () => {
    const calculate = vi.spyOn(bazi, "calculateUnknownHourCandidates");
    const createCase = vi.spyOn(caseRepository, "createCase");
    const createCandidates = vi.spyOn(caseRepository, "createCandidateSet");
    await openSimple();
    fireEvent.change(screen.getByLabelText(/出生日期/), { target: { value: "1995-08-18" } });
    fireEvent.click(screen.getByRole("radio", { name: "不知道几点出生" }));
    expect(screen.queryByLabelText(/出生时间/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "核对出生资料" }));
    await screen.findByRole("heading", { name: "出生时间还未确定" }, { timeout: 10_000 });
    const candidateDetails = screen.getByText("查看 13 个候选及计算详情").closest("details")!;
    expect(candidateDetails.open).toBe(false);
    expect(screen.getByText(/不能确定唯一的时柱及依赖它的解释/)).toBeTruthy();
    fireEvent.click(within(candidateDetails).getByText("查看 13 个候选及计算详情"));

    expect(calculate).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("article")).toHaveLength(13);
    expect(createCandidates).not.toHaveBeenCalled();
    expect(await caseRepository.listCandidateSets()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "保存资料，看可能的命盘" }));
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/candidate-sets\/[^/]+$/));

    const records = await caseRepository.listCandidateSets();
    expect(records).toHaveLength(1);
    expect(records[0]!.alias).toBe("我的命盘 · 1995-08-18");
    expect(records[0]!.candidateSet.input).toMatchObject({ time: null, timePrecision: "unknown_hour" });
    expect(records[0]!.candidateSet.candidates).toHaveLength(13);
    expect(records[0]!.candidateSet).toEqual(await calculate.mock.results[0]!.value);
    expect(createCase).not.toHaveBeenCalled();
    expect(await caseRepository.listCases()).toEqual([]);
    expect(window.location.pathname).toBe(`/candidate-sets/${records[0]!.id}`);
  }, 20_000);

  it("出生资料不完整时留在输入页，保留已填值且不计算或写入", async () => {
    const calculate = vi.spyOn(bazi, "calculateChart");
    const create = vi.spyOn(caseRepository, "createCase");
    await openSimple();
    fireEvent.click(screen.getByRole("button", { name: "核对出生资料" }));
    expect(screen.getByRole("alert").textContent).toContain("还不能继续");
    expect(screen.getByRole("heading", { name: "你的出生资料" })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/出生日期/), { target: { value: "1995-08-18" } });
    fireEvent.click(screen.getByRole("button", { name: "核对出生资料" }));
    expect(screen.getByLabelText(/出生日期/)).toHaveProperty("value", "1995-08-18");
    expect(screen.getByLabelText(/出生时间/).getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByRole("heading", { name: "命盘已生成" })).toBeNull();
    expect(calculate).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(await caseRepository.listCases()).toEqual([]);
  });

  it.each([
    ["重叠", "2024-11-03", "01:30", "2024-11-03T06:30:00Z"],
    ["空档", "2024-03-10", "02:30", "2024-03-10T07:30:00Z"]
  ])("DST%s必须明确选择偏移后才计算，保存原输入与对应瞬时", async (_label, date, time, instant) => {
    const calculate = vi.spyOn(bazi, "calculateChart");
    const create = vi.spyOn(caseRepository, "createCase");
    await openSimple();
    enterBirth(date, time);
    fireEvent.change(screen.getByRole("combobox", { name: "出生地时区" }), { target: { value: "America/New_York" } });
    expect(screen.getByText("时间校准与换日规则（通常无需更改）").closest("details")).toHaveProperty("open", true);
    fireEvent.click(screen.getByRole("button", { name: "核对出生资料" }));
    expect(screen.getByRole("alert").textContent).toContain("出生地当天调过钟");
    expect(screen.getByRole("radio", { name: /先不选择/ })).toHaveProperty("checked", true);
    expect(calculate).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("radio", { name: /较晚方案/ }));
    expect(screen.getByText(instant)).toBeTruthy();
    await generateExact();
    expect(calculate.mock.calls[0]![0]).toMatchObject({ date, time, timeZone: "America/New_York" });
    expect(calculate.mock.calls[0]![2]).toMatchObject({ dstResolutionOverride: "later" });
    const adoptedTime = screen.getByText("实际采用的时间").parentElement!;
    expect(adoptedTime.textContent).toContain(date);
    expect(adoptedTime.textContent).toContain(time === "02:30" ? "03:30" : "01:30");
    expect(screen.getByText("出生时间").parentElement!.textContent).toContain(time);
    if (time === "02:30") expect(screen.getByText(/原钟表时间处于夏令时空档/)).toBeTruthy();
    expect(await caseRepository.listCases()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "保存出生资料，看解读" }));
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/cases\/[^/]+\/revisions\/[^/]+$/));
    const saved = await caseRepository.getCase((await caseRepository.listCases())[0]!.id);
    expect(saved!.revisions[0]!.input).toMatchObject({ date, time, timeZone: "America/New_York" });
    expect(saved!.revisions[0]!.timeCalibration.utcInstant).toBe(instant);
  });

  it.each(["call_unknown", "returned_unreconciled"] as const)("保存%s保留核对入口并锁住重试，已经落库的记录不会重复创建", async (certainty) => {
    const originalCreate = caseRepository.createCase.bind(caseRepository);
    const create = vi.spyOn(caseRepository, "createCase").mockImplementation(async (input) => {
      const written = await originalCreate(input);
      if (certainty === "call_unknown") throw new Error("写入后回执中断（合成故障）");
      return { ...written, revisions: [] };
    });
    const view = await openSimple();
    enterBirth();
    await generateExact();
    fireEvent.click(screen.getByRole("button", { name: "保存出生资料，看解读" }));
    await screen.findByRole("heading", { name: certainty === "call_unknown" ? "写入调用未知，不要在本页再次保存" : "写入已返回，不要在本页再次保存" });

    expect(view.container.querySelector("form")!.getAttribute("data-commit-certainty")).toBe(certainty);
    expect(screen.getByRole("link", { name: /前往案例库核对/ }).getAttribute("href")).toBe("/cases");
    expect(screen.getByRole("button", { name: "保存出生资料，看解读" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "修改资料" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "保存出生资料，看解读" }));
    fireEvent.submit(view.container.querySelector("form")!);

    expect(create).toHaveBeenCalledTimes(1);
    expect(await caseRepository.listCases()).toHaveLength(1);
    expect(window.location.pathname).toBe("/new");
  });

  it("温哥华与大概时段一起保存，只展示该范围内的候选，重叠时刻均保留", async () => {
    await openSimple();
    fireEvent.change(screen.getByLabelText("出生国家或地区"), { target: { value: "CA" } });
    fireEvent.change(screen.getByLabelText(/选择出生城市/), { target: { value: "6173331" } });
    expect(screen.getByRole("combobox", { name: "出生地时区" })).toHaveProperty("value", "America/Vancouver");
    fireEvent.change(screen.getByLabelText(/出生日期/), { target: { value: "2024-11-03" } });
    fireEvent.click(screen.getByRole("radio", { name: "只知道大概时段" }));
    fireEvent.click(screen.getByRole("button", { name: "核对出生资料" }));
    expect(screen.getByRole("alert").textContent).toContain("请选择记得的出生时段");
    fireEvent.change(screen.getByLabelText(/记得的出生时段/), { target: { value: "01:00—03:00" } });
    fireEvent.click(screen.getByRole("button", { name: "核对出生资料" }));
    const preview = await screen.findByText("查看所填时段内的候选");
    expect(preview.parentElement?.querySelectorAll("article")).toHaveLength(1);
    expect(preview.parentElement?.textContent).toContain("2 个 DST 变体");
    fireEvent.click(screen.getByRole("button", { name: "保存资料，看可能的命盘" }));
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/candidate-sets\//));
    const record = await caseRepository.getCandidateSet(window.location.pathname.split("/").pop()!);
    expect(record!.candidateSet.input).toMatchObject({
      time: null, timePrecision: "unknown_hour",
      timeZone: "America/Vancouver", location: { label: "温哥华" }
    });
    const bound = await verifyTimeObservation(record!);
    expect(bound?.observation).toMatchObject({ precision: "hour_range", time: null, date: "2024-11-03", timeZone: "America/Vancouver", range: { startInclusive: "01:00", endExclusive: "03:00" } });
    await expect(verifyTimeObservation({ ...record!, id: crypto.randomUUID() })).rejects.toThrow();
    await expect(verifyTimeObservation({ ...record!, notes: "" })).rejects.toThrow();
    await expect(verifyTimeObservation({ ...record!, notes: record!.notes.replace("01:00", "00:00") })).rejects.toThrow();
    const records = { researchNotes: [], revisions: [], candidateSets: [record!] };
    const plain = structuredClone(record!);
    plain.notes = ""; plain.candidateSet.input.sourceNote = ""; plain.snapshotDigest = "a".repeat(64);
    await expect(validateScopedReadingBackup({ ...records, candidateSets: [plain] }, records)).rejects.toThrow("已停止恢复");
    await expect(validateScopedReadingBackup({ ...records, candidateSets: [{ ...record!, notes: "" }] })).rejects.toThrow();
    const renamed = await verifyTimeObservation({ ...record!, alias: "新名称", notes: bound!.header + "可修改的备注" });
    expect(renamed?.memo).toBe("可修改的备注");
    expect(renamed?.observation).toEqual(bound?.observation);
    const options = { appVersion: "0.1.0-fixture-birth-time-range" };
    const zip = createFullBackupArchive(await createFullBackup(caseRepository, options));
    const destination = new ResearchDatabase("reported-time-restore-" + crypto.randomUUID(), { targetSchema: 13, releaseWritesLocked: false });
    try {
      const cases = new CaseRepository(destination);
      await applyPreparedFullBackup(cases, await prepareFullBackupFileImport(cases, zip, options));
      destination.close();
      await destination.open();
      const restored = await cases.getCandidateSet(record!.id);
      expect(restored).toEqual(record);
      const routes = await prepareCandidateMainRoutes(restored!, { startYear: 2026, endYear: 2026 });
      expect(routes.source.inputTimePrecision).toBe("hour_range");
      expect(routes.expectedProbeCount).toBe(1);
      expect(routes.checkedVariantCount).toBe(2);
      expect(routes.checkedRouteCount).toBe(4);
      expect([...new Set(routes.outcomes.map(item => item.source.candidateId))]).toEqual(["chou-01"]);
    } finally {
      await destination.delete();
    }
    expect(await caseRepository.listCases()).toEqual([]);
  }, 30_000);

  it("手写地名保留明确选择的时区，确认原始城市与实际采用的时间", async () => {
    await openSimple();
    const precision = screen.getByRole("group", { name: /记得几点出生吗/ });
    expect(within(precision).getByRole("radio", { name: "知道几点几分" })).toHaveProperty("checked", true);
    expect(within(precision).queryByRole("radio", { name: /精确到秒/ })).toBeNull();
    expect(screen.getByText("秒级时间设置（边界研究）").closest("details")).toHaveProperty("open", false);
    fireEvent.change(screen.getByRole("combobox", { name: "出生地时区" }), { target: { value: "America/New_York" } });
    fireEvent.change(screen.getByRole("searchbox", { name: "出生城市" }), { target: { value: "北京（合成标签）" } });
    expect(screen.getByRole("combobox", { name: "出生地时区" })).toHaveProperty("value", "America/New_York");
    enterBirth();
    await generateExact();
    expect(screen.getByText("出生城市").parentElement!.textContent).toContain("北京（合成标签）");
    expect(screen.getByText("实际采用的时间").parentElement!.textContent).toContain("1995-08-18 08:26");
    expect(screen.getByText("实际采用的时间").parentElement!.textContent).toContain("-04:00");
    expect(screen.getByText(/太阳时未用于本次排盘/)).toBeTruthy();
    expect(await caseRepository.listCases()).toEqual([]);
  });

  it("搜索城市采用该地时间，再改地名时须重新选地点或明确时区", async () => {
    await openSimple();
    enterBirth();
    const city = screen.getByRole("searchbox", { name: "出生城市" });
    fireEvent.change(city, { target: { value: "Vancouver" } });
    fireEvent.click(screen.getByRole("button", { name: "温哥华 · Vancouver（加拿大）" }));
    expect(screen.getByLabelText("出生地时区")).toHaveProperty("value", "America/Vancouver");
    fireEvent.change(city, { target: { value: "北京" } });
    expect(screen.getByLabelText("出生地时区")).toHaveProperty("value", "");
    fireEvent.click(screen.getByRole("button", { name: "北京 · Beijing（中国）" }));
    fireEvent.change(screen.getByLabelText(/怎么称呼你/), { target: { value: "小禾" } });
    await generateExact();
    expect(screen.getByText("小禾，1995年8月18日上午8:26，北京")).toBeTruthy();
    expect(screen.getByText("查看排盘细节").closest("details")).toHaveProperty("open", false);
  });
});
