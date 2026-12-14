import type { ReadingSaveFeedback } from "./chart-reading-workbench";
import { AppLink } from "../lib/router";
import "./reading-scoped-save.css";

export interface SelectionSaveProps {
  caseId: string;
  unavailable: string;
  feedback: ReadingSaveFeedback;
  notice: string;
  savedTitle?: string;
  onSave: () => void;
  onCancel?: () => void;
  onRetryRefresh: () => void;
}

export function ReadingSelectionSave({ caseId, unavailable, feedback, notice, savedTitle, onSave, onCancel, onRetryRefresh,
  className, label, available, assumption }: SelectionSaveProps & {
  className: string; label: string; available: boolean; assumption?: string;
}) {
  const busy = feedback.status === "working";
  const unknown = feedback.status === "unconfirmed";
  const refreshing = feedback.status === "saved" && feedback.refreshStatus === "pending";
  const caseUrl = `/reports?case=${encodeURIComponent(caseId)}`;
  return <section className={`reading-selection-save ${className}`} aria-label={label}>
    <button type="button" className="reading-button" disabled={!available || !!unavailable || busy || unknown || feedback.status === "saved"} onClick={onSave}>
      {busy ? "正在保存解读" : unknown ? "保存结果待核对" : label}
    </button>
    {!busy && !unknown && feedback.status !== "saved" && (unavailable || assumption) ? <p>{unavailable || assumption}</p> : null}
    {busy && onCancel ? <button type="button" className="reading-text-button" onClick={onCancel}>取消尚未写入的保存</button> : null}
    {feedback.status === "not_saved" ? <p role="alert">本次没有保存。{feedback.message}</p> : null}
    {unknown ? <p role="alert">{feedback.message} <AppLink href={caseUrl}>核对已有报告</AppLink></p> : null}
    {feedback.status === "saved" ? <p role="status">{feedback.reused ? "内容没变，已找到上次保存的" : "已保存"}{savedTitle ? `「${savedTitle}」` : "到「我的报告」"}。 <AppLink href={`${caseUrl}&report=${encodeURIComponent(feedback.reportId)}`}>{feedback.reused ? "打开上次保存的原文" : "打开刚保存的原文"}</AppLink>
      {refreshing ? " 正在更新本页。" : null}
      {feedback.refreshStatus === "failed" || feedback.refreshIssue ? " 本页更新尚未完成，报告仍已保存。" : null}
      {feedback.refreshStatus === "failed" ? <button type="button" className="reading-text-button" onClick={onRetryRefresh}>只重试本页更新</button> : null}
    </p> : null}
    {notice ? <p role="status">{notice}</p> : null}
  </section>;
}
