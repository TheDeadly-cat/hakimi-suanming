import { expect, test } from "@playwright/test";

test("旧纸盘能找到两个年代，交节时段保存后从我的报告按名找回", async ({ page }) => {
  test.setTimeout(120_000);
  const name = "纸盘时段回访";
  await page.goto("/new");
  await page.getByLabel(/出生日期/).fill("1990-07-10", { timeout: 60_000 });
  await page.getByLabel(/^出生时间/).fill("12:34");
  await page.getByLabel(/怎么称呼你/).fill(name);
  await page.getByRole("searchbox", { name: "出生城市" }).fill("北京");
  await page.getByRole("button", { name: /北京 · Beijing/ }).first().click();

  const toggle = page.getByRole("button", { name: "只有旧纸盘？用四柱找生日" });
  const find = page.getByRole("button", { name: "查找可能的生日" });
  await toggle.click();
  await page.getByLabel(/纸盘上的四柱/).fill("乙亥 甲申 辛巳 壬辰");
  await find.click();
  await expect(page.getByRole("button", { name: /1935-09-02.*辰时/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /1995-08-18.*辰时/ })).toBeVisible();
  await page.getByRole("button", { name: "收起", exact: true }).click();
  await expect(page.getByLabel(/出生日期/)).toHaveValue("1990-07-10");
  await expect(page.getByLabel(/^出生时间/)).toHaveValue("12:34");

  await toggle.click();
  await page.getByLabel(/纸盘上的四柱/).fill("甲辰 丙寅 戊戌 庚申");
  await page.getByLabel("从哪一年找").fill("2024");
  await page.getByLabel("找到哪一年").fill("2024");
  await find.click();
  await page.getByRole("button", { name: /2024-02-04.*申时/ }).click();
  await expect(page.getByLabel("记得的出生时段", { exact: true })).toHaveValue("15:00—17:00");
  await expect(page.getByRole("radio", { name: "只知道大概时段" })).toBeChecked();
  await expect(page.getByLabel(/怎么称呼你/)).toHaveValue(name);
  await page.getByRole("button", { name: "核对出生资料" }).click();
  const warning = /只有这个时段的一部分能排出纸盘上的四柱/;
  await expect(page.getByText(warning)).toBeVisible();
  await page.getByRole("button", { name: "保存资料，看可能的命盘" }).click();
  await expect(page).toHaveURL(/\/candidate-sets\/.+\?view=reading$/);
  const savedUrl = page.url();
  await expect(page.getByText(warning)).toBeVisible();
  await expect(page.getByRole("button", { name: "准备完整候选组 JSON" })).toHaveCount(0);
  await page.goto("/");
  await page.getByRole("link", { name: "我的报告", exact: true }).first().click();
  await page.getByRole("link", { name: "出生时段资料", exact: true }).click();
  await page.getByLabel("按名字找资料").fill(name);
  await page.getByRole("button", { name: "查找", exact: true }).click();
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page).toHaveURL(savedUrl);
  await page.reload();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText(warning)).toContainText("甲辰 丙寅 戊戌 庚申");
  const rows = page.getByRole("table", { name: "候选时段四柱对照" }).getByRole("row");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1).getByRole("cell")).toHaveText(["甲辰", "丙寅", "戊戌", "庚申"]);
  await expect(rows.nth(1)).toContainText("16:27:07—17:00:00");
  await page.getByLabel("候选走势起始年").fill("2050");
  await page.getByRole("button", { name: "核对全部候选的走势" }).click();
  await expect(page.getByText(/已核对 1\/1 个时段、1\/1 张示例盘/)).toBeVisible();
  await page.getByText("单独查看每种情况的走势和条件").click();
  await page.getByLabel("选择一条候选假设").selectOption({ index: 1 });
  await expect(page.locator(".candidate-main-route-selected")).toContainText("例时 16:43:33");
  await expect(page.locator(".candidate-main-route-selected")).toContainText("2050-02");
  await expect(page.locator(".candidate-main-route")).not.toContainText("15:30");
  await page.getByRole("link", { name: "查看专业排盘详情" }).click();
  await expect(page.getByRole("button", { name: "准备完整候选组 JSON" })).toBeVisible();
  await expect(page.getByText("甲辰 丙寅 戊戌 庚申", { exact: true })).toBeVisible();
});

test("交节所在分钟可补秒，或保留两种可能并重新打开", async ({ page }) => {
  test.setTimeout(120_000);
  for (const second of ["06", "07", null]) {
    await page.goto("/new");
    await page.getByLabel(/出生日期/).fill("2024-02-04", { timeout: 60_000 });
    await page.getByLabel(/^出生时间/).fill("16:27");
    await page.getByRole("searchbox", { name: "出生城市" }).fill("上海");
    await page.getByRole("button", { name: /上海 · Shanghai/ }).first().click();
    await page.getByRole("combobox", { name: "出生性别" }).selectOption("male");
    await page.getByRole("button", { name: "核对出生资料" }).click();
    const section = page.getByRole("region", { name: "核对出生时段" });
    await expect(section).toContainText("16:27:00—16:27:07");
    await expect(section).toContainText("16:27:07—16:28:00");
    await expect(page.getByRole("button", { name: "保存出生资料，看解读" })).toHaveCount(0);
    if (second) {
      await section.getByLabel("补填秒数（选填）").selectOption(second);
      await expect(page.getByLabel(/^出生时间/)).toHaveValue("16:27:" + second);
      await page.getByRole("button", { name: "核对出生资料" }).click();
      await expect(page.getByRole("heading", { name: "命盘已生成" })).toBeVisible();
      await page.getByText("查看排盘细节").click();
      await page.getByText("查看四柱与计算依据").click();
      await expect(page.locator(".mini-pillars strong")).toHaveText((second === "06" ? "癸卯乙丑" : "甲辰丙寅").concat("戊戌庚申").split(""));
    } else {
      await page.getByRole("button", { name: "保存两种可能，看候选命盘" }).click();
      await expect(page).toHaveURL(/\/candidate-sets\/.+\?view=reading$/);
      await page.reload();
      await expect(page.getByText(/出生记录只到 16:27/)).toBeVisible();
      const rows = page.getByRole("table", { name: "候选时段四柱对照" }).getByRole("row");
      await expect(rows).toHaveCount(3);
      await expect(rows.nth(1).getByRole("cell")).toHaveText(["癸卯", "乙丑", "戊戌", "庚申"]);
      await expect(rows.nth(2).getByRole("cell")).toHaveText(["甲辰", "丙寅", "戊戌", "庚申"]);
      await page.getByLabel("候选走势起始年").fill("2050");
      await page.getByRole("button", { name: "核对全部候选的走势" }).click();
      await expect(page.getByText(/已核对 2\/2 个时段、2\/2 张示例盘/)).toBeVisible();
      await page.getByText("单独查看每种情况的走势和条件").click();
      for (const [index, time] of [[1, "16:27:03"], [2, "16:27:33"]] as const) {
        await page.getByLabel("选择一条候选假设").selectOption({ index });
        await expect(page.locator(".candidate-main-route-selected")).toContainText("例时 " + time);
        await expect(page.locator(".candidate-main-route-selected")).toContainText("2050-02");
      }
    }
  }
});
