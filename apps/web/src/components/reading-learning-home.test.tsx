import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { KnowledgePage } from "../pages/knowledge-page";
import { LEARNING_ENTRIES, readLearningReportLocator } from "../lib/reading-learning";
import { READING_GLOSSARY } from "../lib/reading-plain-summary";
import { READING_NAVIGATION_STORAGE_KEY } from "../lib/reading-navigation-context";
import { LOCAL_READING_EDITION_VERSION } from "../lib/local-reading-version";

const caseId = "11111111-1111-4111-8111-111111111111";
const revisionId = "22222222-2222-4222-8222-222222222222";
const resultHash = "a".repeat(64), ruleProfileDigest = "b".repeat(64);
const { getCase, listDocuments } = vi.hoisted(() => ({ getCase: vi.fn(), listDocuments: vi.fn() }));
vi.mock("@hakimi/storage", () => ({ caseRepository: { getCase }, knowledgeRepository: { listDocuments } }));

function currentNavigation(overrides: unknown[] = []) {
  const identity = [caseId, revisionId, resultHash, ruleProfileDigest, LOCAL_READING_EDITION_VERSION, "hakimi.reading-explanation-index/0.1.0", true];
  overrides.forEach((value, index) => { identity[index] = value as string; });
  return JSON.stringify({ version: 1, identity: JSON.stringify(identity), selection: { topic: "wealth", year: 2030 } });
}
function availableCase() {
  return { caseRecord: { id: caseId, deletedAt: null }, revisions: [{ id: revisionId, caseId, manifest: { resultHash, ruleProfileDigest } }] };
}

beforeEach(() => {
  window.history.replaceState({}, "", "/knowledge");
  window.sessionStorage.removeItem(READING_NAVIGATION_STORAGE_KEY);
  getCase.mockReset().mockResolvedValue(availableCase());
  listDocuments.mockReset();
});

it("opens the complete glossary with a group and example for each term without requiring an import", () => {
  const view = render(<KnowledgePage />);
  expect(screen.getByRole("heading", { level: 1, name: "读懂报告里的词" })).toBeTruthy();
  expect(new Set(READING_GLOSSARY.map(entry => entry.id)).size).toBe(41);
  expect([...view.container.querySelectorAll<HTMLElement>("[data-learning-term]")].map(row => row.dataset.learningTerm))
    .toEqual(READING_GLOSSARY.map(entry => entry.id));
  expect(LEARNING_ENTRIES.map(({ id, term, explanation }) => ({ id, term, explanation }))).toEqual(READING_GLOSSARY);
  expect(LEARNING_ENTRIES.every(entry => entry.group && entry.example.length > 10)).toBe(true);
  expect(screen.queryByRole("button", { name: "导入资料" })).toBeNull();
  expect(screen.getByRole("link", { name: "资料管理与导入" }).getAttribute("href")).toBe("/knowledge?view=library");
  expect(within(screen.getByRole("navigation", { name: "学习页面去向" })).queryByRole("link", { name: "资料管理与导入" })).toBeNull();
  expect(screen.getByRole("searchbox", { name: "搜索术语" }).compareDocumentPosition(
    screen.getByRole("link", { name: "资料管理与导入" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByRole("link", { name: "到档案看报告" }).getAttribute("href")).toBe("/reports");
  expect(listDocuments).not.toHaveBeenCalled();
  expect(getCase).not.toHaveBeenCalled();
});

it("searches a novice term, automatically reveals its original explanation and reading example, and clears an empty result", () => {
  const view = render(<KnowledgePage />);
  const search = screen.getByRole("searchbox", { name: "搜索术语" });
  fireEvent.change(search, { target: { value: " 偏弱 " } });
  const card = view.container.querySelector<HTMLDetailsElement>('[data-learning-term="weak"]')!;
  expect(card.open).toBe(true);
  expect(view.container.querySelectorAll("[data-learning-term]")).toHaveLength(1);
  expect(within(card).getByText(READING_GLOSSARY.find(entry => entry.id === "weak")!.explanation)).toBeTruthy();
  expect(within(card).getByText("阅读例子")).toBeTruthy();
  expect(card.textContent).toContain("不表示身体弱或能力差");
  fireEvent.change(search, { target: { value: "合成不存在的词" } });
  expect(screen.getByRole("heading", { name: "没有找到这个词" })).toBeTruthy();
  expect(view.container.querySelectorAll("[data-learning-term]")).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "查看全部词条" }));
  expect(search).toHaveProperty("value", "");
  expect(document.activeElement).toBe(search);
  expect(view.container.querySelectorAll("[data-learning-term]")).toHaveLength(READING_GLOSSARY.length);
});

it("supports browsing time terms and searching the familiar word 流月 without making a separate glossary", () => {
  const view = render(<KnowledgePage />);
  fireEvent.click(screen.getByRole("button", { name: "时间范围" }));
  expect(view.container.querySelectorAll("[data-learning-term]")).toHaveLength(4);
  fireEvent.change(screen.getByRole("searchbox", { name: "搜索术语" }), { target: { value: "流月" } });
  const card = view.container.querySelector<HTMLDetailsElement>('[data-learning-term="month"]')!;
  expect(card.open).toBe(true);
  expect(card.textContent).toContain("节令月");
  expect(card.textContent).toContain("不是公历二月整月");
});

