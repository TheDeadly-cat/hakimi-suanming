import type { ReactNode } from "react";
import type { ScopedReadingReport } from "../lib/scoped-reading-report";
import type { ReadingConclusion } from "../lib/reading-explanation-index";
import { formatDateTime } from "../lib/format";
import { ReadingGlossaryText } from "./reading-glossary-text";
import { ReadingAnnualBasis } from "./reading-annual-basis";
import { ReadingSavedCalendar } from "./reading-saved-calendar";
import { Postscript } from "./reading-postscript";
import { ReadingConclusionEvidence, readingConclusionScopeText } from "./reading-explanation-workbench";
import { frozenPlainConditionText, supportsFrozenPlainConditions } from "../lib/plain-reading-condition";

function SavedOriginal({ report, conclusion }: { report: ScopedReadingReport; conclusion: ReadingConclusion }) {
  return <>
    <details><summary>查看保存时的完整原文</summary>
      <ReadingGlossaryText text={conclusion.text} className="reading-explanation-original" />
    </details>
    <ReadingConclusionEvidence index={report.index} conclusion={conclusion} />
  </>;
}

/** Uses the saved literals only. Opening a report never rebuilds its prose. */
export function ReadingSavedScope({ report, exportActions }: { report: ScopedReadingReport; exportActions?: ReactNode }) {
  const calendar = report.scope.selection.kind === "calendar" ? report.scope.selection : null;
  const singleMonth = report.scope.selection.kind === "month";
  const visible = report.presentations.filter(item => !calendar || item.kind !== "month_preview");
  return <section className="reading-explanation-workbench" aria-label="保存时的范围报告">
    {report.scope.selection.kind !== "summary" && report.scope.selection.branchId && report.scope.selection.branchId !== "locked"
      ? <p>这段解读按{report.scope.selection.branchId === "forward" ? "顺行" : "逆行"}假设保存。</p> : null}
    <div className="reading-explanation-results">{visible.map(presentation => {
      const conclusion = report.index.conclusions.find(item => item.stableId === presentation.conclusionId)!;
      return <article key={presentation.conclusionId} data-saved-scoped-conclusion={presentation.conclusionId}>
        <h3>{presentation.kind === "plain_summary" ? presentation.literal.plainTitle : conclusion.label}</h3>
        {singleMonth && presentation.kind === "month_preview" && <p className="saved-calendar-date">{presentation.literal.scopeLabel}</p>}
        {visible.length > 1 && conclusion.scope.level === "year" && <p className="saved-calendar-date">{readingConclusionScopeText(conclusion).split("；")[0]}</p>}
        <ReadingGlossaryText text={presentation.kind === "plain_summary" ? presentation.literal.explanation : presentation.literal.meaning} className="reading-summary-explanation" />
        {conclusion.scope.level === "year" && <ReadingAnnualBasis saved index={report.index} conclusion={conclusion} label="这句话当时的依据" />}
        {singleMonth && <SavedOriginal report={report} conclusion={conclusion} />}
        <Postscript conclusion={conclusion.stableId} />
      </article>;
    })}</div>
    {calendar && <ReadingSavedCalendar key={report.reportId} calendar={calendar} report={report} />}
    {report.scope.selection.kind === "domain" && report.scope.selection.year !== null && <p className="saved-calendar-date">这里只保存了当年的专题原文，没有保存流月。</p>}
    <details className="reading-saved-more"><summary>更多</summary>
      {exportActions}
      <h4>{report.scope.title}</h4>
      <p>{formatDateTime(report.createdAt)} 保存 · {report.scope.conclusionIds.length} 条原结论</p>
      {report.presentations.map(presentation => {
        const conclusion = report.index.conclusions.find(item => item.stableId === presentation.conclusionId)!;
        return <section key={presentation.conclusionId}>
        {report.presentations.length > 1 ? <h4>{conclusion.label}</h4> : null}
        <p className="reading-explanation-scope">{readingConclusionScopeText(conclusion)}</p>
        <p className="reading-original-state">{presentation.literal.projectionState === "original_required" ? "保存时按原文阅读" : "保存时的白话"}</p>
        {presentation.kind === "plain_summary" ?
          <details><summary>保存时的条件与限制</summary>
            {presentation.literal.conditions.map((text, i) => <p key={`c${i}`}>
              {presentation.contentVersion === "hakimi.plain-summary/0.1.2" && supportsFrozenPlainConditions(conclusion.sourceVersions)
                && supportsFrozenPlainConditions(report.index.sourceSnapshot.sourceVersions)
                && conclusion.evidence.ruleApplications.some(rule => rule.limitations.includes(text) && frozenPlainConditionText(rule.ruleId, text) !== text)
                ? <strong>当前辅助标注：禁止据此推断（下为保存原句）。 </strong> : null}{text}</p>)}
            {presentation.literal.limitations.map((text, i) => <p key={`l${i}`}>{text}</p>)}
            {presentation.literal.unknowns.map((text, i) => <p key={`u${i}`}>{text}</p>)}
            <p>{presentation.literal.observationQuestion}</p>
          </details>
        : <>
          <p>{presentation.literal.domainLabel} · {presentation.literal.scopeLabel}</p>
          <p>条件与限制：{presentation.literal.condition}</p>
        </>}
        {!singleMonth && <SavedOriginal report={report} conclusion={conclusion} />}
      </section>;
    })}
    <details><summary>本报告的版本与范围记录</summary>
      <p>本次未包含的内容与适用边界：</p>
      <ul>{report.scope.excludedScopeLabels.map(label => <li key={label}>{label}</li>)}</ul>
      <p>白话、原文、条件和依据均为当时保存的内容。带点线词语的弹出说明属于当前辅助，不改动保存文字。</p>
      <p>报告版本：{report.source.reportVersion}；白话版本：{report.source.presentationVersion}。</p>
      <p>修订：{report.source.revisionId}；范围报告：{report.reportId}。</p>
      <p>保存成功不改变当时的来源权限或专家审阅状态。</p>
    </details></details>
  </section>;
}
