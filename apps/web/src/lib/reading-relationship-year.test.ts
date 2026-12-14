import { beforeAll, expect, it } from "vitest";
import { buildBaziComprehensiveReading } from "../../../../packages/bazi-interpretation/src/comprehensive-reading";
import { annualMonthStoryFixture } from "./annual-month-story-test-fixture";
import { buildAnnualMonthContext } from "./annual-month-context";
import { buildReadingAnnualLifeStories } from "./annual-life-story";
import { buildBriefReadingReport } from "./brief-reading-report";
import { prepareKeyMonthYear } from "./key-month-event-source";
import { buildReadingSynthesis } from "./local-reading-synthesis";
import { buildReadingExplanationIndex } from "./reading-explanation-index";
import { readRelationshipYear, relationshipCalendar, type ReadingTimeSource } from "./reading-relationship-year";
import { freezeCalendarSelection } from "./reading-calendar-selection";
import { buildScopedReadingReport, decodeScopedReadingReport, encodeScopedReadingReport } from "./scoped-reading-report";

async function xiaolin(yearNumber = 2028) {
  const { source, annual, annualDomains, annualEvents } = await annualMonthStoryFixture("male", yearNumber);
  const { revision, assessment, year } = source;
  const annualLifeStories = buildReadingAnnualLifeStories({ revision, assessment, annual, annualDomains, annualEvents });
  const comprehensive = buildBaziComprehensiveReading(revision, assessment);
  const synthesis = buildReadingSynthesis({ revision, assessment, comprehensive, annual });
  const keyMonthYears = [await prepareKeyMonthYear({ revision, assessment, annual, annualDomains, annualEvents, annualLifeStories }, yearNumber, [])];
  const report = buildBriefReadingReport(assessment, annual, {
    sourceRevision: revision, comprehensive, synthesis, annualDomains, annualEvents, annualLifeStories, keyMonthYears
  })!;
  const index = buildReadingExplanationIndex({ revision, assessment, report, synthesis, generatedAt: revision.createdAt });
  const calendar = relationshipCalendar(revision, year, buildAnnualMonthContext(source));
  return { revision, source: { annual, index, calendar, requestedYear: yearNumber, loading: false, error: null } satisfies ReadingTimeSource };
}

let fixture: Awaited<ReturnType<typeof xiaolin>>;
beforeAll(async () => { fixture = await xiaolin(); }, 60_000);

it("archives only the chosen month or all twelve relationship months, without recomputing a past report", async () => {
  const { revision, source } = fixture;
  const year = readRelationshipYear(revision, source, 2028, "locked")!;
  const snow = year.months.find(m => m.label === "大雪月")!;
  const query = { topic: "relationship" as const, year: 2028, branchId: "locked" };
  const input = { index: source.index, createdAt: revision.createdAt, reportId: crypto.randomUUID(), saveAttemptId: crypto.randomUUID() };
  const calendar = freezeCalendarSelection(revision, year, "locked", snow.startInstant)!;
  expect(calendar.months).toHaveLength(1);
  expect(calendar.months[0]?.periods.map(p => p.luck)).toEqual(["辛巳","庚辰"]);
  const report = await buildScopedReadingReport({ ...input, query: { ...query, calendar } });
  const encoded = await encodeScopedReadingReport(report);
  expect((await decodeScopedReadingReport(encoded))?.index.conclusions.map(item => item.text)).toEqual(snow.periods.map(p => p.text));
  expect(report.reading).toContain("年支亥");
  expect(report.reading).toContain("流月甲子");
  expect(report.scope.title).toBe("2028年大雪月感情解读");
  const wrong = structuredClone(calendar);
  wrong.months[0]!.periods.pop();
  await expect(buildScopedReadingReport({ ...input, query: { ...query, calendar: wrong } })).rejects.toThrow();
  await expect(buildScopedReadingReport({ ...input, query: { ...query, year: 2027, calendar } })).rejects.toThrow();
  const full = await buildScopedReadingReport({ ...input, query: { ...query, calendar: freezeCalendarSelection(revision, year, "locked") } });
  expect(full.index.conclusions.filter(item => item.scope.level === "month")).toHaveLength(13);
  expect(full.index.conclusions.filter(item => item.scope.level === "year")).toHaveLength(2);
  expect(full.index.conclusions.every(item => item.domain === "relationship")).toBe(true);
  expect(await decodeScopedReadingReport(await encodeScopedReadingReport(full))).toEqual(full);
  expect(freezeCalendarSelection(revision, { ...year, monthsStatus: "loading" }, "locked")).toBeUndefined();
}, 30_000);

