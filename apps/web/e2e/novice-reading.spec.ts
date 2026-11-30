import { chromium, expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function createPerson(page: Page, alias: string, date: string, fromHome = false) {
  await page.goto(fromHome ? "/" : "/new");
  if (fromHome) await page.getByRole("link", { name: "用我的出生资料", exact: true }).click();
  await page.getByLabel(/出生日期/).fill(date, { timeout: 60_000 });
  await page.getByRole("combobox", { name: /出生国家或地区/ }).selectOption("CN");
  await page.getByRole("combobox", { name: /选择出生城市/ }).selectOption({ label: "上海 · Shanghai" });
  await page.locator('input[type="time"]').fill("08:26");
  await page.getByRole("combobox", { name: /出生性别/ }).selectOption("male");
  await page.getByLabel(/怎么称呼你（可选）/).fill(alias);
  await page.getByRole("button", { name: "核对出生资料", exact: true }).click();
  await page.getByRole("button", { name: "保存出生资料，看解读", exact: true }).click();
  await expect(page.locator(".reading-main-route-identity")).toContainText(alias, { timeout: 30_000 });
}

test("电脑端从首页建档，重开后找回刚保存的年度专题原文", async ({ baseURL }, info) => {
  const open = () => chromium.launchPersistentContext(info.outputPath("desktop-profile"), {
    channel: "msedge", baseURL, viewport: { width: 1440, height: 960 }, reducedMotion: "reduce"
  });
  let context = await open();
  try {
    let page = context.pages()[0]!;
    await createPerson(page, "叶青", "1995-08-18", true);
    const card = page.locator(".reading-main-route");
    const year = await card.getByLabel("起始年份").inputValue();
    await card.getByRole("button", { name: "感情", exact: true }).click();
    const live = page.locator(".reading-explanation-results article .reading-summary-explanation");
    await expect(live.first()).toBeVisible();
    const opening = await live.allTextContents();
    await page.getByRole("button", { name: `保存${year}年感情解读`, exact: true }).click();
    await page.getByRole("button", { name: "确认保存这段解读", exact: true }).click();
    const receipt = page.getByRole("link", { name: "打开刚保存的原文", exact: true });
    await expect(receipt).toBeVisible();
    const savedUrl = await receipt.getAttribute("href");

    await context.close();
    context = await open();
    page = context.pages()[0]!;
    await page.goto("/");
    await page.getByRole("link", { name: "打开我的报告", exact: true }).click();
    const latest = page.getByRole("region", { name: "最近保存" });
    await expect(latest).toContainText(`叶青 · ${year}年感情解读`);
    const resume = latest.getByRole("link", { name: "打开这份原文" });
    await expect(resume).toHaveAttribute("href", savedUrl!);
    await resume.click();
    await expect(page.locator(".reading-saved-record[open] .reading-summary-explanation")).toHaveText(opening);
  } finally {
    await context.close();
  }
});

test("新手在小屏建档、看今年事业、返回多年范围，重开后按人找回", async ({ baseURL }, info) => {
  const profile = info.outputPath("isolated-profile");
  const open = () => chromium.launchPersistentContext(profile, {
    channel: "msedge", baseURL, viewport: { width: 390, height: 844 }, reducedMotion: "reduce"
  });
  let context = await open();
  const errors: string[] = [];
  const listen = (page: Page) => page.on("pageerror", error => errors.push(error.message));
  try {
    let page = context.pages()[0]!;
    listen(page);
    await createPerson(page, "林安", "1995-08-18");
    const card = page.locator(".reading-main-route");
    const period = await card.locator(".reading-main-route-identity span").innerText();
    const year = await card.getByLabel("起始年份").inputValue();
    const conclusion = await card.getByRole("heading", { level: 2 }).innerText();
    const sections = page.getByRole("navigation", { name: "人物解读" });
    await sections.getByRole("button", { name: "看懂自己" }).click();
    await expect(page.getByRole("button", { name: "本命理解" })).toHaveAttribute("aria-pressed", "true");
    await sections.getByRole("button", { name: "看今年" }).click();
    await expect(card.getByLabel("查看范围")).toHaveValue("year");
    await sections.getByRole("button", { name: "看阶段变化" }).click();
    await expect(card.getByLabel("查看范围")).toHaveValue("three_years");
    await sections.getByRole("link", { name: "看命盘依据" }).click();
    await expect(page.getByRole("heading", { name: "四柱结构矩阵" })).toBeVisible();
    await page.goBack();
    await expect(card.locator(".reading-main-route-identity")).toContainText(period);
    const evidence = card.locator("details.reading-main-route-evidence > summary");
    await evidence.focus();
    await page.keyboard.press("Enter");
    await expect(card.getByText("关键条件原句", { exact: true })).toBeVisible();
    await page.keyboard.press("Enter");
    await card.getByRole("button", { name: new RegExp("看.*" + year + ".*重点") }).click();
    await page.getByRole("button", { name: "事业发展", exact: true }).click();
    await expect(page.getByRole("combobox", { name: "年份", exact: true })).toHaveValue(year);
    await expect(page.getByRole("heading", { name: year + "年 · 事业", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "返回刚才的综合走势" }).click();
    await expect(card.locator(".reading-main-route-identity")).toContainText(period);
    await expect(card.getByLabel("查看范围")).toHaveValue("three_years");
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: info.outputPath("main-reading.png") });
    await page.getByRole("button", { name: `保存 ${period}的解读`, exact: true }).click();
    await expect(page.locator(".reading-main-route-confirmation")).toContainText(period);
    await page.getByRole("button", { name: "确认保存这份解读", exact: true }).click();
    await expect(page.getByRole("link", { name: "打开刚保存的原文" })).toBeVisible();
    await createPerson(page, "周宁", "1997-05-14");
    await context.close();
    context = await open();
    page = context.pages()[0]!;
    listen(page);
    await page.goto("/");
    await page.getByRole("navigation", { name: "手机主导航" }).getByRole("link", { name: "档案" }).click();
    await page.getByRole("link", { name: "周宁的个人档案" }).click();
    await expect(page.getByText(/还没有保存报告/)).toBeVisible();
    await page.getByRole("link", { name: "返回档案列表" }).click();
    await page.getByRole("link", { name: "林安的个人档案" }).click();
    await page.locator("summary").filter({ hasText: /林安.*年的解读/ }).click();
    await expect(page.getByRole("button", { name: "导出这份主走势阅读稿" })).toBeVisible();
    await expect(page.locator(".reading-saved-record[open]")).toContainText(conclusion);
    await expect(page.locator(".reading-saved-record[open]")).toContainText(period);
    await page.addStyleTag({ content: "html { font-size: 24px !important; }" });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("navigation", { name: "手机主导航" }).getByRole("link", { name: "我的" }).click();
    await page.getByRole("link", { name: "关于哈基米八字" }).click();
    const build = await page.locator('meta[name="hakimi-build-version"]').getAttribute("content");
    expect(build).toBeTruthy();
    await expect(page.getByText(build!, { exact: true })).toBeVisible();
    await expect(page.getByText(new URL(page.url()).origin, { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

test("温哥华回拨日只记得时段，保存后重读原时段", async ({ page }) => {
  await page.goto("/new");
  await page.getByLabel(/出生日期/).fill("2024-11-03", { timeout: 60_000 });
  await page.getByRole("combobox", { name: /出生国家或地区/ }).selectOption("CA");
  const city = page.getByRole("combobox", { name: /选择出生城市/ });
  const vancouver = await city.getByRole("option", { name: /^温哥华 · Vancouver$/ }).first().getAttribute("value");
  expect(vancouver).toBeTruthy();
  await city.selectOption(vancouver!);
  await expect(page.getByRole("combobox", { name: "出生地时区" })).toHaveValue("America/Vancouver");
  await page.getByRole("combobox", { name: /记得几点出生吗/ }).selectOption("hour_range");
  await page.getByRole("combobox", { name: /记得的出生时段/ }).selectOption("01:00—03:00");
  await page.getByRole("button", { name: "核对出生资料" }).click();
  await page.getByRole("button", { name: "保存资料，看可能的命盘" }).click();
  await expect(page).toHaveURL(/\/candidate-sets\//);
  await page.reload();
  await expect(page.getByText(/记得的出生时段为 01:00—03:00/)).toBeVisible();
  await page.getByText(/查看这个时段的 1 个候选/).click();
  await expect(page.locator("details[open]").filter({ hasText: "这个时段" }).first()).toContainText(/较早时刻.+较晚时刻/);
});
