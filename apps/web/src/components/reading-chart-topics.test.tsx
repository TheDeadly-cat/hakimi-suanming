import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { describe, expect, it } from "vitest";
import { exampleBirthInput } from "../lib/example-birth-input";
import { natalPillarsMarkdown } from "../lib/natal-chart-pillars";
import { natalPillarStarsMarkdown, readNatalPillarStars } from "../lib/natal-pillar-stars";
import { natalRelationsMarkdown, readNatalRelations } from "../lib/natal-chart-relations";
import { ReadingChartTopics } from "./reading-chart-topics";
import { ReadingReportText } from "./reading-report-text";
import { LunarUtil } from "lunar-typescript";
import { readPillarNayin } from "../lib/pillar-nayin";

async function fixture(date: string, time: string = exampleBirthInput.time) {
  const result = await calculateChart({ ...exampleBirthInput, date, time }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...result, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-01T12:00:00Z" });
}

describe("出生时的命盘", () => {
  it("keeps a single four-column chart when changing between the day guide and a star", async () => {
    render(<ReadingChartTopics revision={await fixture("1995-08-18")} />);
    const chart = screen.getByLabelText("四柱与神煞");
    expect(screen.getByRole("heading", { name: "先看日柱的“辛”" })).toBeTruthy();
    expect([...chart.querySelectorAll("strong [data-pillar-element]")].map(button =>
      button.textContent + button.getAttribute("data-pillar-element"))).toEqual(["乙木","亥水","甲木","申金","辛金","巳火","壬水","辰土"]);
    expect(chart.querySelectorAll("dd > button:not(.reading-pillar-stars__nayin)")).toHaveLength(24);
    const yearHorse = within(chart).getByRole("button", { name: "年柱乙亥的驿马" });
    const dayHorse = within(chart).getByRole("button", { name: "日柱辛巳的驿马" });
    fireEvent.click(yearHorse);
    expect(chart.querySelector('[data-trace="from"]')?.textContent).toBe("从巳起查");
    expect(chart.querySelector('[data-trace="to"]')?.textContent).toBe("落在亥");
    expect(screen.queryByText("先看日柱的“辛”")).toBeNull();
    fireEvent.click(dayHorse);
    expect(screen.getByLabelText("四柱与神煞")).toBe(chart);
    expect(chart.querySelector('[data-trace="from"]')?.textContent).toBe("从亥起查");
    expect(chart.querySelector('[data-trace="to"]')?.textContent).toBe("落在巳");
    await userEvent.keyboard("{Escape}");
    expect(document.activeElement).toBe(dayHorse);
    expect(screen.getByRole("heading", { name: "先看日柱的“辛”" })).toBeTruthy();
  });
  it("opens the hidden stem at its actual branch and returns to the exact word", async () => {
    render(<ReadingChartTopics revision={await fixture("1995-08-18")} sample="intro" />);
    for (const [entry, stem] of [["年柱乙亥的亥", "甲（正财）"], ["月柱甲申的申", "庚（劫财）"], ["时柱壬辰的辰", "乙（偏财）"]] as const) {
      const branch = screen.getByRole("button", { name: entry + "，查看藏干" });
      fireEvent.click(branch);
      const word = screen.getByRole("button", { name: stem });
      fireEvent.click(word);
      const hidden = await screen.findByRole("button", { name: new RegExp(entry.slice(0,2) + ".中第.个藏干" + stem[0]) });
      expect(hidden.getAttribute("aria-expanded")).toBe("true");
      expect(document.querySelector(".ten-god-selected")?.textContent).toContain(
        stem[0] === "庚" ? "没有透出" : stem[0] === "甲" ? "月柱天干也写着“甲”" : "年柱天干也写着“乙”"
      );
      fireEvent.click(screen.getByRole("button", { name: "返回出生盘" }));
      expect(document.activeElement).toBe(screen.getByRole("button", { name: stem }));
      await userEvent.keyboard("{Escape}");
      const restored = screen.getByRole("button", { name: entry + "，查看藏干" });
      expect(restored.getAttribute("aria-expanded")).toBe("false");
      expect(document.activeElement).toBe(restored);
    }
  });
  it("六十柱各自对应一段纳音讲解", () => {
    for (const ganZhi of LunarUtil.JIA_ZI) expect(readPillarNayin(ganZhi, LunarUtil.NAYIN[ganZhi]!)?.text).toContain(ganZhi);
    expect(readPillarNayin("辛巳", "海中金")).toBeNull();
  });
  it("直接翻到原书小节，保留转录标题的异体字", () => {
    for (const [pillar, heading] of [
      ["癸卯", "壬寅癸卯金泊金"], ["乙酉", "甲申乙酉井泉水"], ["乙未", "甲午乙未砂中金"],
      ["丁巳", "丙辰丁巳砂中土"], ["乙巳", "甲辰乙已覆灯火"], ["己卯", "戊寅已卯城头土"]
    ] as const) expect(readPillarNayin(pillar, LunarUtil.NAYIN[pillar]!)?.sourceUrl).toContain("#" + heading);
  });
  it("reads the actual four pillars and shows how the same two stems yield a ten-god name", async () => {
    const chart = await fixture("1995-08-18");
    render(<ReadingChartTopics revision={chart} sample="intro" />);
    const pillars = screen.getByLabelText("四柱与神煞");
    expect([...pillars.querySelectorAll("dd > strong")].map(cell => cell.textContent)).toEqual(["乙亥", "甲申", "辛巳", "壬辰"]);
    const palace = within(pillars).getByRole("button", { name: "日柱辛巳的巳，查看夫妻宫" });
    expect(palace.textContent).toBe("巳");
    palace.focus();
    await userEvent.keyboard("{Enter}");
    const palaceReading = within(screen.getByRole("region", { name: palace.getAttribute("aria-label")! }));
    expect(palaceReading.getByText(/下面的“巳”是日支，夫妻宫就在这里/)).toBeTruthy();
    expect(document.activeElement).toBe(palaceReading.getByRole("heading"));
    await userEvent.keyboard("{Escape}");
    expect(document.activeElement).toBe(palace);
    const horse = within(pillars).getByRole("button", { name: "日柱辛巳的驿马" });
    horse.focus();
    await userEvent.keyboard("{Enter}");
    const horseReading = within(screen.getByRole("region", { name: "日柱辛巳的驿马" }));
    expect(horseReading.getByRole("link", { name: /三命通会/ })).toBeTruthy();
    const yearHorse = within(pillars).getByRole("button", { name: "年柱乙亥的驿马" });
    expect(within(pillars).getAllByRole("button", { name: /的驿马$/ })).toEqual([yearHorse, horse]);
    expect(pillars.querySelector("mark[data-star-origin]")?.textContent).toBe("亥");
    expect(pillars.querySelector("mark[data-star-match]")?.textContent).toBe("巳");
    expect(pillars.querySelectorAll("mark")).toHaveLength(2);
    expect(within(pillars).queryByRole("button", { name: /的桃花$|的红艳$/ })).toBeNull();
    expect(within(pillars).getByRole("button", { name: "时柱壬辰的德秀贵人" })).toBeTruthy();
    expect(pillars.querySelectorAll(".reading-pillar-stars__empty")).toHaveLength(0);
    expect(horseReading.getByText(/一方常出门，见面的时间怎样商量/)).toBeTruthy();
    expect(document.activeElement).toBe(horseReading.getByRole("heading", { name: "日柱的驿马" }));
    await userEvent.keyboard("{Escape}");
    expect(document.activeElement).toBe(horse);
    expect(horse.getAttribute("aria-expanded")).toBe("false");
    expect(pillars.querySelector("mark")).toBeNull();
    fireEvent.click(yearHorse);
    const yearReading = within(screen.getByRole("region", { name: "年柱乙亥的驿马" }));
    expect(yearReading.getByRole("link", { name: /新命理探原/ }).getAttribute("href")).toContain("#page=133");
    expect(pillars.querySelector("mark[data-star-origin]")?.textContent).toBe("巳");
    expect(pillars.querySelector("mark[data-star-match]")?.textContent).toBe("亥");
    await userEvent.keyboard("{Escape}");
    expect(document.activeElement).toBe(yearHorse);
    fireEvent.click(screen.getByRole("button", { name: "四柱、阴阳与五行" }));
    expect(await screen.findByText(/日柱是辛巳.*日主.*属金，属阴/)).toBeTruthy();
    expect(screen.getByText(/辛金克甲木，两字一阴一阳.*正财/)).toBeTruthy();
    expect(screen.getByText(/谁负责交付，什么时候结账/)).toBeTruthy();
    expect(screen.getByText(/申.*月支.*月令/)).toBeTruthy();
    expect(screen.getByText(/已到立秋，.*白露.*乙年从戊寅月起.*月干轮到甲/)).toBeTruthy();
    expect(screen.getByText(/“申”里排在首位的藏干是庚，属金.*同类支持/)).toBeTruthy();
    expect(screen.getByText(/四柱表面的八个字，木2、火1、土1、金2、水2/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "日柱辛巳的纳音白蜡金" }));
    expect(screen.getByText(/庚辰和辛巳的纳音都叫“白蜡金”/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "读《三命通会》卷一的纳音取象" }).getAttribute("href")).toContain("#庚辰辛巳白蜡金");
    fireEvent.click(screen.getByRole("button", { name: "干支的合冲刑害" }));
    const pairs = within(await screen.findByRole("list", { name: "已成的干支组合" }));
    expect(pairs.getByText("年支亥、日支巳：地支六冲。")).toBeTruthy();
    expect(pairs.getByText("月支申、日支巳：地支六合。")).toBeTruthy();
    expect(screen.queryByText(/辛金克甲木/)).toBeNull();
  });

  it("两种查法落在同一个时柱时，只列一颗驿马，点开能看见两个起点", async () => {
    const chart = await fixture("1995-08-28", "10:26");
    const view = render(<ReadingChartTopics revision={chart} />);
    const pillars = screen.getByLabelText("四柱与神煞");
    const horses = within(pillars).getAllByRole("button", { name: /的驿马$/ });
    expect(horses).toHaveLength(1);
    expect(horses[0]?.getAttribute("aria-label")).toMatch(/^时柱.巳的驿马$/u);
    fireEvent.click(horses[0]!);
    expect([...pillars.querySelectorAll("mark[data-star-origin]")].map(node => node.textContent)).toEqual(["亥", "卯"]);
    expect(pillars.querySelector("mark[data-star-match]")?.textContent).toBe("巳");
    const explanation = within(screen.getByRole("region", { name: /^时柱.巳的驿马$/u }));
    expect(explanation.getByRole("link", { name: /三命通会/ })).toBeTruthy();
    expect(explanation.getByRole("link", { name: /新命理探原/ })).toBeTruthy();
    for (const timePrecision of ["unknown_hour", "date_only"] as const) {
      const unknown = { ...chart, input: { ...chart.input, time: null, timePrecision } };
      view.rerender(<ReadingChartTopics revision={unknown} />);
      expect(screen.queryByRole("button", { name: /的驿马$/ })).toBeNull();
      expect(natalPillarStarsMarkdown(unknown)).not.toContain("时柱的驿马");
    }
    view.rerender(<ReadingChartTopics revision={await fixture("1995-08-28", "08:26")} />);
    expect(screen.queryByRole("button", { name: /的驿马$/ })).toBeNull();
  });

  it("keeps two occurrences of the same star distinct and omits an uncertain hour", async () => {
    const chart = await fixture("1995-08-18", "15:30");
    const view = render(<ReadingChartTopics revision={chart} />);
    const buttons = screen.getAllByRole("button", { name: /的天乙贵人$/ });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[0]!);
    expect(screen.getByRole("heading", { name: "月柱的天乙贵人" })).toBeTruthy();
    expect(screen.getByText(/第一次接陌生的活/)).toBeTruthy();
    const pillars = screen.getByLabelText("四柱与神煞");
    expect(pillars.querySelector("mark[data-star-origin]")?.textContent).toBe("乙");
    expect(pillars.querySelector("mark[data-star-match]")?.closest("div")?.querySelector("dt")?.textContent).toBe("月柱");
    fireEvent.click(buttons[1]!);
    expect(pillars.querySelectorAll("mark[data-star-match]")).toHaveLength(1);
    expect(pillars.querySelector("mark[data-star-match]")?.closest("div")?.querySelector("dt")?.textContent).toBe("时柱");
    expect(screen.getByRole("heading", { name: "时柱的天乙贵人" })).toBeTruthy();
    expect(screen.queryByText(/第一次接陌生的活/)).toBeNull();
    expect(screen.getByText(/长久经营一门小生意/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "收起讲解" }));
    expect(document.activeElement).toBe(buttons[1]);
    const unknown = { ...chart, input: { ...chart.input, time: null, timePrecision: "unknown_hour" as const } };
    expect(readNatalPillarStars(unknown).map(pillar => pillar.name)).toEqual(["year", "month", "day"]);
    expect(natalPillarStarsMarkdown(unknown)).not.toContain("时柱的天乙贵人");
    view.rerender(<ReadingChartTopics revision={await fixture("1995-08-25")} />);
    expect(screen.queryByRole("heading", { name: "时柱的天乙贵人" })).toBeNull();
    expect(screen.getByRole("button", { name: "日柱戊子的红艳" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("uses the right starting character for two different stars on the same branch", async () => {
    const view = render(<ReadingChartTopics revision={await fixture("1995-08-25")} />);
    const pillars = screen.getByLabelText("四柱与神煞");
    for (const [star, from] of [["桃花", "亥"], ["红艳", "戊"]]) {
      fireEvent.click(within(pillars).getByRole("button", { name: "日柱戊子的" + star }));
      expect(pillars.querySelector("mark[data-star-origin]")?.textContent).toBe(from);
      expect(pillars.querySelector("mark[data-star-match]")?.textContent).toBe("子");
    }
    view.rerender(<ReadingChartTopics revision={await fixture("1994-08-18")} />);
    const yearStar = screen.getByRole("button", { name: "年柱甲戌的华盖" });
    fireEvent.click(yearStar);
    const same = screen.getByLabelText("四柱与神煞");
    expect(same.querySelectorAll("mark")).toHaveLength(1);
    expect(same.querySelector("mark[data-star-origin][data-star-match]")?.textContent).toBe("戌");
  });

  it("reads the star that the birth year's table actually places on each day pillar", async () => {
    for (const [date, branch, name, topic] of [
      ["1995-08-16", "卯", "将星", "谁做什么、怎样商量"],
      ["1995-08-20", "未", "华盖", "个人空间"],
      ["1995-08-25", "子", "桃花", "吸引力"]
    ] as const) {
      const day = readNatalPillarStars(await fixture(date)).find(pillar => pillar.name === "day")!;
      const star = day.stars.find(item => item.name === name)!;
      expect(star.traces[0]?.basis).toContain(`年支“亥”起查，对应“${branch}”`);
      expect(star.example).toContain(topic);
    }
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
    const newText = [natalPillarsMarkdown(chart), natalPillarStarsMarkdown(chart), natalRelationsMarkdown(chart)].join("\n\n");
    expect(newText).toContain("纳音“山头火”说的是山上燃起的火");
    expect(newText).toContain("出生时已到立秋，还没到白露");
    const view = render(<ReadingReportText text={newText} />);
    const navigation = within(screen.getByRole("navigation", { name: "通读报告章节" }));
    fireEvent.click(navigation.getByRole("link", { name: "出生盘里的干支关系" }));
    expect(screen.getByText(/月支申、日支子、时支辰：地支三合/)).toBeTruthy();
    fireEvent.click(navigation.getByRole("link", { name: "四柱里的神煞" }));
    expect(screen.getByText("日柱的红艳")).toBeTruthy();
    view.rerender(<ReadingReportText text={"## 主报告\n\n当时写下的原文。"} />);
    expect(screen.getByText("当时写下的原文。")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "出生盘里的干支关系" })).toBeNull();
    expect(screen.queryByRole("link", { name: "四柱里的神煞" })).toBeNull();
  });
});
