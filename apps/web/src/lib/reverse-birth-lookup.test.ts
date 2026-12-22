import { describe, expect, it } from "vitest";
import { calculateTransitPillarsAtInstant } from "@hakimi/bazi-core";
import { withTimeRules } from "@hakimi/rule-profiles";
import { findBirthDatesByPillars, parseFourPillars } from "./reverse-birth-lookup";

const profile = withTimeRules({ dayBoundary: "zi_start_23", dstAmbiguity: "require_user" });
const base = { text: "乙亥 甲申 辛巳 壬辰", fromYear: 1900, toYear: 2026, timeZone: "Asia/Shanghai", profile };
function pillarsAt(instant: string, timeZone = base.timeZone, rules = profile) {
  const { year, month, day, hour } = calculateTransitPillarsAtInstant(instant, timeZone, rules).pillars;
  return [year, month, day, hour].map(p => p.ganZhi).join(" ");
}

describe("用旧纸盘找出生日期", () => {
  it("列出小林的两个年代，保留完整辰时时段", async () => {
    const dates = await findBirthDatesByPillars(base);
    expect(dates).toEqual(["1935-09-02", "1995-08-18"].map(date => ({
      date, branch: "辰", window: { startInclusive: "07:00", endExclusive: "09:00" }, partial: false, pillars: base.text,
      matchingRanges: [{ startInclusive: "07:00:00", endExclusive: "09:00:00", choice: "unique", pillars: base.text }]
    })));
    expect(await findBirthDatesByPillars({ ...base, fromYear: 1940, toYear: 1990 })).toEqual([]);
  });
  it("交节时辰两边的旧盘都能找到，并指出时段内只有部分时刻符合", async () => {
    const options = { ...base, fromYear: 2024, toYear: 2024 };
    const before = pillarsAt("2024-02-04T08:27:06Z");
    const after = pillarsAt("2024-02-04T08:27:07Z");
    expect(before).not.toBe(after);
    for (const text of [before, after]) {
      expect(await findBirthDatesByPillars({ ...options, text })).toContainEqual({
        date: "2024-02-04", branch: "申", window: { startInclusive: "15:00", endExclusive: "17:00" }, partial: true, pillars: text,
        matchingRanges: [{ startInclusive: text === before ? "15:00:00" : "16:27:07", endExclusive: text === before ? "16:27:07" : "17:00:00", choice: "unique", pillars: text }]
      });
    }
  });
  it("按当地午夜或子初分别找前后两个子时", async () => {
    const timeZone = "America/New_York";
    for (const boundary of ["midnight", "zi_start_23"] as const) {
      const rule = withTimeRules({ dayBoundary: boundary, dstAmbiguity: "require_user" });
      const text = pillarsAt("2024-04-02T03:30:00Z", timeZone, rule); // April 1 at 23:30.
      const result = await findBirthDatesByPillars({ ...base, text, timeZone, profile: rule, fromYear: 2024, toYear: 2024 });
      expect(result).toContainEqual(expect.objectContaining({ date: "2024-04-01", window: { startInclusive: "23:00", endExclusive: "24:00" } }));
      expect(result).toContainEqual(expect.objectContaining({ date: boundary === "midnight" ? "2024-04-01" : "2024-04-02",
        window: { startInclusive: "00:00", endExclusive: "01:00" } }));
    }
  });
  it("只列有实际钟表时刻的日期，历史调钟和跳过的一天分别处理", async () => {
    const timeZone = "America/New_York";
    const text = pillarsAt("2024-03-10T06:30:00Z", timeZone);
    expect(await findBirthDatesByPillars({ ...base, text, timeZone, fromYear: 2024, toYear: 2024 })).toContainEqual(expect.objectContaining({
      date: "2024-03-10", branch: "丑", partial: true
    }));
    const skipped = pillarsAt("2011-12-30T02:30:00Z", "UTC");
    expect((await findBirthDatesByPillars({ ...base, text: skipped, timeZone: "Pacific/Apia", fromYear: 2011, toYear: 2011 }))
      .some(item => item.date === "2011-12-30")).toBe(false);
  });
  it("校验年份、干支组合、出生时区", async () => {
    expect(parseFourPillars("乙亥，甲申、辛巳壬辰")).toEqual(["乙亥", "甲申", "辛巳", "壬辰"]);
    expect(() => parseFourPillars("乙亥甲申")).toThrow(/八个字/);
    expect(() => parseFourPillars("乙亥甲申辛巳壬巳")).toThrow(/时柱/);
    await expect(findBirthDatesByPillars({ ...base, fromYear: 190, toYear: 3000 })).rejects.toThrow(/范围/);
    await expect(findBirthDatesByPillars({ ...base, timeZone: "" })).rejects.toThrow(/出生地/);
  });
});
