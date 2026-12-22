import { chromium, expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

async function createPerson(page: Page, alias: string, date: string, fromHome = false) {
  await page.goto(fromHome ? "/" : "/new");
  if (fromHome) await page.getByRole("link", { name: "用我的出生资料", exact: true }).click();
  await page.getByLabel(/出生日期/).fill(date, { timeout: 60_000 });
  await page.getByRole("searchbox", { name: "出生城市" }).fill("上海");
  await page.getByRole("button", { name: /上海 · Shanghai（中国）/ }).click();
  await page.locator('input[type="time"]').fill("08:26");
  await page.getByRole("combobox", { name: /出生性别/ }).selectOption("male");
  await page.getByLabel(/怎么称呼你（可选）/).fill(alias);
  await page.getByRole("button", { name: "核对出生资料", exact: true }).click();
  const [year, month, day] = date.split("-").map(Number);
  await expect(page.getByText(`${alias}，${year}年${month}月${day}日上午8:26，上海，男`, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "保存出生资料，看解读", exact: true }).click();
  await expect(page.locator(".reading-main-route-identity")).toContainText(alias, { timeout: 30_000 });
}

async function selectSolarMonth(article: Locator, solarTerm: string) {
  const picker = article.getByRole("combobox", { name: "看这段的流月" });
  const option = picker.getByRole("option", { name: new RegExp(solarTerm) });
  await expect(option).toHaveCount(1);
  await picker.selectOption((await option.getAttribute("value"))!);
}

test("小林从感情原句读到节令月，前进后退仍回到同一年同一句", async ({ page }, info) => {
  await page.clock.setFixedTime(new Date("2026-08-15T08:00:00Z"));
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");
  await page.getByRole("link", { name: "先看一个例子", exact: true }).click();
  const main = page.locator(".reading-main-route");
  const origin = main.getByRole("button", { name: "感情", exact: true });
  await expect(origin).toHaveAccessibleDescription(/今年感情是否有转折，线索还不够/);
  await expect(main.getByRole("combobox", { name: "看这段的流月" })).toHaveCount(0);
  await origin.press("Enter");
  const articles = page.locator("article[data-reading-conclusion]").filter({ has: page.getByRole("heading", { name: /2026年.*感情/ }) });
  await expect(articles).toHaveCount(1);
  const sentence = articles.locator(".reading-summary-explanation").first();
  const original = await sentence.innerText();
  await expect(articles).toContainText("丙午");
  await expect(articles).toContainText("辛巳大运");
  const picker = articles.getByRole("combobox", { name: "看这段的流月" });
  await expect(picker.getByRole("option")).toHaveCount(13);
  await selectSolarMonth(articles, "立春");
  const month = page.getByRole("region", { name: "流月感情解读" });
  await expect(month.getByRole("heading", { name: /2026.*立春.*感情/ })).toBeFocused();
  await expect(month).toContainText(/流月(?:是)?庚寅/);
  await expect(month).toContainText("2026-02-04 04:02");
  await expect(month).toContainText("2026-03-05 21:59");
  await expect(month).toContainText("辛巳大运");
  await expect(month.getByText(/若已有伴侣，两个人在相处上可能有些不合拍/)).toBeVisible();
  await expect(month).not.toContainText(/分居|考虑分开/);
  await expect(month.getByText(/月干的甲是正财.*月干庚与甲相冲/)).toBeVisible();
  const monthText = await month.locator(".reading-month-meaning").first().innerText();
  await month.locator("summary").click();
  await expect(month).toContainText(/日干辛.*庚.*劫财/s);
  await expect(month).toContainText("日柱辛巳");
  await month.screenshot({ path: info.outputPath("xiaolin-2026-lichun.png") });
  await page.goBack();
  await expect(sentence).toBeFocused();
  await expect(sentence).toHaveText(original);
  await expect(sentence).toBeInViewport();
  await page.goForward();
  await expect(month.locator(".reading-month-meaning").first()).toHaveText(monthText);
  await month.getByRole("button", { name: "回到这段感情原文" }).press("Enter");
  await expect(sentence).toBeFocused();
  await page.getByRole("button", { name: "回到报告里的感情原句" }).press("Enter");
  await expect(origin).toBeFocused();
  await expect(origin).toBeInViewport();
  await expect(main.getByRole("heading", { name: "小林的2026年" })).toBeVisible();
});

test("小林立冬月同读己合甲与亥冲巳，逐次返回原词和年度原句", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-15T08:00:00Z"));
  await page.goto("/example");
  await page.locator(".reading-main-route").getByRole("button", { name: "感情", exact: true }).click();
  const annual = page.locator("article[data-reading-conclusion]").filter({ has: page.getByRole("heading", { name: /2026年.*感情/ }) });
  const sentence = annual.locator(".reading-summary-explanation").first();
  await selectSolarMonth(annual, "立冬");
  const month = page.getByRole("region", { name: "流月感情解读" });
  await expect(month).toContainText("具体安排却未必合拍");
  await expect(month).not.toContainText(/订婚|婚事|分居|考虑分开|这项线索较弱/);
  for (const [word, from, natal, transit] of [["己与甲相合", "month", "甲", "己"], ["六冲", "day", "巳", "亥"]]) {
    const trigger = month.getByRole("button", { name: word, exact: true });
    await trigger.press("Enter");
    const dialog = page.getByRole("dialog", { name: word + "在盘上的位置" });
    await expect(dialog.locator(`mark[data-pillar="${from}"]`)).toHaveText(natal!);
    await expect(dialog.locator('mark[data-pillar="monthly"]')).toHaveText(transit!);
    if (word === "六冲") await page.keyboard.press("Escape");
    else await dialog.getByRole("button", { name: "回到原句" }).click();
    await expect(trigger).toBeFocused();
  }
  await page.keyboard.press("Escape");
  await expect(sentence).toBeFocused();
});

