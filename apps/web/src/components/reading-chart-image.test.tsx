import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { exampleBirthInput } from "../lib/example-birth-input";
import { chartImageContent } from "../lib/reading-chart-image";
import { ReadingChartImage } from "./reading-chart-image";

async function fixture() {
  const chart = await calculateChart(exampleBirthInput, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-01T12:00:00Z" });
}

it("图片只取本盘四柱与落位，不携带出生日期、地点和代表时柱", async () => {
  const revision = await fixture();
  const columns = chartImageContent(revision);
  expect(columns.map(p => p.stem + p.branch)).toEqual(["乙亥", "甲申", "辛巳", "壬辰"]);
  expect(columns[0]?.stars.slice().sort()).toEqual(["驿马", "国印贵人", "金舆", "太极贵人"].sort());
  expect(columns[1]?.stars.slice().sort()).toEqual(["天乙贵人", "德秀贵人", "空亡", "羊刃", "劫煞", "披麻", "亡神"].sort());
  expect(columns[2]?.stars).toEqual(expect.arrayContaining(["驿马", "国印贵人", "金舆", "德秀贵人"]));
  expect(columns[3]?.stars).toEqual(["德秀贵人"]);
  expect(columns[3]?.god).toBe("伤官");
  expect(JSON.stringify(columns)).not.toContain("1995");
  expect(JSON.stringify(columns)).not.toContain("北京");
  const unknown = { ...revision, input: { ...revision.input, time: null, timePrecision: "unknown_hour" as const } };
  expect(chartImageContent(unknown)[3]).toMatchObject({ stem: "待定", branch: "", god: "—", stars: [] });
});

it("绘图失败后恢复下载按钮，不把失败显示成已下载", async () => {
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  try {
    const view = render(<ReadingChartImage revision={await fixture()} />);
    fireEvent.click(screen.getByRole("button", { name: "下载简版盘图" }));
    expect(await screen.findByText("没能生成这张图片，请再试一次。")).toBeTruthy();
    expect((screen.getByRole("button", { name: "下载简版盘图" }) as HTMLButtonElement).disabled).toBe(false);
    view.unmount();
  } finally {
    canvas.mockRestore();
  }
});
