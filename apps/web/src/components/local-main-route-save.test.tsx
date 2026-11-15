import "fake-indexeddb/auto";
import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import type { RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { CaseRepository, ResearchDatabase, ResearchRepository, researchRepository } from "@hakimi/storage";
import { LocalReadingContainer } from "./local-reading-container";
import { getResearchJournalMutationSnapshot, resetResearchJournalMutationCoordinatorForTests } from "./research-journal-mutation-coordinator";
import * as preparationModule from "../lib/reading-month-preparation";
import * as reportModule from "../lib/main-route-reading-report";
import { readMainRouteReadingRecord } from "../lib/main-route-reading-record";
import { READING_NAVIGATION_STORAGE_KEY } from "../lib/reading-navigation-context";

// Keep the actual reader, route model, save workflow, compression and repository.
// Only the unrelated full narrative shell is replaced to keep the test focused.
vi.mock("./chart-reading-workbench", () => ({ ChartReadingWorkbench: ({ explanationPanel }: { explanationPanel?: ReactNode }) => <div>{explanationPanel}</div> }));

type Chart = Awaited<ReturnType<typeof calculateChart>>;
let chartA: Chart, chartB: Chart, chartParallel: Chart;
let db: ResearchDatabase, repository: ResearchRepository, revisionA: RevisionRecord, revisionB: RevisionRecord, revisionParallel: RevisionRecord;
const preparations: ReturnType<typeof preparationModule.createReadingMonthPreparation>[] = [];
const pendingMonths = new Set<Promise<unknown>>();
let beforeMonthPublication: ((year: number) => Promise<void>) | null = null;
const propsFor = (revision: RevisionRecord) => ({ revision, caseName: "保存时的合成人物", readOnly: false,
  onEditBirthData: vi.fn(), onOpenDetails: vi.fn(), onOpenTransit: vi.fn(), onOpenRecords: vi.fn() });
const saveAction = () => within(document.querySelector<HTMLElement>(".reading-main-route-save")!);
const main = () => within(document.querySelector<HTMLElement>(".reading-main-route")!);
const button = () => document.querySelector<HTMLButtonElement>(".reading-main-route-save > button")!;
function deferred() { let resolve!: () => void; const promise = new Promise<void>(accept => { resolve = accept; }); return { promise, resolve }; }
async function ready() {
  await waitFor(() => expect(button()?.disabled).toBe(false), { timeout: 30_000 });
  while (pendingMonths.size) await act(async () => { await Promise.allSettled([...pendingMonths]); });
  await waitFor(() => expect(button()?.disabled).toBe(false), { timeout: 30_000 });
}
async function prepare() { await ready(); fireEvent.click(button()); expect(saveAction().getByRole("heading", { name: "确认保存整条主走势" })).toBeTruthy(); }
function confirm() { fireEvent.click(saveAction().getByRole("button", { name: "确认保存这条主走势" })); }
function noAllMonths() { expect(preparations.length).toBeGreaterThan(0); for (const item of preparations) expect(item.all).not.toHaveBeenCalled(); }

beforeAll(async () => {
  const input = { schemaVersion: "1.0.0" as const, calendarType: "gregorian" as const, date: "1995-08-18", time: "08:26",
    timePrecision: "exact_minute" as const, timeZone: "Asia/Shanghai", sex: "male" as const, lunarLeapMonth: false,
    location: { label: "合成主走势保存试验", latitude: null, longitude: null, precision: "unknown" as const }, sourceNote: "synthetic" };
  [chartA, chartB, chartParallel] = await Promise.all([calculateChart(input, WORKING_DEFAULT_RULE_PROFILE),
    calculateChart({ ...input, time: "10:26" }, WORKING_DEFAULT_RULE_PROFILE),
    calculateChart({ ...input, sex: "unspecified" }, WORKING_DEFAULT_RULE_PROFILE)]);
});
beforeEach(async () => {
  resetResearchJournalMutationCoordinatorForTests(); window.sessionStorage.removeItem(READING_NAVIGATION_STORAGE_KEY);
  preparations.length = 0; pendingMonths.clear(); beforeMonthPublication = null;
  const factory = preparationModule.createReadingMonthPreparation;
  vi.spyOn(preparationModule, "createReadingMonthPreparation").mockImplementation((...args) => {
    const original = factory(...args);
    const preparation = { ...original, all: vi.fn(original.all), read: (year: number) => {
      const computed = original.read(year), publication = beforeMonthPublication;
      const pending = publication ? computed.then(async value => { await publication(year); return value; }) : computed;
      pendingMonths.add(pending); void pending.then(() => pendingMonths.delete(pending), () => pendingMonths.delete(pending)); return pending;
    } };
    preparations.push(preparation); return preparation;
  });
  db = new ResearchDatabase(`main-route-save-${crypto.randomUUID()}`, { targetSchema: 13, releaseWritesLocked: false });
  const cases = new CaseRepository(db); repository = new ResearchRepository(db);
  revisionA = (await cases.createCase({ alias: "主走势A", calculated: chartA })).revisions[0]!;
  revisionB = (await cases.createCase({ alias: "主走势B", calculated: chartB })).revisions[0]!;
  revisionParallel = (await cases.createCase({ alias: "主走势平行分支", calculated: chartParallel })).revisions[0]!;
  vi.spyOn(researchRepository, "listResearchNotesByCase").mockImplementation((id, options) => repository.listResearchNotesByCase(id, options));
  vi.spyOn(researchRepository, "createResearchNote").mockImplementation(input => repository.createResearchNote(input));
});
afterEach(async () => { cleanup(); await Promise.allSettled([...pendingMonths]); vi.restoreAllMocks(); resetResearchJournalMutationCoordinatorForTests(); await db?.delete(); });

it.each(["three_years", "ten_years"] as const)("freezes the complete %s shown by the real reader without preparing every month's details", async mode => {
  const build = vi.spyOn(reportModule, "buildMainRouteReadingReport");
  render(<LocalReadingContainer {...propsFor(revisionA)} />); await ready();
  fireEvent.change(main().getByLabelText("查看范围"), { target: { value: mode } });
  const selectedYear = Number((main().getByLabelText("起始年份") as HTMLSelectElement).value);
  await prepare(); confirm(); confirm();
  await waitFor(() => expect(saveAction().queryByRole("link", { name: "打开这份主走势快照" }) || saveAction().queryByRole("alert")).toBeTruthy(), { timeout: 30_000 });
  expect(saveAction().queryByRole("alert")?.textContent ?? "saved").toBe("saved");
  expect(saveAction().getByRole("link", { name: "打开这份主走势快照" })).toBeTruthy();
  expect(researchRepository.createResearchNote).toHaveBeenCalledTimes(1);
  const records = await repository.listResearchNotesByCase(revisionA.caseId); expect(records).toHaveLength(1);
  const report = await readMainRouteReadingRecord(records[0]!); expect(report).not.toBeNull();
  expect(report!.caseName).toBe("保存时的合成人物");
  expect(report!.scope).toMatchObject({ mode, requestedStartYear: selectedYear, requestedEndYear: selectedYear + (mode === "ten_years" ? 9 : 2) });
  expect(report!.model).toEqual(build.mock.calls[0]![0].model);
  const coveredYears = new Set(report!.model.stages.flatMap(stage => stage.yearLinks.map(link => link.year)));
  expect(coveredYears.size).toBe(mode === "ten_years" ? 10 : 3);
  if (mode === "ten_years") expect(report!.model.stages.length).toBeGreaterThan(3);
  expect(report!.index.conclusions.every(item => item.scope.level === "year")).toBe(true);
  expect(saveAction().getByRole("link", { name: "打开这份主走势快照" }).getAttribute("href"))
    .toBe(`/reports?case=${revisionA.caseId}&report=${records[0]!.id}`);
  noAllMonths();
}, 60_000);

it("requires an explicit parallel branch and invalidates a prepared range confirmation", async () => {
  render(<LocalReadingContainer {...propsFor(revisionParallel)} />);
  await waitFor(() => expect(screen.getByRole("button", { name: "若按逆行" })).toBeTruthy(), { timeout: 30_000 });
  expect(button().disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "若按逆行" })); await prepare();
  fireEvent.change(main().getByLabelText("查看范围"), { target: { value: "ten_years" } });
  expect(saveAction().getByRole<HTMLButtonElement>("button", { name: "确认保存这条主走势" }).disabled).toBe(true);
  expect(saveAction().getByRole("alert").textContent).toContain("这次确认已失效");
  expect(researchRepository.createResearchNote).not.toHaveBeenCalled();
}, 60_000);

