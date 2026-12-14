import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { expect, it } from "vitest";
import { exampleBirthInput } from "./example-birth-input";
import { readHourStars } from "./natal-hour-stars";
import { knownNatalPillars } from "./natal-chart-pillars";

async function chartOn(date: string, time = "08:26") {
  const chart = await calculateChart({ ...exampleBirthInput, date, time }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-03T00:00:00Z" });
}

function matches(chart: RevisionRecord, name: string) {
  return knownNatalPillars(chart).flatMap(pillar => readHourStars(chart, pillar)).filter(star => star.name === name);
}

it("小林从三个不同的柱查到时柱五个词，月德落壬，其余落辰", async () => {
  const chart = await chartOn("1995-08-18");
  const hits = knownNatalPillars(chart).flatMap(pillar => readHourStars(chart, pillar));
  expect(hits.map(star => [star.name, ...star.traces.map(trace => trace.location)])).toEqual([
    ["月德贵人", { fromPillar: "month", fromField: "branch", atPillar: "hour", atField: "stem" }],
    ["天罗地网", { fromPillar: "day", fromField: "branch", atPillar: "hour", atField: "branch" }],
    ["红鸾", { fromPillar: "year", fromField: "branch", atPillar: "hour", atField: "branch" }],
    ["元辰", { fromPillar: "year", fromField: "ganZhi", atPillar: "hour", atField: "branch" }],
    ["血刃", { fromPillar: "month", fromField: "branch", atPillar: "hour", atField: "branch" }]
  ]);
  expect(hits[0]!.traces[0]!.basis).toMatch(/月柱甲申.*申子辰.*壬.*时柱壬辰上面/u);
  expect(hits[1]!.traces[0]!.basis).toMatch(/日柱辛巳.*地网.*时柱壬辰下面/u);
  expect(hits[2]!.traces[0]!.basis).toMatch(/年柱乙亥.*亥年.*辰/u);
  expect(hits[3]!.traces[0]!.basis).toMatch(/乙亥.*阴年男命.*亥.*巳.*倒数一位到辰/u);
  expect(hits[4]!.traces[0]!.basis).toMatch(/月柱甲申.*申月对应“辰”/u);
  for (const timePrecision of ["date_only", "unknown_hour"] as const) {
    const uncertain = { ...chart, input: { ...chart.input, timePrecision, time: null } };
    expect(readHourStars(uncertain, uncertain.facts.pillars.hour)).toEqual([]);
  }
});

it("天罗地网可从年、日两处查到同一柱，也可在年日两柱互见", async () => {
  const both = matches(await chartOn("1994-02-17", "22:26"), "天罗地网");
  expect(both).toHaveLength(1);
  expect(both[0]!.traces.map(t => [t.location.fromPillar, t.location.atPillar])).toEqual([["year", "hour"], ["day", "hour"]]);
  expect(both[0]!.traces[0]!.basis).toMatch(/戌和亥.*天罗/u);
  const reciprocal = matches(await chartOn("1994-02-18", "00:26"), "天罗地网");
  expect(reciprocal.map(s => s.traces[0]!.location.fromPillar)).toEqual(["day", "year"]);
  expect(reciprocal.map(s => s.traces[0]!.location.atPillar)).toEqual(["year", "day"]);
  const sameMonth = matches(await chartOn("1991-11-10", "00:26"), "血刃");
  expect(sameMonth[0]!.traces[0]!.location.atPillar).toBe("month");
});

it("按十二年支核红鸾和两种元辰取法，性别不详时只略去元辰", async () => {
  const targets = await hourTargets();
  for (const [i, branch] of [..."子丑寅卯辰巳午未申酉戌亥"].entries()) {
    const chart = await chartOn((1996 + i) + "-08-18");
    expect(chart.facts.pillars.year.branch).toBe(branch);
    for (const sex of ["male", "female", "unspecified"] as const) {
      const variant = { ...chart, input: { ...chart.input, sex } };
      const forward = sex === "male" ? i % 2 === 0 : i % 2 !== 0;
      const yuanchen = forward ? "未申酉戌亥子丑寅卯辰巳午" : "巳午未申酉戌亥子丑寅卯辰";
      for (const target of targets) {
        const names = readHourStars(variant, target).map(star => star.name);
        expect(names.includes("红鸾")).toBe(target.branch === "卯寅丑子亥戌酉申未午巳辰"[i]);
        expect(names.includes("元辰")).toBe(sex !== "unspecified" && target.branch === yuanchen[i]);
      }
    }
  }
});

async function hourTargets() {
  const charts = await Promise.all(Array.from({ length: 12 }, (_, index) =>
    chartOn("1995-08-18", String(index * 2).padStart(2, "0") + ":26")));
  return charts.map(chart => chart.facts.pillars.hour);
}

it("按十二个月核月德所查天干和血刃所查地支", async () => {
  const targets = await hourTargets();
  for (const [i, branch] of [..."丑寅卯辰巳午未申酉戌亥子"].entries()) {
    const chart = await chartOn("1995-" + String(i + 1).padStart(2, "0") + "-15");
    expect(chart.facts.pillars.month.branch).toBe(branch);
    for (const target of targets) {
      const names = readHourStars(chart, target).map(star => star.name);
      expect(names.includes("月德贵人")).toBe(target.stem === "庚丙甲壬庚丙甲壬庚丙甲壬"[i]);
      expect(names.includes("血刃")).toBe(target.branch === "子丑未寅申卯酉辰戌巳亥午"[i]);
    }
  }
});
