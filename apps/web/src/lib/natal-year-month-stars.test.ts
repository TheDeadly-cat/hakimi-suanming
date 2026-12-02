import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { expect, it } from "vitest";
import { exampleBirthInput } from "./example-birth-input";
import { knownNatalPillars } from "./natal-chart-pillars";
import { readYearMonthStars } from "./natal-year-month-stars";

async function chartOn(date: string, time = "08:26") {
  const result = await calculateChart({ ...exampleBirthInput, date, time }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...result, id: crypto.randomUUID(), caseId: crypto.randomUUID(),
    schemaVersion: "1.0.0", revisionNumber: 1, createdAt: "2026-12-03T00:00:00Z" });
}

it("小林的太极在年柱，月柱同一个申分别从辛、亥、亥、巳查到", async () => {
  const chart = await chartOn("1995-08-18");
  const stars = knownNatalPillars(chart).flatMap(p => readYearMonthStars(chart, p));
  expect(stars.map(star => [star.name, star.traces.map(t => t.location)])).toEqual([
    ["太极贵人", [{ fromPillar: "day", fromField: "stem", atPillar: "year" }]],
    ["羊刃", [{ fromPillar: "day", fromField: "stem", atPillar: "month" }]],
    ["劫煞", [{ fromPillar: "year", fromField: "branch", atPillar: "month" }]],
    ["披麻", [{ fromPillar: "year", fromField: "branch", atPillar: "month" }]],
    ["亡神", [{ fromPillar: "day", fromField: "branch", atPillar: "month" }]]
  ]);
  expect(stars[0]!.traces[0]!.basis).toMatch(/日柱辛巳上面的“辛”.*庚、辛.*寅、亥.*年柱乙亥下面正是“亥”/u);
  expect(stars[1]!.traces[0]!.basis).toMatch(/日柱辛巳上面的“辛”.*帝旺.*月柱甲申下面正是“申”/u);
  expect(stars[2]!.traces[0]!.basis).toMatch(/年柱乙亥.*亥卯未.*未往后数一位.*申/u);
  expect(stars[3]!.traces[0]!.basis).toMatch(/年柱乙亥.*戌、酉、申/u);
  expect(stars[4]!.traces[0]!.basis).toMatch(/日柱辛巳.*巳酉丑.*酉倒数一位.*申/u);
});

it("核对十个日干的太极和羊刃，以及十二个年支的披麻、劫煞、亡神", async () => {
  const stems = [..."甲乙丙丁戊己庚辛壬癸"];
  const branches = [..."子丑寅卯辰巳午未申酉戌亥"];
  const taiji = ["子午", "子午", "卯酉", "卯酉", "丑辰未戌", "丑辰未戌", "寅亥", "寅亥", "巳申", "巳申"];
  const hours = await Promise.all(branches.map((_, i) => chartOn("1995-08-18", String(i * 2).padStart(2, "0") + ":26")));
  const targets = hours.map(chart => chart.facts.pillars.hour);
  expect(targets.map(p => p.branch)).toEqual(branches);
  for (const [i, stem] of stems.entries()) {
    const chart = await chartOn("1995-08-" + (11 + i));
    expect(chart.facts.pillars.day.stem).toBe(stem);
    for (const pillar of targets) {
      const hits = readYearMonthStars(chart, pillar).filter(star => star.traces.some(t => t.location.fromPillar === "day"));
      expect(hits.some(star => star.name === "太极贵人")).toBe(taiji[i]!.includes(pillar.branch));
      expect(hits.some(star => star.name === "羊刃")).toBe(pillar.branch === "卯寅午巳午巳酉申子亥"[i]);
    }
  }
  for (const [i, branch] of branches.entries()) {
    const chart = await chartOn((1996 + i) + "-08-18");
    expect(chart.facts.pillars.year.branch).toBe(branch);
    for (const pillar of targets) {
      const hits = readYearMonthStars(chart, pillar).filter(star => star.traces.some(t => t.location.fromPillar === "year"));
      expect(hits.some(star => star.name === "披麻")).toBe(pillar.branch === "酉戌亥子丑寅卯辰巳午未申"[i]);
      expect(hits.some(star => star.name === "劫煞")).toBe(pillar.branch === "巳寅亥申巳寅亥申巳寅亥申"[i]);
      expect(hits.some(star => star.name === "亡神")).toBe(pillar.branch === "亥申巳寅亥申巳寅亥申巳寅"[i]);
    }
  }
});

it("年支和日支同组时只列一颗星，保留两个具体的起点", async () => {
  for (const [time, term] of [["16:26", "劫煞"], ["04:26", "亡神"]] as const) {
    const chart = await chartOn("1995-08-28", time);
    const matches = readYearMonthStars(chart, chart.facts.pillars.hour).filter(s => s.name === term);
    expect(matches).toHaveLength(1);
    expect(matches[0]!.traces.map(t => t.location.fromPillar)).toEqual(["year", "day"]);
    expect(matches[0]!.traces[0]!.basis).toContain("年柱乙亥");
    expect(matches[0]!.traces[1]!.basis).toContain("日柱辛卯");
  }
});

it("太极能从两个干分别命中同一柱，未知时辰时不把代表时柱当落点", async () => {
  const chart = await chartOn("1999-08-15");
  const matches = readYearMonthStars(chart, chart.facts.pillars.hour).filter(s => s.name === "太极贵人");
  expect(matches).toHaveLength(1);
  expect(matches[0]!.traces.map(t => t.location.fromPillar)).toEqual(["year", "day"]);
  for (const timePrecision of ["unknown_hour", "date_only"] as const) {
    const unknown = { ...chart, input: { ...chart.input, timePrecision, time: null } };
    expect(knownNatalPillars(unknown).flatMap(p => readYearMonthStars(unknown, p)).some(s => s.name === "太极贵人")).toBe(false);
  }
});
