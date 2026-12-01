import { expect, test, type Locator, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-15T08:00:00Z"));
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

test("小林三段正文逐词定位，按返回或 Escape 回到点过的那一处", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const reading = await openXiaolin(page);
  const work = paragraph(reading, "工作");
  const officers = work.getByRole("button", { name: "正官", exact: true });
  await expect(officers).toHaveCount(2);
  // These two occurrences are adjacent in the first desktop line ("正官。正官…").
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

  const palaces = paragraph(reading, "感情").getByRole("button", { name: "夫妻宫", exact: true });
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

test("个人报告和新保存的原文都定位到这个人的日支", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "用我的出生资料", exact: true }).click();
  await page.getByLabel(/出生日期/).fill("1995-08-25", { timeout: 60_000 });
  await page.getByRole("searchbox", { name: "出生城市" }).fill("北京");
  await page.getByRole("button", { name: /北京 · Beijing/ }).first().click();
  await page.locator('input[type="time"]').fill("08:26");
  await page.getByRole("combobox", { name: /出生性别/ }).selectOption("male");
  await page.getByLabel(/怎么称呼你/).fill("小满");
  await page.getByRole("button", { name: "核对出生资料", exact: true }).click();
  await page.getByRole("button", { name: "保存出生资料，看解读", exact: true }).click();
  const reading = page.locator(".reading-main-route");
  await expect(reading.getByRole("heading", { name: "小满的2026年", exact: true })).toBeVisible();
  const relationship = paragraph(reading, "感情");
  const trigger = relationship.getByRole("button", { name: "夫妻宫", exact: true }).first();
  const dialog = await openWord(page, trigger);
  await marked(dialog, "day", "branch", "子");
  await returnToWord(page, dialog, trigger);
  const original = await relationship.allTextContents();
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
});