test("小林从两段相同的原句读大雪月桃花，核对起查字、当段大运和返回位置", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-15T08:00:00Z"));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/");
  await page.getByRole("link", { name: "先看一个例子", exact: true }).click();
  await page.locator(".reading-main-route").getByRole("button", { name: "感情", exact: true }).click();
  await page.getByRole("combobox", { name: "年份", exact: true }).selectOption("2028");
  const segments = page.locator("article[data-reading-conclusion]").filter({ has: page.getByRole("heading", { name: /2028年.*感情/ }) });
  await expect(segments).toHaveCount(2);
  const month = page.getByRole("region", { name: "流月感情解读" });
  const table = month.getByRole("table", { name: "出生盘、大运、流年和流月的桃花对照" });
  const current = table.locator("th[aria-current=true]");
  for (const [index, part] of ["交运前", "交运后"].entries()) {
    const segment = segments.nth(index);
    const sentence = segment.locator(".reading-summary-explanation").first();
    const original = await sentence.innerText();
    await segment.getByRole("button", { name: "大雪月的桃花", exact: true }).press("Enter");
    await expect(month.getByRole("heading", { name: /2028.*大雪.*感情/ })).toBeFocused();
    await expect(month).toContainText(/出生四柱里没见桃花.*甲子月.*年支“亥”.*流月的“子”/s);
    await expect(month).toContainText(/年支亥.*子.*日支巳.*午.*亥、申、巳、辰/s);
    await expect(table.locator("mark[data-peach-origin]")).toHaveText("亥");
    await expect(table.locator("mark[data-peach-month]")).toHaveText("子");
    await expect(table.locator("tbody tr").first().locator("td")).toHaveText(["乙亥", "甲申", "辛巳", "壬辰", "辛巳", "庚辰", "戊申", "甲子"]);
    await expect(table).toBeInViewport({ ratio: 1 });
    await expect(table.getByRole("button", { name: "流月甲子的桃花", exact: true })).toBeVisible();
    await expect(current).toHaveCount(1);
    await expect(current).toContainText(part);
    if (index === 0) {
      await month.getByRole("button", { name: "回到这段感情原文" }).click();
    } else {
      await page.reload();
      await expect(current).toContainText(part);
      await page.goBack();
      await expect(sentence).toBeFocused();
      await page.goForward();
      await expect(current).toContainText(part);
      await page.goBack();
    }
    await expect(sentence).toBeFocused();
    await expect(sentence).toHaveText(original);
    await expect(sentence).toBeInViewport();
  }
  await segments.first().getByRole("button", { name: "芒种月的桃花", exact: true }).click();
  await expect(table.locator("mark[data-peach-origin]")).toHaveText("巳");
  await expect(table.locator("mark[data-peach-month]")).toHaveText("午");
  await page.keyboard.press("Escape");
  await expect(segments.first().locator(".reading-summary-explanation").first()).toBeFocused();
  await expect(segments.last().getByRole("button", { name: "芒种月的桃花", exact: true })).toHaveCount(0);
});

