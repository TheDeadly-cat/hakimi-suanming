import { useEffect, useState } from "react";
import {
  FULL_BACKUP_EXPORT_MARKER_KEY,
  inspectFullBackupExportMarker,
  type FullBackupExportMarkerInspection
} from "../lib/backup-health";
import { CURRENT_BUILD_VERSION } from "../lib/current-release";
import { formatDateTime } from "../lib/format";
import "./personal-local-status.css";

function readExport(): FullBackupExportMarkerInspection {
  try {
    return inspectFullBackupExportMarker(window.localStorage);
  } catch {
    // Accessing localStorage itself can be blocked by the browser.
    return { status: "storage_unavailable", exportedAt: null, exportedAtMs: null };
  }
}

function BackupRecord() {
  const [marker, setMarker] = useState(readExport);
  useEffect(() => {
    const refresh = () => setMarker(readExport());
    const onStorage = (event: StorageEvent) => {
      if (event.key === FULL_BACKUP_EXPORT_MARKER_KEY || event.key === null) refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  switch (marker.status) {
    case "recorded":
      return <>上次导出记录 <time dateTime={marker.exportedAt}>{formatDateTime(marker.exportedAt)}</time>
        <span>请确认文件能打开，并包含最近的修改。</span></>;
    case "missing":
      return <>这里没有导出记录。可到「备份与恢复」生成备份。</>;
    case "future":
    case "invalid":
      return <>导出时间异常，请核对备份文件和电脑时间。</>;
    default:
      return <>暂时读不到导出记录，请核对备份文件。</>;
  }
}

function DesktopBuildCheck() {
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("");
  if (window.location.origin !== "http://127.0.0.1:5202" || !CURRENT_BUILD_VERSION) return null;

  async function check() {
    setChecking(true);
    setMessage("正在核对…");
    try {
      const response = await fetch("/", {
        method: "HEAD", mode: "same-origin", cache: "no-store", credentials: "omit",
        redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(4000)
      });
      const header = response.headers.get("X-Hakimi-Internal-Candidate");
      const build = header?.match(/^[a-f0-9]{40}:([a-f0-9]{12})$/u)?.[1];
      if (!response.ok || !build) {
        setMessage("没有读到桌面构建号，请从桌面快捷方式重新打开。");
      } else {
        setMessage(build === CURRENT_BUILD_VERSION
          ? "当前页面与桌面版的构建号一致。"
          : `桌面版构建号为 ${build}，与此页不同。请先保存手头的内容，再从桌面重新打开。`);
      }
    } catch {
      setMessage("暂时连不上桌面版，请双击「哈基米八字试用版」后重试。");
    } finally {
      setChecking(false);
    }
  }

  return <>
    <button type="button" disabled={checking} onClick={check}>核对桌面版本</button>
    <span role="status">{message}</span>
  </>;
}

export function PersonalLocalStatus() {
  return <section className="personal-local-status" aria-label="本机资料与版本">
    <dl>
      <div><dt>当前构建</dt><dd className="personal-local-build"><code>{CURRENT_BUILD_VERSION ?? "开发预览"}</code><DesktopBuildCheck /></dd></div>
      <div><dt>资料地址</dt><dd>{window.location.origin}
        <span>档案保存在当前浏览器中。换用户配置或地址后，资料会分开存放。</span>
      </dd></div>
      <div><dt>完整备份</dt><dd><BackupRecord /></dd></div>
    </dl>
  </section>;
}
