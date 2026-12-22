import { render, screen, within } from "@testing-library/react";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { describe, expect, it } from "vitest";
import { classicalChartCases, matchingClassicalCases } from "../lib/classical-chart-cases";
import { exampleBirthInput } from "../lib/example-birth-input";
import { ReadingClassicalCases } from "./reading-classical-cases";

async function chart(date: string) {
  const facts = await calculateChart({ ...exampleBirthInput, date }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...facts, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-01T12:00:00Z" });
}

describe("与本盘相似的古例", () => {
  it("shows the source and differences next to actual matching positions in the introductory sample", async () => {
    render(<ReadingClassicalCases revision={await chart("1995-08-18")} />);
    expect(screen.getByRole("heading", { name: "姜应熊的命盘" })).toBeTruthy();
    expect(screen.getByText("月柱甲申、日柱辛巳相同。")).toBeTruthy();
    expect(screen.getByText(/都以日柱的“辛”为日主.*“甲”.*都叫正财/)).toBeTruthy();
    const table = within(screen.getByRole("table", { name: "这张盘与姜应熊的四柱对照" }));
    expect(table.getAllByRole("row").slice(1).map(row => row.textContent)).toEqual([
      "年柱乙亥乙酉不同", "月柱甲申甲申相同", "日柱辛巳辛巳相同", "时柱壬辰丙申不同"
    ]);
    expect(screen.getByRole("link", { name: /卷617/ }).getAttribute("href")).toContain("第617卷#六辛日申時斷");
    expect(screen.getByText(/人名后列年柱和月柱.*辛巳日丙申时/)).toBeTruthy();
  });

  it("ranks a four-position match before two-position matches and names the limits", async () => {
    const revision = await chart("1995-08-25");
    const matches = matchingClassicalCases(revision);
    expect(matches[0]?.example.name).toBe("姜金和");
    expect(matches[0]?.same.map(row => row.historical)).toEqual(["乙亥", "甲申", "戊子", "丙辰"]);
    expect(matches.find(match => match.example.name === "王良桂")?.same.map(row => row.position)).toEqual(["day", "hour"]);
    render(<ReadingClassicalCases revision={revision} />);
    expect(screen.getByRole("heading", { name: "姜金和的命盘" })).toBeTruthy();
    expect(screen.getByText(/即使八个字都一样/)).toBeTruthy();
  });

  it.each(["unknown_hour", "date_only"] as const)("omits placeholder hours for %s in both lookup and comparison", async precision => {
    const revision = await chart("1995-08-25");
    const unknown = { ...revision, input: { ...revision.input, time: null, timePrecision: precision } };
    const matches = matchingClassicalCases(unknown);
    expect(matches[0]?.same).toHaveLength(3);
    expect(matches.some(match => match.example.name === "王良桂")).toBe(false);
    render(<ReadingClassicalCases revision={unknown} />);
    const table = within(screen.getByRole("table", { name: "这张盘与姜金和的四柱对照" }));
    expect(table.getByRole("row", { name: /时柱/ }).textContent).toBe("时柱时辰不详丙辰未比较");
  });

  it("does not manufacture a match from a single shared pillar, partial words or different positions", async () => {
    render(<ReadingClassicalCases revision={await chart("2000-01-01")} />);
    expect(screen.getByText(/暂时没有找到两柱都对得上/)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("keeps four valid sexagenary pairs and a precise locator for each entry", () => {
    const stems = "甲乙丙丁戊己庚辛壬癸";
    const branches = "子丑寅卯辰巳午未申酉戌亥";
    const pairs = Array.from({ length: 60 }, (_, index) => stems[index % 10]! + branches[index % 12]!);
    for (const example of classicalChartCases) {
      expect(example.pillars.every(pillar => pairs.includes(pillar))).toBe(true);
      expect(example.source.url).toMatch(/#(六|page=\d+)/);
    }
  });
});
