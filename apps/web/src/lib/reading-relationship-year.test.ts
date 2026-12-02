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
    expect(period.text).toMatch(/认识、联系或现有关系发展更突出[\s\S]*主动联系[\s\S]*线索较弱/u);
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
  expect(beginning.periods[0]!.text).toContain("相处安排有调整信号，结束关系的依据较弱");
  expect(beginning.periods[0]!.basis).toContain("巳和寅没有构成六合或六冲");
  expect(beginning.periods[0]!.support).toContain("出生盘月干的甲是正财，这份读法用它看伴侣。月干庚与甲相冲。");
}, 30_000);
