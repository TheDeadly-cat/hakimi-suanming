import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { calculateUnknownHourCandidates } from "@hakimi/bazi-core";
import { candidateSetRecordSchema, type CandidateSetRecord } from "@hakimi/contracts";
import { sha256Hex } from "@hakimi/integrity";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import * as candidateRoutes from "../lib/candidate-main-route";
import { CandidateBirthReading } from "./candidate-birth-reading";
import { createTimeObservation, bindObservationNotes, type ReportedTimeWindow } from "../lib/reported-time-window";
import { CandidateMainRoutePanel } from "./candidate-main-route-panel";

let recordA: CandidateSetRecord, recordB: CandidateSetRecord, actual: candidateRoutes.CandidateMainRoute;
const range = { startYear: 2030, endYear: 2032 };
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(accept => { resolve = accept; }); return { promise, resolve }; }
beforeAll(async () => {
  const candidateSet = await calculateUnknownHourCandidates({ schemaVersion: "1.0.0", calendarType: "gregorian", date: "1995-08-18", time: null,
    timePrecision: "unknown_hour", timeZone: "Asia/Shanghai", sex: "male", lunarLeapMonth: false,
    location: { label: "合成候选界面", latitude: null, longitude: null, precision: "unknown" }, sourceNote: "synthetic UI fixture" }, WORKING_DEFAULT_RULE_PROFILE);
  recordA = candidateSetRecordSchema.parse({ schemaVersion: "1.0.0", recordVersion: 2, recordType: "unknown_hour_candidate_set",
    id: "11111111-1111-4111-8111-111111111111", alias: "合成候选A", tags: [], notes: "synthetic", favorite: false, deletedAt: null,
    createdAt: "2026-11-07T00:00:00.000Z", updatedAt: "2026-11-07T00:00:00.000Z", candidateSet, snapshotDigest: await sha256Hex(candidateSet) });
  recordB = { ...structuredClone(recordA), id: "22222222-2222-4222-8222-222222222222", alias: "合成候选B" };
  actual = await candidateRoutes.prepareCandidateMainRoutes(recordA, range);
}, 60_000);
afterEach(() => vi.restoreAllMocks());
const setYear = () => fireEvent.change(screen.getByLabelText("候选走势起始年"), { target: { value: "2030" } });
const begin = () => fireEvent.click(screen.getByRole("button", { name: "核对全部候选的走势" }));

it("requires explicit all-candidate calculation, runs the real producers, and does not select a hypothesis by default", async () => {
  const original = structuredClone(recordA), prepare = vi.spyOn(candidateRoutes, "prepareCandidateMainRoutes");
  render(<CandidateMainRoutePanel record={recordA} />);
  expect(screen.getByText(/尚未逐候选核对，不能先给共同主线/)).toBeTruthy();
  expect(prepare).not.toHaveBeenCalled();
  setYear(); begin();
  await screen.findByRole("button", { name: "重新核对全部候选" }, { timeout: 30_000 });
  expect(prepare).toHaveBeenCalledTimes(1);
  const result = await prepare.mock.results[0]!.value;
  expect(result.checkedProbeCount).toBe(13);
  expect(result.checkedVariantCount).toBe(13);
  expect(result.checkedRouteCount).toBe(13);
  expect(screen.getByRole("heading", { name: result.headline })).toBeTruthy();
  fireEvent.click(screen.getByText("分别查看假设路线及各自条件"));
  const selector = screen.getByLabelText("选择一条候选假设");
  expect(selector).toHaveProperty("value", "");
  expect(document.querySelector(".candidate-main-route-selected")).toBeNull();
  const selected = result.outcomes.find((outcome: candidateRoutes.CandidateRouteOutcome) => outcome.status === "ready")!;
  fireEvent.change(selector, { target: { value: candidateRoutes.candidateRouteKey(selected.source) } });
  expect(screen.getByRole("heading", { name: /仅按.*探针/ })).toBeTruthy();
  expect(document.querySelector(".candidate-main-route-selected")?.getAttribute("data-candidate-route"))
    .toBe(candidateRoutes.candidateRouteKey(selected.source));
  expect(recordA).toEqual(original);
  expect(recordA.candidateSet.input).toMatchObject({ timePrecision: "unknown_hour", time: null });
});

