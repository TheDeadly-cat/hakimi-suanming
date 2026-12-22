import { expect, test, type Locator, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-15T08:00:00Z"));
});

test("从年文、五行和十神逐条查关系，只亮本次所选的字", async ({ page }) => {
  await page.goto("/example");
  const officer = page.locator(".reading-annual-domain").first().getByRole("button", { name: "正官", exact: true }).first();
  const dialog = await openWord(page, officer);
  await expect(dialog.getByRole("list", { name: "这个字在盘里的关系" })).toContainText("丙辛五合");
  await dialog.getByRole("button", { name: /偏财生正官/ }).click();
  await expect(dialog.locator("[data-word-linked]")).toContainText("乙");
  await returnToWord(page, dialog, officer, true);
  const chart = page.getByRole("region", { name: "出生时的命盘", exact: true });
  const wealth = chart.getByRole("button", { name: "月柱正财，看盘中关系" });
  await wealth.click();
  await expect(chart.locator("[data-link-origin]")).toHaveText("甲木");
  await expect(chart.locator("[data-trace=to]")).toHaveText(["亥藏甲", "辰藏乙"]);
  const link = chart.getByRole("button", { name: /水生木.*伤官生财/ });
  await link.click();
  await expect(chart.locator("[data-link-target]")).toHaveText("壬水");
  await expect(chart.locator(".reading-connections p:visible")).toContainText("时干壬水（伤官）生月干甲木（正财）");
  await link.click();
  await expect(chart.locator("[data-link-target]")).toHaveCount(0);
  const fire = chart.getByRole("button", { name: "日柱巳火，看盘中关系" });
  await fire.click();
  await expect(chart.locator("[data-link-target]")).toHaveText("亥水");
  await expect(chart.getByRole("button", { name: "巳亥六冲" })).toHaveAttribute("aria-expanded", "true");
  await expect(chart.locator(".reading-connections")).not.toContainText(/没有|未见|还差/);
  await page.keyboard.press("Escape");
  await expect(fire).toBeFocused();
});

async function openXiaolin(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "先看一个例子", exact: true }).click();
  const reading = page.locator(".reading-main-route");
  await expect(reading.getByRole("heading", { name: "小林的2026年" })).toBeVisible();
  return reading;
}

function paragraph(reading: Locator, domain: string) {
  return reading.locator(".reading-annual-domain")
    .filter({ has: reading.page().getByRole("button", { name: domain, exact: true }) })
    .locator(".reading-annual-explanation");
}

async function openWord(page: Page, trigger: Locator, keyboard = false) {
  await trigger.scrollIntoViewIfNeeded();
  if (keyboard) {
    await trigger.focus();
    await trigger.press("Enter");
  } else {
    await trigger.click();
  }
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return dialog;
}

async function marked(dialog: Locator, pillar: string, part: string, value: string) {
  await expect(dialog.locator(`mark[data-pillar="${pillar}"][data-part="${part}"]`)).toHaveText(value);
}

