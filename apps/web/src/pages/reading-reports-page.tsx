import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, RefreshCw, Search } from "lucide-react";
import type { CaseRecord, ResearchNoteRecord } from "@hakimi/contracts";
import { caseRepository, researchRepository } from "@hakimi/storage";
import { PageHeading } from "../components/page-heading";
import { listedScopedReadingTitle } from "../lib/scoped-reading-record";
import { ReadingSavedRecord } from "../components/reading-saved-record";
import { LOCAL_READING_SNAPSHOT_TAG } from "../lib/local-reading-record";
import { formatDateTime } from "../lib/format";
import { mainRouteLibraryTitle, readMainRouteReadingRecordSummary } from "../lib/main-route-reading-record";
import { AppLink, useAppLocation } from "../lib/router";
import { safeVisibleErrorMessage, safeVisibleText } from "../lib/visible-text";
import "./reading-reports-page.css";

type ReportGroup = { chart: CaseRecord; reports: ResearchNoteRecord[]; error: string | null };

export function ReadingReportsPage() {
  const location = useAppLocation();
  const requestedCase = new URLSearchParams(location.search).get("case");
  const requestedReport = new URLSearchParams(location.search).get("report");
  const [query, setQuery] = useState("");
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<{ groups: ReportGroup[]; loading: boolean; error: string | null }>({ groups: [], loading: true, error: null });
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { setQuery(""); }, [requestedCase, requestedReport]);
  useEffect(() => {
    let current = true;
    setState({ groups: [], loading: true, error: null });
    void (async () => {
      const cases = await caseRepository.listCases({ lifecycle: "active" });
      const selected = requestedCase ? cases.filter((chart) => chart.id === requestedCase) : cases;
      if (requestedCase && !selected.length) throw new Error("这张正式命盘暂未找到或已移入回收站，请到全部资料管理核对。");
      const groups: ReportGroup[] = [];
      // Bound concurrent reads; decode large saved reports only after the user opens one.
      for (let start = 0; start < selected.length; start += 4) {
        const batch = await Promise.all(selected.slice(start, start + 4).map(async (chart): Promise<ReportGroup> => {
          try {
            const records = await researchRepository.listResearchNotesByCase(chart.id);
            return { chart, error: null, reports: records.filter((record) => record.caseId === chart.id
              && record.lifecycle === "active" && record.anchor.kind === "revision" && record.tags.includes(LOCAL_READING_SNAPSHOT_TAG))
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)) };
          } catch (reason) {
            return { chart, reports: [], error: safeVisibleErrorMessage(reason, "这张命盘的报告暂未读到，请重试。") };
          }
        }));
        if (!current) return;
        groups.push(...batch);
      }
      groups.sort((a, b) => (b.reports[0]?.createdAt ?? "").localeCompare(a.reports[0]?.createdAt ?? "") || b.chart.updatedAt.localeCompare(a.chart.updatedAt));
      if (current) setState({ groups, loading: false, error: null });
    })().catch((reason) => {
      if (current) setState({ groups: [], loading: false, error: safeVisibleErrorMessage(reason, "报告列表暂未读到，请重试。") });
    });
    return () => { current = false; };
  }, [requestedCase, retry]);
  const groups = useMemo(() => state.groups.filter((group) => !query.trim()
    || group.chart.alias.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
    || group.reports.some(record => readMainRouteReadingRecordSummary(record)?.caseName.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))), [state.groups, query]);
  const total = state.groups.reduce((sum, group) => sum + group.reports.length, 0);
  const newestGroup = !state.loading && !requestedReport && !query.trim() && !state.groups.some(group => group.error)
    ? groups.find(group => group.reports.length && (!requestedCase || group.chart.id === requestedCase)) : undefined;
  const newest = newestGroup?.reports[0];
  const summary = newest && readMainRouteReadingRecordSummary(newest);
  useEffect(() => {
    if (!requestedReport || state.loading) return;
    const record = Array.from(list.current?.querySelectorAll<HTMLDetailsElement>("details[data-report-id]") ?? [])
      .find(item => item.dataset.reportId === requestedReport);
    const title = record?.querySelector("summary");
    title?.focus({ preventScroll: true });
    title?.scrollIntoView?.({ block: "start" });
  }, [requestedReport, state.loading, state.groups]);
  return <div ref={list} className="page page--reading-reports">
    <PageHeading eyebrow="保存在本机" title="我的报告" description="在这里按名字找回当时保存的原文。"
      actions={<><AppLink className="secondary-action" href="/cases">全部资料管理</AppLink><AppLink className="secondary-action" href="/new">新建排盘</AppLink></>} />
    {newestGroup && newest && <section className="report-library-recent" aria-label="最近保存">
      <div><p>最近保存 · <time dateTime={newest.createdAt}>{formatDateTime(newest.createdAt)}</time></p>
        <h2>{summary ? mainRouteLibraryTitle(summary.caseName, summary.scopeTitle) : `${safeVisibleText(newestGroup.chart.alias, "我的命盘", 80)} · ${listedScopedReadingTitle(newest) ?? "阅读报告"}`}</h2></div>
      <AppLink className="primary-action" href={`/reports?case=${encodeURIComponent(newestGroup.chart.id)}&report=${encodeURIComponent(newest.id)}`}>打开这份原文 <ArrowRight aria-hidden="true" /></AppLink>
    </section>}
    <div className="report-library-tools">
      <label className="field"><span>按名字找报告</span><span className="report-search"><Search aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="输入名字或昵称" /></span></label>
      <button className="secondary-action" type="button" disabled={state.loading} onClick={() => setRetry((value) => value + 1)}><RefreshCw aria-hidden="true" />重新读取</button>
      {requestedCase ? <AppLink href="/reports" className="text-link">查看全部报告</AppLink> : null}
    </div>
    {state.loading ? <p role="status">正在读取本机报告…</p> : state.error ? <p className="inline-error" role="alert">{state.error}</p> : <>
      <p className="report-library-note">{state.groups.length} 份正式档案 · 共 {total} 份报告 · 仅保存在当前浏览器；下载报告可另存一份。</p>
      {requestedReport && !state.groups.some((group) => group.reports.some((record) => record.id === requestedReport)) ? <p role="alert">指定的报告未在当前列表中找到，请核对命盘和保存时间。</p> : null}
      {!state.groups.length ? <section className="report-library-empty"><h2>暂无正式命盘</h2><p>时辰待考的资料和回收站中的档案，请到全部资料管理查找。也可以新建命盘后继续阅读。</p>
        <div className="report-library-empty-actions"><AppLink href="/cases" className="secondary-action">查看时辰待考与回收站</AppLink><AppLink href="/new" className="primary-action">排我的命盘<ArrowRight aria-hidden="true" /></AppLink></div></section> : null}
      {state.groups.length > 0 && !groups.length ? <p role="status">没有找到这个名字，请换一个关键词。</p> : null}
      {groups.map(({ chart, reports, error }) => <section key={chart.id} className="report-library-group" aria-label={`${chart.alias}的报告`}>
        <header><div><h2><AppLink className="report-profile-link" href={`/cases/${encodeURIComponent(chart.id)}`} aria-label={`${safeVisibleText(chart.alias, "我的命盘", 80)}的个人档案`}>
          <span>{safeVisibleText(chart.alias, "我的命盘", 80)}</span><ArrowRight aria-hidden="true" /></AppLink></h2><p>{reports.length} 份已保存报告</p></div></header>
        {error ? <p role="alert">{error}</p> : reports.length ? <>
          {reports.slice(0, 3).map((record) => <ReadingSavedRecord key={`${record.id}:${requestedReport ?? ""}`} record={record} defaultOpen={record.id === requestedReport} reportLabel={`${chart.alias} · 阅读报告`} />)}
          {reports.length > 3 ? <details className="report-library-older" open={reports.slice(3).some((record) => record.id === requestedReport)}><summary>查看更早的 {reports.length - 3} 份报告</summary>
            {reports.slice(3).map((record) => <ReadingSavedRecord key={`${record.id}:${requestedReport ?? ""}`} record={record} defaultOpen={record.id === requestedReport} reportLabel={`${chart.alias} · 阅读报告`} />)}
          </details> : null}
        </>
          : <p>这张命盘还没有保存报告。打开解读后，可以选想留下的年份或话题。</p>}
        {chart.latestRevisionId ? <AppLink className="text-link" href={`/cases/${encodeURIComponent(chart.id)}/revisions/${encodeURIComponent(chart.latestRevisionId)}`}>查看当前解读<ArrowRight aria-hidden="true" /></AppLink> : null}
      </section>)}
    </>}
  </div>;
}