it("does not publish a completed A calculation after the current record has changed to B", async () => {
  const gate = deferred<candidateRoutes.CandidateMainRoute>();
  const prepare = vi.spyOn(candidateRoutes, "prepareCandidateMainRoutes").mockReturnValueOnce(gate.promise);
  const view = render(<CandidateMainRoutePanel record={recordA} />);
  setYear(); begin();
  expect(screen.getByRole("button", { name: "正在核对全部候选" })).toHaveProperty("disabled", true);
  const options = prepare.mock.calls[0]![1];
  view.rerender(<CandidateMainRoutePanel record={recordB} />);
  expect(options.isCancelled?.()).toBe(true);
  await act(async () => { gate.resolve(actual); await gate.promise; options.onProgress?.({ completedVariants: 13, totalVariants: 13, completedRoutes: 13, totalRoutes: 13 }); });
  expect(screen.getByText("合成候选B · 出生时刻仍未确定")).toBeTruthy();
  expect(screen.getByText(/尚未逐候选核对/)).toBeTruthy();
  expect(screen.queryByRole("heading", { name: actual.headline })).toBeNull();
  expect(screen.queryByRole("list", { name: "全部候选逐区间核对结果" })).toBeNull();
  expect(prepare).toHaveBeenCalledTimes(1);
});

it("cancels without promoting partial progress or a late full result to a common main judgment", async () => {
  const gate = deferred<candidateRoutes.CandidateMainRoute>();
  const prepare = vi.spyOn(candidateRoutes, "prepareCandidateMainRoutes").mockReturnValueOnce(gate.promise);
  render(<CandidateMainRoutePanel record={recordA} />); setYear(); begin();
  const options = prepare.mock.calls[0]![1];
  act(() => options.onProgress?.({ completedVariants: 2, totalVariants: 13, completedRoutes: 2, totalRoutes: 13 }));
  expect(screen.getByRole("status").textContent).toContain("已处理 2/13");
  fireEvent.click(screen.getByRole("button", { name: "取消本轮核对" }));
  expect(options.isCancelled?.()).toBe(true);
  await act(async () => { gate.resolve(actual); await gate.promise; });
  expect(screen.getByText(/已取消本轮核对，未用部分结果/)).toBeTruthy();
  expect(screen.queryByRole("heading", { name: actual.headline })).toBeNull();
  expect(screen.getByRole("button", { name: "核对全部候选的走势" })).toBeTruthy();
});

it("rejects a foreign returned source even when the current pending request still exists", async () => {
  const wrong = structuredClone(actual); wrong.source.recordId = recordB.id;
  vi.spyOn(candidateRoutes, "prepareCandidateMainRoutes").mockResolvedValueOnce(wrong);
  render(<CandidateMainRoutePanel record={recordA} />); setYear(); begin();
  await screen.findByRole("alert");
  expect(screen.queryByRole("heading", { name: actual.headline })).toBeNull();
  expect(screen.getByText(/全部候选尚未核对完成/)).toBeTruthy();
});

it("invalidates an old result when the displayed range changes and retries a failed calculation without editing input", async () => {
  const prepare = vi.spyOn(candidateRoutes, "prepareCandidateMainRoutes").mockRejectedValueOnce(new Error("synthetic calculation failure"))
    .mockResolvedValueOnce(actual);
  render(<CandidateMainRoutePanel record={recordA} />); setYear(); begin();
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "重新核对全部候选" }));
  await screen.findByRole("heading", { name: actual.headline });
  fireEvent.change(screen.getByLabelText("候选走势范围"), { target: { value: "1" } });
  await waitFor(() => expect(screen.queryByRole("heading", { name: actual.headline })).toBeNull());
  expect(screen.getByText(/尚未逐候选核对/)).toBeTruthy();
  expect(prepare).toHaveBeenCalledTimes(2);
  expect(recordA.candidateSet.input.time).toBeNull();
});

