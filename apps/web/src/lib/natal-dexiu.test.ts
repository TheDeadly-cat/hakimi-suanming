import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { expect, it } from "vitest";
import { exampleBirthInput } from "./example-birth-input";
import { readDexiuStar } from "./natal-dexiu";
import { natalPillarStarsMarkdown, readNatalPillarStars } from "./natal-pillar-stars";

async function chartAt(time: string) {
  const result = await calculateChart({ ...exampleBirthInput, time }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...result, id: crypto.randomUUID(), caseId: crypto.randomUUID(),
    schemaVersion: "1.0.0", revisionNumber: 1, createdAt: "2026-12-03T00:00:00Z" });
}

it("covers the listed virtue and talent stems for each of the twelve birth months", async () => {
  const { month, day } = (await chartAt("08:26")).facts.pillars;
  // For each visible stem, the two lists are the months in which it is 德 and 秀 respectively.
  const rows = [
    ["甲", "亥卯未", "申子辰"], ["乙", "亥卯未", "巳酉丑"], ["丙", "寅午戌", "申子辰"],
    ["丁", "寅午戌", "亥卯未"], ["戊", "申子辰", "寅午戌"], ["己", "申子辰", "申子辰"],
    ["庚", "巳酉丑", "巳酉丑"], ["辛", "巳酉丑", "申子辰"], ["壬", "申子辰", "亥卯未"],
    ["癸", "申子辰", "寅午戌"]
  ] as const;
  for (const branch of "子丑寅卯辰巳午未申酉戌亥") {
    for (const [stem, deMonths, xiuMonths] of rows) {
      const star = readDexiuStar({ ...month, branch }, { ...day, stem });
      const basis = star?.traces[0]?.basis ?? "";
      expect(Boolean(star)).toBe(deMonths.includes(branch) || xiuMonths.includes(branch));
      expect(basis.includes("“德”看")).toBe(deMonths.includes(branch));
      expect(basis.includes("“秀”看")).toBe(xiuMonths.includes(branch));
    }
  }
});

it("follows the month branch to visible stems only, including on its own pillar", async () => {
  const chart = await chartAt("08:26");
  const readings = readNatalPillarStars(chart).flatMap(p => p.stars.filter(s => s.name === "德秀贵人"));
  expect(readings.map(s => s.title)).toEqual(["月柱的德秀贵人", "日柱的德秀贵人", "时柱的德秀贵人"]);
  for (const [index, position] of (["month", "day", "hour"] as const).entries()) {
    const trace = readings[index]!.traces[0]!;
    expect(trace.location).toEqual({ fromPillar: "month", fromField: "branch", atPillar: position, atField: "stem" });
    expect(natalPillarStarsMarkdown(chart)).toContain(trace.basis);
  }
  // 亥 contains 甲 and 壬, but neither is the year stem in this chart.
  expect(chart.facts.pillars.year.hiddenStems).toEqual(expect.arrayContaining(["甲", "壬"]));
});

it("lists one entry for both roles, allows 秀 alone, and omits an uncertain hour", async () => {
  const both = await chartAt("02:26");
  const matches = readNatalPillarStars(both)[3]!.stars.filter(s => s.name === "德秀贵人");
  expect(matches).toHaveLength(1);
  expect(matches[0]!.traces[0]!.basis).toContain("“己”既是“德”也是“秀”");
  for (const timePrecision of ["unknown_hour", "date_only"] as const) {
    const uncertain = { ...both, input: { ...both.input, time: null, timePrecision } };
    expect(natalPillarStarsMarkdown(uncertain)).not.toContain("时柱的德秀贵人");
  }
  const xiuOnly = await chartAt("04:26");
  expect(readNatalPillarStars(xiuOnly).flatMap(p => p.stars.filter(s => s.name === "德秀贵人").map(s => s.title)))
    .toEqual(["月柱的德秀贵人", "日柱的德秀贵人"]);
});
