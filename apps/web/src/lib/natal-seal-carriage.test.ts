import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { expect, it } from "vitest";
import { exampleBirthInput } from "./example-birth-input";
import { knownNatalPillars } from "./natal-chart-pillars";
import { readSealCarriageStars } from "./natal-seal-carriage";

async function chartOn(date: string, time = "08:26") {
  const chart = await calculateChart({ ...exampleBirthInput, date, time }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...chart, id: crypto.randomUUID(), caseId: crypto.randomUUID(),
    schemaVersion: "1.0.0", revisionNumber: 1, createdAt: "2026-12-03T00:00:00Z" });
}

it("小林的两颗国印在本柱上下相配，金舆则在年日两柱间分别相配", async () => {
  const chart = await chartOn("1995-08-18");
  const matches = knownNatalPillars(chart).flatMap(pillar => readSealCarriageStars(chart, pillar));
  expect(matches.map(star => [star.key, ...star.traces.map(trace => trace.location.fromPillar)])).toEqual([
    ["year-guoyin", "year"], ["year-jinyu", "day"], ["day-guoyin", "day"], ["day-jinyu", "year"]
  ]);
  expect(matches[0]!.traces[0]!.basis).toMatch(/年柱乙亥.*“乙”对应“亥”.*国印贵人落在年柱/u);
  expect(matches[1]!.traces[0]!.basis).toMatch(/日柱辛巳.*禄位在酉.*先到戌，再到亥.*金舆落在年柱/u);
  expect(matches[2]!.traces[0]!.basis).toMatch(/日柱辛巳.*“辛”对应“巳”.*国印贵人落在日柱/u);
  expect(matches[3]!.traces[0]!.basis).toMatch(/年柱乙亥.*禄位在卯.*先到辰，再到巳.*金舆落在日柱/u);
});

it("从十个不同日干起查，都能在正确的时支找到国印和金舆", async () => {
  const branches = "子丑寅卯辰巳午未申酉戌亥";
  const stems = "甲乙丙丁戊己庚辛壬癸";
  const expected = { 国印贵人: "戌亥丑寅丑寅辰巳未申", 金舆: "辰巳未申未申戌亥丑寅" };
  for (const [index, stem] of [...stems].entries()) {
    for (const [name, targets] of Object.entries(expected)) {
      const target = targets[index]!;
      const hour = (branches.indexOf(target) * 2).toString().padStart(2, "0") + ":26";
      const chart = await chartOn(`1995-08-${11 + index}`, hour);
      expect(chart.facts.pillars.day.stem).toBe(stem);
      expect(chart.facts.pillars.hour.branch).toBe(target);
      const atHour = readSealCarriageStars(chart, chart.facts.pillars.hour)
        .filter(star => star.traces.some(trace => trace.location.fromPillar === "day"));
      expect(atHour.map(star => star.name)).toEqual([name]);
    }
  }
});

it("不同的年干和日干都查到时支丑，只显示一颗国印，保留两个起点", async () => {
  const chart = await chartOn("1996-02-11", "02:26");
  const matches = knownNatalPillars(chart).flatMap(pillar => readSealCarriageStars(chart, pillar));
  expect(matches.map(star => star.key)).toEqual(["hour-guoyin"]);
  expect(matches[0]!.traces.map(trace => trace.location.fromPillar)).toEqual(["year", "day"]);
  expect(matches[0]!.traces[0]!.basis).toContain("“丙”对应“丑”");
  expect(matches[0]!.traces[1]!.basis).toContain("“戊”对应“丑”");
});

it("两处壬都查到时支的同一颗金舆，时辰不详时只核实已知三柱", async () => {
  const chart = await chartOn("1993-01-01", "02:26");
  const matches = knownNatalPillars(chart).flatMap(pillar => readSealCarriageStars(chart, pillar));
  expect(matches.map(star => star.key)).toEqual(["hour-jinyu"]);
  expect(matches[0]!.traces.map(trace => trace.location.fromPillar)).toEqual(["year", "day"]);
  for (const timePrecision of ["date_only", "unknown_hour"] as const) {
    const unknown = { ...chart, input: { ...chart.input, time: null, timePrecision } };
    expect(knownNatalPillars(unknown).flatMap(pillar => readSealCarriageStars(unknown, pillar))).toEqual([]);
  }
});
