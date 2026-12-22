// @vitest-environment-options {"url":"http://127.0.0.1:5202/settings?ignored=private#fragment"}
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FULL_BACKUP_EXPORT_MARKER_KEY } from "../lib/backup-health";
import { PersonalLocalStatus } from "./personal-local-status";

vi.mock("../lib/current-release", () => ({ CURRENT_BUILD_VERSION: "a".repeat(12) }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.removeItem(FULL_BACKUP_EXPORT_MARKER_KEY);
});

it("只显示本机资料地址和当前页面的构建号，主动核对时只向同源桌面索取响应头", async () => {
  const fingerprint = "a".repeat(12);
  const request = vi.fn().mockResolvedValue(new Response(null, {
    headers: { "X-Hakimi-Internal-Candidate": "b".repeat(40) + ":" + fingerprint }
  }));
  vi.stubGlobal("fetch", request);
  const { container } = render(<PersonalLocalStatus />);
  expect(screen.getByText("http://127.0.0.1:5202")).toBeTruthy();
  expect(screen.getByText(fingerprint)).toBeTruthy();
  expect(container.textContent).not.toMatch(/private|fragment/);
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "核对桌面版本" }));
  expect(await screen.findByText(/构建号一致/)).toBeTruthy();
  expect(request).toHaveBeenCalledWith("/", expect.objectContaining({
    method: "HEAD", mode: "same-origin", cache: "no-store", credentials: "omit",
    redirect: "error", referrerPolicy: "no-referrer"
  }));
});

it("标识不同、响应异常、离线都不声称更新成功", async () => {
  const other = "c".repeat(12);
  const request = vi.fn()
    .mockResolvedValueOnce(new Response(null, { headers: { "X-Hakimi-Internal-Candidate": "b".repeat(40) + ":" + other } }))
    .mockResolvedValueOnce(new Response(null, { headers: { "X-Hakimi-Internal-Candidate": "ignored:" + other } }))
    .mockRejectedValueOnce(new Error("offline"));
  vi.stubGlobal("fetch", request);
  render(<PersonalLocalStatus />);
  const check = screen.getByRole("button", { name: "核对桌面版本" });
  fireEvent.click(check);
  expect((await screen.findByText(/与此页不同/)).textContent).toContain(other);
  fireEvent.click(check);
  expect(await screen.findByText(/没有读到桌面构建号/)).toBeTruthy();
  fireEvent.click(check);
  expect(await screen.findByText(/暂时连不上/)).toBeTruthy();
  expect(screen.queryByText(/构建号一致|更新成功/)).toBeNull();
});

it("区分本机缺少记录、其他标签页刚导出、记录损坏和记录被清除", () => {
  const { container } = render(<PersonalLocalStatus />);
  expect(screen.getByText(/没有导出记录/)).toBeTruthy();
  const stamp = "2025-01-01T10:00:00.000Z";
  localStorage.setItem(FULL_BACKUP_EXPORT_MARKER_KEY, stamp);
  fireEvent(window, new StorageEvent("storage", { key: FULL_BACKUP_EXPORT_MARKER_KEY }));
  expect(container.querySelector("time")?.dateTime).toBe(stamp);
  expect(screen.getByText(/请确认文件能打开/)).toBeTruthy();
  localStorage.setItem(FULL_BACKUP_EXPORT_MARKER_KEY, "invalid");
  fireEvent(window, new Event("focus"));
  expect(screen.getByText(/导出时间异常/)).toBeTruthy();
  expect(container.querySelector("time")).toBeNull();
  localStorage.removeItem(FULL_BACKUP_EXPORT_MARKER_KEY);
  fireEvent(window, new StorageEvent("storage", { key: null }));
  expect(screen.getByText(/没有导出记录/)).toBeTruthy();
});

it("无法访问存储时保留其他入口，不把读取异常解释成没有备份", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("storage blocked"); });
  render(<PersonalLocalStatus />);
  expect(screen.getByText(/读不到导出记录/)).toBeTruthy();
  expect(screen.queryByText(/没有导出记录/)).toBeNull();
  expect(screen.getByRole("button", { name: "核对桌面版本" })).toBeTruthy();
});
