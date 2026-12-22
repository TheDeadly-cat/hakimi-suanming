import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AnnualWordEvidence } from "../lib/annual-word-evidence";
import { ReadingPillarEvidence } from "./reading-pillar-evidence";

const xiaoLin: AnnualWordEvidence = {
  start: 0, end: 2, word: "正官", year: 2026,
  pillars: [
    { position: "year", ganZhi: "乙亥" }, { position: "month", ganZhi: "甲申" },
    { position: "day", ganZhi: "辛巳" }, { position: "hour", ganZhi: "壬辰" },
    { position: "annual", ganZhi: "丙午" }
  ],
  marks: [{ position: "day", part: "stem", char: "辛" }, { position: "annual", part: "stem", char: "丙" }],
  explanation: "流年天干丙与日干辛相比，在这张盘里称为正官。"
};

describe("正文中的字落在哪里", () => {
  // jsdom supports the open property but does not implement the native top layer.
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
  });
  afterAll(() => {
    Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  });

  it("点正官同时标日干和当年流年干，焦点落在当前讲解", () => {
    const onReturn = vi.fn();
    render(<ReadingPillarEvidence evidence={xiaoLin} onReturn={onReturn} />);
    const dialog = screen.getByRole("dialog", { name: "正官在盘上的位置" });
    const table = within(dialog).getByRole("table", { name: "出生四柱和2026年流年" });
    expect([...table.querySelectorAll("mark")].map(node => [node.dataset.pillar, node.dataset.part, node.textContent]))
      .toEqual([["day", "stem", "辛"], ["annual", "stem", "丙"]]);
    expect(document.activeElement).toBe(within(dialog).getByRole("heading", { name: "正官在盘上的位置" }));
    expect(within(dialog).getByRole("list", { name: "这个字在盘里的关系" }).textContent).toContain("天干五合");
    const wood = within(dialog).getAllByRole("button", { name: /木生火/ })[0]!;
    fireEvent.click(wood);
    expect(wood.getAttribute("aria-expanded")).toBe("true");
    expect(table.querySelector("[data-word-linked]")?.textContent).toMatch(/乙|甲/u);
    expect(table.querySelectorAll("mark")).toHaveLength(2);
    fireEvent.click(within(dialog).getByRole("button", { name: "回到原句" }));
    expect(onReturn).toHaveBeenCalledTimes(1);
    expect(fireEvent(dialog, new Event("cancel", { cancelable: true }))).toBe(false);
    expect(onReturn).toHaveBeenCalledTimes(2);
  });

  it("指出年支藏甲时不误标月干甲，未知时辰保持空白", () => {
    const evidence: AnnualWordEvidence = {
      ...xiaoLin, word: "正财", explanation: "年支亥中藏着甲，甲对日干辛为正财。",
      pillars: xiaoLin.pillars.filter(p => p.position !== "hour"),
      marks: [{ position: "year", part: "hidden", char: "甲" }, { position: "day", part: "stem", char: "辛" }]
    };
    render(<ReadingPillarEvidence evidence={evidence} onReturn={() => {}} />);
    const table = screen.getByRole("table");
    expect(table.querySelector('mark[data-pillar="year"][data-part="hidden"]')?.textContent).toBe("甲");
    expect(table.querySelector('mark[data-pillar="month"]')).toBeNull();
    expect(within(table).getAllByText("—")).toHaveLength(2);
    expect(screen.getByText("出生时刻不详，时柱留空。")).toBeTruthy();
  });
});