async function windowRecord(window: ReportedTimeWindow, date = "1995-08-18", timeZone = "Asia/Shanghai") {
  const observed = await createTimeObservation({ ...recordA.candidateSet.input, date, timeZone }, recordA.alias, window);
  const candidateSet = await calculateUnknownHourCandidates(observed.input, WORKING_DEFAULT_RULE_PROFILE);
  const record = { ...recordA, candidateSet, snapshotDigest: await sha256Hex(candidateSet) };
  return { ...record, notes: bindObservationNotes(record, observed.observation, "") };
}

it("compares actual pillars and links disagreeing judgments to the right examples, stages and conditions", async () => {
  const record = await windowRecord({ startInclusive: "05:00", endExclusive: "09:00" });
  const original = structuredClone(record);
  const prepare = vi.spyOn(candidateRoutes, "prepareCandidateMainRoutes");
  render(<CandidateBirthReading record={record} />);
  expect(screen.getByText(/已排出的 2 张示例盘中/).textContent).toContain("年柱、月柱、日柱相同，时柱不同");
  const table = screen.getByRole("table", { name: "候选时段四柱对照" }) as HTMLTableElement;
  expect(table.rows).toHaveLength(3);
  expect(table.rows[1]?.textContent).toContain("乙亥甲申辛巳辛卯");
  expect(table.rows[2]?.textContent).toContain("乙亥甲申辛巳壬辰");
  expect(prepare).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("候选走势起始年"), { target: { value: "2028" } });
  begin();
  await screen.findByRole("button", { name: "重新核对全部候选" }, { timeout: 30_000 });
  const result: candidateRoutes.CandidateMainRoute = await prepare.mock.results[0]!.value;
  const first = result.intervals.find(interval => interval.status === "divergent")!;
  const professionalTerms = /探针|时间变体|重复墙上时刻|尚未宣布|路线|共同主线|DST|临时身份/;
  expect(document.body.textContent).not.toMatch(professionalTerms);
  fireEvent.click(screen.getAllByText("对照这段的判断和条件")[0]!);
  await screen.findByRole("heading", { name: "卯时 · 例时 05:30" });
  const rows = document.querySelectorAll(".candidate-interval-rows > section");
  expect(rows).toHaveLength(2);
  expect(Array.from(rows, row => row.querySelector("strong")?.textContent)).toEqual(["暂未确定", "较费力"]);
  for (const [i, member] of first.members.entries()) {
    const outcome = result.outcomes.find(item => candidateRoutes.candidateRouteKey(item.source) === member.routeKey);
    if (outcome?.status !== "ready") throw new Error("Missing example");
    const stage = outcome.route.stages.find(item => item.id === member.stageId)!;
    expect(rows[i]?.textContent).toContain(outcome.source.representativeTime);
    expect(rows[i]?.textContent).toContain(stage.topic);
    expect(rows[i]?.querySelector("details")?.textContent).toContain(stage.headline);
    expect(rows[i]?.textContent).toContain(stage.headline);
    expect(rows[i]?.textContent).toContain(stage.summary);
    for (const condition of stage.conditions) expect(rows[i]?.textContent).toContain(condition);
  }
  const conditions = screen.getAllByText("看原判断和适用条件")[1]!;
  fireEvent.click(conditions);
  expect(conditions.closest("details")?.open).toBe(true);
  const examples = screen.getByText("单独查看每种情况的走势和条件");
  const restrictions = screen.getByText("查看判断范围、限制和版本");
  expect(examples.closest("details")?.open).toBe(false);
  fireEvent.click(examples);
  const selector = screen.getByLabelText("选择一条候选假设") as HTMLSelectElement;
  expect(selector.options[2]?.textContent).toBe("例时 07:30");
  fireEvent.change(selector, { target: { value: selector.options[2]!.value } });
  expect(screen.getByRole("heading", { name: "仅按 例时 07:30" })).toBeTruthy();
  fireEvent.click(restrictions);
  expect(restrictions.closest("details")?.open).toBe(true);
  expect(restrictions.closest("details")?.textContent).toContain("未改写原候选组或旧报告");
  expect(document.body.textContent).not.toMatch(professionalTerms);
  fireEvent.click(screen.getAllByText("对照这段的判断和条件")[0]!);
  await waitFor(() => expect(document.querySelector(".candidate-interval-rows")).toBeNull());
  fireEvent.change(screen.getByLabelText("候选走势范围"), { target: { value: "1" } });
  expect(document.querySelector(".candidate-main-route-selected")).toBeNull();
  expect(document.querySelector(".candidate-interval-rows")).toBeNull();
  expect(record).toEqual(original);
}, 40_000);