it("keeps all twelve Jie months and each original relationship sentence on the right side of the handover", () => {
  const { revision, source } = fixture;
  const reading = readRelationshipYear(revision, source, 2028, "locked")!;
  expect(reading.monthsStatus).toBe("ready");
  expect(reading.months).toHaveLength(12);
  expect(reading.ganZhi).toBe("戊申");
  expect(reading.periods.map(period => period.ganZhi)).toEqual(["辛巳", "庚辰"]);
  expect(reading.months[0]!.startInstant).toBe(reading.startInstant);
  expect(reading.months.at(-1)!.endExclusiveInstant).toBe(reading.endExclusiveInstant);
  const split = reading.months.find(month => month.label === "大雪月")!;
  expect(split.periods).toHaveLength(2);
  expect(split.periods.map(period => period.dayunGanZhi)).toEqual(["辛巳", "庚辰"]);
  expect(split.periods[0]!.endExclusiveInstant).toBe(reading.periods[1]!.startInstant);
  expect(split.periods[1]!.startInstant).toBe(reading.periods[1]!.startInstant);
  for (const period of split.periods) {
    expect(period.text).toMatch(/如果单身.*有机会认识聊得来的人[\s\S]*主动联系/u);
    expect(period.text).not.toMatch(/订婚|分居|结婚|分开/u);
    expect(period.basis).toMatch(/月支是子.*巳.*没有构成六合或六冲/u);
    expect(period.support).toContain("月干甲对日干辛叫正财。这份读法把正财当作伴侣星，这个月出现了这个字。");
  }
  for (const month of reading.months) for (const period of month.periods) {
    const original = source.index.conclusions.find(item => item.domain === "relationship" && item.scope.level === "month"
      && item.scope.startInstant === period.startInstant && item.scope.endExclusiveInstant === period.endExclusiveInstant)!;
    expect(original.text).toBe(period.text);
  }
});

it("retains personal wording and never fills a gap from the wrong segment, year, branch or chart", () => {
  const { revision, source } = fixture;
  const index = structuredClone(source.index);
  const month = index.conclusions.find(item => item.domain === "relationship" && item.scope.level === "month")!;
  month.origin = "personal"; month.text = "我在这个月记下了自己的原话。";
  const selected = () => readRelationshipYear(revision, { ...source, index }, 2028, "locked")!.months[0]!;
  expect(selected().periods[0]).toMatchObject({ text: month.text, personal: true, support: [] });
  month.scope.branchId = "backward";
  expect(selected().periods).toHaveLength(0);
  expect(selected().gap).toBeTruthy();
  expect(readRelationshipYear(revision, source, 2028, "backward")).toBeNull();
  expect(readRelationshipYear(revision, source, 2029, "locked")?.months).toEqual([]);
  const foreign = { ...revision, id: crypto.randomUUID() };
  expect(readRelationshipYear(foreign, source, 2028, "locked")).toBeNull();
  expect(readRelationshipYear(revision, { ...source, error: "这一年未能读取" }, 2028, "locked")?.monthsStatus).toBe("unavailable");
});

it("keeps the month's partner-star clash even in a quiet year with no matching palace contact", async () => {
  const { revision, source } = await xiaolin(2026);
  const beginning = readRelationshipYear(revision, source, 2026, "locked")!.months[0]!;
  expect(beginning.label).toBe("立春月");
  expect(beginning.periods[0]!.text).toContain("若已有伴侣，两个人在相处上可能有些不合拍");
  expect(beginning.periods[0]!.text).not.toMatch(/分居|分开/u);
  expect(beginning.periods[0]!.basis).toContain("巳和寅没有构成六合或六冲");
  expect(beginning.periods[0]!.support).toContain("出生盘月干的甲是正财，这份读法用它看伴侣。月干庚与甲相冲。");
}, 30_000);

it("reads a whole decade, tying a recurring peach month to that month's independent facts", async () => {
  const checks = [];
  for (let year = 2026; year <= 2035; year++) {
    const { revision, source } = year === 2028 ? fixture : await xiaolin(year);
    const reading = readRelationshipYear(revision, source, year, "locked")!;
    expect(reading.months).toHaveLength(12);
    for (const month of reading.months) {
      const period = month.periods[0]!;
      const peach = ["子", "午"].includes(month.ganZhi[1]!);
      for (const part of month.periods) {
        expect(part.text).not.toMatch(/订婚|婚事|分居|考虑分开|这项线索较弱|独立突出的感情变化|关系定位/u);
        expect(part.text).toBe(source.index.conclusions.find(item => item.stableId.endsWith(`:${part.id}:relationship`))!.text);
      }
      checks.push({ year, label: month.label, peach, period });
    }
  }
  expect(checks).toHaveLength(120);
  const peach = checks.filter(item => item.peach);
  expect(peach).toHaveLength(20);
  expect(peach.filter(item => item.period.text.includes("感情上却没看出特别的变化"))).toHaveLength(12);
  const split = checks.filter(({ year, label }) =>
    ([2026, 2031].includes(year) && label === "立冬月") || ([2028, 2033].includes(year) && label === "立秋月"));
  expect(split).toHaveLength(4);
  for (const { period } of split) {
    expect(period.text).toMatch(/具体安排却未必合拍|想法却未必一样/u);
    expect(period.support?.length).toBeGreaterThan(0);
  }
  const winter = split[0]!.period;
  expect(winter.support).toEqual(["出生盘月干的甲是正财，这份读法用它看伴侣。月干己与甲相合。"]);
  expect(winter.basis).toContain("巳和亥是六冲");
  const snow = peach.filter(item => item.label === "大雪月");
  expect(snow[0]!.period.text).toContain("不合拍");
  expect(snow[1]!.period.text).toContain("感情上却没看出特别的变化");
  expect(snow[2]!.period.text).toContain("主动联系");
}, 90_000);
