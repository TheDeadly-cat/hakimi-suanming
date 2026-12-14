import { describe, expect, it } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { WORKING_DEFAULT_RULE_PROFILE, withDayBoundary } from "@hakimi/rule-profiles";
import { LunarUtil } from "lunar-typescript";
import { exampleBirthInput } from "./example-birth-input";
import { compareApparentSolarPillars } from "./reading-solar-comparison";

describe("出生盘里的两种时间", () => {
  it.each([["07:05", "辛卯"], ["08:26", "壬辰"]])("北京市民用时间 %s", async (time, after) => {
    const chart = await calculateChart({ ...exampleBirthInput, time }, WORKING_DEFAULT_RULE_PROFILE);
    const result = (await compareApparentSolarPillars(chart))!;
    expect(result.cityEstimate).toBe(false);
    expect(result.civil.hour.ganZhi).toBe("壬辰");
    expect(result.apparent.hour.ganZhi).toBe(after);
    expect([result.apparent.year, result.apparent.month, result.apparent.day].map(p => p.ganZhi)).toEqual(["乙亥", "甲申", "辛巳"]);
  });
  it("跨午夜时所有十神都与新的日干核对", async () => {
    const chart = await calculateChart({ ...exampleBirthInput, time: "00:05" }, withDayBoundary("midnight"));
    const result = (await compareApparentSolarPillars(chart))!;
    expect(result.variant.apparentSolarDateTime.slice(0, 10)).toBe("1995-08-17");
    expect(result.apparent.day.ganZhi).not.toBe(result.civil.day.ganZhi);
    for (const [key, pillar] of Object.entries(result.apparent)) {
      expect(pillar.stemTenGod).toBe(key === "day" ? "日主" : LunarUtil.SHI_SHEN[result.apparent.day.stem + pillar.stem]);
    }
  });
  it("交节后的三分钟仍按出生瞬间定月", async () => {
    const august = await calculateChart(exampleBirthInput, WORKING_DEFAULT_RULE_PROFILE);
    const crossing = august.facts.calendar.previousJie!.match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/u)![0].replace(" ", "T");
    const threeMinutesLater = new Date(Date.parse(crossing + "Z") + 180_000).toISOString();
    const chart = await calculateChart({ ...exampleBirthInput, date: threeMinutesLater.slice(0, 10),
      time: threeMinutesLater.slice(11, 19), timePrecision: "exact_second" }, WORKING_DEFAULT_RULE_PROFILE);
    const result = (await compareApparentSolarPillars(chart))!;
    expect(result.variant.apparentSolarDateTime < crossing).toBe(true);
    expect(result.apparent.month.ganZhi).toBe("甲申");
  });
  it("城市中心只在比较时借用，不能用来补一份无从核对的旧盘", async () => {
    const chart = await calculateChart({ ...exampleBirthInput, location: {
      label: "北京", precision: "city", latitude: null, longitude: null }, time: "07:05" }, WORKING_DEFAULT_RULE_PROFILE);
    const result = (await compareApparentSolarPillars(chart))!;
    expect(result.cityEstimate).toBe(true);
    expect(result.apparent.hour.ganZhi).toBe("辛卯");
    expect(chart.input.location.longitude).toBeNull();
    expect(await compareApparentSolarPillars({ ...chart, input: { ...chart.input, timePrecision: "hour_range" } })).toBeNull();
    expect(await compareApparentSolarPillars({ ...chart, timeCalibration: { ...chart.timeCalibration, utcInstant: null } })).toBeNull();
  });
});
