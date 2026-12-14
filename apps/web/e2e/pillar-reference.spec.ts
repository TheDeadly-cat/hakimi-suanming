import { expect, test, type Locator } from "@playwright/test";

async function openCell(table: Locator, name: string) {
  const button = table.getByRole("button", { name, exact: true });
  await button.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "true");
  const panelId = await button.getAttribute("aria-controls");
  expect(panelId).toBeTruthy();
  const panel = table.page().locator(`[id="${panelId}"]`);
  await expect(panel.getByRole("heading")).toBeFocused();
  return { button, panel };
}

test("小林在普通盘按柱查星运、自坐和空亡，看完能回到准确的格子", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");
  await page.getByRole("link", { name: "先看一个例子", exact: true }).click();
  await page.getByRole("link", { name: /看出生盘，查十神和神煞/ }).click();
  const chart = page.getByRole("region", { name: "出生时的命盘", exact: true });
  const summary = chart.locator("summary").filter({ hasText: /^星运、自坐和空亡$/u });
  const table = chart.getByRole("table", { name: "四柱的星运、自坐和空亡", exact: true });
  await expect(table).toBeHidden();
  await summary.press("Enter");
  await expect(table.getByRole("button")).toHaveCount(12);

  const pillars = [
    { label: "年柱乙亥", stem: "乙", branch: "亥", growth: "沐浴", own: "死", empty: "申酉", xun: "甲戌" },
    { label: "月柱甲申", stem: "甲", branch: "申", growth: "帝旺", own: "绝", empty: "午未", xun: "甲申" },
    { label: "日柱辛巳", stem: "辛", branch: "巳", growth: "死", own: "死", empty: "申酉", xun: "甲戌" },
    { label: "时柱壬辰", stem: "壬", branch: "辰", growth: "墓", own: "墓", empty: "午未", xun: "甲申" }
  ];
  for (const pillar of pillars) {
    for (const [field, value, basis] of [
      ["星运", pillar.growth, "辛"], ["自坐", pillar.own, pillar.stem], ["空亡", pillar.empty, pillar.xun]
    ] as const) {
      const { panel, button } = await openCell(table, `${pillar.label}的${field}：${value}`);
      await expect(panel).toContainText(basis);
      await expect(panel).toContainText(pillar.branch);
      await expect(panel).toContainText(value);
      await expect(table.locator('button[aria-expanded="true"]')).toHaveCount(1);
      const stemPillar = field === "星运" ? "日柱辛巳" : pillar.label;
      await expect(table.locator("thead mark")).toHaveCount(2);
      const stem = field === "星运" ? "辛" : pillar.stem;
      const sourceMarks = table.getByRole("columnheader", { name: new RegExp(stemPillar.slice(0, 2)) }).locator("mark");
      if (stemPillar === pillar.label) await expect(sourceMarks).toHaveText([stem, pillar.branch]);
      else {
        await expect(sourceMarks).toHaveText(stem);
        await expect(table.getByRole("columnheader", { name: new RegExp(pillar.label.slice(0, 2)) }).locator("mark")).toHaveText(pillar.branch);
      }
      const dayVoidHit = table.locator(".reading-reference-hit");
      if (pillar.label === "日柱辛巳" && field === "空亡") {
        await expect(dayVoidHit).toHaveText("申");
        await expect(table.getByRole("columnheader", { name: /月柱.*落在日旬空/u })).toBeVisible();
      }
      if (pillar.stem === "甲") {
        if (field === "星运") await expect(panel).toContainText(/日干辛.*月柱下面的申.*从子起.*逆排/u);
        if (field === "自坐") await expect(panel).toContainText(/月柱甲申.*天干甲.*月柱下面的申.*从亥起.*顺排/u);
        if (field === "空亡") {
          await expect(panel).toContainText(/甲申旬.*午、未/u);
          await expect(panel).toContainText(/日柱辛巳.*空申酉.*月支是申.*落在/u);
        }
        await chart.screenshot({ path: info.outputPath(`xiaolin-month-${field}.png`) });
      }
      if (field === "空亡") await panel.getByRole("button", { name: "回到这个词", exact: true }).click();
      else await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(button).toBeFocused();
      await expect(button).toBeInViewport();
    }
  }
  await page.keyboard.press("Escape");
  await expect(table).toBeHidden();
  await expect(summary).toBeFocused();
});

test("小禾按自己的戊日查星运，换盘后日支参照和旬空也跟着换", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "读小禾的例子", exact: true }).click();
  const chart = page.getByRole("region", { name: "出生时的命盘", exact: true });
  await chart.locator("summary").filter({ hasText: /^星运、自坐和空亡$/u }).click();
  const table = chart.getByRole("table", { name: "四柱的星运、自坐和空亡" });
  const growth = await openCell(table, "月柱甲申的星运：病");
  await expect(growth.panel).toContainText("戊");
  await expect(growth.panel).toContainText("申");
  await page.keyboard.press("Escape");
  await expect(growth.button).toBeFocused();
  const empty = await openCell(table, "日柱戊子的空亡：午未");
  await expect(empty.panel).toContainText("甲申");
  await expect(table.locator(".reading-reference-hit")).toHaveCount(0);
  await expect(empty.panel).toContainText("都没见到这两个地支");
  await empty.panel.getByRole("button", { name: "回到这个词" }).click();
  await expect(empty.button).toBeFocused();
  await page.getByRole("link", { name: /回到小林的示例/ }).click();
  await expect(table).toBeHidden();
});

test("从月柱空亡进入旬空表，核对两个起点后回到柱下原词", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "先看一个例子", exact: true }).click();
  await page.getByRole("link", { name: /看出生盘，查十神和神煞/ }).click();
  const chart = page.getByRole("region", { name: "出生时的命盘", exact: true });
  const grid = chart.getByLabel("四柱与神煞", { exact: true });
  const star = grid.getByRole("button", { name: "月柱甲申的空亡", exact: true });
  const references = chart.locator(".reading-pillar-references");
  const table = references.getByRole("table", { name: "四柱的星运、自坐和空亡" });
  const panel = references.locator(".reading-reference-explanation");

  await star.press("Enter");
  await expect(panel.getByRole("heading", { name: "月柱甲申为什么标空亡" })).toBeFocused();
  await expect(table.getByRole("button", { name: "月柱甲申的空亡：午未" })).toHaveAttribute("aria-expanded", "false");
  await expect(table.locator("button[data-void-origin]")).toHaveText(["申酉", "申酉"]);
  await expect(grid.locator("mark[data-star-origin]")).toHaveText(["乙", "亥", "辛", "巳"]);
  await expect(grid.locator("strong > :last-child mark[data-star-match]")).toHaveText("申");
  for (const text of ["年柱乙亥", "日柱辛巳", "甲戌旬", "甲申旬"]) await expect(panel).toContainText(text);
  await expect(panel).toContainText(/申[、和]?酉/u);
  await expect(panel).toContainText(/午[、和]?未/u);
  await panel.getByRole("button", { name: "回到月柱的空亡", exact: true }).click();
  await expect(table).toBeHidden();
  await expect(star).toBeFocused();

  await star.click();
  const monthPair = await openCell(table, "月柱甲申的空亡：午未");
  await expect(monthPair.panel.getByRole("heading")).toHaveText("月柱甲申的空亡 · 午未");
  await page.keyboard.press("Escape");
  await expect(table).toBeHidden();
  await expect(star).toBeFocused();
  await expect(star).toBeInViewport();
});
