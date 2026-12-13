import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { canonicalizeStrengthTenGod, TEN_GOD_NAMES, TEN_GOD_PILLAR_POSITIONS } from "@hakimi/bazi-interpretation";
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

describe("本盘的十神", () => {
  it("places every visible and hidden stem in its own pillar, in the original order", () => {
    render(<TenGodChartReading revision={revision} guidance={guidance} />);
    const chart = buildTenGodChartReading(revision, guidance);
    const saved = formatTenGodChartReadingMarkdown(revision, guidance);
    const table = screen.getByRole("table", { name: "命盘里的天干和藏干" });
    const rows = within(table).getAllByRole("row");
    expect(within(table).getAllByRole("columnheader").map(node => node.textContent)).toEqual(["年柱", "月柱", "日柱", "时柱"]);
    expect(table.querySelector('[aria-expanded="true"]')).toBeNull();
    for (const [i, position] of TEN_GOD_PILLAR_POSITIONS.entries()) {
      const pillar = revision.facts.pillars[position];
      const god = position === "day" ? "日主" : canonicalizeStrengthTenGod(pillar.stemTenGod);
      const stem = within(rows[1]!.children[i + 1] as HTMLElement).getByRole("button", { name: `${pillar.label}天干${pillar.stem}，${god}` });
      const hidden = within(rows[3]!.children[i + 1] as HTMLElement).getAllByRole("button");
      expect(hidden).toHaveLength(pillar.hiddenStems.length);
      expect(rows[2]!.children[i + 1]!.textContent).toBe(pillar.branch);
      hidden.forEach((button, idx) => expect(button.getAttribute("aria-label")).toBe(
        `${pillar.label}${pillar.branch}中第${idx + 1}个藏干${pillar.hiddenStems[idx]}，${canonicalizeStrengthTenGod(pillar.branchTenGods[idx]!)}`
      ));
      const slots = [chart.pillars[i]!.visible, ...chart.pillars[i]!.hidden];
      [stem, ...hidden].forEach((button, idx) => {
        fireEvent.click(button);
        const spot = slots[idx]!;
        const panel = document.getElementById(button.getAttribute("aria-controls")!)!;
        expect(panel.querySelector("h4")).toBe(document.activeElement);
        expect(document.activeElement?.textContent).toBe(spot.title);
        expect(table.querySelectorAll('[aria-expanded="true"]')).toHaveLength(1);
        expect(button.getAttribute("aria-expanded")).toBe("true");
        expect(panel.textContent).toContain(spot.location);
        expect(panel.textContent).toContain(spot.derivation);
        expect(table.querySelector(".ten-god-reference")?.textContent).toBe(spot.name === "日主" ? undefined : "日主·对照");
        expect(saved).toContain(spot.location);
        expect(saved).toContain(spot.derivation);
        fireEvent.click(within(panel).getByRole("button", { name: "回到这个字" }));
        expect(document.activeElement).toBe(button);
        expect(panel.hidden).toBe(true);
      });
    }

    const missing = screen.getByText("本盘没出现的十神").closest("details")!;
    expect(missing.open).toBe(false);
    fireEvent.click(missing.querySelector("summary")!);
    for (const name of TEN_GOD_NAMES) {
      const item = chart.items.find(entry => entry.name === name)!;
      expect(Boolean(within(missing).queryByText(name, { selector: "dt" }))).toBe(!item.present);
      expect(saved).toContain(item.explain);
    }
  });

  it("preserves the originating stem when entering directly and backs out one step at a time", () => {
    const onClose = vi.fn();
    render(<TenGodChartReading revision={revision} initialPosition="month" onClose={onClose} />);
    const heading = screen.getByRole("heading", { name: "月干甲 · 正财" });
    expect(document.activeElement).toBe(heading);
    fireEvent.keyDown(heading, { key: "Escape" });
    const original = screen.getByRole("button", { name: "月柱天干甲，正财" });
    expect(document.activeElement).toBe(original);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(original, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("follows the selected relation to the exact hidden stems, and reads the other end of the same pair", () => {
    render(<TenGodChartReading revision={revision} initialPosition="month" />);
    const chart = screen.getByRole("table");
    const marked = () => Array.from(chart.querySelectorAll("[data-connection-target]"), b => b.getAttribute("aria-label"));
    const pick = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));
    expect(screen.queryByText("本盘没出现的十神")).toBeNull();
    expect(screen.getByRole("button", { name: /木在地支有根/ }).getAttribute("aria-expanded")).toBe("true");
    pick(/木在地支有根/);
    expect(marked()).toEqual([]);
    pick(/木在地支有根/);
    expect(marked()).toEqual(["年柱亥中第2个藏干甲，正财", "时柱辰中第2个藏干乙，偏财"]);
    pick(/伤官生财/);
    expect(marked()).toEqual(["时柱天干壬，伤官"]);
    expect(screen.getByRole("list").querySelector("[data-current] p")?.textContent).toContain("时干壬水（伤官）生月干甲木（正财）");
    pick(/^时柱天干壬/);
    pick(/伤官生财/);
    expect(marked()).toEqual(["年柱天干乙，偏财", "月柱天干甲，正财"]);
    pick(/^年柱地支亥/);
    const clash = screen.getByRole("button", { name: /六冲/ });
    fireEvent.click(clash);
    expect(marked()).toEqual(["日柱地支巳，属火"]);
    expect(screen.getByRole("list").textContent).not.toMatch(/三合|三刑|未见|还差/);
    fireEvent.keyDown(clash, { key: "Escape" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "年柱地支亥，属水" }));
    expect(marked()).toEqual([]);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("keeps the selected hidden index when going directly from one sibling to another", () => {
    const view = render(<TenGodChartReading revision={revision} initialPosition="year" initialHidden={1} />);
    expect(screen.getByRole("heading", { name: "年支亥里的甲 · 正财" })).toBe(document.activeElement);
    expect(screen.getByRole("list").textContent).toContain("月柱天干也写着“甲”");
    view.rerender(<TenGodChartReading revision={revision} initialPosition="year" initialHidden={0} />);
    expect(screen.getByRole("heading", { name: "年支亥里的壬 · 伤官" })).toBe(document.activeElement);
    expect(screen.getByRole("list").textContent).toContain("时柱天干也写着“壬”");
    view.rerender(<TenGodChartReading revision={revision} initialPosition="hour" initialHidden={2} />);
    expect(screen.getByRole("list").textContent).toContain("食神生财");
    expect(screen.getByRole("list").textContent).not.toMatch(/透出|未见|没有/);
  });

  it.each(["unknown_hour", "date_only"] as const)("omits the hour column and its interpretations with %s", precision => {
    const partial = { ...revision, input: { ...revision.input, time: null, timePrecision: precision } };
    render(<TenGodChartReading revision={partial} guidance={guidance} initialPosition="hour" />);
    expect(screen.getByText(/出生时辰未确定/)).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "时柱" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^时柱/ })).toBeNull();
    expect(screen.getByText("已知三柱里没出现的十神")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "回到这个字" })).toBeNull();
    expect(buildTenGodChartReading(partial, guidance).items.every(item => !item.judgment)).toBe(true);
    expect(formatTenGodChartReadingMarkdown(partial, guidance)).not.toContain("**时柱");
  });

  it("keeps the original calculation context behind a disclosure and clears it when the chart changes", () => {
    const view = render(<TenGodChartReading revision={revision} guidance={guidance} initialPosition="month" />);
    const chart = buildTenGodChartReading(revision, guidance);
    const wealth = chart.items.find(item => item.name === "正财")!;
    expect(wealth.explain).toContain("甲木是这张盘的正财。它写在月柱的天干上，也藏在年柱的地支里。");
    expect(wealth.role).toContain("甲正财和壬伤官、癸食神");
    expect(wealth.role).toContain("癸食神只藏在地支里");
    expect(wealth.balance).toContain("换一种方法衡量强弱");
    const disclosure = screen.getByText("看正财的完整解读").closest("details")!;
    expect(disclosure.open).toBe(false);
    fireEvent.click(disclosure.querySelector("summary")!);
    for (const paragraph of [wealth.role!, wealth.balance!, wealth.judgment!, ...wealth.conditions]) {
      expect(within(disclosure).getByText(paragraph)).toBeTruthy();
      expect(formatTenGodChartReadingMarkdown(revision, guidance)).toContain(paragraph);
    }
    for (const binding of [{ revisionId: other.id }, { chartResultHash: other.manifest.resultHash }, { includeHour: false }]) {
      const mismatched = { ...guidance, sourceBinding: { ...guidance.sourceBinding, ...binding } };
      expect(formatTenGodChartReadingMarkdown(revision, mismatched)).not.toContain(wealth.judgment);
    }
    view.rerender(<TenGodChartReading revision={{ ...other, id: revision.id }} guidance={guidance} />);
    expect(screen.queryByText(wealth.judgment!)).toBeNull();
    expect(screen.queryByRole("button", { name: "回到这个字" })).toBeNull();
  });

  it("shows a readable fallback for inconsistent source facts", () => {
    const broken = structuredClone(revision);
    broken.facts.pillars.month.hiddenStems = [];
    render(<TenGodChartReading revision={broken} />);
    expect(screen.getByRole("status").textContent).toBe(TEN_GOD_CHART_UNAVAILABLE);
    expect(formatTenGodChartReadingMarkdown(broken)).toContain(TEN_GOD_CHART_UNAVAILABLE);
  });
});
