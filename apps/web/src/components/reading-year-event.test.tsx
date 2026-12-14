import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { caseRepository, researchRepository } from "@hakimi/storage";
import { exampleBirthInput } from "../lib/example-birth-input";
import { ReadingYearEvent, YearEventDrafts } from "./reading-year-event";
import { acquireResearchJournalMutation, getResearchJournalMutationSnapshot, releaseResearchJournalMutation,
  resetResearchJournalMutationCoordinatorForTests } from "./research-journal-mutation-coordinator";

const button = (name: string) => screen.getByRole("button", { name });
const change = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
const fill = (value: string) => {
  fireEvent.click(button("记一件事"));
  change("发生了什么？", value);
};
async function fixture() {
  const calculated = await calculateChart(exampleBirthInput, WORKING_DEFAULT_RULE_PROFILE);
  const data = await caseRepository.createCase({ alias: "经历对照示例", calculated });
  return { caseId: data.caseRecord.id, revisionId: data.revisions[0]!.id, year: 2024 };
}
afterEach(() => {
  vi.restoreAllMocks();
  resetResearchJournalMutationCoordinatorForTests();
});

it("按开始写作的年月找回正文与手选日期，切换人物、版本、分支不串稿，离开页面后清空", async () => {
  const props = { ...await fixture(), branchId: "forward" };
  const entry = (changes: Partial<typeof props> & { initialMonth?: number } = {}) =>
    <YearEventDrafts><ReadingYearEvent {...props} {...changes} /></YearEventDrafts>;
  const view = render(entry());
  fill("从全年开始写的草稿\n后来想起确切日期。");
  change("发生月份", "02");
  change("发生日", "29");
  expect(screen.getByText(/2024 年「全年」可继续写/)).toBeTruthy();
  for (const change of [{ caseId: "other" }, { revisionId: "other" }, { branchId: "backward" }, { year: 2025 }, { initialMonth: 2 }]) {
    view.rerender(entry(change));
    expect(screen.queryByText(/草稿仅留在本页/)).toBeNull();
    fireEvent.click(button("记一件事"));
    expect(screen.getByLabelText("发生了什么？")).toHaveProperty("value", "");
  }
  change("发生了什么？", "从二月另写的草稿");
  view.rerender(<YearEventDrafts>正在整理月度解读…</YearEventDrafts>);
  view.rerender(entry());
  expect(screen.getByLabelText("发生了什么？")).toHaveProperty("value", "从全年开始写的草稿\n后来想起确切日期。");
  expect(screen.getByLabelText("发生月份")).toHaveProperty("value", "02");
  expect(screen.getByLabelText("发生日")).toHaveProperty("value", "29");
  expect(await researchRepository.listEventsByCase(props.caseId)).toHaveLength(0);
  fireEvent.click(button("保存经历"));
  await screen.findByText("2024 年的经历已保存。");
  view.rerender(entry({ initialMonth: 2 }));
  expect(screen.getByLabelText("发生了什么？")).toHaveProperty("value", "从二月另写的草稿");
  view.rerender(entry());
  fireEvent.click(button("记一件事"));
  expect(screen.getByLabelText("发生了什么？")).toHaveProperty("value", "");
  expect(screen.getByLabelText("发生月份")).toHaveProperty("value", "");
  view.unmount();
  render(entry({ initialMonth: 2 }));
  fireEvent.click(button("记一件事"));
  expect(screen.getByLabelText("发生了什么？")).toHaveProperty("value", "");
});

it.each([false, true])("重读期间切走又返回，只清除已保存的那份草稿，期间继续写作 %s", async edited => {
  const props = await fixture();
  const read = researchRepository.getEvent.bind(researchRepository);
  let resume!: () => void;
  const paused = new Promise<void>(resolve => { resume = resolve; });
  vi.spyOn(researchRepository, "getEvent").mockImplementationOnce(async id => { await paused; return read(id); });
  const view = render(<ReadingYearEvent {...props} />);
  fill("先写的内容");
  fireEvent.click(button("保存经历"));
  view.rerender(<ReadingYearEvent {...props} year={2025} />);
  fill("另一年的草稿");
  view.rerender(<ReadingYearEvent {...props} />);
  expect(button("保存经历")).toHaveProperty("disabled", true);
  expect(screen.getByLabelText("发生了什么？")).toHaveProperty("value", "先写的内容");
  if (edited) change("发生了什么？", "重新打开后修改的内容");
  await act(async () => { resume(); });
  await waitFor(() => expect(getResearchJournalMutationSnapshot().status).toBe("idle"));
  expect(screen.getByLabelText("发生了什么？")).toHaveProperty("value", edited ? "重新打开后修改的内容" : "");
  expect(await researchRepository.listEventsByCase(props.caseId)).toMatchObject([{ body: "先写的内容" }]);
  view.rerender(<ReadingYearEvent {...props} year={2025} />);
  expect(screen.getByLabelText("发生了什么？")).toHaveProperty("value", "另一年的草稿");
});