it.each(["range", "year", "branch", "topic", "person", "cancel"] as const)("does not write a stale snapshot when %s changes during encoding", async change => {
  const entered = deferred(), gate = deferred(), encode = reportModule.encodeMainRouteReadingReport;
  vi.spyOn(reportModule, "encodeMainRouteReadingReport").mockImplementation(async (...args) => { entered.resolve(); await gate.promise; return encode(...args); });
  const view = render(<LocalReadingContainer {...propsFor(revisionParallel)} />);
  await screen.findByRole("button", { name: "若按逆行" }, { timeout: 30_000 });
  fireEvent.click(screen.getByRole("button", { name: "若按逆行" })); await prepare(); confirm();
  try {
    await act(async () => { await entered.promise; });
    if (change === "range") fireEvent.change(main().getByLabelText("查看范围"), { target: { value: "ten_years" } });
    if (change === "year") fireEvent.change(main().getByLabelText("起始年份"), { target: { value: "2030" } });
    if (change === "branch") fireEvent.change(main().getByLabelText("查看路径"), { target: { value: "forward" } });
    if (change === "topic") fireEvent.click(screen.getByRole("button", { name: "收入与开支" }));
    if (change === "person") view.rerender(<LocalReadingContainer {...propsFor(revisionB)} />);
    if (change === "cancel") fireEvent.click(saveAction().getByRole("button", { name: "取消尚未写入的保存" }));
  } finally { await act(async () => { gate.resolve(); }); }
  await waitFor(() => expect(getResearchJournalMutationSnapshot().status).toBe("idle"), { timeout: 30_000 });
  expect(researchRepository.createResearchNote).not.toHaveBeenCalled();
  expect(await repository.listResearchNotesByCase(revisionParallel.caseId)).toHaveLength(0);
  expect(await repository.listResearchNotesByCase(revisionB.caseId)).toHaveLength(0);
  noAllMonths();
}, 60_000);

