import { describe, expect, it } from "vitest";
import type { YearRecord } from "./reading-years-records";
import { inRecordMonth, inRecordYear, monthHasChange, overlapsMonth } from "./reading-years-calendar";

const base: YearRecord = {
  kind: "event", id: "case-event", text: "换了地方", title: "搬家",
  date: "2024-12", year: 2024, month: 12, createdAt: "2026-02-12T08:00:00Z"
};

describe("年份对照用记录自己的日期和原解读归属", () => {
  it("跨年经历包括首尾两个月，未记录的月份不补齐", () => {
    const event = { ...base, date: "2024-12 至 2025-02", endYear: 2025, endMonth: 2 };
    expect(inRecordYear(event, 2026)).toBe(false);
    expect(inRecordMonth(event, 2024, 11)).toBe(false);
    expect(inRecordMonth(event, 2024, 12)).toBe(true);
    expect(inRecordMonth(event, 2025, 1)).toBe(true);
    expect(inRecordMonth(event, 2025, 2)).toBe(true);
    expect(inRecordMonth(event, 2025, 3)).toBe(false);
    expect(inRecordMonth({ ...base, date: "2024", month: undefined }, 2024, 12)).toBe(false);
    expect(inRecordYear({ ...base, date: "", year: null, month: undefined }, 2026)).toBe(false);
  });
  it("跨年后记留在原判断年，不落在该年的同名公历月", () => {
    const postscript: YearRecord = { ...base, kind: "postscript", year: 2024, date: "2025-01-17", month: 1 };
    expect(inRecordYear(postscript, 2024)).toBe(true);
    expect(inRecordYear(postscript, 2025)).toBe(false);
    expect(inRecordMonth(postscript, 2024, 1)).toBe(false);
    expect(inRecordMonth(postscript, 2025, 1)).toBe(false);
    expect(inRecordMonth({ ...postscript, date: "2024年1月17日" }, 2024, 1)).toBe(true);
    expect(inRecordMonth({ ...postscript, date: "春节前", month: undefined }, 2024, 1)).toBe(false);
  });
  it("按北京时间取公历月份，跨节气可见两段，结束时刻不计入下一段", () => {
    const edge = "2028-11-30T16:00:00.000Z";
    const period = {start: "2028-11-05T16:00:00Z", end: edge};
    expect(monthHasChange(edge, 2028, 12)).toBe(true);
    expect(monthHasChange(edge, 2028, 11)).toBe(false);
    expect(overlapsMonth(period, 2028, 11)).toBe(true);
    expect(overlapsMonth(period, 2028, 12)).toBe(false);
    expect(overlapsMonth({ ...period, end:"2028-12-06T14:24:00Z" }, 2028, 12)).toBe(true);
    expect(overlapsMonth({ start: "2028-12-06T14:24:00Z", end: "2028-12-20T20:58:00Z" }, 2028, 12)).toBe(true);
    expect(overlapsMonth({ start: "2028-12-20T20:58:00Z", end: "2029-01-05T01:41:00Z" }, 2028, 12)).toBe(true);
  });
});
