import { fireEvent, render, screen, within } from "@testing-library/react";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { describe, expect, it } from "vitest";
import { exampleBirthInput } from "../lib/example-birth-input";
import { ReadingClassicalTexts } from "./reading-classical-texts";

async function chart(date: string) {
  const facts = await calculateChart({ ...exampleBirthInput, date }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...facts, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-01T12:00:00Z" });
}

describe("跟着古书读本盘", () => {
  it("opens the matching seasonal passage, practices on the actual day pillar and changes books", async () => {
    render(<ReadingClassicalTexts revision={await chart("1995-08-18")} />);
    fireEvent.click(screen.getByRole("button", { name: "《穷通宝鉴》" }));
    expect(await screen.findByText(/按辛日、申月，翻到.*三秋辛金/)).toBeTruthy();
    expect(screen.getByText(/时柱上写着“壬”/)).toBeTruthy();
    expect(screen.getByText("壬水为尊，甲戊酌用可也。").closest("blockquote")).toBeTruthy();
    expect(screen.getByRole("link", { name: "CC BY-SA 4.0" }).getAttribute("href")).toContain("creativecommons.org/licenses/by-sa/4.0");
    expect(screen.getByRole("link", { name: /读〈三秋辛金〉/ }).getAttribute("href")).toMatch(/oldid=2294674#三秋辛金/);
    let exercise = within(screen.getByRole("group", { name: /哪个字是日主/ }));
    fireEvent.click(exercise.getByRole("button", { name: "巳" }));
    expect(exercise.getByRole("status").textContent).toContain("“巳”是日支");
    fireEvent.click(exercise.getByRole("button", { name: "辛" }));
    expect(exercise.getByRole("status").textContent).toContain("日主就是“辛”");
    fireEvent.click(screen.getByRole("button", { name: "《滴天髓阐微》" }));
    expect(screen.queryByText(/按辛日、申月，翻到/)).toBeNull();
    expect(screen.queryByText("壬水为尊，甲戊酌用可也。")).toBeNull();
    expect(screen.getByText(/申里藏着庚、壬、戊.*时柱的“壬”/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /滴天髓阐微·通神论/ }).getAttribute("href")).toContain("oldid=2600158#十五、月令");
    expect(screen.getByRole("link", { name: /十七〈衰旺〉/ }).getAttribute("href")).toContain("oldid=2600158#十七、衰旺");
    exercise = within(screen.getByRole("group", { name: /哪个字是月令/ }));
    expect(exercise.getByRole("status").textContent).toBe("");
    fireEvent.click(exercise.getByRole("button", { name: "申" }));
    expect(exercise.getByRole("status").textContent).toContain("月令就是“申”");
  });

  it.each([
    ["1995-08-16", "一个季节"],
    ["1995-09-11", "月内不同节气"],
    ["2000-01-21", "相邻月份"]
  ])("preserves the scope of the passage for %s", async (date, expected) => {
    render(<ReadingClassicalTexts revision={await chart(date)} />);
    fireEvent.click(screen.getByRole("button", { name: "《穷通宝鉴》" }));
    expect(await screen.findByText(new RegExp(expected))).toBeTruthy();
  });

  it("binds the passage to a different person's day stem and suppresses an unknown hour in both books", async () => {
    const revision = await chart("1995-08-25");
    render(<ReadingClassicalTexts revision={{ ...revision, input: { ...revision.input, time: null, timePrecision: "unknown_hour" } }} />);
    fireEvent.click(screen.getByRole("button", { name: "《穷通宝鉴》" }));
    expect(await screen.findByText(/按戊日、申月，翻到.*三秋戊土/)).toBeTruthy();
    expect(screen.getByText(/书里先看丙、癸/)).toBeTruthy();
    expect(screen.queryByText(/时柱/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "《滴天髓阐微》" }));
    expect(screen.queryByText(/时柱/)).toBeNull();
    expect(screen.getByText(/申里藏着庚、壬、戊.*日柱的“戊”/)).toBeTruthy();
  });

  it("links the independently checked facsimile instead of the transcription when reading an 乙 day in 丑 month", async () => {
    render(<ReadingClassicalTexts revision={await chart("2000-01-18")} />);
    fireEvent.click(screen.getByRole("button", { name: "《穷通宝鉴》" }));
    const source = await screen.findByRole("link", { name: /影印本第69页/ });
    expect(source.getAttribute("href")).toMatch(/48608_.*#page=69$/);
    expect(screen.getByText(/按乙日、丑月/)).toBeTruthy();
    expect(screen.getByText("十二月乙木，木寒宜丙，有寒谷回春之象。").closest("blockquote")?.getAttribute("cite")).toBe(source.getAttribute("href"));
    expect(screen.getByRole("link", { name: "影印件来源与许可" }).getAttribute("href")).toContain("commons.wikimedia.org");
    expect(screen.queryByText(/维基文库/)).toBeNull();
  });
});
