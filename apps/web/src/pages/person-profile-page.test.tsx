import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BirthInput, CaseBundle, ResearchNoteRecord } from "@hakimi/contracts";
import { calculateChart } from "@hakimi/bazi-core";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { caseRepository, researchRepository } from "@hakimi/storage";
import { LOCAL_READING_FEEDBACK_TAG, LOCAL_READING_SNAPSHOT_TAG } from "../lib/local-reading-record";
import { buildReadingCaseReviewEntry, emptyReadingCaseReviewDraft, loadReadingCaseReviewTargets, readReadingCaseReviewThread } from "../lib/reading-case-review";
import { syntheticIndexedReport, syntheticReviewIndex, syntheticReviewNote } from "../test/reading-case-review-fixture";
import { formatDateTime } from "../lib/format";
import { PersonProfilePage } from "./person-profile-page";

const input: BirthInput = { schemaVersion: "1.0.0", calendarType: "gregorian", date: "1995-08-18", time: "08:26", timePrecision: "exact_minute",
  timeZone: "Asia/Shanghai", sex: "male", lunarLeapMonth: false, location: { label: "北京", latitude: null, longitude: null, precision: "unknown" }, sourceNote: "合成档案" };
async function createPerson(alias: string) {
  return caseRepository.createCase({ alias, tags: ["合成资料"], calculated: await calculateChart(input, WORKING_DEFAULT_RULE_PROFILE), duplicateGuard: "allow" });
}
async function saveText(bundle: CaseBundle, text: string, extraTags: string[] = []) {
  return researchRepository.createResearchNote({ caseId: bundle.caseRecord.id, anchor: { kind: "revision", revisionId: bundle.caseRecord.latestRevisionId },
    body: text, tags: [LOCAL_READING_SNAPSHOT_TAG, ...extraTags], sourceRefs: [], lifecycle: "active" });
}
beforeEach(async () => { await caseRepository.clearAll(); });
afterEach(async () => { cleanup(); vi.restoreAllMocks(); await caseRepository.clearAll(); });

