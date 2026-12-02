import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { LunarUtil, Solar } from "lunar-typescript";
import { beforeAll, expect, it } from "vitest";
import { exampleBirthInput } from "./example-birth-input";
import { readPillarReferences } from "./pillar-reference-reading";
import { natalPillarStarsMarkdown, readNatalPillarStars } from "./natal-pillar-stars";

async function chartOn(date: string, time = "08:26"): Promise<RevisionRecord> {
  const calculated = await calculateChart({ ...exampleBirthInput, date, time }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...calculated, id: crypto.randomUUID(), caseId: crypto.randomUUID(),
    schemaVersion: "1.0.0", revisionNumber: 1, createdAt: "2026-12-02T00:00:00Z" });
}

let xiaolin: RevisionRecord;
beforeAll(async () => { xiaolin = await chartOn("1995-08-18"); });

it("uses the verified year and day xun independently for the star under each pillar", async () => {
  const originsAt = (chart: RevisionRecord, position: "year" | "month" | "day" | "hour") =>
    readNatalPillarStars(chart).find(p => p.name === position)?.stars.find(star => star.name === "空亡")
      ?.traces.map(trace => trace.location.fromPillar) ?? [];
  expect(originsAt(xiaolin, "month")).toEqual(["year", "day"]);
  expect(originsAt(xiaolin, "year")).toEqual([]);
  const yearOnly = await chartOn("1995-08-08");
  expect(originsAt(yearOnly, "month")).toEqual(["year"]);
  expect(originsAt(yearOnly, "year")).toEqual(["day"]);
  const dayOnly = await chartOn("1995-10-09");
  expect(originsAt(dayOnly, "month")).toEqual(["day"]);
  expect(originsAt(dayOnly, "day")).toEqual(["year"]);
  expect(readNatalPillarStars(await chartOn("1995-10-10")).flatMap(p => p.stars.filter(s => s.name === "空亡"))).toEqual([]);
  const uncertain = structuredClone(await chartOn("1995-08-18", "15:30"));
  expect(originsAt(uncertain, "hour")).toEqual(["year", "day"]);
  uncertain.input.timePrecision = "unknown_hour";
  expect(originsAt(uncertain, "hour")).toEqual([]);
  const stale = structuredClone(xiaolin);
  stale.facts.pillars.year.voidBranches = "午未";
  expect(originsAt(stale, "month")).toEqual(["day"]);
  stale.facts.pillars.day.voidBranches = "午未";
  expect(originsAt(stale, "month")).toEqual([]);
});

it("keeps the two referring pillars and the target's own xun distinct in the saved void reading", () => {
  const month = readNatalPillarStars(xiaolin)[1]!;
  const stars = month.stars.filter(star => star.name === "空亡");
  expect(stars).toHaveLength(1);
  const star = stars[0]!;
  expect(star.traces.map(trace => trace.location.fromField)).toEqual(["ganZhi", "ganZhi"]);
  expect(star.traces[0]!.basis).toMatch(/年柱乙亥.*甲戌旬空申酉.*月柱甲申/u);
  expect(star.traces[1]!.basis).toMatch(/日柱辛巳.*甲戌旬空申酉.*月柱甲申/u);
  expect(star.meaning).toBe(readPillarReferences(xiaolin)[1]!.voidness.explanation);
  const saved = natalPillarStarsMarkdown(xiaolin);
  for (const trace of star.traces) expect(saved).toContain(trace.basis);
  expect(saved).toContain(star.meaning);
});

it("reads each position in 小林's own chart, including two different ways of checking 月柱空亡", () => {
  const columns = readPillarReferences(xiaolin);
  expect(columns.map(c => [c.ganZhi, c.growth.value, c.selfGrowth.value, c.voidness.value])).toEqual([
    ["乙亥", "沐浴", "死", "申酉"], ["甲申", "帝旺", "绝", "午未"],
    ["辛巳", "死", "死", "申酉"], ["壬辰", "墓", "墓", "午未"]
  ]);
  const month = columns[1]!;
  expect(month.growth.explanation).toMatch(/辛巳的日干辛.*申.*长生从子起.*逆排.*帝旺/u);
  expect(month.selfGrowth.explanation).toMatch(/月柱甲申自己的天干甲.*申.*长生从亥起.*顺排.*绝/u);
  expect(columns[2]!.growth.meaning).toContain("判断不了人的生死");
  expect(month.voidness.explanation).toMatch(/月柱甲申属甲申旬.*从甲申排到癸巳.*剩午、未/u);
  expect(month.voidness.meaning).toMatch(/日柱辛巳.*甲戌旬空申酉.*月支是申.*落在日柱的旬空里/u);
  expect(columns[2]!.voidness.meaning).toContain("月支申落在这两个字里");
});

