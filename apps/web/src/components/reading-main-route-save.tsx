import { useEffect, useId, useRef } from "react";
import type { MainRouteReading } from "../lib/main-route-reading";
import type { MainRouteReadingScope } from "../lib/main-route-reading-report";
import type { ReadingSaveFeedback } from "./chart-reading-workbench";
import { AppLink } from "../lib/router";
import "./reading-main-route-save.css";

export interface MainRouteSaveConfirmation { scope: MainRouteReadingScope; model: MainRouteReading; caseName: string }

export function ReadingMainRouteSave({ caseId, scope, unavailable, confirmation, confirmationStale, feedback, notice,
  onPrepare, onConfirm, onCancel, onRetryRefresh, canCancel }: {
  caseId: string; scope: MainRouteReadingScope | null; unavailable: string;
  confirmation: MainRouteSaveConfirmation | null; confirmationStale: boolean;
  feedback: ReadingSaveFeedback; notice: string;
  onPrepare: () => void; onConfirm: () => void; onCancel: () => void; onRetryRefresh: () => void; canCancel: boolean;
}) {
  const id = useId();
  const prepareButton = useRef<HTMLButtonElement>(null);
  const confirmationHeading = useRef<HTMLHeadingElement>(null);
  const busy = feedback.status === "working", unknown = feedback.status === "unconfirmed";
  const refreshing = feedback.status === "saved" && feedback.refreshStatus === "pending";
  const confirming = !!confirmation;
  useEffect(() => {
    if (confirming) confirmationHeading.current?.focus({ preventScroll: true });
  }, [confirming]);
  return <section className="reading-main-route-save" aria-label="保存整条主走势">
    <button ref={prepareButton} type="button" className="reading-button"
      disabled={!scope || !!unavailable || busy || unknown || refreshing} onClick={onPrepare}>
      {busy ? "正在保存主走势" : unknown ? "保存结果待核对" : "保存这条主走势"}
    </button>
    <p>{unavailable || (scope ? `本次可保存：${scope.title}。包含全部阶段，不限于首屏显示的部分。` : "请先选择有结果的时间范围和明确路径。")}</p>
    {confirmation ? <section className="reading-main-route-confirmation" aria-labelledby={id}>
      <h4 ref={confirmationHeading} tabIndex={-1} id={id}>确认保存整条主走势</h4>
      <p><strong>{confirmation.caseName || "当前档案"} · {confirmation.scope.title}</strong></p>
      <p>{confirmation.model.summary[0] ?? confirmation.model.headline}</p>
      <p>保留 {confirmation.model.stages.length} 个完整阶段、{confirmation.model.turningPoints.length} 处转折，以及当时的条件、缺口、年度原文、依据和版本。关闭后仍按保存时的文字打开。</p>
      {confirmation.model.range.coverageNote ? <p>{confirmation.model.range.coverageNote}</p> : null}
      {confirmation.model.assumption ? <p>{confirmation.model.assumption}；选择只代表本次阅读范围，不代表已确认这条路径。</p> : null}
      <p>不包含月份详情和其他平行路径；已有报告不会被覆盖。</p>
      {confirmationStale ? <p role="alert">当前人物、范围、路径或资料已变化，这次确认已失效。请取消后重新确认。</p> : null}
      <div className="reading-main-route-save-actions">
        <button type="button" className="reading-button reading-button--primary"
          disabled={busy || unknown || confirmationStale || !!unavailable} onClick={onConfirm}>确认保存这条主走势</button>
        <button type="button" className="reading-button" disabled={!canCancel || unknown}
          onClick={() => { onCancel(); prepareButton.current?.focus(); }}>{busy ? "取消尚未写入的保存" : "取消"}</button>
      </div>
    </section> : null}
    {busy ? <p role="status">{feedback.stage === "repository_write" ? "正在写入本机。" : feedback.stage === "post_save_validation"
      ? "正在读回核对保存的人物、范围与内容。" : "正在整理这条主线的全部阶段与依据。"}无需重复点击。</p> : null}
    {feedback.status === "not_saved" ? <p role="alert">本次没有保存。{feedback.message}</p> : null}
    {unknown ? <p role="alert">{feedback.message}<AppLink href={`/reports?case=${encodeURIComponent(caseId)}`}>核对已有报告</AppLink></p> : null}
    {feedback.status === "saved" ? <p role="status">主走势快照已保存并核对。{refreshing ? "正在更新本页，快照现在就能打开。" : ""}
      {feedback.refreshStatus === "failed" || feedback.refreshIssue ? "本页更新尚未完成，快照仍已保存。" : ""}
      <AppLink href={`/reports?case=${encodeURIComponent(caseId)}&report=${encodeURIComponent(feedback.reportId)}`}>打开这份主走势快照</AppLink>
      {feedback.refreshStatus === "failed" ? <button type="button" className="reading-text-button" onClick={onRetryRefresh}>只重试本页更新</button> : null}</p> : null}
    {notice ? <p role="status">{notice}</p> : null}
  </section>;
}
