import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { canonicalizeStrengthTenGod, TEN_GOD_NAMES, TEN_GOD_PILLAR_POSITIONS, type TenGodName } from "@hakimi/bazi-interpretation";
import { storedRevisionRecordSchema, type RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { buildBaziComprehensiveReading } from "../../../../packages/bazi-interpretation/src/comprehensive-reading";
import type { NatalUsefulGuidance } from "../../../../packages/bazi-interpretation/src/natal-useful-guidance";
import { exampleBirthInput } from "../lib/example-birth-input";
import { buildTenGodChartReading, formatTenGodChartReadingMarkdown, TEN_GOD_CHART_UNAVAILABLE } from "../lib/ten-god-chart-reading";
import { TenGodChartReading } from "./ten-god-chart-reading";

async function revisionFor(date: string): Promise<RevisionRecord> {
  const chart = await calculateChart({ ...exampleBirthInput, date }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...chart, id: crypto.randomUUID(), caseId: crypto.randomUUID(),
    schemaVersion: "1.0.0", revisionNumber: 1, createdAt: "2026-12-01T00:00:00Z" });
}

let revision: RevisionRecord, other: RevisionRecord, guidance: NatalUsefulGuidance;
beforeAll(async () => {
  [revision, other] = await Promise.all([revisionFor(exampleBirthInput.date), revisionFor("1995-05-18")]);
  guidance = buildBaziComprehensiveReading(revision, buildBaziPreliminaryAssessment(revision)).usefulGuidance!;
});

function selectGod(name: TenGodName) {
  const button = within(screen.getByRole("group", { name: "选择十神" })).getByRole("button", { name: new RegExp("^" + name) });
  fireEvent.click(button);
  expect(button.getAttribute("aria-pressed")).toBe("true");
}

describe("本盘的十神", () => {
  it("maps all ten buttons to the actual stems and every hidden occurrence and copies the same reading into the report", () => {
    render(<TenGodChartReading revision={revision} guidance={guidance} />);
    const chart = buildTenGodChartReading(revision, guidance);
    const saved = formatTenGodChartReadingMarkdown(revision, guidance);
    expect(screen.getAllByRole("button")).toHaveLength(10);
    expect(screen.getByRole("button", { name: chart.initial }).getAttribute("aria-pressed")).toBe("true");
    for (const name of TEN_GOD_NAMES) {
      selectGod(name);
      const item = chart.items.find(item => item.name === name)!;
      const heading = screen.getByRole("heading", { level: 4 }).textContent!;
      expect(saved).toContain("### " + heading);
      expect(screen.getByText(item.explain)).toBeTruthy();
      expect(saved).toContain(item.explain);
      const selected = screen.getByRole("heading", { level: 4 }).parentElement!;
      const details = selected.querySelector("details");
      let count = 0;
      for (const pos of TEN_GOD_PILLAR_POSITIONS) {
        const pillar = revision.facts.pillars[pos];
        const title = pillar.label + " · " + pillar.ganZhi;
        const visible = pos !== "day" && !!pillar.stemTenGod && canonicalizeStrengthTenGod(pillar.stemTenGod) === name;
        const hidden = pillar.hiddenStems.filter((_, i) => canonicalizeStrengthTenGod(pillar.branchTenGods[i]!) === name);
        const expected = visible || hidden.length > 0;
        expect(!!within(selected).queryByRole("heading", { name: title })).toBe(expected);
        if (expected) {
          count++;
          const source = [...details!.querySelectorAll("p")].find(p => p.textContent?.startsWith(title))!.textContent;
          if (visible) expect(source).toContain("写在天干上的" + pillar.stem);
          for (const stem of hidden) expect(source).toContain(pillar.branch + "中藏" + stem);
          expect(saved).toContain(item.positions.find(p => p.title === title)!.scene);
        }
      }
      expect(!!details).toBe(count > 0);
      if (!count) {
        expect(selected.textContent).toContain("没有见到");
        expect(within(selected).queryByText("在这张盘里怎么起作用")).toBeNull();
      }
      if (item.balance) expect(saved).toContain(item.balance);
      if (item.role) {
        expect(saved).toContain(item.role);
        expect(screen.getByText(item.role)).toBeTruthy();
      }
    }
  });

  it.each(["unknown_hour", "date_only"] as const)("excludes the stored hour probe when the input precision is %s", precision => {
    const partial = { ...revision, input: { ...revision.input, time: null, timePrecision: precision } };
    render(<TenGodChartReading revision={partial} guidance={guidance} />);
    expect(screen.getByText(/出生时辰未确定/)).toBeTruthy();
    const chart = buildTenGodChartReading(partial, guidance);
    for (const item of chart.items) {
      selectGod(item.name);
      expect(screen.queryByRole("heading", { name: /^时柱/ })).toBeNull();
      expect(item.judgment).toBeUndefined();
    }
    expect(formatTenGodChartReadingMarkdown(partial, guidance)).not.toContain("**时柱");
  });

  it("recognizes which partner is hidden and retains the sensitivity disagreement in the actual example", () => {
    const chart = buildTenGodChartReading(revision, guidance);
    const wealth = chart.items.find(item => item.name === "正财")!;
    expect(wealth.explain).toContain("甲木是这张盘的正财。它写在月柱的天干上，也藏在年柱的地支里。");
    expect(wealth.role).toContain("甲正财和壬伤官、癸食神");
    expect(wealth.role).toContain("癸食神只藏在地支里");
    expect(wealth.balance).toContain("换一种方法衡量强弱");
    expect(chart.items.find(item => item.name === "比肩")?.present).toBe(false);
    expect(chart.items.find(item => item.name === "七杀")?.role).toBeNull();
  });

  it("opens the conditions for the current chart only and switches selections when a different chart opens", () => {
    const view = render(<TenGodChartReading revision={revision} guidance={guidance} />);
    const entry = guidance.entries.find(item => item.presence !== "absent" && item.conditions.length > 0)!;
    selectGod(entry.tenGod as TenGodName);
    const details = screen.getByText("看" + entry.tenGod + "的判断依据").closest("details")!;
    expect(details.open).toBe(false);
    fireEvent.click(details.querySelector("summary")!);
    expect(details.open).toBe(true);
    expect(within(details).getByText(entry.judgment)).toBeTruthy();
    expect(within(details).getByText(entry.conditions[0]!)).toBeTruthy();
    expect(formatTenGodChartReadingMarkdown(revision, guidance)).toContain(entry.conditions[0]!);
    for (const binding of [{ revisionId: other.id }, { chartResultHash: other.manifest.resultHash }, { includeHour: false }]) {
      const mismatched = { ...guidance, sourceBinding: { ...guidance.sourceBinding, ...binding } };
      expect(formatTenGodChartReadingMarkdown(revision, mismatched)).not.toContain(entry.judgment);
    }
    view.rerender(<TenGodChartReading revision={other} guidance={guidance} />);
    expect(screen.queryByText(entry.judgment)).toBeNull();
    const second = buildTenGodChartReading(other);
    expect(screen.getByRole("button", { name: second.initial }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(second.introduction)).toBeTruthy();
  });

  it("shows a readable fallback instead of reporting absence for inconsistent source facts", () => {
    const broken = structuredClone(revision);
    broken.facts.pillars.month.hiddenStems = [];
    render(<TenGodChartReading revision={broken} />);
    expect(screen.getByRole("status").textContent).toBe(TEN_GOD_CHART_UNAVAILABLE);
    expect(formatTenGodChartReadingMarkdown(broken)).toContain(TEN_GOD_CHART_UNAVAILABLE);
  });
});
