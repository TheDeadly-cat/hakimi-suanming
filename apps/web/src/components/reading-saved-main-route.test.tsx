import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type ResearchNoteRecord, type RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { webReportExportPort } from "@hakimi/platform";
import { caseRepository, researchRepository } from "@hakimi/storage";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { buildLocalAnnualOutlook } from "../lib/local-annual-outlook";
import * as routeModule from "../lib/main-route-reading";
import * as timelineModule from "../lib/local-reading-timeline";
import * as snapshotModule from "../lib/main-route-reading-report";
import { buildMainRouteReadingRecordSourceRefs } from "../lib/main-route-reading-record";
import { READING_EXPLANATION_INDEX_VERSION, unassessedReadingTime, type ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { LOCAL_READING_SNAPSHOT_TAG } from "../lib/local-reading-record";
import { buildReadingContextRecord, LOCAL_READING_CONTEXT_TAG, resolveReadingContext } from "../lib/local-reading-context";
import { packReadingSnapshot } from "../lib/local-reading-snapshot-codec";
import { ReadingSavedRecord } from "./reading-saved-record";
import { loadReadingCaseReviewTargets } from "../lib/reading-case-review";
import { ReadingReportsPage } from "../pages/reading-reports-page";
import { resetPreparedFileDeliveryCoordinatorForTests } from "./prepared-file-delivery-coordinator";

const createdAt = "2026-11-15T02:00:00.000Z";
const caseName = "保存时人物 🌿 e\u0301";
const original = "保存时原句\r\n保留否定：并非已经改善。\u200b e\u0301 <script>只是文字</script>";
let revision: RevisionRecord, report: snapshotModule.MainRouteReadingReport, gapReport: snapshotModule.MainRouteReadingReport;
let record: ResearchNoteRecord, gapRecord: ResearchNoteRecord, encoded: string;
let annual: Awaited<ReturnType<typeof buildLocalAnnualOutlook>>;
let annualIndex: ReadingExplanationIndex;

function note(body: string, saved: snapshotModule.MainRouteReadingReport): ResearchNoteRecord {
  return { schemaVersion: "1.0.0", id: crypto.randomUUID(), caseId: revision.caseId, anchor: { kind: "revision", revisionId: revision.id }, bodyFormat: "markdown", body,
    tags: [LOCAL_READING_SNAPSHOT_TAG, snapshotModule.MAIN_ROUTE_READING_REPORT_TAG], sourceRefs: buildMainRouteReadingRecordSourceRefs(saved),
    lifecycle: "active", editVersion: 1, createdAt, updatedAt: createdAt };
}
const blobText = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsText(blob);
});