it("matches the day-master growth and all six void pairs for a full sexagenary cycle", () => {
  const start = Solar.fromYmdHms(1995, 8, 18, 8, 26, 0);
  const voidByXun: Record<string, string> = { 甲子: "戌亥", 甲戌: "申酉", 甲申: "午未", 甲午: "辰巳", 甲辰: "寅卯", 甲寅: "子丑" };
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) {
    const eight = start.next(i).getLunar().getEightChar();
    const ganZhi = eight.getDay(), xun = eight.getDayXun();
    const chart = structuredClone(xiaolin);
    Object.assign(chart.facts.pillars.day, { ganZhi, stem: eight.getDayGan(), branch: eight.getDayZhi(),
      twelveGrowth: eight.getDayDiShi(), xun, voidBranches: voidByXun[xun] });
    const day = readPillarReferences(chart)[2]!;
    expect(day.selfGrowth.value).toBe(eight.getDayDiShi());
    expect(day.growth.value).toBe(day.selfGrowth.value);
    expect(day.voidness.value).toBe(voidByXun[xun]);
    seen.add(ganZhi);
  }
  expect(seen.size).toBe(60);
});

it("uses the day stem across all twelve branches for each of the ten stems", () => {
  const stems = "甲乙丙丁戊己庚辛壬癸", branches = "子丑寅卯辰巳午未申酉戌亥";
  const starts = "亥午寅酉寅酉巳子申卯";
  const order = ["长生", "沐浴", "冠带", "临官", "帝旺", "衰", "病", "死", "墓", "绝", "胎", "养"];
  for (const [stemIndex, stem] of [...stems].entries()) {
    const chart = structuredClone(xiaolin);
    const branch = stemIndex % 2 ? "丑" : "子";
    Object.assign(chart.facts.pillars.day, { stem, branch, ganZhi: stem + branch });
    let branchIndex = branches.indexOf(starts[stemIndex]!);
    for (const stage of order) {
      const target = branches[branchIndex]!;
      const yearStem = branchIndex % 2 ? "乙" : "甲";
      Object.assign(chart.facts.pillars.year, { stem: yearStem, branch: target, ganZhi: yearStem + target, twelveGrowth: stage });
      const reading = readPillarReferences(chart)[0]!.growth;
      expect(reading.value).toBe(stage);
      expect(reading.explanation).toContain("长生从" + starts[stemIndex] + "起");
      branchIndex = (branchIndex + (stemIndex % 2 ? -1 : 1) + 12) % 12;
    }
  }
});

it("keeps a placeholder hour out of both the table and the day-void explanation", async () => {
  const chart = await chartOn("1995-08-21", "12:26");
  expect(readPillarReferences(chart)[2]!.voidness.meaning).toContain("时支午落在这两个字里");
  for (const timePrecision of ["unknown_hour", "date_only"] as const) {
    const partial = { ...chart, input: { ...chart.input, time: null, timePrecision } };
    const columns = readPillarReferences(partial);
    expect(columns.map(column => column.position)).toEqual(["year", "month", "day"]);
    expect(columns[2]!.voidness.meaning).toContain("已知的三柱中，都没见到");
    expect(JSON.stringify(columns)).not.toContain("时支午");
  }
});

it("isolates contradictory fields and refuses a false absence when other pillars are unreadable", () => {
  const chart = structuredClone(xiaolin);
  chart.facts.pillars.month.twelveGrowth = "墓";
  chart.facts.pillars.year.xun = "甲寅";
  let columns = readPillarReferences(chart);
  expect(columns[1]!.growth.value).toBeNull();
  expect(columns[1]!.selfGrowth.value).toBe("绝");
  expect(columns[0]!.voidness.value).toBeNull();
  expect(columns[0]!.growth.value).toBe("沐浴");
  chart.facts.pillars.month.ganZhi = "甲未";
  expect(LunarUtil.getJiaZiIndex("甲未")).toBe(-1);
  columns = readPillarReferences(chart);
  expect(columns[1]!.selfGrowth.value).toBeNull();
  expect(columns[2]!.voidness.meaning).toContain("其余柱的地支资料还需核对");
  chart.facts.pillars.day.voidBranches = "戌亥";
  expect(readPillarReferences(chart)[3]!.voidness).toMatchObject({ value: "午未", meaning: expect.stringContaining("还需要核实日柱") });
});