it("finds existing entries by the names used on the chart and in navigation, within the selected group", () => {
  const view = render(<KnowledgePage />);
  const search = screen.getByRole("searchbox", { name: "搜索术语" });
  function results(value: string) {
    fireEvent.change(search, { target: { value } });
    return [...view.container.querySelectorAll<HTMLDetailsElement>("[data-learning-term][open]")].map(row => row.dataset.learningTerm);
  }
  for (const term of ["岁运", "大运流年", " 大运 与 流年 "]) expect(results(term)).toEqual(["decade", "year"]);
  expect(results("日干")).toEqual(["day-stem", "day-master"]);
  expect(results(" 日 干 ")).toEqual(["day-stem", "day-master"]);
  expect(results("月支")).toEqual(["month-branch", "month-command"]);
  expect(results("挤占学习时间")).toEqual(["wealth-controls-resource"]);
  expect(results("日主强弱")).toEqual(["strength"]);
  fireEvent.click(screen.getByRole("button", { name: "读图起点" }));
  expect(results("岁运")).toEqual([]);
  expect(results("月支")).toEqual(["month-branch", "month-command"]);
  expect(results("财克印")).toEqual([]);
  expect(results("constructor")).toEqual([]);
});

it("shows all eight pillar positions and 本气 in the basics, and 财克印 with the relations", () => {
  const view = render(<KnowledgePage />);
  fireEvent.click(screen.getByRole("button", { name: "读图起点" }));
  for (const term of ["年干", "年支", "月干", "月支", "日干", "日支", "时干", "时支", "本气"]) {
    const card = screen.getByText(term, { selector: "summary span" }).closest("details")!;
    expect(card.querySelector(".reading-learning-example")?.textContent?.length).toBeGreaterThan(15);
  }
  fireEvent.click(screen.getByRole("button", { name: "关系名称" }));
  const relation = view.container.querySelector('[data-learning-term="wealth-controls-resource"]')!;
  expect(relation.querySelector(".reading-learning-example")?.textContent).toContain("交付挤占学习时间");
  expect(view.container.querySelector('[data-learning-term="day-stem"]')).toBeNull();
});

it("returns only to the same available case and revision without persisting search or changing the reading context", async () => {
  const saved = currentNavigation();
  window.sessionStorage.setItem(READING_NAVIGATION_STORAGE_KEY, saved);
  render(<KnowledgePage />);
  const link = await screen.findByRole("link", { name: "返回刚才报告" });
  expect(link.getAttribute("href")).toBe(`/cases/${caseId}/revisions/${revisionId}`);
  expect(getCase).toHaveBeenCalledExactlyOnceWith(caseId);
  fireEvent.change(screen.getByRole("searchbox", { name: "搜索术语" }), { target: { value: "偏弱" } });
  expect(window.sessionStorage.getItem(READING_NAVIGATION_STORAGE_KEY)).toBe(saved);
  fireEvent.click(link);
  expect(window.location.pathname).toBe(`/cases/${caseId}/revisions/${revisionId}`);
});

it.each(["deleted", "missing-revision", "wrong-case", "result-changed", "profile-changed", "unavailable"])("does not offer a stale report return link: %s", async variant => {
  window.sessionStorage.setItem(READING_NAVIGATION_STORAGE_KEY, currentNavigation());
  const bundle = availableCase();
  if (variant === "deleted") Object.assign(bundle.caseRecord, { deletedAt: "2026-10-29T00:00:00.000Z" });
  if (variant === "missing-revision") bundle.revisions = [];
  if (variant === "wrong-case") bundle.caseRecord.id = revisionId;
  if (variant === "result-changed") bundle.revisions[0]!.manifest.resultHash = "changed";
  if (variant === "profile-changed") bundle.revisions[0]!.manifest.ruleProfileDigest = "changed";
  if (variant === "unavailable") getCase.mockRejectedValue(new Error("storage unavailable"));
  else getCase.mockResolvedValue(bundle);
  render(<KnowledgePage />);
  await waitFor(() => expect(screen.getByText(/刚才的报告已不可用/)).toBeTruthy());
  expect(screen.queryByRole("link", { name: "返回刚才报告" })).toBeNull();
  expect(screen.getByRole("link", { name: "到档案重新选择报告" }).getAttribute("href")).toBe("/reports");
  expect(screen.getByRole("searchbox", { name: "搜索术语" })).toBeTruthy();
});

it.each(["{broken", "x".repeat(4097), currentNavigation(["https://example.invalid/"]), JSON.stringify({ version: 2, identity: "[]" })])("rejects malformed or unsupported navigation identity without reading another case", raw => {
  window.sessionStorage.setItem(READING_NAVIGATION_STORAGE_KEY, raw);
  expect(readLearningReportLocator()).toEqual({ status: "unavailable" });
  render(<KnowledgePage />);
  expect(screen.queryByRole("link", { name: "返回刚才报告" })).toBeNull();
  expect(getCase).not.toHaveBeenCalled();
});

it("keeps learning available when session storage is blocked", () => {
  const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  try {
    render(<KnowledgePage />);
    fireEvent.change(screen.getByRole("searchbox", { name: "搜索术语" }), { target: { value: "日主" } });
    expect(screen.getAllByText("阅读例子").length).toBeGreaterThan(0);
    expect(getCase).not.toHaveBeenCalled();
  } finally { read.mockRestore(); }
});