test("从感情专题换到小林的交运年，读同一个大雪月后各自回到原段", async ({ page }, info) => {
  await page.clock.setFixedTime(new Date("2026-08-15T08:00:00Z"));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.getByRole("link", { name: "先看一个例子", exact: true }).click();
  const main = page.locator(".reading-main-route");
  const origin = main.getByRole("button", { name: "感情", exact: true });
  await origin.click();
  await page.getByRole("combobox", { name: "年份", exact: true }).selectOption("2028");
  const articles = page.locator("article[data-reading-conclusion]").filter({ has: page.getByRole("heading", { name: /2028年.*感情/ }) });
  await expect(articles).toHaveCount(2);
  const first = articles.first(), second = articles.last();
  await expect(first).toContainText("辛巳大运");
  await expect(second).toContainText("庚辰大运");
  await expect(second).toContainText("2028-12-21 04:58");
  const earlier = first.getByRole("combobox", { name: "看这段的流月" });
  const later = second.getByRole("combobox", { name: "看这段的流月" });
  await expect(earlier.getByRole("option", { name: /小寒/ })).toHaveCount(0);
  await expect(later.getByRole("option", { name: /立春/ })).toHaveCount(0);
  await expect(later.getByRole("option", { name: /小寒/ })).toHaveCount(1);
  const month = page.getByRole("region", { name: "流月感情解读" });
  for (const segment of [first, second]) {
    const sentence = segment.locator(".reading-summary-explanation").first();
    const text = await sentence.innerText();
    await selectSolarMonth(segment, "大雪");
    await expect(month.getByRole("heading", { name: /2028.*大雪.*感情/ })).toBeFocused();
    await expect(month).toContainText(/流月(?:是)?甲子/);
    await expect(month).toContainText("戊申");
    await expect(month).toContainText("2028-12-06 22:24");
    await expect(month).toContainText("2029-01-05 09:41");
    await expect(month.locator("mark[data-peach-origin]")).toHaveText("亥");
    await expect(month.locator("mark[data-peach-month]")).toHaveText("子");
    await expect(month.getByText(/如果单身，这个月有机会认识聊得来的人/).first()).toBeVisible();
    await expect(month).toContainText("每年到这个节气，月支都是子");
    await expect(month.getByText(/月干甲对日干辛叫正财.*正财当作伴侣星/).first()).toBeVisible();
    await expect(month).toContainText(/月初走辛巳大运.*2028-12-21 04:58.*起走庚辰大运/s);
    if (segment === second) {
      await month.screenshot({ path: info.outputPath("xiaolin-2028-daxue.png") });
      await page.reload();
      await expect(month.getByRole("heading", { name: /2028.*大雪.*感情/ })).toBeVisible();
      await page.goBack();
    } else {
      await month.getByRole("button", { name: "回到这段感情原文" }).click();
    }
    await expect(sentence).toBeFocused();
    await expect(sentence).toHaveText(text);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(sentence).toBeInViewport();
  }
  await selectSolarMonth(second, "小寒");
  await expect(month.getByRole("heading", { name: /2029.*小寒.*感情/ })).toBeVisible();
  await expect(month).toContainText("戊申");
  await expect(month).toContainText("2029-01-05 09:41");
  await expect(month.locator("mark[data-peach-month]")).toHaveCount(0);
  await page.goBack();
  await expect(second.locator(".reading-summary-explanation").first()).toBeFocused();
  await page.goBack();
  await expect(main.getByRole("heading", { name: "小林的2026年" })).toBeVisible();
  await expect(origin).toBeFocused();
});

test("自己的报告按本人日干读节令月，返回后仍可保存相应年份的感情原文", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-15T08:00:00Z"));
  await createPerson(page, "五月", "1995-05-18", true);
  const main = page.locator(".reading-main-route");
  await main.getByLabel("起始年份").selectOption("2032");
  await expect(main.getByRole("heading", { name: "五月的2032年" })).toBeVisible();
  await main.getByRole("button", { name: "感情", exact: true }).click();
  const year = page.locator("article[data-reading-conclusion]").filter({ has: page.getByRole("heading", { name: /2032年.*感情/ }) }).first();
  const sentence = year.locator(".reading-summary-explanation").first();
  const original = await sentence.innerText();
  await selectSolarMonth(year, "惊蛰");
  const month = page.getByRole("region", { name: "流月感情解读" });
  await expect(month.getByRole("heading", { name: /2032.*惊蛰.*感情/ })).toBeVisible();
  await expect(month).toContainText(/流月(?:是)?癸卯/);
  await month.locator("summary").click();
  await expect(month).toContainText(/日干己.*癸.*偏财/s);
  await expect(month).toContainText("日柱己酉");
  await month.getByRole("button", { name: "回到这段感情原文" }).click();
  await expect(sentence).toBeFocused();
  await expect(sentence).toHaveText(original);
  await year.getByRole("button", { name: "芒种月的桃花", exact: true }).click();
  const comparison = month.getByRole("table", { name: "出生盘、大运、流年和流月的桃花对照" });
  const from = comparison.locator("mark[data-peach-origin]");
  const target = comparison.locator("mark[data-peach-target]");
  await expect(from).toHaveText("酉");
  await expect(target).toHaveText("午");
  await comparison.getByRole("button", { name: "流年壬子的桃花", exact: true }).click();
  await expect(from).toHaveText("亥");
  await expect(target).toHaveText("子");
  await comparison.getByRole("button", { name: "流月丙午的桃花", exact: true }).click();
  await expect(from).toHaveText("酉");
  await expect(target).toHaveText("午");
  await month.getByRole("button", { name: "回到这段感情原文" }).click();
  await expect(sentence).toBeFocused();
  await page.getByRole("button", { name: "保存2032年感情解读", exact: true }).click();
  await page.getByRole("link", { name: "打开刚保存的原文", exact: true }).click();
  await expect(page.locator("article.reading-saved-record .reading-summary-explanation").first()).toHaveText(original);
});