it("offers the verified snapshot immediately while derived page refresh is pending", async () => {
  const gate = deferred(); render(<LocalReadingContainer {...propsFor(revisionA)} />); await prepare();
  beforeMonthPublication = () => gate.promise;
  try {
    confirm();
    await waitFor(() => expect(saveAction().getByRole("link", { name: "打开这份主走势快照" })).toBeTruthy(), { timeout: 30_000 });
    await waitFor(() => expect(pendingMonths.size).toBeGreaterThan(0), { timeout: 30_000 });
    expect(document.querySelector(".reading-main-route-save")?.textContent).toContain("正在更新本页，快照现在就能打开");
    expect(getResearchJournalMutationSnapshot().status).toBe("idle");
    expect(researchRepository.createResearchNote).toHaveBeenCalledTimes(1);
  } finally { await act(async () => { gate.resolve(); await Promise.allSettled([...pendingMonths]); }); }
  noAllMonths();
}, 60_000);

it.each(["lost-write-reply", "mismatched-metadata"] as const)("locks %s instead of announcing success or allowing a duplicate", async scenario => {
  let wrote = false;
  vi.mocked(researchRepository.createResearchNote).mockImplementation(async input => {
    const record = await repository.createResearchNote(input); wrote = true;
    if (scenario === "lost-write-reply") throw new Error("synthetic lost response");
    return record;
  });
  if (scenario === "mismatched-metadata") vi.mocked(researchRepository.listResearchNotesByCase).mockImplementation(async (id, options) => {
    const notes = await repository.listResearchNotesByCase(id, options); return wrote ? notes.map(note => ({ ...note, sourceRefs: [] })) : notes;
  });
  render(<LocalReadingContainer {...propsFor(revisionA)} />); await prepare(); confirm();
  await waitFor(() => expect(getResearchJournalMutationSnapshot().status).toBe("call_unknown"), { timeout: 30_000 });
  expect(screen.queryByRole("link", { name: "打开这份主走势快照" })).toBeNull();
  // Readback can replace the evidence index while the unknown-write lock stays
  // active. Wait for the live action to reappear, then verify it remains locked.
  await waitFor(() => expect(button()?.disabled).toBe(true), { timeout: 30_000 });
  fireEvent.click(button());
  expect(researchRepository.createResearchNote).toHaveBeenCalledTimes(1);
  expect(await repository.listResearchNotesByCase(revisionA.caseId)).toHaveLength(1);
}, 60_000);

it("retries only page refresh after a verified main-route save", async () => {
  render(<LocalReadingContainer {...propsFor(revisionA)} />); await prepare();
  let fail = true; beforeMonthPublication = async () => { if (fail) throw new Error("synthetic derived refresh failure"); };
  confirm();
  await waitFor(() => expect(saveAction().getByRole("button", { name: "只重试本页更新" })).toBeTruthy(), { timeout: 30_000 });
  const notes = await repository.listResearchNotesByCase(revisionA.caseId); expect(notes).toHaveLength(1);
  expect(saveAction().getByRole("link", { name: "打开这份主走势快照" })).toBeTruthy();
  fail = false; fireEvent.click(saveAction().getByRole("button", { name: "只重试本页更新" }));
  await waitFor(() => expect(saveAction().queryByRole("button", { name: "只重试本页更新" })).toBeNull(), { timeout: 30_000 });
  expect(researchRepository.createResearchNote).toHaveBeenCalledTimes(1);
  expect(await repository.listResearchNotesByCase(revisionA.caseId)).toEqual(notes); noAllMonths();
}, 60_000);