it("按记得的年、月、日追加经历，保留原文和旧记录，不自动判断吻合程度", async () => {
  const props = await fixture();
  const saved = vi.fn();
  const read = vi.spyOn(researchRepository, "getEvent");
  const view = render(<ReadingYearEvent {...props} onSaved={saved} />);
  fill("只记得这一年搬家。");
  expect(read).not.toHaveBeenCalled();
  expect(screen.queryByLabelText("发生日")).toBeNull();
  fireEvent.click(button("保存经历"));
  await screen.findByText("2024 年的经历已保存。");
  view.rerender(<ReadingYearEvent {...props} initialMonth={3} onSaved={saved} />);
  fill("三月换了住处。");
  expect(screen.getByLabelText("发生月份")).toHaveProperty("value", "03");
  fireEvent.click(button("保存经历"));
  await screen.findByText("2024 年的经历已保存。");
  fill("拿到新钥匙。\n当晚清点物品。");
  change("发生月份", "02");
  change("发生日", "29");
  change("发生月份", "04");
  expect(screen.getByLabelText("发生日")).toHaveProperty("value", "");
  change("发生月份", "02");
  change("发生日", "29");
  fireEvent.click(button("保存经历"));
  await screen.findByText("2024 年的经历已保存。");
  expect(saved).toHaveBeenCalledTimes(3);
  expect(read).toHaveBeenCalledTimes(3);
  const events = await researchRepository.listEventsByCase(props.caseId);
  expect(events).toHaveLength(3);
  expect(events).toEqual(expect.arrayContaining([
    expect.objectContaining({ startDate: "2024", datePrecision: "year", body: "只记得这一年搬家。" }),
    expect.objectContaining({ startDate: "2024-03", datePrecision: "month", body: "三月换了住处。" }),
    expect.objectContaining({ startDate: "2024-02-29", datePrecision: "day", body: "拿到新钥匙。\n当晚清点物品。" })
  ]));
  for (const event of events) expect(event).toMatchObject({ revisionId: props.revisionId, transitNodeRef: null,
    feedback: "unreviewed", tags: [], sourceRefs: [], endDate: null, timeContext: { kind: "calendar_date" } });
});

it("保存期间拦住重复提交，旧人物的回执不清空新人物的草稿", async () => {
  const first = await fixture(), second = await fixture();
  const read = researchRepository.getEvent.bind(researchRepository);
  let resume!: () => void;
  const paused = new Promise<void>(resolve => { resume = resolve; });
  vi.spyOn(researchRepository, "getEvent").mockImplementationOnce(async id => { await paused; return read(id); });
  const create = vi.spyOn(researchRepository, "createEvent");
  const saved = vi.fn();
  const view = render(<ReadingYearEvent {...first} onSaved={saved} />);
  fill("原档案的经历");
  const form = screen.getByRole("form");
  fireEvent.submit(form);
  fireEvent.submit(form);
  view.rerender(<ReadingYearEvent {...second} onSaved={saved} />);
  fill("另一人的新草稿");
  expect(button("保存经历")).toHaveProperty("disabled", true);
  await act(async () => { resume(); });
  await waitFor(() => expect(button("保存经历")).toHaveProperty("disabled", false));
  expect(screen.getByLabelText("发生了什么？")).toHaveProperty("value", "另一人的新草稿");
  expect(create).toHaveBeenCalledTimes(1);
  expect(saved).not.toHaveBeenCalled();
  expect(await researchRepository.listEventsByCase(first.caseId)).toHaveLength(1);
  expect(await researchRepository.listEventsByCase(second.caseId)).toHaveLength(0);
});

it.each(["call_unknown", "returned_unreconciled"])("保存结果不明 %s，保留草稿且不重复写入", async phase => {
  const props = await fixture();
  const saved = vi.fn();
  const create = vi.spyOn(researchRepository, "createEvent");
  if (phase === "call_unknown") create.mockRejectedValueOnce(new Error("模拟中断"));
  else vi.spyOn(researchRepository, "getEvent").mockResolvedValueOnce(null);
  const view = render(<ReadingYearEvent {...props} onSaved={saved} />);
  fill("仍需核对的经历");
  fireEvent.click(button("保存经历"));
  expect((await screen.findByRole("alert")).textContent).toContain("请先到研究日志核对");
  expect(screen.getByLabelText("发生了什么？")).toHaveProperty("value", "仍需核对的经历");
  expect(getResearchJournalMutationSnapshot().issue?.phase).toBe(phase);
  view.rerender(<ReadingYearEvent {...props} initialMonth={6} />);
  view.rerender(<ReadingYearEvent {...props} onSaved={saved} />);
  expect(screen.getByLabelText("发生了什么？")).toHaveProperty("value", "仍需核对的经历");
  expect(button("保存经历")).toHaveProperty("disabled", true);
  fireEvent.submit(screen.getByRole("form"));
  expect(create).toHaveBeenCalledTimes(1);
  expect(saved).not.toHaveBeenCalled();
});

it("其他记录写入时不抢锁，不把空白或上一年的草稿存入当前年份", async () => {
  const props = await fixture();
  const held = acquireResearchJournalMutation("note-save", props.caseId)!;
  const view = render(<ReadingYearEvent {...props} />);
  fill("旧年份草稿");
  expect(button("保存经历")).toHaveProperty("disabled", true);
  act(() => { releaseResearchJournalMutation(held); });
  expect(button("保存经历")).toHaveProperty("disabled", false);
  fireEvent.keyDown(screen.getByLabelText("发生了什么？"), { key: "Escape" });
  expect(document.activeElement).toBe(button("记一件事"));
  view.rerender(<ReadingYearEvent {...props} year={2025} initialMonth={2} />);
  fireEvent.click(button("记一件事"));
  expect(screen.getByLabelText("发生了什么？")).toHaveProperty("value", "");
  expect(screen.queryByRole("option", { name: "29 日" })).toBeNull();
  change("发生了什么？", "  \u200b ");
  expect(button("保存经历")).toHaveProperty("disabled", true);
});
