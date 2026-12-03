import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type BirthInput } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { exampleBirthInput } from "../lib/example-birth-input";
import { hourTrialUnavailable, originalCivilClock, tryNeighbouringHour } from "../lib/reading-hour-trial";
import { ReadingHourTrial } from "./reading-hour-trial";

async function fixture(input: Partial<BirthInput> = {}) {
  const chart = await calculateChart({ ...exampleBirthInput, ...input }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-01T12:00:00Z" });
}

describe("相邻时辰试排", () => {
  it("重算小林前后两盘，按真实十神、神煞和夫妻宫说明差异", async () => {
    const revision = await fixture();
    const frozen = JSON.stringify(revision);
    const [before, after] = await Promise.all([tryNeighbouringHour(revision, -1), tryNeighbouringHour(revision, 1)]);
    expect(before).toMatchObject({ kind: "compared", clock: "1995-08-18 06:26" });
    expect(after.kind).toBe("compared");
    if (after.kind !== "compared") throw Error(after.kind);
    expect(after.clock).toBe("1995-08-18 10:26");
    expect(after.comparison.columns.filter(p => p.changed)).toEqual([{ label: "时柱", before: "壬辰", after: "癸巳", changed: true }]);
    expect(after.comparison.differences.join(" ")).toContain("壬（伤官）变为癸（食神）");
    const changes = after.comparison.differences.join(" ");
    expect(changes).toContain("时柱多了国印贵人、福星贵人、金舆、驿马、词馆");
    expect(changes).toContain("少了月德贵人、天罗地网、红鸾、元辰、血刃");
    expect(after.comparison.retained.join(" ")).toContain("夫妻宫仍在日支“巳”");
    expect(JSON.stringify(revision)).toBe(frozen);
  });

  it("从原农历换算到的公历钟点跨日，保留精确秒数", async () => {
    const revision = await fixture({ calendarType: "lunar", date: "1995-07-23", time: "22:26:19", timePrecision: "exact_second" });
    const original = originalCivilClock(revision);
    const nextDay = new Date(Date.parse(original.replace(" ", "T") + "Z") + 7200000).toISOString().slice(0, 10);
    const result = await tryNeighbouringHour(revision, 1);
    expect(result).toMatchObject({ kind: "compared", clock: nextDay + " 00:26:19" });
    if (result.kind !== "compared") throw Error(result.kind);
    expect(result.comparison.columns.some(p => p.label === "日柱" && p.changed)).toBe(true);
    expect(result.comparison.differences.join(" ")).toContain("夫妻宫是日柱的第二个字");
  });

  it("提示拨快后跳过的钟点，拨慢后的钟点按第一次和第二次分别算", async () => {
    const input = { timeZone: "America/New_York", location: { label: "纽约", latitude: 40.71, longitude: -74.01, precision: "city" as const } };
    const spring = await fixture({ ...input, date: "2024-03-10", time: "00:26" });
    expect(await tryNeighbouringHour(spring, 1)).toEqual({ kind: "gap", clock: "2024-03-10 02:26" });
    const autumn = await fixture({ ...input, date: "2024-11-02", time: "23:26" });
    expect(await tryNeighbouringHour(autumn, 1)).toEqual({ kind: "overlap", clock: "2024-11-03 01:26", offsets: ["-04:00", "-05:00"] });
    for (const [choice, expected] of [["earlier", "第一次出现的时刻（UTC-04:00）"], ["later", "第二次出现的时刻（UTC-05:00）"]] as const) {
      expect(await tryNeighbouringHour(autumn, 1, choice)).toMatchObject({ kind: "compared", repeated: expect.stringContaining(expected) });
    }
  });

  it("不替未知时辰编造钟点，老报告原规则不可重现时也不猜算", async () => {
    const revision = await fixture();
    const unknown = { ...revision, input: { ...revision.input, time: null, timePrecision: "unknown_hour" as const } };
    expect(hourTrialUnavailable(unknown)).toContain("没有具体的钟点");
    expect(await tryNeighbouringHour(unknown, 1)).toMatchObject({ kind: "unavailable" });
    expect(await tryNeighbouringHour({ ...revision, manifest: { ...revision.manifest, timeZoneDatabase: undefined } }, 1)).toMatchObject({ kind: "unavailable" });
    const edited = { ...revision, input: { ...revision.input, date: "1995-08-19" } };
    expect(await tryNeighbouringHour(edited, 1)).toMatchObject({ kind: "unavailable" });
  });

  it("快速切换时只显示最后一次，能随时退出，原资料不变", async () => {
    const revision = await fixture(), onReturn = vi.fn();
    const view = render(<ReadingHourTrial revision={revision} onReturn={onReturn} />);
    const forward = screen.getByRole("button", { name: "后一个时辰" }), back = screen.getByRole("button", { name: "前一个时辰" });
    fireEvent.click(back);
    fireEvent.click(forward);
    await screen.findByRole("heading", { name: "如果出生在 1995-08-18 10:26" });
    fireEvent.click(back);
    fireEvent.click(screen.getByRole("button", { name: "回到原盘" }));
    expect(onReturn).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("table")).toBeNull());
    expect(revision.input.time).toBe("08:26");
    view.unmount();
  });
});
