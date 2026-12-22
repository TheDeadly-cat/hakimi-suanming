import { useEffect, useMemo, useState } from "react";
import type { ResearchNoteRecord } from "@hakimi/contracts";
import { webReportExportPort } from "@hakimi/platform";
import { formatDateTime } from "../lib/format";
import { LOCAL_READING_FEEDBACK_TAG } from "../lib/local-reading-record";
import { isPackedReadingSnapshot, unpackReadingSnapshot } from "../lib/local-reading-snapshot-codec";
import { decodeReadingReportBundle, isReadingReportBundle, type ReadingReportBundle } from "../lib/local-reading-report-bundle";
import { parseReadingFeedback, LOCAL_READING_REVIEW_TAG } from "../lib/local-reading-feedback";
import { LOCAL_READING_CONTEXT_TAG, parseReadingContext } from "../lib/local-reading-context";
import { LOCAL_READING_CASE_REVIEW_TAG, parseReadingCaseReview } from "../lib/reading-case-review";
import { readReadingExplanationIndex } from "../lib/reading-explanation-index";
import { ReadingFeedbackReview, type AppendReadingReview } from "./reading-feedback-review";
import { PreparedFileDeliveryDialog, type PreparedFileArtifact } from "./prepared-file-delivery-dialog";
import { ReadingReportText } from "./reading-report-text";
import { ReadingSavedExplanation } from "./reading-saved-explanation";
import { ReadingSavedPeriods } from "./reading-saved-periods";
import { decodeScopedReadingReport, isScopedReadingReport, SCOPED_READING_REPORT_TAG, type ScopedReadingReport } from "../lib/scoped-reading-report";
import { ReadingSavedScope } from "./reading-saved-scope";
import { assertScopedReadingRecordBinding, listedScopedReadingTitle, scopedReadingTitle } from "../lib/scoped-reading-record";
import { decodeMainRouteReadingReport, isMainRouteReadingReport, MAIN_ROUTE_READING_REPORT_TAG, type MainRouteReadingReport } from "../lib/main-route-reading-report";
import { assertMainRouteReadingRecordBinding, mainRouteLibraryTitle, readMainRouteReadingRecordSummary } from "../lib/main-route-reading-record";
import { ReadingSavedMainRoute } from "./reading-saved-main-route";
import { LinkedPostscript, matchesReview, postscriptLabel, ProfilePostscript, ReadingPostscripts } from "./reading-postscript";
import "./reading-saved-record.css";

