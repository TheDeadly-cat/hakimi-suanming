import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { exampleBirthInput } from "../lib/example-birth-input";
import { readTransitChart, transitRelations } from "../lib/reading-transit-chart";
import { ReadingTransitChart } from "./reading-transit-chart";

const boundary = "2028-12-20T20:58:00.000Z";
const luck = [
  { ganZhi: "辛巳", startInstant: "2028-12-06T14:24:41.000Z", endExclusiveInstant: boundary },
  { ganZhi: "庚辰", startInstant: boundary, endExclusiveInstant: "2029-01-05T01:41:55.000Z" }
];
let revision: RevisionRecord;
beforeAll(async () => {
  const chart = await calculateChart(exampleBirthInput, WORKING_DEFAULT_RULE_PROFILE);
  revision = storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-12T00:00:00Z" });
});
afterEach(cleanup);

it("keeps the natal chart intact and uses both branches when checking the transit stars", () => {
  const before = JSON.stringify(revision);
  const columns = readTransitChart({ revision, year: "戊申", month: "甲子", luck });
  expect(columns.map(c => c.pair)).toEqual(["乙亥", "甲申", "辛巳", "壬辰", "辛巳", "庚辰", "戊申", "甲子"]);
  expect(columns.slice(0, 4).map(c => c.stars.length)).toEqual([4, 7, 7, 6]);
  const month = columns.at(-1)!;
  expect(month.stars.find(s => s.name === "桃花")?.traces[0]?.from).toBe("year");
  expect(month.stars.find(s => s.name === "德秀贵人")?.traces[0]?.at).toBe("stem");
  expect(columns[4]!.stars.map(s => s.name)).toEqual(expect.arrayContaining(["国印贵人", "金舆", "驿马"]));
  expect(columns[4]!.stars.map(s => s.name)).not.toContain("十恶大败");
  expect(columns[6]!.stars.map(s => s.name)).toEqual(expect.arrayContaining(["空亡", "羊刃", "亡神"]));
  expect(readTransitChart({ revision, year: "丙午", luck: [] }).at(-1)!.stars.find(s => s.name === "桃花")?.traces[0]?.from).toBe("day");
  expect(JSON.stringify(revision)).toBe(before);
});

it("keeps successive luck intervals apart and shows only complete sets", () => {
  const columns = readTransitChart({ revision, year: "戊申", month: "甲子", luck });
  const month = columns.at(-1)!;
  expect(transitRelations(columns, month, "branch").some(item => item.text.includes("申子辰三合"))).toBe(true);
  for (const column of columns) for (const part of ["stem", "branch"] as const) {
    expect(transitRelations(columns, column, part).every(item => item.participants.filter(id => id.startsWith("luck:")).length <= 1)).toBe(true);
  }
  const missing = columns.filter(c => c.branch !== "辰");
  expect(transitRelations(missing, month, "branch").some(item => item.label === "三合")).toBe(false);
  const overlap = [luck[0]!, { ...luck[1]!, startInstant: luck[0]!.startInstant }];
  expect(readTransitChart({ revision, year: "戊申", luck: overlap })).toEqual([]);
  expect(readTransitChart({ revision, year: "甲丑", luck: [] })).toEqual([]);
});

it("shows origin, target, hidden stems and restores keyboard focus without leaving the month", () => {
  const view = render(<ReadingTransitChart revision={revision} year="戊申" month="甲子" luck={luck} />);
  const table = within(screen.getByRole("table"));
  const star = table.getByRole("button", { name: "流月甲子 · 桃花" });
  fireEvent.click(star);
  const note = screen.getByRole("region", { name: "流月甲子 · 桃花" });
  expect(note.textContent).toMatch(/年柱乙亥.*亥.*子.*流月甲子/u);
  expect(within(note).getByText("从年柱亥起查")).toBeTruthy();
  expect(within(note).getByText("落在流月子")).toBeTruthy();
  const chart = screen.getByRole("table");
  expect(chart.querySelectorAll("[data-chart-origin]")).toHaveLength(1);
  expect(chart.querySelector("[data-chart-origin]")?.textContent).toBe("亥");
  expect(chart.querySelector("[data-chart-target]")?.textContent).toBe("子");
  expect(chart.querySelector("[data-chart-target] b")?.getAttribute("data-pillar-element")).toBe("水");
  expect(table.getByRole("button", { name: "年柱乙亥 · 地支亥" }).hasAttribute("data-chart-mark")).toBe(true);
  expect(table.getByRole("button", { name: "流月甲子 · 地支子" }).hasAttribute("data-chart-mark")).toBe(true);
  fireEvent.keyDown(within(note).getByRole("heading"), { key: "Escape" });
  expect(document.activeElement).toBe(star);
  expect(screen.getByRole("table")).toBe(chart);
  expect(chart.querySelectorAll("[data-chart-origin], [data-chart-target]")).toHaveLength(0);
  fireEvent.click(table.getByRole("button", { name: "年柱乙亥 · 藏干甲 正财" }));
  expect(screen.getByRole("region", { name: /藏干甲/ }).textContent).toContain("月柱天干也写着“甲”");
  expect(table.getByRole("button", { name: "月柱甲申 · 天干甲 正财" }).hasAttribute("data-chart-mark")).toBe(true);
  fireEvent.click(table.getByRole("button", { name: "流月甲子 · 藏干癸 食神" }));
  expect(screen.getByRole("region", { name: /藏干癸/ }).textContent).toMatch(/日主辛.*金生水.*食神/u);
  fireEvent.click(table.getByRole("button", { name: "流月甲子 · 地支子" }));
  expect(screen.getByRole("region", { name: /流月甲子 · 地支子/ }).textContent).toContain("申子辰三合");
  view.rerender(<ReadingTransitChart revision={revision} year="丙午" luck={[]} />);
  expect(screen.queryByRole("region", { name: /流月甲子/ })).toBeNull();
});

it("marks only the matching birth or transit cells for the chosen branch group and clears them on the next word", () => {
  render(<ReadingTransitChart revision={revision} year="戊申" month="甲子" luck={luck} />);
  const table = screen.getByRole("table");
  const marked = () => Array.from(table.querySelectorAll("[data-connection-target]"), b => b.getAttribute("aria-label"));
  fireEvent.click(within(table).getByRole("button", { name: "流月甲子 · 地支子" }));
  const list = within(screen.getByRole("list", { name: "这个字在盘里的关系" }));
  fireEvent.click(list.getByRole("button", { name: "三合 · 流年、交运后" }));
  expect(marked()).toEqual(["交运后庚辰 · 地支辰", "流年戊申 · 地支申"]);
  fireEvent.click(list.getByRole("button", { name: "三合 · 月柱、时柱" }));
  expect(marked()).toEqual(["月柱甲申 · 地支申", "时柱壬辰 · 地支辰"]);
  const hidden = within(table).getByRole("button", { name: "年柱乙亥 · 藏干甲 正财" });
  fireEvent.click(hidden);
  expect(hidden.getAttribute("aria-description")).toContain("木");
  expect(marked()).toEqual(["月柱甲申 · 天干甲 正财"]);
  const taken = within(screen.getByRole("list")).getByRole("button", { name: /甲木透出.*流月/ });
  fireEvent.click(taken);
  expect(marked()).toEqual(["流月甲子 · 天干甲 正财"]);
  fireEvent.keyDown(taken, { key: "Escape" });
  expect(document.activeElement).toBe(hidden);
  expect(marked()).toEqual([]);
  expect(screen.queryByRole("list")).toBeNull();
});