async function returnToWord(page: Page, dialog: Locator, trigger: Locator, escape = false) {
  if (escape) await page.keyboard.press("Escape");
  else await dialog.getByRole("button", { name: "回到原句", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toBeInViewport();
}

async function checkPillarStar(natal: Locator, name: string, origin: string, match: string) {
  const grid = natal.locator(".reading-pillar-stars");
  const trigger = grid.getByRole("button", { name, exact: true });
  await trigger.focus();
  await trigger.press("Enter");
  const panel = natal.getByRole("region", { name, exact: true });
  await expect(panel.getByRole("heading")).toBeFocused();
  const firstLine = panel.locator("p").first();
  await expect(firstLine).toContainText(origin);
  await expect(firstLine).toContainText(match);
  await expect(grid.locator("mark[data-star-origin]")).toHaveText(origin);
  await expect(grid.locator("mark[data-star-match]")).toHaveText(match);
  await expect(grid.locator("div:has(mark[data-star-match]) > dt")).toHaveText(name.slice(0, 2));
  await panel.getByRole("button", { name: "收起讲解" }).click();
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toBeInViewport();
  await expect(grid.locator("mark")).toHaveCount(0);
}

test("小林盘逐柱看神煞，再查本盘为什么没有桃花和红艳", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await openXiaolin(page);
  await page.getByRole("link", { name: /看出生盘，查十神和神煞/ }).click();
  const natal = page.getByRole("region", { name: "出生时的命盘", exact: true });
  const grid = natal.locator(".reading-pillar-stars");
  await expect(grid.locator("dt")).toHaveText(["年柱", "月柱", "日柱", "时柱"]);
  const stars = grid.locator("dd > button").filter({ hasNotText: "纳音" });
  await expect(stars).toHaveCount(24);
  await checkPillarStar(natal, "月柱甲申的天乙贵人", "乙", "申");
  for (const [target, origin, from, to, source] of [
    ["年柱乙亥", "日柱辛巳", "巳", "亥", /新命理探原/],
    ["日柱辛巳", "年柱乙亥", "亥", "巳", /三命通会/]
  ] as const) {
    const name = target + "的驿马";
    const button = grid.getByRole("button", { name, exact: true });
    await button.press("Enter");
    const panel = natal.getByRole("region", { name, exact: true });
    await expect(panel.getByRole("heading")).toBeFocused();
    await expect(panel).toContainText(origin);
    await expect(panel).toContainText(target.slice(2));
    await expect(panel.getByRole("link", { name: source })).toBeVisible();
    const fromMark = grid.locator("mark[data-star-origin]");
    const toMark = grid.locator("mark[data-star-match]");
    await expect(fromMark).toHaveText(from);
    await expect(toMark).toHaveText(to);
    await expect(grid.locator("div:has(mark[data-star-origin]) > dt")).toHaveText(origin.slice(0, 2));
    await expect(grid.locator("div:has(mark[data-star-match]) > dt")).toHaveText(target.slice(0, 2));
    await page.screenshot({ path: info.outputPath(`xiaolin-${target}-horse.png`) });
    if (target.startsWith("年")) await panel.getByRole("button", { name: "收起讲解" }).click();
    else await page.keyboard.press("Escape");
    await expect(button).toBeFocused();
    await expect(button).toBeInViewport();
    await expect(panel).toBeHidden();
  }
  const dayBranch = grid.getByRole("button", { name: "日柱辛巳的巳，查看夫妻宫", exact: true });
  await dayBranch.focus();
  await dayBranch.press("Enter");
  await expect(dayBranch).toHaveAttribute("aria-expanded", "true");
  const palace = natal.locator(".reading-pillar-stars__explanation");
  await expect(palace.getByRole("heading")).toBeFocused();
  await expect(palace).toContainText("夫妻宫");
  await expect(palace).toContainText("巳");
  await page.screenshot({ path: info.outputPath("xiaolin-natal-palace.png") });
  await page.keyboard.press("Escape");
  await expect(dayBranch).toBeFocused();
  await expect(palace).toBeHidden();
  await natal.getByRole("button", { name: "桃花与红艳煞", exact: true }).click();
  const table = natal.getByRole("table", { name: "查桃花和红艳煞时，对照每柱下面的字" });
  await expect(table.getByRole("columnheader")).toHaveText(["年柱", "月柱", "日柱", "时柱"]);
  await expect(table.getByRole("cell")).toHaveText(["亥", "申", "巳夫妻宫", "辰"]);
  const peach = natal.getByRole("region", { name: "出生盘里的桃花", exact: true });
  const red = natal.getByRole("region", { name: "出生盘里的红艳煞", exact: true });
  await expect(peach).toContainText("亥");
  await expect(peach).toContainText("子");
  await expect(peach).toContainText("没有见到桃花");
  await expect(red).toContainText("辛");
  await expect(red).toContainText("酉");
  await expect(red).toContainText("没有见到红艳");
  await peach.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("xiaolin-stars.png") });
  await natal.getByRole("link", { name: /看一个桃花和红艳都落在日柱的例子/ }).click();
  await checkPillarStar(natal, "日柱戊子的桃花", "亥", "子");
  await checkPillarStar(natal, "日柱戊子的红艳", "戊", "子");
});

