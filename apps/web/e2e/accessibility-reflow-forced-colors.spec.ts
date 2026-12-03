import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"] as const;

function collectConsoleProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.text() === "The Content Security Policy directive 'upgrade-insecure-requests' is ignored when delivered in a report-only policy.") return;
    if (message.type() === "error" || message.type() === "warning") {
      problems.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function waitForReady(page: Page) {
  await expect(page.locator("#main-content")).toBeVisible();
  await expect(page.locator(
    ".route-loading, .dashboard-skeleton, .table-skeleton, .chart-loading, .research-loading, .transit-loading"
  )).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.appBootReady)).toBe("true");
}

async function openPage(page: Page, path: string, heading: string | RegExp) {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await waitForReady(page);
  await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
}

async function expectDocumentReflow(page: Page, expectedWidth: number) {
  await expect.poll(() => page.evaluate(() => ({
    bodyClientWidth: document.body.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
    rootClientWidth: document.documentElement.clientWidth,
    rootScrollWidth: document.documentElement.scrollWidth
  }))).toEqual({
    bodyClientWidth: expectedWidth,
    bodyScrollWidth: expectedWidth,
    rootClientWidth: expectedWidth,
    rootScrollWidth: expectedWidth
  });
}

async function auditCurrentPage(page: Page, label: string) {
  const result = await new AxeBuilder({ page }).withTags([...WCAG_TAGS]).analyze();
  const violations = result.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.flatMap((node) => node.target).slice(0, 8)
  }));
  expect(violations, `${label} 存在 WCAG A/AA 自动审计错误`).toEqual([]);
}

async function focusByKeyboard(page: Page, target: Locator) {
  for (let index = 0; index < 80; index += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("键盘 Tab 顺序没有到达目标控件");
}

async function verifyMobileHelpChrome(page: Page) {
  const mobileHelp = page.locator(".mobile-topbar").getByRole("link", { name: /帮助/ });
  await expect(mobileHelp).toBeVisible();
  await expect(mobileHelp).toHaveAttribute("aria-current", "page");
  const helpBox = await mobileHelp.boundingBox();
  expect(helpBox).not.toBeNull();
  expect(helpBox!.width).toBeGreaterThanOrEqual(44);
  expect(helpBox!.height).toBeGreaterThanOrEqual(44);

  const mobileNavigation = page.getByRole("navigation", { name: "手机主导航" });
  await expect(mobileNavigation.getByRole("link")).toHaveCount(4);
  await expect(mobileNavigation.locator("[aria-current]")).toHaveCount(1);
  await expect(mobileNavigation.getByRole("link", { name: "我的", exact: true })).toHaveAttribute("aria-current", "page");

  await focusByKeyboard(page, mobileHelp);
  await expect(mobileHelp).toBeFocused();
}

async function createDemoCase(page: Page): Promise<string> {
  await openPage(page, "/new?demo=1", "新建排盘");
  await page.getByRole("button", { name: "核对出生资料", exact: true }).click();
  await expect(page.getByRole("heading", { name: "命盘已生成" })).toBeVisible();
  await page.getByRole("button", { name: "保存出生资料，看解读", exact: true }).click();
  await page.waitForURL(/\/cases\/[0-9a-f-]+\/revisions\/[0-9a-f-]+$/i);
  await waitForReady(page);
  return new URL(page.url()).pathname;
}

test("200% 与 400% 等效 CSS 视口下核心流程重排且操作仍可达", async ({ page }) => {
  const consoleProblems = collectConsoleProblems(page);

  // WCAG 1.4.10 evaluates a 1280 CSS-pixel desktop viewport at 200%/400%
  // as 640/320 CSS pixels. Browser chrome zoom is not required to prove reflow.
  await page.setViewportSize({ width: 640, height: 800 });
  await openPage(page, "/", /读一读你的八字/);
  await expectDocumentReflow(page, 640);
  await auditCurrentPage(page, "200% 等效工作台");

  await page.setViewportSize({ width: 320, height: 720 });
  await openPage(page, "/", /读一读你的八字/);
  await expectDocumentReflow(page, 320);
  const mobileNavigation = page.getByRole("navigation", { name: "手机主导航" });
  await expect(mobileNavigation.getByRole("link")).toHaveCount(4);
  await expect(mobileNavigation.getByRole("link", { name: "首页", exact: true })).toHaveAttribute("aria-current", "page");
  await auditCurrentPage(page, "400% 等效工作台");

  await openPage(page, "/help", "使用帮助");
  await expectDocumentReflow(page, 320);
  await verifyMobileHelpChrome(page);
  await auditCurrentPage(page, "400% 等效帮助与安全边界");
  const firstHelpTopic = page.getByRole("link", { name: "备份与恢复", exact: true });
  await focusByKeyboard(page, firstHelpTopic);
  await expect(firstHelpTopic).toBeFocused();
  await firstHelpTopic.press("Enter");
  await expect(page).toHaveURL(/\/settings\/backup$/);
  await expectDocumentReflow(page, 320);
  await expect(page.getByRole("heading", { name: "备份与恢复" })).toBeVisible();

  const chartPath = await createDemoCase(page);
  await expectDocumentReflow(page, 320);
  await page.goto(`${chartPath}?view=structure`, { waitUntil: "domcontentloaded" });
  await waitForReady(page);
  await expect(page.getByRole("heading", { name: "四柱结构矩阵" })).toBeVisible();
  await expectDocumentReflow(page, 320);
  await auditCurrentPage(page, "400% 等效命盘结构");

  await openPage(page, "/settings/data", "数据管理与完整备份");
  await expectDocumentReflow(page, 320);
  const deleteTrigger = page.getByRole("button", { name: "开始完整清空", exact: true });
  await deleteTrigger.click();
  const confirmation = page.getByRole("group", { name: "先核对恢复保障，再输入确认文字" });
  await expect(confirmation).toBeVisible();
  await expectDocumentReflow(page, 320);
  await page.keyboard.press("Escape");
  await expect(confirmation).toBeHidden();
  await expect(deleteTrigger).toBeFocused();
  await auditCurrentPage(page, "400% 等效数据管理");

  await openPage(page, "/settings/transit-review-inbox", "未核验审核收件箱");
  await expectDocumentReflow(page, 320);
  await auditCurrentPage(page, "400% 等效未核验审核收件箱");

  expect(consoleProblems).toEqual([]);
});

test("强制色彩模式保留页面身份、状态语义、焦点与主要操作", async ({ page }) => {
  const consoleProblems = collectConsoleProblems(page);
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await openPage(page, "/", /读一读你的八字/);

  expect(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)).toBe(true);
  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: "跳到主要内容" });
  await expect(skipLink).toBeFocused();
  const focusAppearance = await skipLink.evaluate((element) => {
    const style = getComputedStyle(element);
    return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
  });
  expect(focusAppearance.outlineStyle).not.toBe("none");
  expect(Number.parseFloat(focusAppearance.outlineWidth)).toBeGreaterThanOrEqual(1);
  await skipLink.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
  await auditCurrentPage(page, "强制色彩工作台");

  await openPage(page, "/help", "使用帮助");
  await auditCurrentPage(page, "强制色彩帮助与安全边界");
  const firstHelpTopic = page.getByRole("link", { name: "备份与恢复", exact: true });
  await focusByKeyboard(page, firstHelpTopic);
  const helpTopicFocus = await firstHelpTopic.evaluate((element) => {
    const style = getComputedStyle(element);
    return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
  });
  expect(helpTopicFocus.outlineStyle).not.toBe("none");
  expect(Number.parseFloat(helpTopicFocus.outlineWidth)).toBeGreaterThanOrEqual(1);
  await firstHelpTopic.press("Enter");
  await expect(page).toHaveURL(/\/settings\/backup$/);

  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "我的", exact: true })).toBeVisible();
  await auditCurrentPage(page, "强制色彩我的");
  const dataLink = page.getByRole("link", { name: "备份与恢复", exact: true });
  await focusByKeyboard(page, dataLink);
  await expect(dataLink).toBeFocused();
  await dataLink.press("Enter");
  await expect(page).toHaveURL(/\/settings\/backup$/);
  await auditCurrentPage(page, "强制色彩数据管理页");

  expect(consoleProblems).toEqual([]);
});

