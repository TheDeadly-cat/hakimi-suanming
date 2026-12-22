import { render, screen, within } from "@testing-library/react";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { describe, expect, it } from "vitest";
import { buildReadingRelationshipStarsMarkdown } from "../lib/natal-relationship-stars";
import { ReadingRelationshipStars } from "./reading-relationship-stars";

async function birthChart(date: string, time = "08:26") {
  const calculated = await calculateChart({
    schemaVersion: "1.0.0", calendarType: "gregorian", date, time, timePrecision: "exact_minute",
    timeZone: "Asia/Shanghai", sex: "unspecified", lunarLeapMonth: false,
    location: { label: "示例", latitude: null, longitude: null, precision: "unknown" }, sourceNote: "虚构出生资料"
  }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({
    ...calculated, schemaVersion: "1.0.0", id: "11111111-1111-4111-8111-111111111111",
    caseId: "22222222-2222-4222-8222-222222222222", revisionNumber: 1, createdAt: "2026-11-30T00:00:00Z"
  });
}

describe("birth-chart peach blossom and red charm", () => {
  it("shows each day-pillar match, its own lookup basis, and the difference from an annual reading", async () => {
    render(<ReadingRelationshipStars revision={await birthChart("1995-08-25")} />);
    const peach = within(screen.getByRole("region", { name: "出生盘里的桃花" }));
    const red = within(screen.getByRole("region", { name: "出生盘里的红艳煞" }));
    expect(peach.getByText("日柱带桃花（戊子）")).toBeTruthy();
    expect(peach.getByText(/年柱是乙亥，用第二个字“亥”/)).toBeTruthy();
    expect(peach.getByText(/也叫夫妻宫/)).toBeTruthy();
    expect(red.getByText("日柱带红艳（戊子）")).toBeTruthy();
    expect(red.getByText(/日柱是戊子，用第一个字“戊”/)).toBeTruthy();
    const chart = within(screen.getByRole("table", { name: /每柱下面的字/ }));
    expect(chart.getByRole("cell", { name: /子.*夫妻宫.*桃花.*红艳煞/ })).toBeTruthy();
    expect(screen.getByText(/另看当年的报告/)).toBeTruthy();
    expect(screen.getByText("查看查法和出处").closest("details")).toHaveProperty("open", false);
  });

  it("shows only the actual pillars for an unmatched personal chart", async () => {
    render(<ReadingRelationshipStars revision={await birthChart("1995-08-18")} />);
    expect(screen.getByText(/四柱里都没有“子”，按这套查法没有见到桃花/)).toBeTruthy();
    expect(screen.getByText(/四柱里都没有“酉”，按这套查法没有见到红艳/)).toBeTruthy();
    expect(screen.queryByText(/举个例子，如果落在日柱/)).toBeNull();
    expect(screen.queryByText(/^日柱带桃花（/)).toBeNull();
    expect(screen.getByText(/年柱乙亥、月柱甲申、日柱辛巳、时柱壬辰/)).toBeTruthy();
    const chart = within(screen.getByRole("table", { name: /每柱下面的字/ }));
    expect(chart.getAllByRole("cell").map(cell => cell.textContent)).toEqual(["亥", "申", "巳夫妻宫", "辰"]);
  });

  it("excludes a peach hit that would exist only if the reader switched to the day-branch variant", async () => {
    const revision = await birthChart("1995-08-03", "06:26");
    expect(revision.facts.pillars.day.branch).toBe("寅");
    expect(revision.facts.pillars.hour.branch).toBe("卯");
    render(<ReadingRelationshipStars revision={revision} />);
    expect(screen.getByText(/四柱里都没有“子”，按这套查法没有见到桃花/)).toBeTruthy();
    expect(screen.queryByText(/^时柱带桃花/)).toBeNull();
  });

  it("can find red charm on the year pillar independently of the peach rule", async () => {
    render(<ReadingRelationshipStars revision={await birthChart("1996-08-09")} />);
    expect(screen.getByText("年柱带红艳（丙子）")).toBeTruthy();
    expect(screen.getByText(/可以从第一印象来理解红艳/)).toBeTruthy();
    expect(screen.queryByText(/^年柱带桃花/)).toBeNull();
  });

  it("reports each pillar when the same character appears in several places", async () => {
    render(<ReadingRelationshipStars revision={await birthChart("1995-12-23", "00:26")} />);
    const peach = within(screen.getByRole("region", { name: "出生盘里的桃花" }));
    const red = within(screen.getByRole("region", { name: "出生盘里的红艳煞" }));
    expect(peach.getAllByRole("listitem").map(item => item.querySelector("strong")?.textContent))
      .toEqual(["月柱带桃花（戊子）", "日柱带桃花（戊子）", "时柱带桃花（壬子）"]);
    expect(red.getAllByRole("listitem").map(item => item.querySelector("strong")?.textContent))
      .toEqual(["月柱带红艳（戊子）", "日柱带红艳（戊子）", "时柱带红艳（壬子）"]);
  });

  it.each(["unknown_hour", "date_only"] as const)("withholds the calculated placeholder hour for %s", async precision => {
    const before = await birthChart("1995-08-05", "00:26");
    const revision: RevisionRecord = { ...before, input: { ...before.input, timePrecision: precision } };
    expect(before.facts.pillars.hour.branch).toBe("子");
    render(<ReadingRelationshipStars revision={revision} />);
    expect(screen.getAllByText(/已知的三柱里都没有“子”/)).toHaveLength(2);
    expect(screen.getByText(/出生时刻不详，时柱留空/)).toBeTruthy();
    expect(screen.queryByText(/^时柱带桃花/)).toBeNull();
    expect(screen.queryByText(/^时柱带红艳/)).toBeNull();
    expect(screen.queryByText(new RegExp("时柱" + before.facts.pillars.hour.ganZhi))).toBeNull();
    expect(within(screen.getByRole("table")).queryByRole("columnheader", { name: "时柱" })).toBeNull();
  });

  it("puts the exact personal results and the same sources in the saved Markdown", async () => {
    const revision = await birthChart("1995-08-25");
    const text = buildReadingRelationshipStarsMarkdown(revision);
    render(<ReadingRelationshipStars revision={revision} />);
    for (const region of screen.getAllByRole("region")) {
      for (const node of region.querySelectorAll("p, strong")) expect(text).toContain(node.textContent);
    }
    expect(text).toContain("甲、乙都查午");
    expect(text).toContain("红艳出处：《三命通会·总论诸神煞》\n出处网址：https://www.shidianguji.com/book/HY1521/");
    expect(text).not.toContain("](https://");
    expect(buildReadingRelationshipStarsMarkdown(await birthChart("1995-08-18"))).not.toContain("**日柱带桃花");
  });

  it.each([
    ["01", "12:26", "甲", "午"], ["02", "12:26", "乙", "午"], ["03", "04:26", "丙", "寅"],
    ["04", "14:26", "丁", "未"], ["05", "00:26", "戊", "子"], ["06", "08:26", "己", "辰"],
    ["07", "20:26", "庚", "戌"], ["08", "18:26", "辛", "酉"], ["09", "10:26", "壬", "巳"],
    ["10", "16:26", "癸", "申"]
  ])("checks the selected source's %s 1995-08 day at %s (%s → %s)", async (day, time, stem, target) => {
    const revision = await birthChart("1995-08-" + day, time);
    expect(revision.facts.pillars.day.stem).toBe(stem);
    expect(revision.facts.pillars.hour.branch).toBe(target);
    render(<ReadingRelationshipStars revision={revision} />);
    const red = within(screen.getByRole("region", { name: "出生盘里的红艳煞" }));
    expect(red.getByText("时柱带红艳（" + revision.facts.pillars.hour.ganZhi + "）")).toBeTruthy();
  });
});
