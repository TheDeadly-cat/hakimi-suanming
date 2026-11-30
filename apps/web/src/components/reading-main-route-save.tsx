import { useEffect, useId, useRef } from "react";
import type { MainRouteReading } from "../lib/main-route-reading";
import type { MainRouteReadingScope } from "../lib/main-route-reading-report";
import type { ReadingSaveFeedback } from "./chart-reading-workbench";
import { AppLink } from "../lib/router";
import "./reading-main-route-save.css";

export interface MainRouteSaveConfirmation { scope: MainRouteReadingScope; model: MainRouteReading; caseName: string }

export function ReadingMainRouteSave({ caseId, caseName, scope, unavailable, confirmation, confirmationStale, feedback, notice,
  onPrepare, onConfirm, onCancel, onRetryRefresh, canCancel }: {
  caseId: string; caseName: string; scope: MainRouteReadingScope | null; unavailable: string;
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
  const period = scope && (scope.startYear === scope.endYear ? `${scope.startYear}年` : `${scope.startYear}—${scope.endYear}年`);
  useEffect(() => {
    if (confirming) confirmationHeading.current?.focus({ preventScroll: true });
  }, [confirming]);
  return <section className="reading-main-route-save" aria-label="保存整条主走势">
    <button ref={prepareButton} type="button" className="reading-button"
      disabled={!scope || !!unavailable || busy || unknown || refreshing} onClick={onPrepare}>
      {busy ? "正在保存解读" : unknown ? "保存结果待核对" : period ? `保存 ${period}的解读` : "保存多年解读"}
    </button>
    <p>{unavailable || (scope ? `保存后，到「我的报告」按“${caseName || "我的命盘"}”找回这份原文。` : "请先选择要保存的年份范围。")}</p>
    {confirmation ? <section className="reading-main-route-confirmation" aria-labelledby={id}>
      <h4 ref={confirmationHeading} tabIndex={-1} id={id}>要保存这份多年解读吗？</h4>
      <p><strong>{confirmation.caseName || "当前档案"} · {confirmation.scope.title}</strong></p>
      <p>{confirmation.model.summary[0] ?? confirmation.model.headline}</p>
      <p>会存下这几年的解读和依据，包括下方折起的阶段。以后打开，读到的还是今天这份。</p>
      {confirmation.model.range.coverageNote ? <p>{confirmation.model.range.coverageNote}</p> : null}
      {confirmation.model.assumption ? <p>{confirmation.model.assumption}；选择只代表本次阅读范围，不代表已确认这条路径。</p> : null}
      <p>只保存所选的年份和路径。月份解读可以另存。</p>
      {confirmationStale ? <p role="alert">当前人物、范围、路径或资料已变化，这次确认已失效。请取消后重新确认。</p> : null}
      <div className="reading-main-route-save-actions">
        <button type="button" className="reading-button reading-button--primary"
          disabled={busy || unknown || confirmationStale || !!unavailable} onClick={onConfirm}>确认保存这份解读</button>
        <button type="button" className="reading-button" disabled={!canCancel || unknown}
          onClick={() => { onCancel(); prepareButton.current?.focus(); }}>{busy ? "取消尚未写入的保存" : "取消"}</button>
      </div>
    </section> : null}
    {busy ? <p role="status">{feedback.stage === "repository_write" ? "正在写入本机。" : feedback.stage === "post_save_validation"
      ? "正在读回核对保存的人物、范围与内容。" : "正在整理这条主线的全部阶段与依据。"}无需重复点击。</p> : null}
    {feedback.status === "not_saved" ? <p role="alert">本次没有保存。{feedback.message}</p> : null}
    {unknown ? <p role="alert">{feedback.message}<AppLink href={`/reports?case=${encodeURIComponent(caseId)}`}>核对已有报告</AppLink></p> : null}
    {feedback.status === "saved" ? <p role="status">已存到「我的报告」。下次在同一浏览器打开首页，点「我的报告」就能找回。{refreshing ? "正在更新本页。" : ""}
      {feedback.refreshStatus === "failed" || feedback.refreshIssue ? "本页更新尚未完成，报告仍已保存。" : ""}
      <AppLink href={`/reports?case=${encodeURIComponent(caseId)}&report=${encodeURIComponent(feedback.reportId)}`}>打开刚保存的原文</AppLink>
      {feedback.refreshStatus === "failed" ? <button type="button" className="reading-text-button" onClick={onRetryRefresh}>只重试本页更新</button> : null}</p> : null}
    {notice ? <p role="status">{notice}</p> : null}
  </section>;
}