test("从首页展开自己的年度预览，读完月份后回到首页原来的感情句", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-15T08:00:00Z"));
  await createPerson(page, "小林预览", "1995-08-18", true);
  await page.getByRole("link", { name: "首页", exact: true }).first().click();
  await page.getByText("在这里翻看年份", { exact: true }).click();
  const preview = page.locator(".dashboard-main-route-card");
  await preview.getByLabel("起始年份").selectOption("2028");
  const heading = preview.getByRole("heading", { name: "小林预览的2028年" });
  await expect(heading).toBeVisible();
  const origin = preview.getByRole("button", { name: "感情", exact: true });
  const description = await origin.locator("span").first().innerText();
  await origin.press("Enter");
  await page.getByRole("combobox", { name: "年份", exact: true }).selectOption("2029");
  const segment = page.locator("article[data-reading-conclusion]").filter({ has: page.getByRole("heading", { name: /2029年.*感情/ }) });
  await selectSolarMonth(segment, "立春");
  const month = page.getByRole("region", { name: "流月感情解读" });
  await expect(month.getByRole("heading", { name: /2029.*立春.*感情/ })).toBeVisible();
  await month.getByRole("button", { name: "回到这段感情原文" }).click();
  await expect(segment.locator(".reading-summary-explanation").first()).toBeFocused();
  await page.getByRole("button", { name: "回到报告里的感情原句" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(heading).toBeVisible();
  await expect(origin).toHaveAccessibleDescription(description);
  await expect(origin).toBeFocused();
  await expect(origin).toBeInViewport();
  await page.goForward();
  await expect(segment.locator(".reading-summary-explanation").first()).toBeFocused();
  await page.goBack();
  await expect(heading).toBeVisible();
  await expect(origin).toBeFocused();
});

test("电脑首页在首屏读到小禾的例子，点一下就能看她的解读", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const header = page.getByRole("banner", { name: "哈基米八字" });
  const title = page.getByRole("heading", { name: "读一读你的八字" });
  const excerpt = page.getByRole("article", { name: /桃花/ });
  await expect(header).toBeVisible();
  await expect(title).toBeInViewport();
  await expect(excerpt.getByRole("link", { name: "读小禾的例子" })).toBeInViewport();
  const masthead = (await header.boundingBox())!;
  const heading = (await title.boundingBox())!;
  expect(masthead.y + masthead.height).toBeLessThanOrEqual(heading.y);
  expect(masthead.width).toBeGreaterThan(1000);
  await page.screenshot({ path: info.outputPath("desktop-home.png") });
  await excerpt.getByRole("link", { name: "读小禾的例子" }).click();
  await expect(page.getByRole("region", { name: "出生盘里的桃花", exact: true })).toContainText("日柱带桃花");
});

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
    await expect(card.getByRole("heading", { name: `叶青的${year}年`, exact: true })).toBeInViewport();
    for (const name of ["工作", "收入", "感情"]) await expect(card.getByRole("button", { name, exact: true })).toBeInViewport();
    await expect(page.getByRole("heading", { name: "四柱命盘" })).toBeHidden();
    await page.screenshot({ path: info.outputPath("desktop-first-reading.png") });
    await card.getByRole("button", { name: "感情", exact: true }).click();
    const live = page.locator(".reading-explanation-results article .reading-summary-explanation");
    await expect(live.first()).toBeVisible();
    const opening = await live.allTextContents();
    await page.getByRole("button", { name: "下一年" }).click();
    await expect(page.getByRole("heading", { name: `${Number(year) + 1}年 · 感情`, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "上一年" }).click();
    await expect(live).toHaveText(opening);
    await page.getByRole("button", { name: `保存${year}年感情解读`, exact: true }).click();
    const receipt = page.getByRole("link", { name: "打开刚保存的原文", exact: true });
    await expect(receipt).toBeVisible();
    const savedUrl = await receipt.getAttribute("href");

    await context.close();
    context = await open();
    page = context.pages()[0]!;
    await page.goto("/");
    const latest = page.getByRole("region", { name: "最近保存" });
    await expect(latest).toContainText(`叶青 · ${year}年感情解读`);
    const resume = latest.getByRole("link", { name: "打开这份报告" });
    await expect(resume).toHaveAttribute("href", savedUrl!);
    await resume.click();
    await expect(page.locator("article.reading-saved-record .reading-summary-explanation")).toHaveText(opening);
    await expect(page.getByRole("button", { name: "导出这份范围阅读稿" })).toBeHidden();
    await page.screenshot({ path: info.outputPath("desktop-saved-reading.png") });
  } finally {
    await context.close();
  }
});

