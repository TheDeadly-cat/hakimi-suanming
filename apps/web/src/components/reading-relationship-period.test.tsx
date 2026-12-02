import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { exampleBirthInput } from "../lib/example-birth-input";
import type { RelationshipYearReading } from "../lib/reading-relationship-year";
import { ReadingRelationshipMonth, ReadingRelationshipPeriod } from "./reading-relationship-period";

const start = "2028-02-04T07:00:00.000Z", end = "2029-02-03T15:00:00.000Z";
const handover = "2028-12-20T20:58:00.000Z";
const december = "2028-12-06T14:24:00.000Z", january = "2029-01-05T01:41:00.000Z";
const before = { ganZhi: "辛巳", stemTenGod: "比肩", startInstant: start, endExclusiveInstant: handover,
  sourceStartInstant: "2018-12-20T20:58:00.000Z", sourceEndExclusiveInstant: handover };
const after = { ganZhi: "庚辰", stemTenGod: "劫财", startInstant: handover, endExclusiveInstant: end,
  sourceStartInstant: handover, sourceEndExclusiveInstant: "2038-12-20T20:58:00.000Z" };
const reading: RelationshipYearReading = {
  year: 2028, ganZhi: "戊申", stemTenGod: "正印", startInstant: start, endExclusiveInstant: end,
  periods: [before, after], monthsStatus: "ready", months: [
    { id: "snow", label: "大雪月", ganZhi: "甲子", stemTenGod: "正财", startInstant: december,
      endExclusiveInstant: january, gap: null, periods: [
        { id: "first", startInstant: december, endExclusiveInstant: handover, dayunGanZhi: "辛巳", text: "这句话适用于两个时段。", basis: "本月的日支对照。", personal: false },
        { id: "second", startInstant: handover, endExclusiveInstant: january, dayunGanZhi: "庚辰", text: "这句话适用于两个时段。", basis: "本月的日支对照。", personal: false }
      ] },
    { id: "cold", label: "小寒月", ganZhi: "乙丑", stemTenGod: "偏财", startInstant: january,
      endExclusiveInstant: end, gap: null, periods: [] }
  ]
};

it("offers a crossing month from either side, excludes months ending at the segment start and returns the exact selector", () => {
  const onOpen = vi.fn();
  const view = render(<ReadingRelationshipPeriod reading={reading} {...before} onOpenMonth={onOpen} />);
  const selector = screen.getByRole("combobox", { name: "看这段的流月" });
  expect(within(selector).getAllByRole("option").map(option => option.textContent)).toEqual(["看这段的流月", "12月6日起 · 大雪（甲子月）"]);
  fireEvent.change(selector, { target: { value: "snow" } });
  expect(onOpen).toHaveBeenCalledWith("snow", selector);
  view.rerender(<ReadingRelationshipPeriod reading={reading} {...after} onOpenMonth={onOpen} />);
  expect(screen.getByRole("option", { name: /大雪/u })).toBeTruthy();
  expect(screen.getByRole("option", { name: /2029年1月5日起.*小寒/u })).toBeTruthy();
  view.rerender(<ReadingRelationshipPeriod reading={reading} startInstant={january} endExclusiveInstant={end} onOpenMonth={onOpen} />);
  expect(screen.queryByRole("option", { name: /大雪/u })).toBeNull();
});

it("shows both sides of a handover in the same month, reads shared words once, and distinguishes different judgments", async () => {
  const calculated = await calculateChart(exampleBirthInput, WORKING_DEFAULT_RULE_PROFILE);
  const revision = storedRevisionRecordSchema.parse({ ...calculated, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-01T12:00:00Z" });
  const onReturn = vi.fn();
  const view = render(<ReadingRelationshipMonth reading={reading} monthId="snow" revision={revision} onReturn={onReturn} />);
  expect(screen.getAllByText("这句话适用于两个时段。")).toHaveLength(1);
  expect(screen.getByRole("heading", { name: "月初走辛巳大运" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: /2028-12-21 04:58:00.*走庚辰大运/u })).toBeTruthy();
  const different = structuredClone(reading);
  different.months[0]!.periods[1]!.support = ["只属于交运后这句话的依据。"];
  view.rerender(<ReadingRelationshipMonth reading={different} monthId="snow" revision={revision} onReturn={onReturn} />);
  expect(screen.getByRole("heading", { name: /走庚辰大运/u }).parentElement?.textContent).toContain("只属于交运后这句话的依据。");
  expect(screen.getByRole("heading", { name: /走辛巳大运/u }).parentElement?.textContent).not.toContain("只属于交运后这句话的依据。");
  different.months[0]!.periods[1]!.text = "只适用于交运之后。";
  different.months[0]!.periods[1]!.support = [];
  different.months[0]!.periods[1]!.personal = true;
  view.rerender(<ReadingRelationshipMonth reading={different} monthId="snow" revision={revision} onReturn={onReturn} />);
  expect(screen.getByRole("heading", { name: /走庚辰大运/u }).parentElement?.textContent).toContain("只适用于交运之后。");
  expect(screen.getByRole("heading", { name: /走庚辰大运/u }).parentElement?.textContent).toContain("个人原文");
  expect(screen.getByRole("heading", { name: /走辛巳大运/u }).parentElement?.textContent).not.toContain("只适用于交运之后。");
  different.months[0]!.periods.shift();
  different.months[0]!.gap = "交运之前的原文暂缺。";
  view.rerender(<ReadingRelationshipMonth reading={different} monthId="snow" revision={revision} onReturn={onReturn} />);
  expect(screen.getByRole("heading", { name: /2028-12-21 04:58:00.*2029-01-05 09:41:00.*庚辰大运/u })).toBeTruthy();
  expect(screen.getByText("交运之前的原文暂缺。")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "回到这段感情原文" }));
  expect(onReturn).toHaveBeenCalledOnce();
});