test("小林在原柱读七处同名神煞，起查的字、落点和返回位置各自对应", async ({ page }) => {
  await openXiaolin(page);
  await page.getByRole("link", { name: /看出生盘，查十神和神煞/ }).click();
  const natal = page.getByRole("region", { name: "出生时的命盘", exact: true });
  const grid = natal.getByLabel("四柱与神煞", { exact: true });
  for (const [pillar, name, fromPillar, from, to, targetField] of [
    ["年柱乙亥", "国印贵人", "年柱", "乙", "亥", "branch"],
    ["年柱乙亥", "金舆", "日柱", "辛", "亥", "branch"],
    ["月柱甲申", "德秀贵人", "月柱", "申", "甲", "stem"],
    ["日柱辛巳", "国印贵人", "日柱", "辛", "巳", "branch"],
    ["日柱辛巳", "金舆", "年柱", "乙", "巳", "branch"],
    ["日柱辛巳", "德秀贵人", "月柱", "申", "辛", "stem"],
    ["时柱壬辰", "德秀贵人", "月柱", "申", "壬", "stem"]
  ] as const) {
    const label = pillar + "的" + name;
    const trigger = grid.getByRole("button", { name: label, exact: true });
    await trigger.press("Enter");
    const panel = natal.getByRole("region", { name: label, exact: true });
    await expect(panel.getByRole("heading")).toBeFocused();
    await expect(panel.locator("p").first()).toContainText(from);
    await expect(panel.locator("p").first()).toContainText(to);
    await expect(panel.getByRole("link").first()).toHaveAttribute("href", /^https:\/\//u);
    await expect(grid.locator("mark[data-star-origin]")).toHaveText(from);
    await expect(grid.locator("div:has(mark[data-star-origin]) > dt")).toHaveText(fromPillar);
    await expect(grid.locator("div:has(mark[data-star-match]) > dt")).toHaveText(pillar.slice(0, 2));
    const character = targetField === "stem" ? "first-child" : "last-child";
    await expect(grid.locator(`strong > :${character} mark[data-star-match]`)).toHaveText(to);
    if (name === "金舆") await panel.getByRole("button", { name: "收起讲解" }).click();
    else await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(trigger).toBeInViewport();
    await expect(grid.locator("mark")).toHaveCount(0);
  }
});

test("小林四柱的神煞能定位到起查和落点所用的单字、整柱或纳音", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await openXiaolin(page);
  await page.getByRole("link", { name: /看出生盘，查十神和神煞/ }).click();
  const natal = page.getByRole("region", { name: "出生时的命盘", exact: true });
  const grid = natal.getByLabel("四柱与神煞", { exact: true });
  for (const [pillar, name, origin, from, to] of [
    ["年柱乙亥", "太极贵人", "日柱", "辛", "亥"],
    ["月柱甲申", "羊刃", "日柱", "辛", "申"],
    ["月柱甲申", "劫煞", "年柱", "亥", "申"],
    ["月柱甲申", "披麻", "年柱", "亥", "申"],
    ["月柱甲申", "亡神", "日柱", "巳", "申"],
    ["日柱辛巳", "十恶大败", "日柱", "辛巳", "辛巳"],
    ["日柱辛巳", "福星贵人", "日柱", "辛", "巳"],
    ["日柱辛巳", "词馆", "年柱", "乙亥", "巳"],
    ["时柱壬辰", "月德贵人", "月柱", "申", "壬"],
    ["时柱壬辰", "天罗地网", "日柱", "巳", "辰"],
    ["时柱壬辰", "红鸾", "年柱", "亥", "辰"],
    ["时柱壬辰", "元辰", "年柱", "乙亥", "辰"],
    ["时柱壬辰", "血刃", "月柱", "申", "辰"]
  ] as const) {
    const label = pillar + "的" + name;
    const trigger = grid.getByRole("button", { name: label, exact: true });
    await trigger.press("Enter");
    const panel = natal.getByRole("region", { name: label, exact: true });
    await expect(panel.getByRole("heading")).toBeFocused();
    const basis = panel.locator("p").first();
    await expect(basis).toContainText(from);
    await expect(basis).toContainText(to);
    await expect(grid.locator("div:has(mark[data-star-origin]) > dt")).toHaveText(origin);
    await expect(grid.locator("mark[data-star-origin]")).toHaveText([...from]);
    await expect(grid.locator("div:has(mark[data-star-match]) > dt")).toHaveText(pillar.slice(0, 2));
    await expect(grid.locator("strong mark[data-star-match]")).toHaveText([...to]);
    await expect(panel.getByRole("link").first()).toHaveAttribute("href", /^https:\/\//u);
    if (name === "词馆") {
      await expect(grid.locator("mark[data-star-origin]").first()).toBeInViewport({ ratio: 1 });
      await expect(basis).toBeInViewport({ ratio: 1 });
      await expect(grid.locator("mark[data-star-nayin]")).toHaveText("山头火");
      await expect(basis).toContainText("山头火");
      const original = await basis.innerText();
      await grid.getByRole("button", { name: "年柱乙亥的纳音山头火", exact: true }).click();
      const nayin = natal.getByRole("region", { name: "年柱乙亥的纳音山头火", exact: true });
      await expect(nayin.getByRole("heading")).toBeFocused();
      await nayin.getByRole("button", { name: "回到日柱的词馆" }).click();
      await expect(panel.getByRole("heading")).toBeFocused();
      await expect(basis).toHaveText(original);
      await expect(grid.locator("mark[data-star-origin]").first()).toBeInViewport({ ratio: 1 });
      await expect(basis).toBeInViewport({ ratio: 1 });
      await expect(grid.locator("mark[data-star-nayin]")).toHaveText("山头火");
      await expect(grid.locator("strong mark[data-star-match]")).toHaveText("巳");
    }
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(trigger).toBeInViewport();
    await expect(grid.locator("mark")).toHaveCount(0);
  }
});

test("小林从感情原句对照出生盘和流年，同叫巳申合能点到各自的申", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  const reading = await openXiaolin(page);
  const row = reading.locator(".reading-annual-domain").filter({ has: page.getByRole("button", { name: "感情", exact: true }) });
  const prose = row.locator(".reading-annual-explanation");
  await expect(row).toContainText("今年感情是否有转折，线索还不够");
  type Mark = [pillar: string, part: string, value: string];
  async function inspect(trigger: Locator, marks: Mark[], shot?: string, expected?: RegExp) {
    const word = await trigger.textContent();
    const natalStar = word === "桃花" || word === "红艳煞";
    const dialog = await openWord(page, trigger, true);
    await expect(dialog.getByRole("heading")).toHaveText(natalStar ? "这张出生盘怎么查" + word : word + "在盘上的位置");
    await expect(dialog.getByRole("columnheader", { name: "流年", exact: true })).toHaveCount(natalStar ? 0 : 1);
    await expect(dialog.locator("mark[data-pillar]")).toHaveCount(marks.length);
    for (const [pillar, part, value] of marks) await marked(dialog, pillar, part, value);
    if (expected) await expect(dialog).toContainText(expected);
    if (shot) await page.screenshot({ path: info.outputPath(shot) });
    await returnToWord(page, dialog, trigger);
  }
  const term = (name: string) => prose.getByRole("button", { name, exact: true });
  const check = (name: string) => row.locator(".reading-annual-check").getByRole("button", { name, exact: true });
  await expect(prose).not.toContainText(/没见到|没有六合|没有合或冲/);
  await row.getByText("看感情依据", { exact: true }).click();
  await inspect(check("桃花"), [["year", "branch", "亥"]], "xiaolin-peach.png", /亥.*子/);
  await inspect(check("红艳煞"), [["day", "stem", "辛"]], undefined, /辛.*酉/);
  await inspect(term("夫妻宫").first(), [["day", "branch", "巳"]]);
  await inspect(term("巳亥冲"), [["year", "branch", "亥"], ["day", "branch", "巳"]]);
  await inspect(term("巳申合"), [["month", "branch", "申"], ["day", "branch", "巳"]]);
  await inspect(check("巳与午"), [["day", "branch", "巳"], ["annual", "branch", "午"]], "xiaolin-2026-palace.png", /申.*亥.*午/);
  await page.screenshot({ path: info.outputPath("xiaolin-2026-reading.png") });
  await reading.getByLabel("起始年份").selectOption("2028");
  await expect(reading.getByRole("heading", { name: "小林的2028年" })).toBeVisible();
  await expect(prose).toHaveCount(2);
  for (const segment of await prose.all()) {
    const combine = segment.getByRole("button", { name: "巳申合", exact: true });
    await expect(combine).toHaveCount(2);
    await inspect(combine.first(), [["month", "branch", "申"], ["day", "branch", "巳"]]);
    await inspect(combine.last(), [["annual", "branch", "申"], ["day", "branch", "巳"]], "xiaolin-2028-combine.png");
  }
  await reading.getByLabel("起始年份").selectOption("2031");
  await expect(reading.getByRole("heading", { name: "小林的2031年" })).toBeVisible();
  await expect(term("巳亥冲")).toHaveCount(2);
  await inspect(term("巳亥冲").first(), [["year", "branch", "亥"], ["day", "branch", "巳"]]);
  await inspect(term("巳亥冲").last(), [["annual", "branch", "亥"], ["day", "branch", "巳"]]);
  await reading.getByLabel("起始年份").selectOption("2034");
  await expect(reading.getByRole("heading", { name: "小林的2034年" })).toBeVisible();
  await expect(row.locator(".reading-annual-basis")).toHaveAttribute("open", "");
  await inspect(check("巳与寅"), [["day", "branch", "巳"], ["annual", "branch", "寅"]]);
  await inspect(term("正财").first(), [["day", "stem", "辛"], ["annual", "stem", "甲"]]);
  await reading.getByLabel("起始年份").selectOption("2026");
  await expect(row.locator(".reading-annual-basis")).toHaveAttribute("open", "");
  await inspect(check("巳与午"), [["day", "branch", "巳"], ["annual", "branch", "午"]]);
});