test("从首页示例看日柱带桃花，点开十神看它在这张盘里的作用", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");
  await page.getByRole("link", { name: "先看一个例子", exact: true }).click();
  const stars = page.getByRole("button", { name: "桃花与红艳煞", exact: true });
  await expect(stars).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("link", { name: /看出生盘，查十神和神煞/ }).click();
  const natal = page.getByRole("region", { name: "出生时的命盘", exact: true });
  await expect(natal.getByRole("heading", { name: "出生时的命盘" })).toBeInViewport();
  await expect(natal).toContainText("辛巳");
  const horse = natal.getByRole("button", { name: "日柱辛巳的驿马" });
  await horse.focus();
  await page.keyboard.press("Enter");
  const horseReading = natal.getByRole("region", { name: "日柱辛巳的驿马" });
  await expect(horseReading).toContainText("年柱乙亥");
  await expect(horseReading).toContainText("日柱辛巳");
  await expect(horseReading).toContainText("按年支查驿马");
  await expect(horseReading).toContainText("换环境");
  await natal.getByRole("button", { name: "四柱、阴阳与五行", exact: true }).click();
  await expect(horseReading).toBeHidden();
  await expect(natal.getByRole("region", { name: "四柱、阴阳与五行" })).toContainText("日主");
  await natal.getByRole("button", { name: "干支的合冲刑害", exact: true }).click();
  const relations = natal.getByRole("region", { name: "干支的合冲刑害" });
  await expect(relations).toContainText("亥");
  await expect(relations).toContainText("冲");
  await stars.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "出生盘里的桃花", exact: true })).toContainText("没有见到桃花");
  await page.getByRole("link", { name: /看一个桃花和红艳都落在日柱的例子/ }).click();
  await expect(page.getByRole("heading", { name: "日柱带桃花和红艳的例子" })).toBeVisible();
  const peach = page.getByRole("region", { name: "出生盘里的桃花", exact: true });
  await expect(peach).toContainText("日柱带桃花（戊子）");
  await expect(peach).toContainText("夫妻宫");
  await expect(page.getByRole("region", { name: "出生盘里的红艳煞" })).toContainText("日柱带红艳（戊子）");
  await peach.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("day-stars.png") });
  await page.getByRole("button", { name: "本盘的十神", exact: true }).click();
  const gods = page.getByRole("region", { name: "本命十神解读" });
  const dayWealth = gods.getByRole("button", { name: "日柱子中第1个藏干癸，正财", exact: true });
  await dayWealth.click();
  await expect(dayWealth).toHaveAttribute("aria-expanded", "true");
  await expect(gods.getByRole("heading").filter({ hasText: "正财" })).toBeFocused();
  await gods.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("ten-gods.png") });
  await gods.getByRole("button", { name: "回到这个字", exact: true }).click();
  await expect(dayWealth).toBeFocused();
  await page.getByRole("link", { name: /回到小林的示例/ }).click();
  await expect(stars).toHaveAttribute("aria-expanded", "false");
});

