import { fireEvent, render, screen, within } from "@testing-library/react";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { describe, expect, it } from "vitest";
import { exampleBirthInput } from "../lib/example-birth-input";
import { natalPillarsMarkdown } from "../lib/natal-chart-pillars";
import { natalRelationsMarkdown, readNatalRelations } from "../lib/natal-chart-relations";
import { ReadingChartTopics } from "./reading-chart-topics";
import { ReadingReportText } from "./reading-report-text";

async function fixture(date: string) {
  const result = await calculateChart({ ...exampleBirthInput, date }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...result, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-01T12:00:00Z" });
}

describe("出生时的命盘", () => {
  it("reads the actual four pillars and shows how the same two stems yield a ten-god name", async () => {
    render(<ReadingChartTopics revision={await fixture("1995-08-18")} sample="intro" />);
    expect(screen.getByText("年柱乙亥、月柱甲申、日柱辛巳、时柱壬辰。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "四柱、阴阳与五行" }));
    expect(await screen.findByText(/日柱是辛巳.*日主.*属金，属阴/)).toBeTruthy();
    expect(screen.getByText(/辛金克甲木，两字一阴一阳.*正财/)).toBeTruthy();
    expect(screen.getByText(/申.*月支.*月令/)).toBeTruthy();
    expect(screen.getByText(/四柱表面的八个字，木2、火1、土1、金2、水2/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "干支的合冲刑害" }));
    const pairs = within(await screen.findByRole("list", { name: "已成的干支组合" }));
    expect(pairs.getByText("年支亥、日支巳：地支六冲。")).toBeTruthy();
    expect(pairs.getByText("月支申、日支巳：地支六合。")).toBeTruthy();
    expect(screen.queryByText(/辛金克甲木/)).toBeNull();
  });

  it("projects a full three-harmony fact onto the known three pillars when the hour is uncertain", async () => {
    const chart = await fixture("1995-08-25");
    expect(readNatalRelations(chart)).toContainEqual(expect.objectContaining({ label: "地支三合", missing: "", locations: "月支申、日支子、时支辰" }));
    for (const precision of ["date_only", "unknown_hour"] as const) {
      const unknown = { ...chart, input: { ...chart.input, time: null, timePrecision: precision } };
      const reading = readNatalRelations(unknown)!;
      expect(reading).toContainEqual(expect.objectContaining({ label: "地支三合", missing: "辰", locations: "月支申、日支子" }));
      expect(reading.every(row => !row.locations.includes("时"))).toBe(true);
      const text = natalPillarsMarkdown(unknown);
      expect(text).toContain("时柱留空");
      expect(text).toContain("已知三柱表面的六个字");
      expect(text).not.toContain("时柱丙辰");
    }
  });

  it("lists both chapters in new saved text and displays only the chapters actually in older text", async () => {
    const chart = await fixture("1995-08-25");
    const newText = [natalPillarsMarkdown(chart), natalRelationsMarkdown(chart)].join("\n\n");
    const view = render(<ReadingReportText text={newText} />);
    const navigation = within(screen.getByRole("navigation", { name: "通读报告章节" }));
    fireEvent.click(navigation.getByRole("link", { name: "出生盘里的干支关系" }));
    expect(screen.getByText(/月支申、日支子、时支辰：地支三合/)).toBeTruthy();
    view.rerender(<ReadingReportText text={"## 主报告\n\n当时写下的原文。"} />);
    expect(screen.getByText("当时写下的原文。")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "出生盘里的干支关系" })).toBeNull();
  });
});