test("小林三段正文逐词定位，按返回或 Escape 回到点过的那一处", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const reading = await openXiaolin(page);
  const work = paragraph(reading, "工作");
  const officers = work.getByRole("button", { name: "正官", exact: true });
  await expect(officers).toHaveCount(2);
  // Both words on the same line must return focus to the chosen occurrence.
  const firstTop = await officers.first().evaluate(el => el.getBoundingClientRect().top);
  const secondTop = await officers.nth(1).evaluate(el => el.getBoundingClientRect().top);
  expect(Math.abs(secondTop - firstTop)).toBeLessThan(5);
  await page.screenshot({ path: info.outputPath("three-paragraphs.png") });
  const secondOfficer = officers.nth(1);
  await secondOfficer.scrollIntoViewIfNeeded();
  const top = await secondOfficer.evaluate(el => el.getBoundingClientRect().top);
  const dialog = await openWord(page, secondOfficer, true);
  await expect(dialog).toContainText("2026");
  await marked(dialog, "day", "stem", "辛");
  await marked(dialog, "annual", "stem", "丙");
  await page.screenshot({ path: info.outputPath("work-2026.png") });
  await returnToWord(page, dialog, secondOfficer);
  expect(Math.abs((await secondOfficer.evaluate(el => el.getBoundingClientRect().top)) - top)).toBeLessThan(20);

  const wealth = paragraph(reading, "收入");
  for (const [word, pillar, stem] of [["正财", "month", "甲"], ["偏财", "year", "乙"]] as const) {
    const trigger = wealth.getByRole("button", { name: word, exact: true });
    await openWord(page, trigger);
    await marked(dialog, "day", "stem", "辛");
    await marked(dialog, pillar, "stem", stem);
    await expect(dialog.locator("mark[data-part=hidden]")).toHaveCount(0);
    await expect(dialog.locator("mark[data-pillar=annual]")).toHaveCount(0);
    if (word === "正财") await page.screenshot({ path: info.outputPath("income-zhengcai.png") });
    await returnToWord(page, dialog, trigger, true);
  }

  await expect(paragraph(reading, "感情").getByRole("button", { name: "夫妻宫", exact: true })).toHaveCount(1);
  await reading.getByText("看感情依据", { exact: true }).click();
  const palaces = reading.locator(".reading-annual-check").getByRole("button", { name: "夫妻宫", exact: true });
  await expect(palaces).toHaveCount(2);
  await openWord(page, palaces.last());
  await marked(dialog, "day", "branch", "巳");
  await expect(dialog.locator("mark[data-pillar]")).toHaveCount(1);
  await page.screenshot({ path: info.outputPath("relationship-palace.png") });
  await returnToWord(page, dialog, palaces.last());

  await reading.getByRole("button", { name: "下一年" }).click();
  await expect(reading.getByRole("heading", { name: "小林的2027年" })).toBeVisible();
  const nextTerm = work.getByRole("button", { name: "七杀", exact: true }).first();
  await openWord(page, nextTerm);
  await expect(dialog).toContainText("2027");
  await marked(dialog, "annual", "stem", "丁");
  await marked(dialog, "day", "stem", "辛");
  await returnToWord(page, dialog, nextTerm);
  await reading.getByRole("button", { name: "上一年" }).click();
  await openWord(page, officers.first());
  await marked(dialog, "annual", "stem", "丙");
  await returnToWord(page, dialog, officers.first(), true);
  expect(errors).toEqual([]);
});