test("专业帮助保留主题跳转、完整设置入口与键盘可达性", async ({ page }) => {
  const consoleProblems = collectConsoleProblems(page);
  for (const display of [
    { width: 1280, forcedColors: "none" },
    { width: 390, forcedColors: "none" },
    { width: 320, forcedColors: "none" },
    { width: 1280, forcedColors: "active" }
  ] as const) {
    await page.setViewportSize({ width: display.width, height: 800 });
    await page.emulateMedia({ forcedColors: display.forcedColors });
    await openPage(page, "/help/reference", "帮助与安全边界");
    await expectDocumentReflow(page, display.width);
    // Read the settled text contrast after the help panels fade in.
    await page.locator(".page--help").evaluate(async root => {
      const entrances = root.getAnimations({ subtree: true }).filter(animation =>
        animation instanceof CSSAnimation && animation.animationName === "help-page-rise");
      await Promise.allSettled(entrances.map(animation => animation.finished));
    });
    await auditCurrentPage(page, "专业帮助，宽度 " + display.width + "，强制色 " + display.forcedColors);
    const topic = page.getByRole("navigation", { name: "帮助主题" }).getByRole("link", { name: "本地数据", exact: true });
    await focusByKeyboard(page, topic);
    await expect(topic).toBeFocused();
    await topic.press("Enter");
    await expect(page).toHaveURL(/\/help\/reference#local-data$/);
    await expect(page.getByRole("heading", { name: "本地数据与备份" })).toBeVisible();
  }
  await openPage(page, "/settings/diagnostics", "设置与诊断");
  const data = page.getByRole("link", { name: "打开数据管理" });
  await focusByKeyboard(page, data);
  await expect(data).toBeFocused();
  await data.press("Enter");
  await expect(page).toHaveURL(/\/settings\/data$/);
  await expect(page.getByRole("heading", { name: "数据管理与完整备份" })).toBeVisible();
  await auditCurrentPage(page, "强制色彩专业数据管理");
  expect(consoleProblems).toEqual([]);
});
