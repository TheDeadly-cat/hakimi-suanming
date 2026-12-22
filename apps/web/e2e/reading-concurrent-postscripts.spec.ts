import { expect, test, type Page } from "@playwright/test";

function work(page: Page) {
  return page.getByRole("region", { name: "走势与经历对照" }).locator(".years-topic")
    .filter({ has: page.getByText("工作", { exact: true }) }).first();
}

test("两个标签页同时写同一原句，一份先保存，另一份草稿重新读取后可以接续", async ({ page, context }) => {
  await page.clock.setFixedTime(new Date("2026-12-15T06:10:00Z"));
  await page.goto("/new");
  await page.getByLabel(/出生日期/).fill("1995-08-18");
  await page.locator('input[type="time"]').fill("08:26");
  await page.getByRole("searchbox", { name: "出生城市" }).fill("北京");
  await page.getByRole("button", { name: /北京 · Beijing/ }).first().click();
  await page.getByRole("combobox", { name: "出生性别" }).selectOption("male");
  await page.getByLabel(/怎么称呼你/).fill("并行后记样例");
  await page.getByRole("button", { name: "核对出生资料" }).click();
  await page.getByRole("button", { name: "保存出生资料，看解读" }).click();
  await page.getByRole("button", { name: "对照往年经历" }).click();
  await page.getByRole("button", { name: "保存 2024—2026年的解读" }).click();
  await page.getByRole("link", { name: "打开刚保存的原文" }).click();
  await expect(work(page)).toBeVisible();
  const peer = await context.newPage();
  await peer.goto(page.url());
  const tabs = [page, peer], texts = ["第一次交接", "下午重新确认"];
  await Promise.all(tabs.map(async (tab, i) => {
    await work(tab).getByRole("button", { name: "工作 · 写后记" }).click();
    await work(tab).getByLabel("后来发生了什么？").fill(texts[i]!);
    await work(tab).getByLabel("发生日期（选填）").fill("2024-05-21");
  }));
  const save = (tab: Page) => work(tab).getByRole("button", { name: "保存后记" });
  const original = await work(page).locator("blockquote").innerText();
  await Promise.all(tabs.map(tab => save(tab).evaluate(el => (el as HTMLButtonElement).click())));
  await Promise.all(tabs.map(tab => expect(work(tab)).toContainText(/后记已保存|草稿仍保留/)));
  const loser = (await work(peer).innerText()).includes("草稿仍保留") ? 1 : 0;
  const retry = tabs[loser]!;
  await expect(work(tabs[1-loser]!)).toContainText("后记已保存");
  await expect(work(retry)).toContainText("草稿仍保留");
  await work(retry).getByRole("button", { name: "重新读取后记" }).click();
  await expect(work(retry).getByLabel("后来发生了什么？")).toHaveValue(texts[loser]!);
  await expect(work(retry)).toContainText(texts[1-loser]!);
  await save(retry).click();
  await expect(work(retry)).toContainText("后记已保存");
  await page.reload();
  await work(page).getByRole("button", { name: "工作 · 查看后记（2）" }).click();
  await expect(work(page).getByRole("region", {name:"已保存的后记"})).toHaveCount(2);
  for (const text of texts) await expect(work(page).getByText(text, {exact:true})).toHaveCount(1);
  await expect(work(page).locator("blockquote")).toHaveText(original);
  await expect(work(page).getByLabel("后来发生了什么？")).toBeEditable();
  await expect(page.locator(".years-record")).toHaveCount(2);
});