beforeAll(async () => {
  const calculated = await calculateChart({ schemaVersion: "1.0.0", calendarType: "gregorian", date: "1995-08-18", time: "08:26", timePrecision: "exact_minute",
    timeZone: "Asia/Shanghai", sex: "male", lunarLeapMonth: false, location: { label: "Synthetic frozen reader", latitude: null, longitude: null, precision: "unknown" }, sourceNote: "Synthetic engineering coverage only." }, WORKING_DEFAULT_RULE_PROFILE);
  revision = storedRevisionRecordSchema.parse({ ...calculated, schemaVersion: "1.0.0", id: crypto.randomUUID(), caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-11-15T01:00:00.000Z" });
  const assessment = buildBaziPreliminaryAssessment(revision);
  annual = await buildLocalAnnualOutlook(revision, assessment, 2026);
  const first = annual.years[0]!.judgmentSegments[0]!;
  first.judgment.summary = `保存时年度原判断。${original}`;
  const index: ReadingExplanationIndex = { version: READING_EXPLANATION_INDEX_VERSION, generatedAt: "2026-11-15T01:30:00.000Z",
    sourceSnapshot: { caseId: revision.caseId, revisionId: revision.id, chartResultHash: revision.manifest.resultHash, includeHour: true,
      input: structuredClone(revision.input) as unknown as Record<string, unknown>, ruleProfile: structuredClone(revision.ruleProfile) as unknown as Record<string, unknown>,
      ruleProfileDigest: revision.manifest.ruleProfileDigest, timeCalibration: structuredClone(revision.timeCalibration) as unknown as Record<string, unknown>,
      engineVersions: { engine: revision.manifest.engine, timeZoneDatabase: revision.manifest.timeZoneDatabase ?? null }, context: null,
      sourceVersions: [annual.version, first.judgment.version, first.judgment.policyVersion], reportVersion: "synthetic-main-route-reader/1", inputRecordedAt: revision.createdAt },
    conclusions: (["career", "wealth"] as const).map(domain => ({ stableId: `${revision.id}/synthetic:${domain}`, label: `2026年 · 保存时${domain === "career" ? "事业" : "收入"}`,
      domain, text: `${domain} ${original}`, scope: { level: "year", year: 2026, branchId: first.branchId, startInstant: first.startInstant, endExclusiveInstant: first.endExclusiveInstant },
      sourceSubjects: [`synthetic:${domain}`], direction: domain === "career" ? "favorable" : "pressured", origin: "calculated", sourceVersions: [first.judgment.version, first.judgment.policyVersion], personalTextIds: [],
      evidence: { facts: ["保存时的领域事实"], support: ["保存时的领域支持"], limits: ["保存时的领域限制"], unknowns: ["保存时尚未核实"], citations: ["synthetic-reader-source"],
        ruleApplications: [{ ruleId: "synthetic-reader-rule", title: "保存时的原规则", decision: "保存时原规则决定", support: ["保存时原规则支持"], limitations: ["保存时原规则不得推断的范围"], sourceIds: ["synthetic-reader-source"], sourceSubjects: [`synthetic:${domain}`] }] } })),
    sources: [...assessment.sources.map(({ id, title, url, locator, excerpt, interpretation }) => ({ id, title, url, locator, excerpt, interpretation })),
      { id: "synthetic-reader-source", title: "保存时合成来源", url: "https://example.invalid/frozen", locator: "合成位置", excerpt: "保存时来源原文", interpretation: "仅作工程检验。" }],
    citationBindings: ["career", "wealth"].map(domain => ({ conclusionId: `${revision.id}/synthetic:${domain}`, sourceId: "synthetic-reader-source", producerField: "synthetic.reader", usageNote: "合成读取验证" })),
    uncertainty: unassessedReadingTime(revision), limitations: ["合成数据，不是预测验收。"] };
  annualIndex = index;
  const build = async (withGap: boolean) => {
    const source = structuredClone(annual);
    if (withGap) source.years = source.years.filter(year => year.year !== 2027);
    const timeline = timelineModule.buildReadingTimeline({ revision, annual: source });
    const model = routeModule.buildMainRouteReading({ revision, annual: source, timeline, explanationIndex: index, selectedYear: 2026, range: withGap ? "ten_years" : "three_years" });
    return snapshotModule.buildMainRouteReadingReport({ revision, caseName, index, model, annual: source, timeline, reportId: crypto.randomUUID(), saveAttemptId: crypto.randomUUID(), createdAt });
  };
  [report, gapReport] = await Promise.all([build(false), build(true)]);
  encoded = await snapshotModule.encodeMainRouteReadingReport(report);
  record = note(await packReadingSnapshot(encoded, { forceEnvelope: true }), report);
  gapRecord = note(await packReadingSnapshot(await snapshotModule.encodeMainRouteReadingReport(gapReport), { forceEnvelope: true }), gapReport);
}, 30_000);

afterEach(() => { cleanup(); vi.restoreAllMocks(); resetPreparedFileDeliveryCoordinatorForTests(); window.history.replaceState({}, "", "/"); });

// Exercise the real snapshot encoder and decoder with arbitrary frozen captions.
// Reverse the source rows so an index-order lookup would put the wrong words
// and postscript under a topic, especially across a handover.
async function savedYear(labels: readonly string[], work: "student" | "retired" | "seeking_work" | "employed" | null) {
  const year = work === "retired" ? 2028 : 2026;
  const periods = annual.years.find(item => item.year === year)!.judgmentSegments;
  const index = structuredClone(annualIndex);
  if (work) {
    const body = await buildReadingContextRecord(revision, null, { work, fromYear: 2026, toYear: 2028, notes: "",
      relationship: work === "seeking_work" ? "separated" : "unspecified" });
    const { latest } = await resolveReadingContext({ revision, records: [{ ...record, tags: [LOCAL_READING_CONTEXT_TAG], body, sourceRefs: [] }] });
    const { ref, document } = latest!;
    index.sourceSnapshot.context = { reference: ref, document, createdAt };
    index.sourceSnapshot.sourceVersions.push(`context-record/${ref.noteId}/${ref.editVersion}/${ref.bodySha256}`);
  }
  const base = index.conclusions[0]!;
  index.conclusions = periods.flatMap((period, n) => routeModule.annualDomains.map((domain, i): ReadingExplanationIndex["conclusions"][number] => ({
    ...base, domain, origin: work ? "contextual" : "calculated", label: `${year}年 · ${labels[i]}`,
    stableId: `${revision.id}/saved:${n}:${domain}`, text: `${domain} · 原句 ${n}\n第二行。`,
    sourceVersions: index.sourceSnapshot.sourceVersions,
    scope: { ...base.scope, year, startInstant: period.startInstant, endExclusiveInstant: period.endExclusiveInstant },
    evidence: { ...base.evidence, facts: [`${domain} · 依据 ${n}`],
      ...(i === 2 ? {} : { annualExplanation: `${domain} · 讲解 ${n}` }) }
  }))).reverse();
  index.citationBindings = index.conclusions.map(c => ({ ...index.citationBindings[0]!, conclusionId: c.stableId }));
  const model = routeModule.buildMainRouteReading({ revision, annual, selectedYear: year, range: "year", explanationIndex: index });
  const saved = await snapshotModule.buildMainRouteReadingReport({ revision, annual, index, model, caseName, createdAt,
    reportId: crypto.randomUUID(), saveAttemptId: crypto.randomUUID() });
  return note(await snapshotModule.encodeMainRouteReadingReport(saved), saved);
}

describe("saved main-route reader", () => {
  it.each([
    { work: null, labels: ["学习与活动", "时间与用品", "家人与同伴"] },
    { work: "student", labels: ["学习与发展", "学习投入与日常开支", "感情"] },
    { work: "retired", labels: ["退休与日常安排", "日常收支", "感情"] },
    { work: "seeking_work", labels: ["求职与准备", "过渡期开支", "分开后的相处"] },
    { work: "employed", labels: ["工作", "收入", "感情"] }
  ] as const)("reopens each frozen topic and exact postscript interval for $work", async ({ work, labels }) => {
    const saved = await savedYear(labels, work);
    const before = JSON.stringify(saved);
    const build = vi.spyOn(routeModule, "buildMainRouteReading");
    vi.spyOn(researchRepository, "listResearchNotesByCase").mockResolvedValue([saved]);
    render(<ReadingSavedRecord record={saved} article={work !== "student"} defaultOpen />);
    const area = await screen.findByRole("region", { name: "保存时的主走势快照" });
    const count = work === "retired" ? 2 : 1;
    for (const [i, domain] of routeModule.annualDomains.entries()) {
      const section = within(area.querySelector<HTMLElement>(`.reading-saved-year-topic[data-reading-domain="${domain}"]`)!);
      await userEvent.click(section.getByText(`当时的${labels[i]}依据`));
      const buttons = section.getAllByRole("button", { name: /写后记$/u });
      expect(buttons).toHaveLength(count);
      for (let n = 0; n < count; n++) {
        expect(buttons[n]!.textContent).toContain(labels[i]);
        expect(section.getByText(new RegExp(`${domain} · ${i === 2 ? "原句" : "讲解"} ${n}`))).toBeTruthy();
        expect(await section.findByText(`${domain} · 依据 ${n}`)).toBeTruthy();
      }
      if (domain === "wealth") {
        await userEvent.click(buttons[count - 1]!);
        expect(await section.findByText(new RegExp(`wealth · 原句 ${count - 1}`), { selector: "blockquote" })).toBeTruthy();
      }
    }
    expect(build).not.toHaveBeenCalled();
    expect(JSON.stringify(saved)).toBe(before);
  });

  it("binds notes to the saved report and exact conclusion, rejecting a mismatched revision", async () => {
    const targets = await loadReadingCaseReviewTargets(record);
    expect(targets.map(target => target.conclusion)).toEqual(report.index.conclusions);
    expect(targets.length).toBeGreaterThan(0);
    expect(targets[0]?.reportRef.noteId).toBe(record.id);
    expect(targets[0]?.evidenceSources.map(source => source.id)).toContain("synthetic-reader-source");
    await expect(loadReadingCaseReviewTargets({ ...record, anchor: { kind: "revision", revisionId: crypto.randomUUID() } }))
      .rejects.toThrow("不一致");
  });
  it("lists the frozen identity before decode and reopens every saved stage, turn and original without current builders", async () => {
    const before = JSON.stringify(record);
    const build = vi.spyOn(routeModule, "buildMainRouteReading").mockImplementation(() => { throw new Error("must not rebuild saved route"); });
    const timeline = vi.spyOn(timelineModule, "buildReadingTimeline").mockImplementation(() => { throw new Error("must not rebuild saved timeline"); });
    const decode = vi.spyOn(snapshotModule, "decodeMainRouteReadingReport");
    const view = render(<ReadingSavedRecord record={record} reportLabel="现在已改名的人 · 阅读报告" />);
    const summary = view.container.querySelector("summary")!;
    expect(summary.textContent).toContain(caseName); expect(summary.textContent).toContain(report.model.range.label);
    expect(summary.textContent).not.toContain("现在已改名的人"); expect(decode).not.toHaveBeenCalled();
    await userEvent.click(summary);
    const saved = await screen.findByRole("region", { name: "保存时的主走势快照" });
    expect(within(saved).getByRole("heading", { name: report.model.summary[0], level: 3 })).toBeTruthy();
    expect(saved.textContent).toContain(report.model.headline); expect(saved.textContent).toContain("不会按当前规则重算");
    expect(within(saved).getByRole("list", { name: "保存时的全部阶段" }).children).toHaveLength(report.model.stages.length);
    for (const stage of report.model.stages) { expect(saved.textContent).toContain(stage.headline); expect(saved.textContent).toContain(stage.summary); }
    for (const point of report.model.turningPoints) { expect(saved.textContent).toContain(point.headline); expect(saved.textContent).toContain(point.before.reason); expect(saved.textContent).toContain(point.after.reason); }
    await userEvent.click(within(saved).getByText("更多", { exact: true }));
    await userEvent.click(within(saved).getByText("保存时的原年度与领域依据"));
    await within(saved).findByText("2026年 · 保存时的各段原判断");
    expect(saved.textContent).toContain(`保存时年度原判断。${original}`);
    expect(saved.textContent).toContain("保存时原规则不得推断的范围"); expect(saved.textContent).toContain("保存时来源原文");
    expect(saved.querySelector("script")).toBeNull(); expect(screen.queryByRole("combobox")).toBeNull();
    const firstSummary = within(saved).getByRole("list", { name: "保存时的全部阶段" }).querySelector("summary")!;
    firstSummary.focus(); expect(document.activeElement).toBe(firstSummary);
    await userEvent.click(firstSummary); expect(firstSummary.closest("details")!.open).toBe(true);
    await userEvent.click(summary); await userEvent.click(summary);
    expect(await screen.findByRole("region", { name: "保存时的主走势快照" })).toBeTruthy();
    expect(build).not.toHaveBeenCalled(); expect(timeline).not.toHaveBeenCalled(); expect(JSON.stringify(record)).toBe(before);
  });

  it("keeps the missing middle year and complete ten-year stages visible as saved", async () => {
    render(<ReadingSavedRecord record={gapRecord} defaultOpen />);
    const saved = await screen.findByRole("region", { name: "保存时的主走势快照" });
    expect(gapReport.model.gaps.some(gap => gap.year === 2027)).toBe(true);
    for (const gap of gapReport.model.gaps) expect(saved.textContent).toContain(gap.message);
    expect(within(saved).getByRole("list", { name: "保存时的全部阶段" }).children).toHaveLength(gapReport.model.stages.length);
    expect(saved.textContent).toContain("实际覆盖：2026—2035年");
  });

  it.each(["reading", "envelope"] as const)("exports the saved %s bytes without changing them", async kind => {
    const before = JSON.stringify(record);
    const save = vi.spyOn(webReportExportPort, "saveFile").mockImplementation(async (_blob, filename) => ({ status: "download_requested", filename, method: "browser_download" }));
    render(<ReadingSavedRecord record={record} defaultOpen />);
    fireEvent.click(await screen.findByText("更多", { exact: true }));
    fireEvent.click(await screen.findByRole("button", { name: kind === "reading" ? "导出这份主走势阅读稿" : "导出这条主走势的全部内容" }));
    fireEvent.click(screen.getByRole("button", { name: /^下载$/ }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const exported = await blobText(save.mock.calls[0]![0]);
    expect(new TextEncoder().encode(exported)).toEqual(new TextEncoder().encode(kind === "reading" ? report.reading : encoded));
    expect(JSON.stringify(record)).toBe(before);
    expect(screen.queryByRole("button", { name: /分享/ })).toBeNull();
  });

  it.each(["damaged", "unknown", "ordinary", "owner", "summary", "mixed"] as const)("blocks %s records without ordinary-text or export fallback", async kind => {
    const changed = structuredClone(record);
    if (kind === "damaged") changed.body = encoded.replace("并非已经改善", "已经改善");
    if (kind === "unknown") changed.body = encoded.replace("main-route-v1", "main-route-v99");
    if (kind === "ordinary") changed.body = "不能冒充旧式报告的普通正文";
    if (kind === "owner") changed.caseId = crypto.randomUUID();
    if (kind === "summary") changed.sourceRefs = changed.sourceRefs.map(value => value.replace(caseName, "另一人物"));
    if (kind === "mixed") changed.tags.push("解读反馈");
    const before = JSON.stringify(changed), view = render(<ReadingSavedRecord record={changed} defaultOpen />);
    await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: /导出/ })).toBeNull(); expect(view.container.querySelector("pre")).toBeNull();
    expect(screen.queryByRole("region", { name: "保存时的主走势快照" })).toBeNull(); expect(JSON.stringify(changed)).toBe(before);
  });

  it("drops a prepared export when the same record's saved summary changes", async () => {
    const view = render(<ReadingSavedRecord record={record} defaultOpen />);
    fireEvent.click(await screen.findByText("更多", { exact: true }));
    fireEvent.click(await screen.findByRole("button", { name: "导出这份主走势阅读稿" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    view.rerender(<ReadingSavedRecord record={{ ...record, sourceRefs: [] }} defaultOpen />);
    expect(screen.queryByRole("dialog")).toBeNull(); await screen.findByRole("alert");
  });

  it("does not show an old snapshot after a delayed decode completes for a replaced record", async () => {
    let resolve!: (value: snapshotModule.MainRouteReadingReport) => void;
    const pending = new Promise<snapshotModule.MainRouteReadingReport>(yes => { resolve = yes; });
    vi.spyOn(snapshotModule, "decodeMainRouteReadingReport").mockImplementationOnce(() => pending);
    const view = render(<ReadingSavedRecord record={{ ...record, body: encoded }} defaultOpen />);
    await waitFor(() => expect(snapshotModule.decodeMainRouteReadingReport).toHaveBeenCalled());
    view.rerender(<ReadingSavedRecord record={{ ...record, id: crypto.randomUUID(), tags: [LOCAL_READING_SNAPSHOT_TAG], body: "新的旧式原文", sourceRefs: [] }} defaultOpen />);
    await act(async () => { resolve(report); await pending; });
    expect(screen.getByText("新的旧式原文")).toBeTruthy(); expect(screen.queryByRole("region", { name: "保存时的主走势快照" })).toBeNull();
  });

  it("finds the saved name after rename and opens an older snapshot by its exact report ID", async () => {
    const chart = { id: revision.caseId, alias: "当前改名后的档案", latestRevisionId: revision.id, updatedAt: createdAt };
    vi.spyOn(caseRepository, "listCases").mockResolvedValue([chart as Awaited<ReturnType<typeof caseRepository.listCases>>[number]]);
    const newer = [0, 1, 2].map(value => ({ ...record, id: crypto.randomUUID(), body: `另一份报告 ${value}`, tags: [LOCAL_READING_SNAPSHOT_TAG], sourceRefs: [], createdAt: "2026-11-16T02:00:00.000Z" }));
    const list = vi.spyOn(researchRepository, "listResearchNotesByCase").mockResolvedValue([...newer, record]);
    vi.spyOn(researchRepository, "getResearchNote").mockResolvedValue(record);
    window.history.replaceState({}, "", `/reports?case=${revision.caseId}&report=${record.id}`);
    const single = render(<ReadingReportsPage />);
    const saved = await screen.findByRole("region", { name: "保存时的主走势快照" });
    expect(saved.closest("article.reading-saved-article")?.querySelector("h1")?.textContent).toContain(caseName);
    expect(screen.queryByText("另一份报告 0")).toBeNull();
    expect(list).not.toHaveBeenCalled();
    expect(researchRepository.getResearchNote).toHaveBeenCalledWith(record.id);
    single.unmount();
    window.history.replaceState({}, "", "/reports");
    render(<ReadingReportsPage />);
    await screen.findByRole("link", { name: "当前改名后的档案的个人档案" });
    fireEvent.change(screen.getByPlaceholderText("输入名字或昵称"), { target: { value: caseName } });
    expect(screen.getByRole("link", { name: "当前改名后的档案的个人档案" })).toBeTruthy();
    const older = document.querySelector<HTMLDetailsElement>("details.report-library-older")!;
    expect(older.open).toBe(false);
    await userEvent.click(older.querySelector("summary")!);
    expect(older.textContent).toContain(caseName);
  });
});