describe("个人档案", () => {
  it("先按解读年份和专题筛全部后记，再分页，跨年流月与发生、记录日期分开", async () => {
    const person = await createPerson("小林"), revision = person.revisions[0]!;
    const index = syntheticReviewIndex({ caseId: revision.caseId, revisionId: revision.id, chartResultHash: revision.manifest.resultHash });
    const month = structuredClone(index.conclusions[1]!);
    month.stableId = revision.id + "/month/2028/relationship";
    month.label = "小寒月 · 感情";
    month.scope = { ...month.scope, level: "month", year: 2028, startInstant: "2029-01-05T03:00:00Z", endExclusiveInstant: "2029-02-03T18:00:00Z" };
    index.conclusions.push(month);
    const report = await syntheticIndexedReport(index);
    const targets = await loadReadingCaseReviewTargets(report);
    const entries: ResearchNoteRecord[] = [];
    const append = async (position: number, description: string, occurredAt: string) => {
      const target = targets[position]!;
      const body = await buildReadingCaseReviewEntry(target, await readReadingCaseReviewThread(target, entries), {
        ...emptyReadingCaseReviewDraft(), fact: { description, occurredAt }
      }, entries);
      const note = syntheticReviewNote(body, { caseId: revision.caseId, anchor: report.anchor });
      entries.push(note);
      return note;
    };
    const first = await append(2, "第一次见面。", "2029-01-06");
    const next = await append(2, "又约了周末见面。", "2029 年 1 月中旬");
    await append(1, "另一个解读年份。", "2028-01-02");
    await append(0, "工作记录。", "");
    const newer = Array.from({ length: 21 }, (_, i) => syntheticReviewNote("普通笔记 " + i, {
      caseId: revision.caseId, anchor: report.anchor, tags: [], createdAt: "2030-01-02T02:00:00.000Z", updatedAt: "2030-01-02T02:00:00.000Z"
    }));
    const read = vi.spyOn(researchRepository, "listResearchNotesByCase").mockResolvedValue([report, ...entries, ...newer]);
    render(<PersonProfilePage caseId={revision.caseId} />);
    fireEvent.click(await screen.findByText("查看 25 条反馈和笔记"));
    const only = await screen.findByRole("checkbox", { name: "只看后记" });
    const year = screen.getByRole("combobox", { name: "解读年份" });
    const topic = screen.getByRole("combobox", { name: "解读专题" });
    expect(screen.queryByText("第一次见面。")).toBeNull();
    expect(screen.getAllByText("个人笔记")).toHaveLength(20);
    expect(screen.queryByRole("option", { name: /2029年|2030年|2026年/ })).toBeNull();
    fireEvent.click(only);
    expect(screen.getByText("找到 4 条后记。")).toBeTruthy();
    expect(screen.getByText("工作记录。")).toBeTruthy();
    expect(screen.getByText("发生日期 未填写")).toBeTruthy();
    expect(screen.queryByText("个人笔记")).toBeNull();
    fireEvent.change(topic, { target: { value: "relationship" } });
    expect(screen.getByText("找到 3 条后记。")).toBeTruthy();
    expect(screen.queryByText("工作记录。")).toBeNull();
    fireEvent.change(year, { target: { value: "2028" } });
    expect(screen.getByText("找到 2 条后记。")).toBeTruthy();
    expect(screen.queryByText("另一个解读年份。")).toBeNull();
    expect(screen.queryByText("查看更多个人记录")).toBeNull();
    expect(screen.getByText("发生日期 2029-01-06")).toBeTruthy();
    expect(screen.getByText("发生日期 2029 年 1 月中旬")).toBeTruthy();
    expect(screen.getAllByText("记录于 " + formatDateTime(first.createdAt))).toHaveLength(2);
    const summary = screen.getByText("又约了周末见面。").closest(".person-note")!.querySelector("summary")!;
    expect(summary.textContent).toContain("2028年 · 小寒月 · 感情");
    fireEvent.click(summary);
    const link = await screen.findByRole("link", { name: "回到这条后记的原句" });
    expect(link.getAttribute("href")).toBe(`/reports?case=${revision.caseId}&report=${report.id}&review=${next.id}`);
    fireEvent.change(topic, { target: { value: "career" } });
    expect(screen.getByText(/没有符合条件的后记/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "清除筛选" }));
    expect(only).toHaveProperty("checked", false);
    expect(year).toHaveProperty("value", "");
    expect(topic).toHaveProperty("value", "");
    fireEvent.click(screen.getByRole("button", { name: "查看更多个人记录" }));
    expect(screen.getAllByText("个人笔记")).toHaveLength(21);
    fireEvent.change(year, { target: { value: "2027" } });
    expect(only).toHaveProperty("checked", true);
    expect(screen.getByText("找到 2 条后记。")).toBeTruthy();
    fireEvent.click(only);
    expect(screen.getAllByText("个人笔记")).toHaveLength(20);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("旧复盘可无发生日期，评价和更正分别可查，错绑、普通和未知格式的记录只在全部中保留", async () => {
    const person = await createPerson("旧资料"), revision = person.revisions[0]!;
    const index = syntheticReviewIndex({ caseId: revision.caseId, revisionId: revision.id, chartResultHash: revision.manifest.resultHash });
    const item = index.conclusions[0]!;
    item.scope = { level: "natal", year: null, branchId: null, startInstant: null, endExclusiveInstant: null };
    item.label = "出生盘里的工作";
    item.stableId = revision.id + "/natal:career";
    const report = await syntheticIndexedReport(index);
    const target = (await loadReadingCaseReviewTargets(report))[0]!;
    const note = (body: string) => syntheticReviewNote(body, { caseId: revision.caseId, anchor: report.anchor });
    const first = note(await buildReadingCaseReviewEntry(target, await readReadingCaseReviewThread(target, []), {
      ...emptyReadingCaseReviewDraft(), evaluation: { category: "not_yet_due", notes: "" }
    }, []));
    const chain = await readReadingCaseReviewThread(target, [first]);
    const correction = note(await buildReadingCaseReviewEntry(target, chain, {
      ...emptyReadingCaseReviewDraft(), correctionOf: chain.latest!.ref, correctionReason: "把日期记错了。"
    }, [first]));
    const invalid = note("<!-- hakimi.reading-case-review/999\n{}\n-->\n\n旧格式内容");
    const mismatch = { ...note(first.body), anchor: { kind: "case" as const } };
    vi.spyOn(researchRepository, "listResearchNotesByCase").mockResolvedValue([report, first, correction, invalid, mismatch, note("从前的复盘文字。")]);
    render(<PersonProfilePage caseId={revision.caseId} />);
    fireEvent.click(await screen.findByText("查看 5 条反馈和笔记"));
    const year = await screen.findByRole("combobox", { name: "解读年份" });
    fireEvent.change(year, { target: { value: "本命" } });
    expect(screen.getByText("找到 2 条后记。")).toBeTruthy();
    expect(screen.getByText("尚未到验证时间")).toBeTruthy();
    expect(screen.getByText("更正 · 把日期记错了。")).toBeTruthy();
    expect(screen.queryByText("具体结论复盘")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "清除筛选" }));
    const older = screen.getAllByText("具体结论复盘");
    expect(older).toHaveLength(3);
    for (const label of older) fireEvent.click(label);
    expect(await screen.findByText("从前的复盘文字。")).toBeTruthy();
    expect(screen.getByText(/旧格式内容/)).toBeTruthy();
    expect(screen.getByText(/关联需要核对/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "回到这条后记的原句" })).toBeNull();
  });

  it("按本人资料关联修订、最新及历史报告，分别打开当前阅读和保存原文", async () => {
    const first = await createPerson("合成人甲");
    const old = await saveText(first, "第一版保存的原文与条件。");
    const updated = await caseRepository.addRevision(first.caseRecord.id, await calculateChart({ ...input, time: "09:20" }, WORKING_DEFAULT_RULE_PROFILE));
    const latest = await saveText(updated, "第二版保存的原文与条件。");
    const other = await createPerson("合成人乙");
    await saveText(other, "其他人的报告不得出现。");
    await researchRepository.createResearchNote({ caseId: first.caseRecord.id, anchor: { kind: "revision", revisionId: updated.caseRecord.latestRevisionId },
      body: "这只是反馈", tags: [LOCAL_READING_FEEDBACK_TAG], sourceRefs: [], lifecycle: "active" });
    render(<PersonProfilePage caseId={first.caseRecord.id} />);
    expect(await screen.findByRole("heading", { name: "合成人甲的档案" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "返回档案列表" }).getAttribute("href")).toBe("/reports");
    expect(screen.getByRole("link", { name: "全部资料管理" }).getAttribute("href")).toBe("/cases");
    expect(screen.getByRole("link", { name: "继续当前阅读" }).getAttribute("href")).toBe(`/cases/${first.caseRecord.id}/revisions/${updated.caseRecord.latestRevisionId}`);
    expect(screen.getByRole("link", { name: "修改出生资料" }).getAttribute("href")).toBe(`/cases/${first.caseRecord.id}/revisions/${updated.caseRecord.latestRevisionId}/revise`);
    expect(screen.getByText("精确到分钟")).toBeTruthy();
    expect(screen.getByRole("link", { name: "按第 1 次资料阅读" }).getAttribute("href")).toContain(first.caseRecord.latestRevisionId);
    expect(screen.getByRole("link", { name: "按第 2 次资料阅读" }).getAttribute("href")).toContain(updated.caseRecord.latestRevisionId);
    expect(screen.getByText("北京")).toBeTruthy();
    expect(screen.getByText("Asia/Shanghai")).toBeTruthy();
    fireEvent.click(screen.getByText("打开保存时原文 · 最新报告"));
    expect(await screen.findByText("第二版保存的原文与条件。")).toBeTruthy();
    fireEvent.click(screen.getByText("更早的 1 份保存报告"));
    fireEvent.click(await screen.findByText("打开保存时原文 · 历史报告"));
    expect(await screen.findByText("第一版保存的原文与条件。")).toBeTruthy();
    expect(screen.queryByText("其他人的报告不得出现。")).toBeNull();
    expect(screen.queryByText("这只是反馈")).toBeNull();
    fireEvent.click(screen.getByText("查看 1 条反馈和笔记"));
    fireEvent.click(await screen.findByText("用户反馈"));
    expect(await screen.findByText("这只是反馈")).toBeTruthy();
    expect((await researchRepository.getResearchNote(old.id))?.body).toBe(old.body);
    expect((await researchRepository.getResearchNote(latest.id))?.body).toBe(latest.body);
  });

  it("报告读取失败保留资料入口，显示失败而非空报告，重试可恢复", async () => {
    const person = await createPerson("读取失败样例");
    await saveText(person, "重试后可读的保存原文。");
    vi.spyOn(researchRepository, "listResearchNotesByCase").mockRejectedValueOnce(new Error("本机报告读取暂时失败"));
    render(<PersonProfilePage caseId={person.caseRecord.id} />);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "本机报告读取暂时失败");
    expect(screen.getByRole("link", { name: "继续当前阅读" })).toBeTruthy();
    expect(screen.queryByText(/还没有保存报告/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "重新读取" }));
    expect(await screen.findByText("打开保存时原文 · 最新报告")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("真实移入回收站后重新读取立即移除旧资料及保存报告", async () => {
    const person = await createPerson("将被删除的人");
    await saveText(person, "删除后不得继续显示的原文。");
    render(<PersonProfilePage caseId={person.caseRecord.id} />);
    expect(await screen.findByRole("heading", { name: "将被删除的人的档案" })).toBeTruthy();
    await act(async () => { await caseRepository.trashCase(person.caseRecord.id); });
    fireEvent.click(screen.getByRole("button", { name: "重新读取" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "这份档案已移入回收站。请在全部资料管理的回收站恢复后再打开。前往资料管理");
    expect(screen.getByRole("link", { name: "前往资料管理" }).getAttribute("href")).toBe("/cases");
    expect(screen.queryByRole("link", { name: "继续当前阅读" })).toBeNull();
    expect(screen.queryByText("打开保存时原文 · 最新报告")).toBeNull();
  });

  it("不存在和读取失败分别显示，不会带出上一人的资料", async () => {
    const person = await createPerson("路由切换前的人");
    const view = render(<PersonProfilePage caseId={person.caseRecord.id} />);
    expect(await screen.findByRole("heading", { name: "路由切换前的人的档案" })).toBeTruthy();
    view.rerender(<PersonProfilePage caseId="11111111-1111-4111-8111-111111111111" />);
    expect(screen.queryByRole("heading", { name: "路由切换前的人的档案" })).toBeNull();
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "这份档案不存在或已从当前浏览器删除，请到全部资料管理核对。");
    vi.spyOn(caseRepository, "getCase").mockRejectedValueOnce(new Error("档案数据库暂不可读"));
    view.rerender(<PersonProfilePage caseId={person.caseRecord.id} />);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "档案数据库暂不可读");
    expect(screen.queryByRole("link", { name: "继续当前阅读" })).toBeNull();
  });

  it("拒绝仓库返回另一人的档案，隐藏错绑报告但保留正确报告", async () => {
    const person = await createPerson("归属校验甲"), other = await createPerson("归属校验乙");
    const valid = await saveText(person, "甲自己的原文。");
    const foreign = await saveText(other, "乙的原文不能泄入甲。");
    const readCase = vi.spyOn(caseRepository, "getCase").mockResolvedValueOnce(other);
    const view = render(<PersonProfilePage caseId={person.caseRecord.id} />);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "档案与修订的归属不一致，暂未显示。请到全部资料管理核对。");
    expect(screen.queryByText("归属校验乙的档案")).toBeNull();
    readCase.mockRestore();
    vi.spyOn(researchRepository, "listResearchNotesByCase").mockResolvedValue([valid, foreign, { ...foreign, id: crypto.randomUUID(), caseId: person.caseRecord.id }]);
    fireEvent.click(screen.getByRole("button", { name: "重新读取" }));
    expect(await screen.findByRole("heading", { name: "归属校验甲的档案" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("与这份档案或修订不一致");
    expect(screen.getByText("1 份可查看")).toBeTruthy();
    fireEvent.click(screen.getByText("打开保存时原文 · 最新报告"));
    expect(await screen.findByText("甲自己的原文。")).toBeTruthy();
    expect(screen.queryByText("乙的原文不能泄入甲。")).toBeNull();
    view.unmount();
  });

  it("切换档案时忽略上一人的迟到读取结果", async () => {
    const first = await createPerson("迟到甲"), second = await createPerson("当前乙");
    let resolveFirst!: (bundle: CaseBundle) => void;
    const delayed = new Promise<CaseBundle>(resolve => { resolveFirst = resolve; });
    vi.spyOn(caseRepository, "getCase").mockReturnValueOnce(delayed);
    const view = render(<PersonProfilePage caseId={first.caseRecord.id} />);
    view.rerender(<PersonProfilePage caseId={second.caseRecord.id} />);
    expect(await screen.findByRole("heading", { name: "当前乙的档案" })).toBeTruthy();
    await act(async () => { resolveFirst(first); await delayed; });
    expect(screen.queryByRole("heading", { name: "迟到甲的档案" })).toBeNull();
    expect(screen.getByRole("link", { name: "继续当前阅读" }).getAttribute("href")).toContain(second.caseRecord.id);
  });
});