test("在窄屏的工作专题看依据，仍能原处返回并接着读下一年", async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const reading = await openXiaolin(page);
  await reading.getByRole("button", { name: "工作", exact: true }).click();
  await expect(page.getByRole("heading", { name: "2026年 · 事业", exact: true })).toBeVisible();
  const article = page.locator(".reading-explanation-results article .reading-annual-explanation").first();
  const trigger = article.getByRole("button", { name: "正官", exact: true }).first();
  const dialog = await openWord(page, trigger);
  await marked(dialog, "annual", "stem", "丙");
  const horizontalOverflow = await dialog.evaluate(el => el.scrollWidth - el.clientWidth);
  expect(horizontalOverflow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: info.outputPath("narrow-work.png") });
  await returnToWord(page, dialog, trigger);
  await page.getByRole("button", { name: "下一年" }).click();
  await expect(page.getByRole("heading", { name: "2027年 · 事业", exact: true })).toBeVisible();
  const nextTerm = article.getByRole("button", { name: "七杀", exact: true }).first();
  await openWord(page, nextTerm);
  await marked(dialog, "annual", "stem", "丁");
  await returnToWord(page, dialog, nextTerm, true);
});

async function createPersonalChart(page: Page, name: string, birthday: string, birthTime: string) {
  await page.goto("/");
  await page.getByRole("link", { name: "用我的出生资料", exact: true }).click();
  await page.getByLabel(/出生日期/).fill(birthday, { timeout: 60_000 });
  await page.getByRole("searchbox", { name: "出生城市" }).fill("北京");
  await page.getByRole("button", { name: /北京 · Beijing/ }).first().click();
  await page.locator('input[type="time"]').fill(birthTime);
  await page.getByRole("combobox", { name: /出生性别/ }).selectOption("male");
  await page.getByLabel(/怎么称呼你/).fill(name);
  await page.getByRole("button", { name: "核对出生资料", exact: true }).click();
  await page.getByRole("button", { name: "保存出生资料，看解读", exact: true }).click();
  const reading = page.locator(".reading-main-route");
  await expect(reading.getByRole("heading", { name: name + "的2026年", exact: true })).toBeVisible();
  return reading;
}

