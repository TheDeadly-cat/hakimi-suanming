import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calculateChart, calculateUnknownHourCandidates } from "@hakimi/bazi-core";
import { withTimeRules, WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { caseRepository, researchRepository } from "@hakimi/storage";
import { LOCAL_READING_FEEDBACK_TAG, LOCAL_READING_SNAPSHOT_TAG } from "../lib/local-reading-record";
import { createTimeObservation } from "../lib/reported-time-window";
import { saveObservedTimeRange } from "../lib/save-observed-time-range";
import { ReadingReportsPage } from "./reading-reports-page";

async function chart(alias: string) {
  const calculated = await calculateChart({ schemaVersion: "1.0.0", calendarType: "gregorian", date: "1995-08-18", time: "08:26", timePrecision: "exact_minute",
    timeZone: "Asia/Shanghai", sex: "male", lunarLeapMonth: false, location: { label: "", latitude: null, longitude: null, precision: "unknown" }, sourceNote: "" },
  withTimeRules({ dayBoundary: "zi_start_23", dstAmbiguity: "require_user" }));
  return caseRepository.createCase({ alias, tags: [], calculated });
}
beforeEach(async () => { await caseRepository.clearAll(); window.history.replaceState({}, "", "/reports"); });
afterEach(async () => { cleanup(); vi.restoreAllMocks(); await caseRepository.clearAll(); });

describe("我的报告", () => {
  it("同名同日的准确钟点、辰时和时辰不详，在搜索和重开后都能区分", async () => {
    const alias = "小林", exact = await chart(alias), first = exact.revisions[0]!;
    const note = await researchRepository.createResearchNote({ caseId: first.caseId, anchor: { kind: "revision", revisionId: first.id },
      body: "准确钟点保存的原文", tags: [LOCAL_READING_SNAPSHOT_TAG], sourceRefs: ["hakimi.complete-reading-years/v1:2028-2028"], lifecycle: "active" });
    const input = { ...first.input, time: null, timePrecision: "unknown_hour" as const };
    const observation = await createTimeObservation(input, alias, { startInclusive: "07:00", endExclusive: "09:00" });
    const range = await saveObservedTimeRange(caseRepository, { alias,
      candidateSet: await calculateUnknownHourCandidates(observation.input, WORKING_DEFAULT_RULE_PROFILE) }, observation.observation);
    const unknown = await caseRepository.createCandidateSet({ alias, candidateSet: await calculateUnknownHourCandidates(input, WORKING_DEFAULT_RULE_PROFILE) });
    const savedUrl = `/reports?case=${first.caseId}&report=${note.id}`;
    const initial = render(<ReadingReportsPage />);
    expect((await screen.findByRole("link", { name: "打开这份原文", description: /小林.*2028年完整报告.*08:26/ })).getAttribute("href")).toBe(savedUrl);
    initial.unmount();
    render(<ReadingReportsPage />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: alias } });
    const saved = await screen.findByRole("link", { name: /小林.*2028年完整报告.*1995-08-18.*08:26/ });
    expect(saved.getAttribute("href")).toBe(savedUrl);
    const approximate = await screen.findByRole("link", { name: /小林.*1995-08-18.*07:00—09:00.*辰时/ }, { timeout: 10_000 });
    expect(approximate.getAttribute("href")).toBe(`/candidate-sets/${range.id}?view=reading`);
    const unconfirmed = screen.getByRole("link", { name: /小林.*1995-08-18.*出生时间待确认/ });
    expect(unconfirmed.getAttribute("href")).toBe(`/candidate-sets/${unknown.id}?view=reading`);
    expect(approximate.textContent + unconfirmed.textContent).not.toContain("08:26");
    fireEvent.click(saved);
    expect(await screen.findByText(note.body)).toBeTruthy();
    expect(screen.getByText("出生资料 · 公历 1995-08-18 · 08:26")).toBeTruthy();
  }, 20_000);
  it("两份同名正式档案和更正前的多份报告分别指向原来的钟点，筛选不重复读取", async () => {
    const person = await chart("小林"), old = person.revisions[0]!;
    const other = await caseRepository.createCase({ alias: "小林", calculated: await calculateChart({ ...old.input, time: "08:26:15", timePrecision: "exact_second" }, WORKING_DEFAULT_RULE_PROFILE) });
    const amended = await caseRepository.addRevision(old.caseId, await calculateChart({ ...old.input, time: "07:26" }, WORKING_DEFAULT_RULE_PROFILE));
    for (let i = 0; i < 4; i++) await researchRepository.createResearchNote({ caseId: old.caseId, anchor: { kind: "revision", revisionId: old.id },
      body: `改时间以前的第${i}份`, tags: [LOCAL_READING_SNAPSHOT_TAG], sourceRefs: [], lifecycle: "active" });
    const read = vi.spyOn(caseRepository, "getRevision");
    render(<ReadingReportsPage />);
    expect(await screen.findByRole("link", { name: "打开这份原文", description: /更改前的出生资料.*08:26/ })).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "小林" } });
    const exact = (time: RegExp) => screen.getByRole("link", { name: "查看当前解读", description: time }).getAttribute("href");
    expect(exact(/07:26$/)).toBe(`/cases/${old.caseId}/revisions/${amended.caseRecord.latestRevisionId}`);
    expect(exact(/08:26:15$/)).toBe(`/cases/${other.caseRecord.id}/revisions/${other.caseRecord.latestRevisionId}`);
    fireEvent.click(screen.getByText("查看更早的 1 份报告"));
    expect(screen.getAllByRole("link", { name: /小林.*更改前的出生资料.*08:26/ })).toHaveLength(4);
    expect(read.mock.calls.filter(([id]) => id === old.id)).toHaveLength(1);
  });
  it("无法核对的旧修订不显示当前生日或其他人的时间", async () => {
    const person = await chart("小林"), previous = person.revisions[0]!;
    const other = await caseRepository.createCase({ alias: "另一人", calculated: await calculateChart({ ...previous.input, time: "12:34" }, WORKING_DEFAULT_RULE_PROFILE) });
    await caseRepository.addRevision(previous.caseId, await calculateChart({ ...previous.input, time: "07:26" }, WORKING_DEFAULT_RULE_PROFILE));
    await researchRepository.createResearchNote({ caseId: previous.caseId, anchor: { kind: "revision", revisionId: previous.id },
      body: "旧报告原文", tags: [LOCAL_READING_SNAPSHOT_TAG], sourceRefs: [], lifecycle: "active" });
    const getRevision = caseRepository.getRevision.bind(caseRepository);
    vi.spyOn(caseRepository, "getRevision").mockImplementation(id => id === previous.id ? Promise.resolve(other.revisions[0]!) : getRevision(id));
    window.history.replaceState({}, "", `/reports?case=${previous.caseId}`);
    render(<ReadingReportsPage />);
    const link = await screen.findByRole("link", { name: "打开这份原文", description: /更改前的出生资料 · 待核对/ });
    expect(link.textContent).not.toMatch(/07:26|12:34/);
    fireEvent.click(link);
    expect((await screen.findByRole("alert")).textContent).toContain("和出生记录对不上");
    expect(screen.queryByText("旧报告原文")).toBeNull();
  });
  it.each([false, true])("出生时间不详的资料可按名直接找回，含正式命盘=%s", async (withChart) => {
    if (withChart) await chart("小林");
    const candidateSet = await calculateUnknownHourCandidates({ schemaVersion: "1.0.0", calendarType: "gregorian",
      date: "1995-08-18", time: null, timePrecision: "unknown_hour", timeZone: "Asia/Shanghai", sex: "male",
      lunarLeapMonth: false, location: { label: "北京", latitude: null, longitude: null, precision: "city" }, sourceNote: "" }, WORKING_DEFAULT_RULE_PROFILE);
    const person = await caseRepository.createCandidateSet({ alias: "小程", candidateSet });
    const trashed = await caseRepository.createCandidateSet({ alias: "小程旧资料", candidateSet });
    await caseRepository.trashCandidateSet(trashed.id);
    render(<ReadingReportsPage />);
    const destination = `/candidate-sets/${person.id}?view=reading`;
    expect((await screen.findByRole("link", { name: /小程.*出生时间待确认/ }, { timeout: 10_000 })).getAttribute("href")).toBe(destination);
    expect(screen.queryByText("还没有保存的报告")).toBeNull();
    const search = screen.getByRole("searchbox", { name: "按名字找报告" });
    fireEvent.change(search, { target: { value: "小程" } });
    expect((await screen.findByRole("link", { name: /小程.*1995-08-18/ })).getAttribute("href")).toBe(destination);
    expect(screen.queryByText(/没有找到这个名字|小程旧资料|小林/)).toBeNull();
    fireEvent.change(search, { target: { value: "没有这个人" } });
    expect(await screen.findByText(/没有找到这个名字/)).toBeTruthy();
    expect(screen.queryByText("小程")).toBeNull();
    fireEvent.change(search, { target: { value: "" } });
    expect(await screen.findByText("小程")).toBeTruthy();
    expect(screen.getByRole("searchbox")).toBe(search);
  });
  it("完整报告显示保存年份，生日更正后能确认旧报告采用的日期", async () => {
    const person = await chart("小林");
    const note = await researchRepository.createResearchNote({ caseId: person.caseRecord.id, anchor: { kind: "revision", revisionId: person.revisions[0]!.id },
      body: "原始内容", tags: [LOCAL_READING_SNAPSHOT_TAG], sourceRefs: ["hakimi.complete-reading-years/v1:2028-2037"], lifecycle: "active" });
    await caseRepository.addRevision(person.caseRecord.id, await calculateChart({ ...person.revisions[0]!.input, date: "1995-08-19" }, WORKING_DEFAULT_RULE_PROFILE));
    render(<ReadingReportsPage />);
    expect(await screen.findByRole("heading", { name: "小林 · 2028—2037年完整报告" })).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "打开这份原文" }));
    expect((await screen.findByText(/这份报告使用以前填写/)).textContent).toContain("公历 1995-08-18 · 08:26");
    expect(await screen.findByText(note.body)).toBeTruthy();
  });
  it("默认姓名里的新生日不会被写到旧报告标题上", async () => {
    const person = await chart("我的命盘 · 1995-08-19");
    await researchRepository.createResearchNote({ caseId: person.caseRecord.id, anchor: { kind: "revision", revisionId: person.revisions[0]!.id },
      body: "更改生日以前保存的原文", tags: [LOCAL_READING_SNAPSHOT_TAG], sourceRefs: [], lifecycle: "active" });
    await caseRepository.addRevision(person.caseRecord.id, await calculateChart({ ...person.revisions[0]!.input, date: "1995-08-19" }, WORKING_DEFAULT_RULE_PROFILE));
    render(<ReadingReportsPage />);
    expect(await screen.findByRole("heading", { name: "更改出生资料前的命盘 · 阅读报告" })).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "打开这份原文" }));
    expect(await screen.findByRole("heading", { name: "公历 1995-08-18 · 08:26" })).toBeTruthy();
  });
  it("从指定命盘直接打开保存原文，并排除反馈和其他命盘", async () => {
    const first = await chart("自己的命盘"), other = await chart("其他命盘");
    const record = await researchRepository.createResearchNote({ caseId: first.caseRecord.id,
      anchor: { kind: "revision", revisionId: first.revisions[0]!.id }, body: "旧版本保存的原文，保持这一句话。", tags: [LOCAL_READING_SNAPSHOT_TAG], sourceRefs: [], lifecycle: "active" });
    await researchRepository.createResearchNote({ caseId: first.caseRecord.id, anchor: { kind: "revision", revisionId: first.revisions[0]!.id }, body: "这条只是反馈", tags: [LOCAL_READING_FEEDBACK_TAG], sourceRefs: [], lifecycle: "active" });
    await researchRepository.createResearchNote({ caseId: other.caseRecord.id, anchor: { kind: "revision", revisionId: other.revisions[0]!.id }, body: "其他人的报告", tags: [LOCAL_READING_SNAPSHOT_TAG], sourceRefs: [], lifecycle: "active" });
    window.history.replaceState({}, "", `/reports?case=${first.caseRecord.id}&report=${record.id}`);
    render(<ReadingReportsPage />);
    expect(await screen.findByText("旧版本保存的原文，保持这一句话。")).toBeTruthy();
    expect(screen.queryByText("这条只是反馈")).toBeNull();
    expect(screen.queryByText("其他人的报告")).toBeNull();
    expect(screen.getByRole("link", { name: /查看当前解读/ }).getAttribute("href")).toContain(first.revisions[0]!.id);
  });
  it("读取失败显示错误而不是无报告，并可重试", async () => {
    await chart("报告读取核对");
    const read = vi.spyOn(researchRepository, "listResearchNotesByCase").mockRejectedValueOnce(new Error("本机读取暂时失败"));
    render(<ReadingReportsPage />);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "本机读取暂时失败");
    expect(screen.queryByText(/这张命盘还没有保存报告/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "重新读取" }));
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/这张命盘还没有保存报告/)).toBeTruthy();
  });
  it("暂无正式命盘时仍提供时辰待考和回收站的管理入口", async () => {
    render(<ReadingReportsPage />);
    expect(await screen.findByRole("heading", { name: "还没有保存的报告" })).toBeTruthy();
    fireEvent.click(screen.getByText("更多", { exact: true }));
    expect(screen.getByRole("link", { name: "全部资料管理" }).getAttribute("href")).toBe("/cases");
    expect(screen.getByRole("link", { name: "查看时辰待考与回收站" }).getAttribute("href")).toBe("/cases");
    expect(screen.getByRole("link", { name: "排我的命盘" }).getAttribute("href")).toBe("/new");
    expect(screen.queryByText("专业研究检索")).toBeNull();
  });
  it("未保存报告的正式命盘仍列出可点击人名和当前解读", async () => {
    const empty = await chart("尚无报告的人"), saved = await chart("已有报告的人");
    const latest = await researchRepository.createResearchNote({ caseId: saved.caseRecord.id, anchor: { kind: "revision", revisionId: saved.revisions[0]!.id },
      body: "已保存原文继续保留。", tags: [LOCAL_READING_SNAPSHOT_TAG], sourceRefs: [], lifecycle: "active" });
    render(<ReadingReportsPage />);
    const link = await screen.findByRole("link", { name: "尚无报告的人的个人档案" });
    expect(screen.getByRole("link", { name: "打开这份原文" }).getAttribute("href")).toBe(`/reports?case=${saved.caseRecord.id}&report=${latest.id}`);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "尚无报告的人" } });
    expect(screen.queryByRole("link", { name: "打开这份原文" })).toBeNull();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    expect(link.getAttribute("href")).toBe(`/cases/${empty.caseRecord.id}`);
    expect(link.classList.contains("report-profile-link")).toBe(true);
    expect(screen.getByRole("link", { name: "已有报告的人的个人档案" }).getAttribute("href")).toBe(`/cases/${saved.caseRecord.id}`);
    expect(screen.getByText("这张命盘还没有保存报告。")).toBeTruthy();
    expect(screen.getByText(/共 1 份报告/)).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "查看当前解读" }).some(item => item.getAttribute("href")?.includes(empty.revisions[0]!.id))).toBe(true);
  });
  it("更早报告的query深链仍打开精确原文并保留分页入口", async () => {
    const person = await chart("历史报告人");
    const records = [];
    for (let index = 0; index < 5; index += 1) records.push(await researchRepository.createResearchNote({ caseId: person.caseRecord.id,
      anchor: { kind: "revision", revisionId: person.revisions[0]!.id }, body: `历史保存原文 ${index}`, tags: [LOCAL_READING_SNAPSHOT_TAG], sourceRefs: [], lifecycle: "active" }));
    const ordered = [...records].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
    const old = ordered[4]!;
    window.history.replaceState({}, "", `/reports?case=${person.caseRecord.id}&report=${old.id}`);
    render(<ReadingReportsPage />);
    const body = await screen.findByText(old.body);
    expect(body.closest("article.reading-saved-article")?.querySelector("h1")?.textContent).toContain("历史报告人");
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(document.querySelectorAll("article[data-report-id]")).toHaveLength(1);
    fireEvent.click(screen.getByRole("link", { name: "返回这个人的报告" }));
    expect(await screen.findByText("查看更早的 2 份报告")).toBeTruthy();
    const older = screen.getByText("查看更早的 2 份报告");
    fireEvent.click(older);
    const original = document.querySelector<HTMLAnchorElement>(`a[href$="report=${old.id}"]`)!;
    expect(original.textContent).toContain("历史报告人");
    fireEvent.click(original);
    expect(await screen.findByText(old.body)).toBeTruthy();
    expect((await researchRepository.getResearchNote(old.id))?.body).toBe(old.body);
  });
  it("用另一个人的地址打开报告时不展示正文", async () => {
    const owner = await chart("报告主人"), other = await chart("其他人");
    const note = await researchRepository.createResearchNote({ caseId: owner.caseRecord.id, anchor: { kind: "revision", revisionId: owner.revisions[0]!.id },
      body: "这句只在本人的报告中显示。", tags: [LOCAL_READING_SNAPSHOT_TAG], sourceRefs: [], lifecycle: "active" });
    window.history.replaceState({}, "", `/reports?case=${other.caseRecord.id}&report=${note.id}`);
    render(<ReadingReportsPage />);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "找不到这份已保存的报告，请回到「我的报告」查找。");
    expect(screen.queryByText(note.body)).toBeNull();
  });
  it("回收站中的指定命盘保留明确管理入口而不显示为空报告", async () => {
    const person = await chart("回收站核对人");
    await caseRepository.trashCase(person.caseRecord.id);
    window.history.replaceState({}, "", `/reports?case=${person.caseRecord.id}`);
    render(<ReadingReportsPage />);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "这张正式命盘暂未找到或已移入回收站，请到全部资料管理核对。");
    expect(screen.getByRole("link", { name: "全部资料管理" }).getAttribute("href")).toBe("/cases");
    expect(screen.queryByText(/这张命盘还没有保存报告/)).toBeNull();
  });
});
