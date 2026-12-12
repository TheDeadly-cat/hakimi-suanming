import { expect, test, type Page } from "@playwright/test";

async function enterDetails(page: Page, approximate: boolean) {
  await page.goto("/new");
  await page.getByLabel(/出生日期/).fill("1995-08-18");
  if (approximate) {
    await page.getByRole("radio", { name: "不知道几点出生" }).check();
    await page.getByLabel(/怎么称呼你/).fill("小程");
  } else await page.locator('input[type="time"]').fill("08:26");
  await page.getByRole("searchbox", { name: "出生城市" }).fill("北京");
  await page.getByRole("button", { name: /北京 · Beijing/ }).click();
  await page.getByRole("combobox", { name: "出生性别" }).selectOption("male");
  await page.getByRole("button", { name: "核对出生资料" }).click();
  await page.getByRole("button", { name: approximate ? "保存资料，看可能的命盘" : "保存出生资料，看解读" }).click();
}

test("时间不详的资料与完整资料都能按名字找，改正生日后按新日期查找", async ({ page }, info) => {
  await page.clock.setFixedTime(new Date("2026-12-12T07:00:00Z"));
  await enterDetails(page, true);
  await expect(page.getByRole("heading", { name: "小程" })).toBeVisible();
  const reports = page.getByRole("link", { name: "我的报告", exact: true }).first();
  const search = page.getByRole("searchbox", { name: "按名字找报告" });
  await reports.click();
  await expect(page.getByRole("link", { name: /小程.*1995/ })).toBeVisible();
  await expect(page.getByText("还没有保存的报告")).toHaveCount(0);
  await enterDetails(page, false);
  await expect(page.getByRole("link", { name: "我的命盘", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "我的命盘", exact: true }).click();
  await expect(page.getByRole("region", { name: "出生时的命盘" })).toBeInViewport();
  await page.getByRole("link", { name: "大运流年", exact: true }).click();
  await expect(page.locator("#reading-outlook")).toBeFocused();
  await expect(page.locator("#reading-outlook")).toBeInViewport();
  const months = page.getByRole("group", { name: "2026年节令月份" });
  await months.getByRole("button", { name: /大雪月/ }).click();
  const detail = page.locator("#reading-monthly-detail");
  await detail.getByText(/把 2026 年大雪月和出生盘放在一起看/).click();
  const star = detail.getByRole("button", { name: "流月庚子 · 桃花" });
  await star.click();
  await expect(detail.locator(".reading-transit-note")).toContainText("亥");
  await page.keyboard.press("Escape");
  await expect(star).toBeFocused();
  await months.getByRole("button", { name: /立冬月/ }).click();
  await expect(star).toHaveCount(0);
  await expect(detail.getByText(/把 2026 年立冬月和出生盘放在一起看/)).toBeVisible();
  await page.getByRole("link", { name: "我的解读", exact: true }).click();
  await expect(page.locator("#reading-natal")).toBeInViewport();
  await page.screenshot({ path: info.outputPath("my-reading.png") });
  await page.getByText("出生资料与完整报告", { exact: true }).click();
  await page.getByRole("button", { name: "编辑资料", exact: true }).click();
  await expect(page.getByRole("heading", { name: "修改出生资料" })).toBeVisible();
  await page.getByLabel(/出生日期/).fill("1995-08-19");
  await page.getByRole("button", { name: "核对出生资料" }).click();
  await expect(page.getByText(/原来的报告仍可查看/)).toContainText("1995-08-19");
  await page.getByRole("button", { name: "保存修改" }).click();
  await expect(page.locator(".reading-main-route-note").first()).toHaveText("我的命盘 · 1995-08-19");
  await reports.click();
  await search.fill("小程");
  await expect(page.getByRole("link", { name: /小程.*1995/ })).toBeVisible();
  await expect(page.getByText(/没有找到这个名字/)).toHaveCount(0);
  await search.fill("1995-08-19");
  await page.getByRole("link", { name: /1995-08-19的个人档案/ }).click();
  await expect(page.getByRole("heading", { name: /1995-08-19/ })).toBeVisible();
  await expect(page.getByText(/1995-08-18/).first()).toBeAttached();
});

test("两年对照有逐字依据，出生盘能点藏干，交运月能查专业细盘", async ({ page }, info) => {
  await page.clock.setFixedTime(new Date("2026-12-12T07:00:00Z"));
  await page.goto("/example");
  await page.getByText("和 2027 年比一比", { exact: true }).click();
  await page.getByLabel("与哪一年对照").selectOption("2029");
  const compare = page.getByRole("region", { name: "2026年与2029年对照" });
  await compare.getByText("对照两年的感情依据").click();
  const word = compare.getByRole("button", { name: "庚冲甲", exact: true });
  await word.click();
  await expect(page.getByRole("dialog")).toContainText("庚辰");
  await page.keyboard.press("Escape");
  await expect(word).toBeFocused();
  const birth = page.getByRole("region", { name: "出生时的命盘" });
  await birth.getByRole("button", { name: "年柱乙亥的亥，查看藏干" }).click();
  await birth.getByRole("button", { name: "甲（正财）" }).click();
  await expect(birth.getByRole("button", { name: "年柱亥中第2个藏干甲，正财" })).toHaveAttribute("aria-expanded","true");
  await birth.getByRole("button", { name: "返回出生盘", exact: true }).click();
  await expect(birth.getByRole("button", { name: "甲（正财）" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(birth.getByRole("button", { name: "年柱乙亥的亥，查看藏干" })).toBeFocused();
  await page.getByRole("button", { name: "感情", exact: true }).click();
  await page.getByLabel("年份", {exact:true}).selectOption("2028");
  const months = page.getByRole("button", { name: "大雪月的桃花" });
  await expect(months).toHaveCount(2);
  await months.first().click();
  await page.getByText("对照出生盘和这段年月", { exact: true }).click();
  const chart = page.locator(".reading-transit-chart");
  for (const [name, fact] of [["流月甲子 · 桃花","亥"],["流月甲子 · 地支子","申子辰"],["流月甲子 · 藏干癸 食神","癸"],["交运前辛巳 · 金舆","巳"]] as const) {
    const button = chart.getByRole("button",{name,exact:true});
    await button.click();
    await expect(chart.locator(".reading-transit-note")).toContainText(fact);
    if (name === "流月甲子 · 桃花") {
      await chart.screenshot({ path: info.outputPath("december-chart.png") });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    }
    await page.keyboard.press("Escape");
    await expect(button).toBeFocused();
  }
  await page.keyboard.press("Escape");
  await expect(page.locator("article[data-period-start]").first().locator(".reading-summary-explanation")).toBeFocused();
});
