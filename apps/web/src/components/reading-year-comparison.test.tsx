import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { buildBaziComprehensiveReading } from "../../../../packages/bazi-interpretation/src/comprehensive-reading";
import { annualMonthStoryFixture } from "../lib/annual-month-story-test-fixture";
import { buildReadingAnnualLifeStories } from "../lib/annual-life-story";
import { buildBriefReadingReport } from "../lib/brief-reading-report";
import { buildReadingSynthesis } from "../lib/local-reading-synthesis";
import { buildReadingExplanationIndex } from "../lib/reading-explanation-index";
import { buildMainRouteReading, type MainRouteRange } from "../lib/main-route-reading";
import { comparisonYears, handoverSentence, matchingSummary, nearestComparison, yearIntroduction } from "../lib/reading-year-comparison";
import { ReadingMainRouteCard } from "./reading-main-route-card";

async function example() {
  const { source, annual, annualDomains, annualEvents } = await annualMonthStoryFixture("male", 2026);
  const { revision, assessment } = source;
  const annualLifeStories = buildReadingAnnualLifeStories({ revision, assessment, annual, annualDomains, annualEvents });
  const comprehensive = buildBaziComprehensiveReading(revision, assessment);
  const synthesis = buildReadingSynthesis({ revision, assessment, comprehensive, annual });
  const report = buildBriefReadingReport(assessment, annual, { sourceRevision: revision, comprehensive, synthesis,
    annualDomains, annualEvents, annualLifeStories })!;
  const index = buildReadingExplanationIndex({ revision, assessment, report, synthesis, generatedAt: revision.createdAt });
  return { revision, annual, index };
}

let fixture: Awaited<ReturnType<typeof example>>;
beforeAll(async () => { fixture = await example(); }, 60_000);
afterEach(cleanup);
const modelFor = (selectedYear = 2026, range: MainRouteRange = "year") => buildMainRouteReading({
  revision: fixture.revision, annual: fixture.annual, explanationIndex: fixture.index, selectedYear, range
});

describe("小林的年度对照", () => {
  it("keeps each year, original words and the precise transition, including the last year", () => {
    const { annual, index } = fixture;
    const model = modelFor();
    const years = comparisonYears(model, annual, index);
    expect(years.map(y => y.year)).toEqual(Array.from({length: 10}, (_, i) => 2026 + i));
    expect(yearIntroduction(years[0]!)).toContain("主要看工作");
    expect(handoverSentence(years[2]!)).toContain("2028年12月21日 04:58（北京时间），从辛巳大运转入庚辰大运");
    expect(years[2]!.segments.map(s => s.luck)).toEqual(["辛巳", "庚辰"]);
    expect(years[2]!.segments[0]!.passages.relationship!.item.evidence.annualExplanation).toContain("辛冲乙");
    expect(years[2]!.segments[1]!.passages.relationship!.item.evidence.annualExplanation).toContain("庚冲甲");
    expect(matchingSummary(years[2]!, years[3]!, "wealth")).toBe(false);
    expect(yearIntroduction(years[3]!, years[2]!)).toBe("2028年讲的是谁先垫钱，2029年要看共同开销怎么分。");
    expect(yearIntroduction(years[4]!, years[3]!)).toContain("合伙挣的钱自己能拿多少");
    expect(yearIntroduction(years[5]!, years[4]!)).toContain("多做的那份工有没有额外报酬");
    expect(nearestComparison(years, 2026)?.year).toBe(2027);
    expect(nearestComparison(years, 2035)?.year).toBe(2034);
    expect(nearestComparison([years[0]!, years[2]!], 2026)).toBeUndefined();
    expect(comparisonYears(modelFor(2027, "three_years"), annual, index).map(y => y.year)).toEqual([2027,2028,2029]);
    expect(comparisonYears(model, { ...annual, revisionId: crypto.randomUUID() }, index)).toEqual([]);
    expect(comparisonYears(model, annual, structuredClone(index))).toEqual([]);
    expect(comparisonYears({ ...model, selectedBranchId: null }, annual, index)).toEqual([]);
  });

  it("keeps the comparison inline and opens a chosen year without changing the source dates", async () => {
    const { annual, index } = fixture;
    const onYearChange = vi.fn();
    render(<ReadingMainRouteCard model={modelFor(2028)} caseName="小林" index={index} annual={annual}
      range="year" years={annual.years.map(y => y.year)} onYearChange={onYearChange} onRangeChange={vi.fn()}
      onOpenPeriods={vi.fn()} onBranchChange={vi.fn()} onOpenYear={vi.fn()} />);
    expect(screen.queryByRole("combobox", { name: "与哪一年对照" })).toBeNull();
    fireEvent.click(screen.getByText("和 2027 年比一比"));
    fireEvent.change(await screen.findByRole("combobox", { name: "与哪一年对照" }), { target: { value: "2029" } });
    const comparison = within(screen.getByRole("region", { name: "2028年与2029年对照" }));
    expect(comparison.getByText(/从辛巳大运转入庚辰大运/)).toBeTruthy();
    fireEvent.click(comparison.getByText("对照两年的感情依据"));
    await waitFor(() => expect(comparison.getAllByRole("button", { name: "庚冲甲" }).length).toBeGreaterThan(0));
    expect(onYearChange).not.toHaveBeenCalled();
    fireEvent.click(comparison.getByRole("button", { name: "读 2029 年的原文 →" }));
    expect(onYearChange).toHaveBeenCalledExactlyOnceWith(2029);
  });
});
