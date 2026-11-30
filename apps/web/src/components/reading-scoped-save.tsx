import { useId, useRef } from "react";
import type { ScopedReadingScope } from "../lib/scoped-reading-report";
import type { ReadingSaveFeedback } from "./chart-reading-workbench";
import { AppLink } from "../lib/router";
import "./reading-scoped-save.css";

export function ReadingScopedSave({ caseId, caseName, scope, unavailable, confirmation, confirmationStale, feedback, notice,
  onPrepare, onConfirm, onCancel, onRetryRefresh, canCancel }: {
  caseId: string; caseName: string; scope: ScopedReadingScope | null; unavailable: string;
  confirmation: ScopedReadingScope | null; confirmationStale: boolean;
  feedback: ReadingSaveFeedback; notice: string;
  onPrepare: () => void; onConfirm: () => void; onCancel: () => void; canCancel: boolean;
  onRetryRefresh?: () => void;
}) {
  const heading = useId();
  const prepareButton = useRef<HTMLButtonElement>(null);
  const busy = feedback.status === "working";
  const unknown = feedback.status === "unconfirmed";
  const refreshing = feedback.status === "saved" && feedback.refreshStatus === "pending";
  const selected = scope?.selection;
  const subject = selected?.kind === "domain" ? `${selected.year ? `${selected.year}年` : ""}${{ career: "工作", wealth: "收支", relationship: "感情" }[selected.domain]}解读`
    : selected?.kind === "month" ? "这个月的解读" : selected?.kind === "summary" ? "这份摘要" : "这段解读";
  return <div className="reading-scoped-save">
    <button ref={prepareButton} type="button" className="reading-button reading-button--primary"
      disabled={!scope || !!unavailable || busy || unknown || refreshing} onClick={onPrepare}>
      {busy ? "正在保存解读" : unknown ? "保存结果待核对" : `保存${subject}`}
    </button>
    <p>{unavailable || (scope ? `保存后，到「我的报告」按“${caseName || "我的命盘"}”找回这段原文。` : "选好想看的专题后，就可以保存这段解读。")}</p>
    {confirmation ? <section className="reading-scope-confirmation" aria-labelledby={heading}>
      <h4 id={heading}>要保存这段解读吗？</h4>
      <p><strong>{caseName || "我的命盘"} · {confirmation.title}</strong></p>
      <p>会存下这个专题当时的原文和依据。</p>
      <details><summary>查看这次保存的范围</summary>
        <ul>{confirmation.excludedScopeLabels.map(label => <li key={label}>{label}</li>)}</ul>
      </details>
      {confirmationStale ? <p role="alert">当前选择或资料已变化，这次确认已失效。请取消后按当前范围重新保存。</p> : null}
      <div className="reading-scope-actions">
        <button type="button" className="reading-button reading-button--primary" disabled={busy || unknown || confirmationStale} onClick={onConfirm}>确认保存这段解读</button>
        <button type="button" className="reading-button" disabled={!canCancel || unknown} onClick={() => { onCancel(); prepareButton.current?.focus(); }}>
          {busy ? "取消尚未写入的保存" : "取消"}
        </button>
      </div>
    </section> : null}
    {busy ? <p role="status">{feedback.stage === "repository_write" ? "正在写入本机。" : feedback.stage === "post_save_validation" || feedback.stage === "page_refresh"
      ? "正在读回核对这份报告。" : "正在整理所选范围与保存时的文字。"}无需重复点击。</p> : null}
    {feedback.status === "not_saved" ? <p role="alert">本次没有保存。{feedback.message}</p> : null}
    {unknown ? <p role="alert">{feedback.message}<AppLink href={`/reports?case=${encodeURIComponent(caseId)}`}>核对已有报告</AppLink></p> : null}
    {feedback.status === "saved" ? <p role="status">已存到「我的报告」。下次在同一浏览器打开首页，点「我的报告」就能找回。{refreshing ? "正在更新本页，已保存的报告现在就能打开。" : ""}
      {feedback.refreshStatus === "failed" || feedback.refreshIssue ? "本页更新尚未完成，报告仍已保存。" : ""}
      <AppLink href={`/reports?case=${encodeURIComponent(caseId)}&report=${encodeURIComponent(feedback.reportId)}`}>打开刚保存的原文</AppLink>
      {feedback.refreshStatus === "failed" && onRetryRefresh ? <button type="button" className="reading-text-button" onClick={onRetryRefresh}>只重试本页更新</button> : null}</p> : null}
    {notice ? <p role="status">{notice}</p> : null}
  </div>;
}
