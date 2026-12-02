import { chromium, expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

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
  await expect(horseReading).toContainText("日柱是辛巳");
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
  await expect(table.getByRole("button")).toHaveCount(positions.length);
  await expect(table.locator('button[aria-expanded="true"]')).toHaveCount(0);
  await table.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("xiaolin-ten-gods.png") });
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
  await reader.getByText("看工作依据", { exact: true }).click();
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
  await page.getByText("看我的八字盘", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "四柱命盘" })).toBeVisible();
  await page.getByText("看我的八字盘", { exact: true }).click();
  await page.getByRole("button", { name: "桃花与红艳煞", exact: true }).click();
  const original = await page.getByRole("region", { name: "出生盘里的桃花", exact: true }).getByRole("listitem").innerText();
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
  for (const title of ["四柱、阴阳与五行", "四柱里的神煞", "出生盘里的干支关系", "出生盘里的桃花和红艳", "本盘的十神"]) {
    await nav.getByRole("link", { name: title, exact: true }).click();
    await expect(reader.getByRole("heading", { name: title, exact: true })).toBeFocused();
  }
  await expect(reader).toContainText("月支申、日支子、时支辰：地支三合");
  for (const line of original.split(/\n+/u).filter(Boolean)) await expect(reader).toContainText(line.trim());
  await expect(reader).toContainText("子中藏癸");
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