const EMPTY_RECORDS: readonly ResearchNoteRecord[] = [];
export function ReadingSavedRecord({ record, relatedRecords = EMPTY_RECORDS, onAppendReview, defaultOpen = false, article = false, reportLabel }: {
  record: ResearchNoteRecord; relatedRecords?: readonly ResearchNoteRecord[]; onAppendReview?: AppendReadingReview;
  defaultOpen?: boolean; article?: boolean; reportLabel?: string;
}) {
  const recordIdentity = JSON.stringify([record.id, record.caseId, record.anchor, record.createdAt, record.tags, record.sourceRefs]);
  const [expanded, setOpen] = useState(defaultOpen);
  const open = article || expanded;
  const [archiveOpen, setArchiveOpen] = useState<{ body: string; open: boolean } | null>(null);
  const [explanationOpen, setExplanationOpen] = useState<{ body: string; open: boolean } | null>(null);
  const [savedArtifact, setSavedArtifact] = useState<{ id: string; body: string; editVersion: number; recordIdentity: string; value: PreparedFileArtifact } | null>(null);
  const artifact = savedArtifact?.id === record.id && savedArtifact.body === record.body && savedArtifact.editVersion === record.editVersion && savedArtifact.recordIdentity === recordIdentity
    ? savedArtifact.value : null;
  const setArtifact = (value: PreparedFileArtifact | null) => setSavedArtifact(value
    ? { id: record.id, body: record.body, editVersion: record.editVersion, recordIdentity, value } : null);
  const [decoded, setDecoded] = useState<{ body: string; recordIdentity: string; text: string; bundle: ReadingReportBundle | null; scoped: ScopedReadingReport | null; mainRoute: MainRouteReadingReport | null } | null>(null);
  const [decodeError, setDecodeError] = useState<{ body: string; recordIdentity: string; message: string } | null>(null);
  const error = decodeError?.body === record.body && decodeError.recordIdentity === recordIdentity ? decodeError.message : "";
  const packed = isPackedReadingSnapshot(record.body);
  const feedback = record.tags.includes(LOCAL_READING_FEEDBACK_TAG);
  const context = record.tags.includes(LOCAL_READING_CONTEXT_TAG) || parseReadingContext(record.body).kind !== "legacy";
  const parsedFeedback = feedback ? parseReadingFeedback(record.body) : null;
  const reviewRecord = record.tags.includes(LOCAL_READING_REVIEW_TAG) || parsedFeedback?.kind === "review";
  const parsedReview = useMemo(() => parseReadingCaseReview(record.body), [record.body]);
  const caseReview = record.tags.includes(LOCAL_READING_CASE_REVIEW_TAG) || parsedReview.kind !== "legacy";
  const allowBundle = !feedback && !context && !reviewRecord && !caseReview;
  const scopedTag = record.tags.includes(SCOPED_READING_REPORT_TAG);
  const mainRouteTag = record.tags.includes(MAIN_ROUTE_READING_REPORT_TAG);
  const mainRouteIdentity = mainRouteTag || isMainRouteReadingReport(record.body);
  const savedRouteSummary = mainRouteIdentity ? readMainRouteReadingRecordSummary(record) : null;
  const requiresDecode = packed || scopedTag || mainRouteIdentity || (allowBundle && (isReadingReportBundle(record.body) || isScopedReadingReport(record.body)));
  const text = requiresDecode ? decoded?.body === record.body && decoded.recordIdentity === recordIdentity ? decoded.text : null : record.body;
  const bundle = allowBundle && decoded?.body === record.body && decoded.recordIdentity === recordIdentity ? decoded.bundle : null;
  const scoped = allowBundle && decoded?.body === record.body && decoded.recordIdentity === recordIdentity ? decoded.scoped : null;
  const mainRoute = allowBundle && decoded?.body === record.body && decoded.recordIdentity === recordIdentity ? decoded.mainRoute : null;
  const explanation = useMemo(() => {
    if (!bundle) return { index: null, error: "" };
    try {
      const index = readReadingExplanationIndex(bundle.archive);
      if (index && (record.anchor.kind !== "revision" || index.sourceSnapshot.caseId !== record.caseId
        || index.sourceSnapshot.revisionId !== record.anchor.revisionId || index.sourceSnapshot.reportVersion !== bundle.version
        || Date.parse(index.generatedAt) > Date.parse(record.createdAt))) throw new Error("已保存依据索引与报告的版本、位置或时间不一致，未自动关联。原通读文字仍保留。");
      return { index, error: "" };
    } catch (reason) { return { index: null, error: reason instanceof Error ? reason.message : "已保存依据索引未能核对，原通读文字仍保留。" }; }
  }, [bundle, record.caseId, record.anchor, record.createdAt]);
  useEffect(() => {
    if (!open || !requiresDecode || text !== null) return;
    let current = true;
    setDecodeError(null);
    const read = async () => {
      const value = packed ? await unpackReadingSnapshot(record.body) : record.body;
      const routeReport = await decodeMainRouteReadingReport(value);
      if (mainRouteTag && !routeReport) throw new Error("这条主走势快照的格式未能核对，原记录仍保留，未作为普通原文打开。");
      if (routeReport && !allowBundle) throw new Error("这条主走势快照的记录类型存在冲突，原记录仍保留，未作为普通原文打开。");
      if (routeReport) assertMainRouteReadingRecordBinding(record, routeReport);
      const scopeReport = allowBundle && !routeReport ? await decodeScopedReadingReport(value) : null;
      if (scopedTag && !scopeReport) throw new Error("这条范围报告的格式未能核对，原记录仍保留，未作为普通原文打开。");
      if (scopeReport) assertScopedReadingRecordBinding(record, scopeReport);
      const report = allowBundle && !scopeReport && !routeReport ? await decodeReadingReportBundle(value) : null;
      if (current) setDecoded({ body: record.body, recordIdentity, text: value, bundle: report, scoped: scopeReport, mainRoute: routeReport });
    };
    void read()
      .catch((reason) => { if (current) setDecodeError({ body: record.body, recordIdentity, message: reason instanceof Error ? reason.message : "解读暂未打开，原记录仍保留。" }); });
    return () => { current = false; };
  }, [open, packed, requiresDecode, allowBundle, record.body, recordIdentity, record.caseId, record.anchor, record.createdAt, scopedTag, mainRouteTag, text]);
  const exportActions = !open ? null : mainRoute ? <div className="reading-report-export-actions">
      <button type="button" className="text-button" onClick={() => setArtifact({
        blob: new Blob([mainRoute.reading], { type: "text/markdown;charset=utf-8" }), filename: `hakimi-main-route-reading-${mainRoute.reportId}.md`,
        title: "已保存的主走势阅读稿", description: `${mainRoute.caseName} · ${mainRoute.scope.title}`, sharePolicy: "blocked_sensitive"
      })}>导出这份主走势阅读稿</button>
      <button type="button" className="text-button" onClick={() => setArtifact({
        blob: new Blob([text!], { type: "text/plain;charset=utf-8" }), filename: `hakimi-main-route-report-${mainRoute.reportId}.txt`,
        title: "已保存主走势的完整内容", description: "逐字保留保存时的主句、全部阶段、转折、条件、缺口、原年度与领域依据和版本。", sharePolicy: "blocked_sensitive"
      })}>导出这条主走势的全部内容</button>
    </div> : scoped ? <div className="reading-report-export-actions">
      <button type="button" className="text-button" onClick={() => setArtifact({
        blob: new Blob([scoped.reading], { type: "text/markdown;charset=utf-8" }), filename: `hakimi-scoped-reading-${scoped.reportId}.md`,
        title: "已保存的范围阅读稿", description: scoped.scope.title, sharePolicy: "blocked_sensitive"
      })}>导出这份范围阅读稿</button>
      <button type="button" className="text-button" onClick={() => setArtifact({
        blob: new Blob([text!], { type: "text/plain;charset=utf-8" }), filename: `hakimi-scoped-report-${scoped.reportId}.txt`,
        title: "已保存范围的完整原文与依据", description: "保留保存时的范围、白话、原结论、条件、来源与版本。", sharePolicy: "blocked_sensitive"
      })}>导出这个范围的全部内容</button>
    </div> : bundle ? <div className="reading-report-export-actions">
      <button type="button" className="text-button" onClick={() => setArtifact({
        blob: new Blob([bundle.reading], { type: "text/markdown;charset=utf-8" }), filename: `hakimi-saved-report-${record.id}-v${record.editVersion}.md`,
        title: "已保存的通读报告", description: `${formatDateTime(record.createdAt)}保存的阅读稿，使用当时的结论与版本。`, sharePolicy: "blocked_sensitive"
      })}>导出这份通读报告</button>
      <button type="button" className="text-button" onClick={() => setArtifact({
        blob: new Blob([bundle.archive], { type: "text/markdown;charset=utf-8" }), filename: `hakimi-saved-reading-${record.id}-v${record.editVersion}.md`,
        title: "已保存的完整档案", description: "包含当时完整原文、条件、来源与版本，按保存时的文字导出。", sharePolicy: "blocked_sensitive"
      })}>导出这份完整档案</button>
    </div> : text !== null ? <button type="button" className="text-button" onClick={() => setArtifact({
      blob: new Blob([text], { type: "text/markdown;charset=utf-8" }),
      filename: `hakimi-saved-reading-${record.id}-v${record.editVersion}.md`,
      title: context ? "已保存的阅读背景" : reviewRecord ? "已保存的追加复核" : feedback ? "已保存的用户反馈" : "已保存的原始解读",
      description: `${formatDateTime(record.createdAt)}保存的原文，使用当时的结论与版本。`, sharePolicy: "blocked_sensitive"
    })}>导出这份原始记录</button> : null;
  const title = mainRouteIdentity || mainRoute ? mainRoute
      ? mainRouteLibraryTitle(mainRoute.caseName, mainRoute.scope.title)
      : savedRouteSummary ? mainRouteLibraryTitle(savedRouteSummary.caseName, savedRouteSummary.scopeTitle)
        : "多年解读 · 打开查看保存的原文"
      : scopedTag ? `${reportLabel ? `${reportLabel} · ` : ""}${scoped ? scopedReadingTitle(scoped) : listedScopedReadingTitle(record) ?? "专题解读"}`
      : bundle ? `${reportLabel ? `${reportLabel} · ` : ""}完整报告`
        : caseReview ? parsedReview.kind === "entry" && matchesReview(record, parsedReview.value)
          ? "后记 · " + postscriptLabel(parsedReview.value.target.conclusion) : "具体结论复盘"
          : context ? "阅读背景记录" : reviewRecord ? "追加复核记录" : feedback ? "用户反馈" : reportLabel ?? "解读快照";
  const savedTime = <time dateTime={record.createdAt}>{formatDateTime(record.createdAt)}</time>;
  const body = <>
    {open && text === null && !error ? <p role="status">正在打开保存的报告…</p> : null}
    {open && error ? <p role="alert">{error}</p> : null}
    {open && reviewRecord && parsedFeedback?.kind !== "review" ? <p role="alert">复核记录格式已变化，关联暂未确认；原始正文仍可查看与导出。</p> : null}
    {open && feedback && !reviewRecord ? <ReadingFeedbackReview record={record} records={relatedRecords} onAppendReview={onAppendReview}
      onExportThread={(body) => setArtifact({ blob: new Blob([body], { type: "text/markdown;charset=utf-8" }), filename: `hakimi-feedback-review-${record.id}.md`,
        title: "反馈与追加复核", description: "包含原反馈及按顺序追加的个人复核原文。", sharePolicy: "blocked_sensitive" })} /> : null}
    {open && parsedReview.kind === "entry" && <ProfilePostscript record={record} note={parsedReview.value} />}
    {open && parsedReview.kind === "invalid" && <p role="alert">{parsedReview.message}</p>}
    {open && mainRoute ? <ReadingSavedMainRoute report={mainRoute} exportActions={exportActions} /> : open && scoped ? <ReadingSavedScope report={scoped} exportActions={exportActions} /> : open && bundle ? <>
      {explanation.index && <><LinkedPostscript conclusions={explanation.index.conclusions} />
        <ReadingSavedPeriods key={recordIdentity} index={explanation.index} /></>}
      <ReadingReportText text={bundle.reading} />
      {explanation.error ? <p role="alert">{explanation.error}</p> : null}
      <details className="reading-saved-more"><summary>更多</summary>
      {exportActions}
      {explanation.error ? null : explanation.index ? <details className="reading-feedback-original"
        open={explanationOpen?.body === record.body && explanationOpen.open} onToggle={event => setExplanationOpen({ body: record.body, open: event.currentTarget.open })}>
        <summary>按当时的专题与依据阅读</summary>
        {explanationOpen?.body === record.body && explanationOpen.open ? <ReadingSavedExplanation key={record.body} index={explanation.index}/> : null}
      </details> : <p>这份报告当时没有保存逐条结论与依据索引，以下继续显示当时原文；不使用新版内容倒填。</p>}
      <details open={archiveOpen?.body === record.body && archiveOpen.open} className="reading-feedback-original" onToggle={(event) => setArchiveOpen({ body: record.body, open: event.currentTarget.open })}>
        <summary>查看已保存的完整档案</summary>
        {archiveOpen?.body === record.body && archiveOpen.open ? <pre tabIndex={0} aria-label="已保存完整档案全文">{bundle.archive.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, " ")}</pre> : null}
      </details></details>
    </> : text !== null && !bundle && !scoped && !mainRoute ? parsedReview.kind === "entry" || parsedFeedback?.kind === "feedback" || parsedFeedback?.kind === "review"
      ? <details className="reading-feedback-original"><summary>查看保存原文与来源</summary><pre tabIndex={0} aria-label="已保存记录全文">{text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, " ")}</pre></details>
      : <pre tabIndex={0} aria-label="已保存记录全文">{text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, " ")}</pre> : null}
    {open && !mainRoute && !scoped && !bundle ? exportActions : null}
    {open && text !== null && !bundle && !scoped && !mainRoute && allowBundle ? <p>这份原记录当时未保存可读取的专题依据索引，继续保留原文。</p> : null}
  </>;
  const withPostscripts = article ? mainRoute || scoped || explanation.index
    : open && mainRoute?.scope.mode === "year" && record.lifecycle === "active";
  const content = withPostscripts
    ? <ReadingPostscripts key={recordIdentity + record.editVersion} report={record}>{body}</ReadingPostscripts> : body;
  return <>{article
    ? <article className="reading-saved-record reading-saved-article" data-report-id={record.id}>
        <header><h1>{title}</h1><p>保存于 {savedTime}</p></header>
        {content}
      </article>
    : <details className="reading-saved-record" data-report-id={record.id} open={open} onToggle={event => setOpen(event.currentTarget.open)}>
        <summary><strong>{title}</strong>{savedTime}</summary>{content}
      </details>}
    {artifact ? <PreparedFileDeliveryDialog presentation="reading" artifact={artifact} exportPort={webReportExportPort} onClose={() => setArtifact(null)} /> : null}</>;
}
