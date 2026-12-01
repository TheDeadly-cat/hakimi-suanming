import { useRef, useState } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import { saveBlobFile } from "@hakimi/platform";
import "./reading-chart-image.css";

export function ReadingChartImage({ revision }: { revision: RevisionRecord }) {
  const working = useRef(false);
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState("");
  async function download() {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setNotice("");
    try {
      const { drawChartImage } = await import("../lib/reading-chart-image");
      const result = await saveBlobFile("出生四柱.png", await drawChartImage(revision));
      if (result.status === "download_requested") setNotice("已请求下载「出生四柱.png」，可以在浏览器的下载记录里找。");
      else if (result.status === "saved") setNotice("已保存「出生四柱.png」。");
      else if (result.status === "cancelled") setNotice("已取消保存。");
      else setNotice("没能保存这张图片，请再试一次。");
    } catch {
      setNotice("没能生成这张图片，请再试一次。");
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  return <div className="reading-chart-image"><button type="button" disabled={busy} onClick={() => void download()}>
    {busy ? "正在生成图片…" : "下载简版盘图"}
  </button><small>图里只放命盘，不含姓名和出生日期。</small>
    {notice && <p role="status">{notice}</p>}
  </div>;
}
