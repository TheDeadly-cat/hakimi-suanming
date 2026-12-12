import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { PersonalPage, ReadingHelpPage } from "./personal-page";

it("在个人页找到备份和导入，查排盘规则时不必穿过开发诊断", () => {
  const page = render(<PersonalPage />);
  const personal = within(screen.getByRole("navigation", { name: "个人设置" }));
  expect(personal.getByRole("link", { name: "备份与恢复" }).getAttribute("href")).toBe("/settings/backup");
  expect(personal.getByRole("link", { name: "资料管理与导入" }).getAttribute("href")).toBe("/knowledge?view=library");
  expect(personal.getByRole("link", { name: "使用帮助" }).getAttribute("href")).toBe("/help");
  expect(screen.getByRole("link", { name: "排盘规则" }).closest("details")).toHaveProperty("open", false);
  expect(screen.queryByText("开发诊断")).toBeNull();
  page.rerender(<ReadingHelpPage />);
  expect(screen.getByRole("link", { name: "查看诊断信息" }).getAttribute("href")).toBe("/settings/diagnostics");
  expect(screen.getByRole("link", { name: "我的报告" }).getAttribute("href")).toBe("/reports");
});
