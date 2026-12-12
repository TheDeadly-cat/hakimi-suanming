import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { buildBaziComprehensiveReading } from "../../../../packages/bazi-interpretation/src/comprehensive-reading";
import { annualMonthStoryFixture } from "../lib/annual-month-story-test-fixture";
import { buildReadingAnnualLifeStories } from "../lib/annual-life-story";
import { buildBriefReadingReport } from "../lib/brief-reading-report";
import { buildReadingSynthesis } from "../lib/local-reading-synthesis";
import { buildReadingExplanationIndex } from "../lib/reading-explanation-index";
import { buildMainRouteReading, type MainRouteRange } from "../lib/main-route-reading";
import { comparisonClues, comparisonYears, handoverSentence, matchingSummary, nearestComparison, yearIntroduction } from "../lib/reading-year-comparison";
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
    expect(screen.getByText("和 2029 年比一比")).toBeTruthy();
    expect(screen.queryByText("和 2027 年比一比")).toBeNull();
    expect(comparison.getByRole("button", { name: /2028年交运前，辛巳大运 · 辛冲乙/ })).toBeTruthy();
    expect(comparison.getByRole("button", { name: /2028年交运后，庚辰大运 · 庚冲甲/ })).toBeTruthy();
    expect(comparison.getByText(/从辛巳大运转入庚辰大运/)).toBeTruthy();
    fireEvent.click(comparison.getByText("对照两年的感情依据"));
    await waitFor(() => expect(comparison.getAllByRole("button", { name: "庚冲甲" }).length).toBeGreaterThan(0));
    expect(comparison.getAllByText(/日柱辛巳，下面的/)).toHaveLength(1);
    expect(comparison.getAllByText(/到了2028年/)).toHaveLength(2);
    expect(comparison.getByText(/到了2029年/)).toBeTruthy();
    expect(onYearChange).not.toHaveBeenCalled();
    fireEvent.click(comparison.getByRole("button", { name: "读 2029 年的原文 →" }));
    expect(onYearChange).toHaveBeenCalledExactlyOnceWith(2029);
  });
  it("shows only verified differences from the requested year or its actual luck period", () => {
    const { annual, index } = fixture;
    const years = comparisonYears(modelFor(), annual, index);
    const work = comparisonClues(years[0]!, "career", index);
    expect([...work[0]!.clues.values()].map(v => v.label)).toContain("流年天干丙 · 正官");
    const money = comparisonClues(years[2]!, "wealth", index);
    expect([...money[0]!.clues.values()].map(v => v.label)).toEqual(["申中藏庚 · 劫财", "流年天干戊 · 正印"]);
    expect([...money[1]!.clues.keys()]).toEqual([...money[0]!.clues.keys()]);
    const handover = years[2]!;
    const wrongLuck = { ...handover, segments: handover.segments.map(s => ({ ...s, luck: "壬午" })) };
    for (const { clues } of comparisonClues(wrongLuck, "relationship", index)) {
      expect([...clues.values()].some(v => v.label.includes("大运"))).toBe(false);
    }
    const unbound = { ...handover, year: 2029 };
    expect(comparisonClues(unbound, "relationship", index).every(row => !row.clues.size)).toBe(true);
    expect(comparisonClues(handover, "career", structuredClone(index)).every(row => !row.clues.size)).toBe(true);
    expect(comparisonClues(years[0]!, "wealth", index)[0]!.clues.size).toBe(0);
  });
  it("offers a date explanation only on the bound live chart", () => {
    const { annual, revision, index } = fixture;
    const props = { model: modelFor(2028), annual, index, caseName: "小林", range: "year" as const,
      years: annual.years.map(y => y.year), onYearChange: vi.fn(), onRangeChange: vi.fn(),
      onOpenPeriods: vi.fn(), onBranchChange: vi.fn(), onOpenYear: vi.fn() };
    const view = render(<ReadingMainRouteCard {...props} revision={revision} />);
    const name = /2028年12月21日 04:58，查看庚辰大运的交运日期怎么算/;
    expect(screen.getByRole("button", { name }).getAttribute("aria-haspopup")).toBe("dialog");
    view.rerender(<ReadingMainRouteCard {...props} revision={{ ...revision, id: crypto.randomUUID() }} />);
    expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.getByText(/从辛巳大运转入庚辰大运/)).toBeTruthy();
  });
});