test("从小林的出生盘逐个点天干、藏干和日主，同名也回到刚才的字", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");
  await page.getByRole("link", { name: "先看一个例子", exact: true }).click();
  await page.getByRole("link", { name: /看出生盘，查十神和神煞/ }).click();
  const natal = page.getByRole("region", { name: "出生时的命盘", exact: true });
  const opener = natal.getByRole("button", { name: "本盘的十神", exact: true });
  await opener.click();
  const gods = natal.getByRole("region", { name: "本命十神解读" });
  const table = gods.getByRole("table", { name: "命盘里的天干和藏干" });
  const positions = [
    ["年柱天干乙", "偏财"], ["月柱天干甲", "正财"], ["日柱天干辛", "日主"], ["时柱天干壬", "伤官"],
    ["年柱亥中第1个藏干壬", "伤官"], ["年柱亥中第2个藏干甲", "正财"],
    ["月柱申中第1个藏干庚", "劫财"], ["月柱申中第2个藏干壬", "伤官"], ["月柱申中第3个藏干戊", "正印"],
    ["日柱巳中第1个藏干丙", "正官"], ["日柱巳中第2个藏干庚", "劫财"], ["日柱巳中第3个藏干戊", "正印"],
    ["时柱辰中第1个藏干戊", "正印"], ["时柱辰中第2个藏干乙", "偏财"], ["时柱辰中第3个藏干癸", "食神"]
  ] as const;
  const branches = ["年柱地支亥，属水", "月柱地支申，属金", "日柱地支巳，属火", "时柱地支辰，属土"];
  await expect(table.getByRole("button")).toHaveCount(positions.length + branches.length);
  for (const name of branches) await expect(table.getByRole("button", { name, exact: true })).toBeVisible();
  await expect(table.locator('button[aria-expanded="true"]')).toHaveCount(0);
  await table.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("xiaolin-ten-gods.png") });
  const hai = table.getByRole("button", { name: "年柱地支亥，属水", exact: true });
  await hai.click();
  const links = gods.getByRole("list", { name: "这个字在盘里的关系" });
  await links.getByRole("button", { name: /六冲/ }).click();
  await expect(links.locator('[data-current] p')).toContainText("日柱的“巳”");
  await expect(table.locator("[data-connection-target]")).toHaveCount(1);
  await expect(table.getByRole("button", { name: "日柱地支巳，属火" })).toHaveAttribute("data-connection-target", "true");
  await page.keyboard.press("Escape");
  await expect(hai).toBeFocused();
  await expect(table.locator("[data-connection-target]")).toHaveCount(0);
  for (const [position, god] of positions) {
    const word = table.getByRole("button", { name: position + "，" + god, exact: true });
    await word.focus();
    await word.press("Enter");
    await expect(word).toHaveAttribute("aria-expanded", "true");
    await expect(table.locator('button[aria-expanded="true"]')).toHaveCount(1);
    const heading = gods.getByRole("heading").filter({ hasText: god });
    await expect(heading).toBeFocused();
    if (god === "正财") {
      const exposed = position === "月柱天干甲";
      await expect(heading).toHaveText(exposed ? "月干甲 · 正财" : "年支亥里的甲 · 正财");
      const explanation = heading.locator("..");
      await expect(explanation.getByText(exposed ? /月柱是甲申，上面写的“甲”/u : /亥中藏壬、甲。这里读的是第2个藏干“甲”/u)).toBeVisible();
      await expect(explanation.getByText(/日干辛属阴金，甲属阳木。金克木/u)).toBeVisible();
      await page.screenshot({ path: info.outputPath(exposed ? "xiaolin-month-jia.png" : "xiaolin-year-hidden-jia.png") });
      await page.keyboard.press("Escape");
    } else {
      await gods.getByRole("button", { name: "回到这个字", exact: true }).click();
    }
    await expect(word).toBeFocused();
    await expect(word).toBeInViewport();
    await expect(word).toHaveAttribute("aria-expanded", "false");
  }
  await page.keyboard.press("Escape");
  await expect(gods).toBeHidden();
  await expect(opener).toBeFocused();

  const monthStem = natal.getByRole("button", { name: "月柱甲申的甲，查看十神", exact: true });
  await monthStem.press("Enter");
  const visibleJia = table.getByRole("button", { name: "月柱天干甲，正财", exact: true });
  await expect(visibleJia).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(visibleJia).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(monthStem).toBeFocused();
  const self = natal.getByRole("button", { name: "日柱辛巳的辛，查看日主", exact: true });
  await self.click();
  await expect(table.getByRole("button", { name: "日柱天干辛，日主" })).toHaveAttribute("aria-expanded", "true");
  await expect(gods.getByRole("heading").filter({ hasText: "日主" })).toBeFocused();
});

test("个人盘中实际出现的比肩、七杀和偏印都能按本人日主查到", async ({ page }) => {
  await createPerson(page, "小雪", "1995-01-04", true);
  await page.getByRole("button", { name: "本盘的十神", exact: true }).click();
  const gods = page.getByRole("region", { name: "本命十神解读" });
  const table = gods.getByRole("table", { name: "命盘里的天干和藏干" });
  for (const [location, god] of [["日柱未中第3个藏干乙", "比肩"], ["年柱戌中第2个藏干辛", "七杀"], ["月柱子中第1个藏干癸", "偏印"]] as const) {
    const word = table.getByRole("button", { name: location + "，" + god, exact: true });
    await word.click();
    const heading = gods.getByRole("heading").filter({ hasText: god });
    await expect(heading).toBeFocused();
    await expect(heading.locator("..")).toContainText("日干乙");
    await page.keyboard.press("Escape");
    await expect(word).toBeFocused();
  }
});

