import { expect, test, type Page } from "@playwright/test";

const experience = "周五接手新项目，工作量没增加。";
const note = "工作经历其实不同，岗位没有变化。";

function comparison(page: Page) {
  const review = page.getByRole("region", { name: "走势与经历对照" });
  const years = review.getByRole("group", { name: "逐年对照" });
  const year = (n: number) => years.getByRole("button", { name: new RegExp(`^${n}年`) });
  const records = review.locator(".years-record");
  return { review, years, year, records };
}

async function recordSeptemberEvent(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-13T06:10:00Z"));
  await page.goto("/");
  await page.getByRole("link", { name: "用我的出生资料", exact: true }).click();
  await page.getByLabel(/出生日期/).fill("1995-08-18");
  await page.locator('input[type="time"]').fill("08:26");
  await page.getByRole("searchbox", { name: "出生城市" }).fill("北京");
  await page.getByRole("button", { name: /北京 · Beijing/ }).click();
  await page.getByRole("combobox", { name: "出生性别" }).selectOption("male");
  await page.getByLabel(/怎么称呼你/).fill("小林");
  await page.getByRole("button", { name: "核对出生资料" }).click();
  await page.getByRole("button", { name: "保存出生资料，看解读" }).click();
  await page.getByRole("button", { name: "对照往年经历" }).click();
  const { review, year, records } = comparison(page);
  await expect(year(2024)).toHaveAttribute("aria-pressed", "true");
  await review.getByRole("button", { name: "记一件事" }).click();
  await review.getByLabel("发生月份", { exact: true }).selectOption("09");
  await review.getByLabel("发生日", { exact: true }).selectOption("20");
  await review.getByLabel("发生了什么？", { exact: true }).fill(experience);
  await review.getByRole("button", { name: "保存经历" }).click();
  await expect(records.filter({ hasText: experience })).toContainText("2024-09-20");
}

test("三年走势按发生月份分开展示经历与后记，重开后能回到同一份工作原文", async ({ page }) => {
  await recordSeptemberEvent(page);
  const { review, years, year, records } = comparison(page);
  await expect(years.getByRole("button")).toHaveCount(3);
  const live = page.url();
  await page.getByRole("button", { name: "保存 2024—2026年的解读", exact: true }).click();
  await page.getByRole("link", { name: "打开刚保存的原文" }).click();
  await expect(review.getByRole("heading", { name: "2024年 · 保存时的解读" })).toBeVisible();
  const report = new URL(page.url()).searchParams.get("report");
  expect(report).toBeTruthy();
  const work = review.locator(".years-topic").filter({ has: page.getByText("工作", { exact: true }) }).first();
  await work.getByRole("button", { name: "工作 · 写后记", exact: true }).click();
  const original = await work.locator(".reading-postscript blockquote").innerText();
  expect(original.replace("保存时的原句", "").trim()).not.toBe("");
  await work.getByLabel("后来发生了什么？").fill(note);
  await work.getByLabel("发生日期（选填）").fill("2024-10-07");
  await work.getByRole("button", { name: "保存后记" }).click();
  await expect(work.getByText("后记已保存，报告原文保留。", { exact: true })).toBeVisible();
  await expect(records.filter({ hasText: note })).toContainText("2024-10-07");
  await expect(work.locator(".reading-postscript blockquote")).toHaveText(original);

  await page.goto(live);
  await expect(records).toHaveCount(2);
  await year(2025).click();
  await expect(review.getByText("这一年还没有记录。")).toBeVisible();
  await expect(records).toHaveCount(0);
  await year(2024).click();
  await review.getByRole("button", { name: /^9月/ }).click();
  await expect(records).toHaveCount(1);
  await expect(records).toContainText(experience);
  await review.getByRole("button", { name: /^10月/ }).click();
  await expect(records).toHaveCount(1);
  await expect(records).toContainText(note);
  await expect(review).not.toContainText(experience);
  await review.getByRole("link", { name: /回到后记原文/ }).click();
  const linked = page.getByRole("region", { name: "已保存的后记" }).filter({ hasText: note });
  await expect(linked).toBeVisible();
  expect(new URL(page.url()).searchParams.get("report")).toBe(report);
  await page.reload();
  await expect(linked).toBeVisible();
  await expect(page.locator(".reading-postscript").filter({ has: linked }).locator("blockquote")).toHaveText(original);
});

test("小林示例的三年和十年对照只展示虚构记录，同名同生日的个人经历不会混入", async ({ page }) => {
  await recordSeptemberEvent(page);
  await page.goto("/example");
  await page.getByRole("button", { name: "对照往年经历" }).click();
  const { review, years, year, records } = comparison(page);
  await expect(review).toContainText("小林的经历和后记均为虚构示例");
  await expect(years.getByRole("button")).toHaveCount(3);
  await expect(records).toHaveCount(2);
  await expect(review).not.toContainText(experience);
  await expect(review.getByRole("button", { name: "记一件事" })).toHaveCount(0);
  await review.getByRole("button", { name: /^4月/ }).click();
  await expect(records).toHaveCount(1);
  await expect(records).toContainText("第一次自己带新人");
  await page.getByRole("combobox", { name: "查看范围" }).selectOption("ten_years");
  await expect(years.getByRole("button")).toHaveCount(10);
  await expect(year(2033)).toBeVisible();
  await year(2028).click();
  await expect(review.getByRole("heading", { name: "2028年 · 当前解读" })).toBeVisible();
  await review.getByRole("button", { name: /^12月.*转折/ }).click();
  await expect(review.locator(".years-calendar-period").first()).toBeVisible();
  await expect(review.getByRole("heading", { name: "2028年12月 · 当前解读" })).toBeVisible();
  await expect(year(2028)).toHaveAttribute("aria-pressed", "true");
  await expect(review.locator(".years-change")).toContainText("2028-12-21 04:58");
  await year(2024).click();
  await review.getByRole("button", { name: /^9月/ }).click();
  await expect(records).toHaveCount(1);
  await expect(records).toContainText("实际只省了一小时");
  await expect(review).not.toContainText(experience);
});

test("只记得年份的经历不填进某个月，换了范围还可以找回有记录的年份", async ({ page }) => {
  await recordSeptemberEvent(page);
  const { review, year } = comparison(page);
  await year(2025).click();
  await review.getByRole("button", { name: "记一件事" }).click();
  const undated = "这年换了办公室，只记得年份。";
  await review.getByLabel("发生了什么？", { exact: true }).fill(undated);
  await review.getByRole("button", { name: "保存经历" }).click();
  await expect(review.getByText(undated)).toBeVisible();
  await review.getByRole("button", { name: /^8月/ }).click();
  await expect(review.getByText("这个月还没有记录。")).toBeVisible();
  await expect(review.getByText(undated)).toBeHidden();
  await review.getByText(/未注明月份或发生在其他年份的记录/).click();
  await expect(review.getByText(undated)).toBeVisible();
  await page.getByRole("combobox", { name: "起始年份" }).selectOption("2018");
  await expect(year(2018)).toBeVisible();
  await review.getByRole("button", { name: "2024年 →" }).click();
  await expect(year(2024)).toHaveAttribute("aria-pressed", "true");
  await expect(review.getByText(experience)).toBeVisible();
  await page.getByRole("combobox", { name: "查看范围" }).selectOption("ten_years");
  await expect(year(2033)).toBeVisible();
  for (const width of [1024, 360]) {
    await page.setViewportSize({ width, height: 800 });
    const bounds = await review.boundingBox();
    expect(bounds!.x).toBeGreaterThan(8);
    expect(bounds!.x + bounds!.width).toBeLessThan(width - 8);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
