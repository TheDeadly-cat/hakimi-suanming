import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { expect, it } from "vitest";
import { exampleBirthInput } from "./example-birth-input";
import { describePeach, peachComparison, peachTiming, readPeriodPeach } from "./period-peach";

async function chartOn(date: string, time = "08:26") {
  const chart = await calculateChart({ ...exampleBirthInput, date, time }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-03T00:00:00Z" });
}

it("checks the two birth branches independently and keeps the solar month across a luck change", async () => {
  const revision = await chartOn("1995-08-18");
  const chart = peachComparison(revision)!;
  expect(chart.origins).toMatchObject([
    { position: "year", branch: "亥", group: "亥卯未", target: "子" },
    { position: "day", branch: "巳", group: "巳酉丑", target: "午" }
  ]);
  expect(chart.birth).toContain("没见桃花");
  expect(describePeach(chart, "流月", "甲子")?.matched.map(item => item.position)).toEqual(["year"]);
  expect(describePeach(chart, "流月", "戊午")?.matched.map(item => item.position)).toEqual(["day"]);
  expect(peachTiming(chart, "戊申", ["辛巳", "庚辰"])).toContain("交运前后，桃花都在流月");
  expect(peachTiming(chart, "戊子", ["壬午"])).toContain("壬午大运、戊子流年也能查到桃花");
  expect(readPeriodPeach(revision, "戊申", "甲寅", "辛巳")).toBeNull();
  expect(readPeriodPeach(revision, "戊申", "乙丑", "庚辰")).toBeNull();
});

it("distinguishes a natal hit, the additional day lookup and an unknown hour", async () => {
  const midnight = await chartOn("1995-08-18", "00:26");
  expect(peachComparison(midnight)?.birth).toContain("时柱的“子”能查到桃花");
  const noon = await chartOn("1995-08-18", "12:26");
  expect(peachComparison(noon)?.birth).toContain("按日支另查，时柱的“午”");
  for (const timePrecision of ["unknown_hour", "date_only"] as const) {
    const partial = peachComparison({ ...noon, input: { ...noon.input, time: null, timePrecision } })!;
    expect(partial.natal.map(p => p.name)).toEqual(["year", "month", "day"]);
    expect(partial.birth).toContain("已知的三柱");
    expect(partial.explanation).toContain("时柱还不能查");
  }
});

it("keeps both origins when they point to one monthly character", async () => {
  const chart = peachComparison(await chartOn("1995-08-20"))!;
  expect(chart.targets).toEqual(["子"]);
  expect(describePeach(chart, "流月", "甲子")?.matched.map(item => item.branch)).toEqual(["亥", "未"]);
});