test("小林三项年度解读各有自己的依据，换年会换到新一年的字", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-15T08:00:00Z"));
  await page.goto("/example");
  const reader = page.locator(".reading-main-route");
  const explanations = reader.locator(".reading-annual-explanation");
  await expect(explanations).toHaveCount(3);
  await expect(explanations.nth(0)).toBeVisible();
  await expect(explanations.nth(0)).toContainText("正官");
  await expect(explanations.nth(1)).toContainText("偏财");
  await expect(explanations.nth(2)).toContainText("夫妻宫");
  await expect(reader.locator(".reading-annual-basis[open]")).toHaveCount(0);
  const work = reader.locator("details").filter({ has: page.getByText("看工作依据", { exact: true }) }).first();
  await work.locator(":scope > summary").click();
  await expect(work).toContainText(/辛.*阴金/);
  await expect(work).toContainText(/丙午.*正官/);
  await reader.getByText("看收入依据", { exact: true }).click();
  const income = reader.locator("details[open]").filter({ has: page.getByText("看收入依据", { exact: true }) }).first();
  await expect(income).toContainText(/开销|支出/);
  await reader.getByText("看感情依据", { exact: true }).click();
  const relationship = reader.locator("details[open]").filter({ has: page.getByText("看感情依据", { exact: true }) }).first();
  await expect(relationship).toContainText("夫妻宫");
  await reader.getByRole("button", { name: "下一年" }).click();
  await expect(reader.getByRole("heading", { name: "小林的2027年" })).toBeVisible();
  await expect(reader.locator(".reading-annual-basis[open]")).toHaveCount(3);
  await expect(work).toHaveAttribute("open", "");
  await expect(work).toContainText("丁未");
  await expect(work).not.toContainText("流年丙午的天干丙");
});

test("当年报告一次保存，重新打开仍有当时的工作、收入和感情原句及依据", async ({ page }) => {
  await createPerson(page, "小禾", "1995-08-25", true);
  const overview = page.locator(".reading-main-route");
  const year = await overview.getByLabel("起始年份").inputValue();
  const topics = ["工作", "收入", "感情"];
  const reading: string[] = [];
  const explanations: string[][] = [];
  const reasons: string[][] = [];
  for (const name of topics) {
    const row = overview.getByRole("button", { name, exact: true });
    const sentence = await row.locator("span").first().innerText();
    await expect(row).toHaveAccessibleDescription(sentence);
    reading.push(sentence);
    const paragraphsInReport = row.locator("..").locator(".reading-annual-explanation");
    await expect(paragraphsInReport.first()).toBeVisible();
    explanations.push(await paragraphsInReport.allTextContents());
    const toggle = overview.getByText(`看${name}依据`, { exact: true });
    await toggle.click();
    const paragraphs = toggle.locator("..").locator(":scope > div > p");
    await expect(paragraphs.first()).toBeVisible();
    reasons.push(await paragraphs.allTextContents());
    await toggle.click();
  }
  await overview.getByRole("button", { name: `保存 ${year}年的解读`, exact: true }).click();
  await page.getByRole("link", { name: "打开刚保存的原文" }).click();
  await page.reload();
  const saved = page.getByRole("region", { name: "保存时的主走势快照" });
  await expect(page.locator("article[data-report-id]").getByRole("heading", { level: 1 })).toContainText("小禾");
  for (const [i, line] of reading.entries()) {
    await expect(saved.getByText(`${topics[i]}：${line}`, { exact: true })).toBeVisible();
    const toggle = saved.getByText(`当时的${topics[i]}依据`, { exact: true });
    await expect(toggle.locator("../..").locator(".reading-annual-explanation")).toHaveText(explanations[i]!);
    await toggle.click();
    await expect(toggle.locator("..").locator(":scope > div > p")).toHaveText(reasons[i]!);
  }
  await expect(page.getByRole("button", { name: /导出/ })).toHaveCount(0);
  await expect(page.locator("article[data-report-id]")).toHaveCount(1);
});