it("keeps progress and cancellation in plain language for the ordinary reader", async () => {
  const gate = deferred<candidateRoutes.CandidateMainRoute>();
  const prepare = vi.spyOn(candidateRoutes, "prepareCandidateMainRoutes").mockReturnValueOnce(gate.promise);
  render(<CandidateMainRoutePanel record={recordA} reading />);
  setYear(); begin();
  expect(screen.getByRole("status").textContent).toBe("正在核对出生资料。");
  act(() => prepare.mock.calls[0]![1].onProgress?.({ completedVariants: 2, totalVariants: 13, completedRoutes: 2, totalRoutes: 13 }));
  expect(screen.getByRole("status").textContent).toBe("已核对 2/13 张示例盘，全部核对后再显示结果。");
  fireEvent.click(screen.getByRole("button", { name: "取消本轮核对" }));
  await act(async () => { gate.resolve(actual); await gate.promise; });
  expect(screen.getByRole("status").textContent).toBe("已取消核对，出生资料没有改动。");
});

it("does not present a single representative time as agreement across birth times", async () => {
  const record = await windowRecord({ startInclusive: "07:00", endExclusive: "09:00" });
  render(<CandidateBirthReading record={record} />);
  expect(screen.getByText(/只有一张示例盘/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("候选走势起始年"), { target: { value: "2028" } });
  begin();
  await screen.findByRole("heading", { name: "仅按 07:30 这个例时查看走势" }, { timeout: 30_000 });
  expect(screen.queryByText(/全部候选在这段时间的共同判断/)).toBeNull();
  expect(screen.queryByText("对照这段的判断和条件")).toBeNull();
}, 40_000);

it("shows the late Zi day boundary and prevents a reading wholly before the known birth year", () => {
  render(<CandidateBirthReading record={recordA} />);
  expect(screen.getByText("日柱、时柱不同。")).toBeTruthy();
  expect(screen.getByRole("row", { name: /23:30/ }).textContent).toContain("壬午");
  fireEvent.change(screen.getByLabelText("候选走势起始年"), { target: { value: "1990" } });
  expect(screen.getByRole("alert").textContent).toContain("早于出生年份");
  expect(screen.getByRole("button", { name: "核对全部候选的走势" })).toHaveProperty("disabled", true);
  setYear();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("keeps both readings of a repeated clock time even when all four pillars agree", async () => {
  const record = await windowRecord({ startInclusive: "01:00", endExclusive: "03:00" }, "2024-11-03", "America/Vancouver");
  render(<CandidateBirthReading record={record} />);
  fireEvent.click(screen.getByText("查看这个时段的 1 个候选"));
  expect(screen.getByRole("row", { name: /01:30.*较早时刻/ })).toBeTruthy();
  expect(screen.getByRole("row", { name: /01:30.*较晚时刻/ })).toBeTruthy();
  expect(screen.getByText(/年柱、月柱、日柱、时柱相同/)).toBeTruthy();
  expect(screen.queryByText(/只有一张示例盘/)).toBeNull();
});
