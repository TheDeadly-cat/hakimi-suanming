import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { beforeAll, expect, it } from "vitest";
import { exampleBirthInput } from "./example-birth-input";
import { buildTenGodChartReading, formatTenGodChartReadingMarkdown, TEN_GOD_CHART_UNAVAILABLE } from "./ten-god-chart-reading";

async function chartOn(date: string) {
  const result = await calculateChart({ ...exampleBirthInput, date }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...result, id: crypto.randomUUID(), caseId: crypto.randomUUID(),
    schemaVersion: "1.0.0", revisionNumber: 1, createdAt: "2026-12-01T00:00:00Z" });
}

let xiaolin: RevisionRecord;
beforeAll(async () => { xiaolin = await chartOn("1995-08-18"); });

it("keeps the two 甲 in 小林's chart tied to their printed and hidden positions", () => {
  const chart = buildTenGodChartReading(xiaolin);
  const month = chart.pillars.find(p => p.position === "month")!;
  const year = chart.pillars.find(p => p.position === "year")!;
  const day = chart.pillars.find(p => p.position === "day")!;
  const hidden = year.hidden[1]!;
  expect(day.visible).toMatchObject({ name: "日主", stem: "辛", hiddenIndex: null });
  expect(month.visible).toMatchObject({ name: "正财", stem: "甲", hiddenIndex: null });
  expect(hidden).toMatchObject({ name: "正财", stem: "甲", hiddenIndex: 1 });
  expect(month.visible.key).not.toBe(hidden.key);
  expect(month.visible.location).toContain("月干");
  expect(hidden.location).toContain("亥中藏壬、甲");
  expect(hidden.location).toContain("第2个藏干");
  expect(month.visible.derivation).toBe(hidden.derivation);
  expect(hidden.derivation).toMatch(/辛属阴金.*甲属阳木.*金克木.*阴阳不同.*正财/u);
  const saved = formatTenGodChartReadingMarkdown(xiaolin);
  for (const pillar of chart.pillars) {
    for (const spot of [pillar.visible, ...pillar.hidden]) {
      expect(saved).toContain(spot.location);
      expect(saved).toContain(spot.derivation);
    }
  }
});

it("covers all ten names across actual charts and excludes an unknown hour", async () => {
  const names = new Set<string>();
  for (const revision of [xiaolin, await chartOn("1995-08-19"), await chartOn("1995-08-20")]) {
    const chart = buildTenGodChartReading(revision);
    const spots = chart.pillars.flatMap(pillar => [pillar.visible, ...pillar.hidden]);
    expect(new Set(spots.map(spot => spot.key)).size).toBe(spots.length);
    for (const spot of spots) {
      if (spot.name === "日主") continue;
      names.add(spot.name);
      expect(spot.derivation).toContain(spot.name);
      expect(spot.derivation).toMatch(/阴阳(相同|不同)/u);
    }
  }
  expect(names.size).toBe(10);
  for (const timePrecision of ["date_only", "unknown_hour"] as const) {
    const partial = { ...xiaolin, input: { ...xiaolin.input, time: null, timePrecision } };
    expect(buildTenGodChartReading(partial).pillars.map(pillar => pillar.position)).toEqual(["year", "month", "day"]);
  }
});

it("withholds contradictory hidden order or relation labels instead of publishing a wrong derivation", () => {
  const reordered = structuredClone(xiaolin);
  reordered.facts.pillars.year.hiddenStems.reverse();
  reordered.facts.pillars.year.branchTenGods.reverse();
  const mislabeled = structuredClone(xiaolin);
  mislabeled.facts.pillars.month.stemTenGod = "偏财";
  for (const revision of [reordered, mislabeled]) {
    expect(() => buildTenGodChartReading(revision)).toThrow();
    expect(formatTenGodChartReadingMarkdown(revision)).toContain(TEN_GOD_CHART_UNAVAILABLE);
  }
});