test("保存自己的完整报告，重新打开后从目录找到当时的桃花和十神", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await createPerson(page, "小满", "1995-08-25", true);
  await page.getByText("排盘资料与判断依据", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "四柱命盘" })).toBeVisible();
  await expect(page.getByRole("region", { name: "出生时的命盘", exact: true })).toHaveCount(1);
  await page.getByText("排盘资料与判断依据", { exact: true }).click();
  await page.getByRole("button", { name: "桃花与红艳煞", exact: true }).click();
  const original = await page.getByRole("region", { name: "出生盘里的桃花", exact: true }).getByRole("listitem").innerText();
  const chart = page.getByRole("region", { name: "出生时的命盘", exact: true });
  await chart.locator("summary").filter({ hasText: /^星运、自坐和空亡$/u }).click();
  const monthGrowth = chart.getByRole("button", { name: "月柱甲申的星运：病" });
  await monthGrowth.click();
  const reason = chart.locator(`[id="${await monthGrowth.getAttribute("aria-controls")}"]`);
  const originalGrowth = await reason.locator("p").first().innerText();
  expect(originalGrowth).toContain("日干戊");
  await page.getByRole("link", { name: "去保存完整报告", exact: true }).click();
  const save = page.getByRole("button", { name: "保存完整报告", exact: true });
  await expect(save).toBeInViewport();
  await expect(save).toBeFocused();
  await page.keyboard.press("Enter");
  const receipt = page.getByRole("link", { name: "打开已保存报告", exact: true });
  await expect(receipt).toBeVisible({ timeout: 75_000 });
  const url = await receipt.getAttribute("href");
  const next = await page.context().newPage();
  await page.close();
  await next.goto("/");
  await next.getByRole("link", { name: "我的报告", exact: true }).click();
  const resume = next.getByRole("region", { name: "最近保存" }).getByRole("link", { name: "打开这份原文" });
  await expect(resume).toHaveAttribute("href", url!);
  await resume.click();
  const nav = next.getByRole("navigation", { name: "通读报告章节" });
  const reader = next.getByRole("article", { name: "已保存的通读报告" });
  for (const title of ["四柱、阴阳与五行", "星运、自坐和空亡", "四柱里的神煞", "出生盘里的干支关系", "出生盘里的桃花和红艳", "本盘的十神"]) {
    await nav.getByRole("link", { name: title, exact: true }).click();
    await expect(reader.getByRole("heading", { name: title, exact: true })).toBeFocused();
  }
  await expect(reader).toContainText(originalGrowth);
  await expect(reader).toContainText("月支申、日支子、时支辰：地支三合");
  for (const line of original.split(/\n+/u).filter(Boolean)) await expect(reader).toContainText(line.trim());
  await expect(reader).toContainText("子中藏癸");
  const saved = next.locator(".reading-saved-periods");
  await saved.getByText(/按年份和月份找原文/).click();
  const savedYears = saved.getByRole("combobox", { name: "原文年份" });
  await expect(savedYears.getByRole("option")).toHaveCount(10);
  await savedYears.selectOption({ index: 2 });
  const selectedYear = await savedYears.inputValue();
  const savedMonths = saved.getByRole("combobox", { name: "原文月份" });
  await savedMonths.selectOption({ label: "大雪月" });
  await expect(saved.getByRole("heading", { name: new RegExp(selectedYear + "年大雪月") }).first()).toBeVisible();
  await expect(saved.locator(".reading-explanation-original").first()).toBeVisible();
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
    const year = await card.getByLabel("起始年份").inputValue();
    const sections = page.getByRole("navigation", { name: "人物解读" });
    await sections.getByRole("button", { name: "看懂自己" }).click();
    await expect(page.getByRole("button", { name: "本命理解" })).toHaveAttribute("aria-pressed", "true");
    await sections.getByRole("button", { name: "看今年" }).click();
    await expect(card.getByLabel("查看范围")).toHaveValue("year");
    await sections.getByRole("button", { name: "看阶段变化" }).click();
    await expect(card.getByLabel("查看范围")).toHaveValue("three_years");
    const period = await card.locator(".reading-main-route-identity span").innerText();
    const conclusion = await card.getByRole("heading", { level: 2 }).innerText();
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
  await page.getByText("找不到出生城市？", { exact: true }).click();
  await page.getByRole("combobox", { name: /出生国家或地区/ }).selectOption("CA");
  const city = page.getByRole("combobox", { name: /选择出生城市/ });
  const vancouver = await city.getByRole("option", { name: /^温哥华 · Vancouver$/ }).first().getAttribute("value");
  expect(vancouver).toBeTruthy();
  await city.selectOption(vancouver!);
  await expect(page.getByRole("combobox", { name: "出生地时区" })).toHaveValue("America/Vancouver");
  await page.getByRole("radio", { name: "只知道大概时段" }).check();
  await page.getByRole("combobox", { name: /记得的出生时段/ }).selectOption("01:00—03:00");
  await page.getByRole("button", { name: "核对出生资料" }).click();
  await page.getByRole("button", { name: "保存资料，看可能的命盘" }).click();
  await expect(page).toHaveURL(/\/candidate-sets\//);
  await page.reload();
  await expect(page.getByText(/记得的出生时段为 01:00—03:00/)).toBeVisible();
  await page.getByText(/查看这个时段的 1 个候选/).click();
  await expect(page.locator("details[open]").filter({ hasText: "这个时段" }).first()).toContainText(/较早时刻.+较晚时刻/);
});