test("同名神煞出现在三柱，每个按钮只指向选中的那一柱", async ({ page }) => {
  await createPersonalChart(page, "冬至", "1995-12-23", "00:26");
  await page.getByRole("link", { name: /看出生盘，查十神和神煞/ }).click();
  const natal = page.getByRole("region", { name: "出生时的命盘", exact: true });
  for (const name of ["月柱戊子", "日柱戊子", "时柱壬子"]) {
    await checkPillarStar(natal, name + "的桃花", "亥", "子");
    await checkPillarStar(natal, name + "的红艳", "戊", "子");
  }
});

test("个人报告和新保存的原文都定位到这个人的日支", async ({ page }) => {
  const reading = await createPersonalChart(page, "小满", "1995-08-25", "08:26");
  const relationship = paragraph(reading, "感情");
  const trigger = relationship.getByRole("button", { name: "夫妻宫", exact: true }).first();
  const dialog = await openWord(page, trigger);
  await marked(dialog, "day", "branch", "子");
  await returnToWord(page, dialog, trigger);
  const original = await relationship.allTextContents();
  await expect(relationship.getByRole("button", { name: "桃花", exact: true })).toBeVisible();
  await reading.getByRole("button", { name: "保存 2026年的解读", exact: true }).click();
  await page.getByRole("link", { name: "打开刚保存的原文" }).click();
  await page.reload();
  const saved = page.getByRole("region", { name: "保存时的主走势快照" });
  const savedText = saved.locator(".reading-annual-explanation").filter({ hasText: "夫妻宫" });
  await expect(savedText).toHaveText(original);
  const savedWord = savedText.getByRole("button", { name: "夫妻宫", exact: true }).first();
  await openWord(page, savedWord);
  await marked(dialog, "day", "branch", "子");
  await returnToWord(page, dialog, savedWord);
  for (const [word, source, field, char] of [["桃花", "year", "branch", "亥"], ["红艳煞", "day", "stem", "戊"]] as const) {
    const savedStar = savedText.getByRole("button", { name: word, exact: true });
    await openWord(page, savedStar);
    await marked(dialog, source, field, char);
    await marked(dialog, "day", "branch", "子");
    await expect(dialog.locator("mark[data-pillar]")).toHaveCount(2);
    await returnToWord(page, dialog, savedStar);
  }
  const feelingNote = "一起商量了搬家的时间。";
  await saved.getByRole("button", { name: "感情 · 写后记" }).click();
  const input = saved.getByLabel("后来发生了什么？");
  await input.fill("   ");
  await expect(saved.getByRole("button", { name: "保存后记" })).toBeDisabled();
  await input.fill(feelingNote);
  await saved.getByRole("button", { name: "保存后记" }).click();
  await expect(saved.getByText(feelingNote)).toBeVisible();
  await page.reload();
  await saved.getByRole("button", { name: /感情 · 查看后记（1）/ }).click();
  await expect(savedText).toHaveText(original);
  await expect(saved.getByText(feelingNote)).toBeVisible();
  await expect(saved.getByRole("button", { name: "工作 · 写后记" })).toBeVisible();
  const second = "次年整理好了搬家清单。";
  await saved.getByLabel(/发生日期/).fill("2027-01-03");
  await input.fill(second);
  await saved.getByRole("button", { name: "保存后记" }).click();
  await expect(saved.getByText(second)).toBeVisible();
  await page.getByRole("link", { name: "返回这个人的报告" }).click();
  await page.getByRole("link", { name: "小满的个人档案" }).click();
  await page.getByText(/查看 .*条反馈和笔记/).click();
  await page.getByLabel("解读年份").selectOption("2026");
  await page.getByLabel("解读专题").selectOption("relationship");
  await expect(page.getByRole("checkbox", { name: "只看后记" })).toBeChecked();
  await expect(page.getByText("找到 2 条后记。")).toBeVisible();
  const note = page.locator(".person-note").filter({ hasText: second });
  await expect(note).toContainText("2027-01-03");
  await note.locator("summary").first().click();
  await note.getByRole("link", { name: "回到这条后记的原句" }).click();
  const current = saved.getByRole("region", { name: "已保存的后记" }).filter({ hasText: second });
  await expect(current).toBeFocused();
  await expect(current).toHaveAttribute("aria-current", "true");
  await expect(saved.getByRole("region", { name: "已保存的后记" })).toHaveCount(2);
  await expect(savedText).toHaveText(original);
});
