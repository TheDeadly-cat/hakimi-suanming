import { useEffect, useMemo, useState } from "react";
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
  const params = new URLSearchParams(useAppLocation().search);
  const requestedCase = params.get("case"), reportId = params.get("report");
  return reportId ? <SavedReportPage key={JSON.stringify([requestedCase, reportId])} requestedCase={requestedCase} reportId={reportId} />
    : <ReportList key={requestedCase} requestedCase={requestedCase} />;
}

function SavedReportPage({ requestedCase, reportId }: { requestedCase: string | null; reportId: string }) {
  const [result, setResult] = useState<{ chart: CaseRecord; record: ResearchNoteRecord } | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setError("");
    void Promise.all([caseRepository.listCases({ lifecycle: "active" }), researchRepository.getResearchNote(reportId)])
      .then(([cases, record]) => {
        const chart = cases.find(person => person.id === record?.caseId);
        if (!chart || !record || record.id !== reportId || (requestedCase && chart.id !== requestedCase)
          || record.lifecycle !== "active" || record.anchor.kind !== "revision" || !record.tags.includes(LOCAL_READING_SNAPSHOT_TAG)) {
          throw new Error("找不到这份已保存的报告，请回到「我的报告」查找。");
        }
        if (current) setResult({ chart, record });
      })
      .catch(reason => { if (current) setError(safeVisibleErrorMessage(reason, "这份报告暂时打不开，请重试。")); });
    return () => { current = false; };
  }, [requestedCase, reportId, retry]);
  const caseId = result?.chart.id ?? requestedCase;
  return <div className="page page--reading-reports report-library-reader">
    <AppLink className="text-link" href={caseId ? `/reports?case=${encodeURIComponent(caseId)}` : "/reports"}>
      {caseId ? "返回这个人的报告" : "返回我的报告"}
    </AppLink>
    <h1 className="sr-only">已保存的报告</h1>
    {result ? <>
      <ReadingSavedRecord record={result.record} defaultOpen reportLabel={safeVisibleText(result.chart.alias, "我的命盘", 80)} />
      {result.chart.latestRevisionId && <AppLink className="text-link" href={`/cases/${encodeURIComponent(result.chart.id)}/revisions/${encodeURIComponent(result.chart.latestRevisionId)}`}>查看当前解读</AppLink>}
    </> : error ? <div><p role="alert">{error}</p><button className="secondary-action" type="button" onClick={() => setRetry(value => value + 1)}>重新读取</button></div>
      : <p role="status">正在打开保存的报告…</p>}
  </div>;
}

function ReportList({ requestedCase }: { requestedCase: string | null }) {
  const [query, setQuery] = useState("");
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<{ groups: ReportGroup[]; loading: boolean; error: string | null }>({ groups: [], loading: true, error: null });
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
  const newestGroup = !state.loading && !query.trim() && !state.groups.some(group => group.error)
    ? groups.find(group => group.reports.length && (!requestedCase || group.chart.id === requestedCase)) : undefined;
  const newest = newestGroup?.reports[0];
  const summary = newest && readMainRouteReadingRecordSummary(newest);
  return <div className="page page--reading-reports">
    <PageHeading title="我的报告" description="在这台电脑上，按名字找回保存的原文。" />
    {newestGroup && newest && <section className="report-library-recent" aria-label="最近保存">
      <div><p>最近保存 · <time dateTime={newest.createdAt}>{formatDateTime(newest.createdAt)}</time></p>
        <h2>{summary ? mainRouteLibraryTitle(summary.caseName, summary.scopeTitle) : `${safeVisibleText(newestGroup.chart.alias, "我的命盘", 80)} · ${listedScopedReadingTitle(newest) ?? "阅读报告"}`}</h2></div>
      <AppLink className="primary-action" href={`/reports?case=${encodeURIComponent(newestGroup.chart.id)}&report=${encodeURIComponent(newest.id)}`}>打开这份原文 <ArrowRight aria-hidden="true" /></AppLink>
    </section>}
    <div className="report-library-tools">
      <label className="field"><span>按名字找报告</span><span className="report-search"><Search aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="输入名字或昵称" /></span></label>
      {(state.error || state.groups.some(group => group.error)) && <button className="secondary-action" type="button" onClick={() => setRetry((value) => value + 1)}><RefreshCw aria-hidden="true" />重新读取</button>}
      {requestedCase ? <AppLink href="/reports" className="text-link">查看全部报告</AppLink> : null}
    </div>
    {state.loading ? <p role="status">正在读取本机报告…</p> : state.error ? <p className="inline-error" role="alert">{state.error}</p> : <>
      {total > 0 && <p className="report-library-note">共 {total} 份报告，保存在当前浏览器。</p>}
      {!state.groups.length ? <section className="report-library-empty"><h2>还没有保存的报告</h2><p>可以先填出生资料，看完把想留的那一段存下来。</p>
        <div className="report-library-empty-actions"><AppLink href="/cases" className="secondary-action">查看时辰待考与回收站</AppLink><AppLink href="/new" className="primary-action">排我的命盘<ArrowRight aria-hidden="true" /></AppLink></div></section> : null}
      {state.groups.length > 0 && !groups.length ? <p role="status">没有找到这个名字，请换一个关键词。</p> : null}
      {groups.map(({ chart, reports, error }) => <section key={chart.id} className="report-library-group" aria-label={`${chart.alias}的报告`}>
        <header><div><h2><AppLink className="report-profile-link" href={`/cases/${encodeURIComponent(chart.id)}`} aria-label={`${safeVisibleText(chart.alias, "我的命盘", 80)}的个人档案`}>
          <span>{safeVisibleText(chart.alias, "我的命盘", 80)}</span><ArrowRight aria-hidden="true" /></AppLink></h2><p>{reports.length} 份已保存报告</p></div></header>
        {error ? <p role="alert">{error}</p> : reports.length ? <>
          {reports.slice(0, 3).map((record) => <ReadingSavedRecord key={record.id} record={record} reportLabel={chart.alias} />)}
          {reports.length > 3 ? <details className="report-library-older"><summary>查看更早的 {reports.length - 3} 份报告</summary>
            {reports.slice(3).map((record) => <ReadingSavedRecord key={record.id} record={record} reportLabel={chart.alias} />)}
          </details> : null}
        </>
          : <p>这张命盘还没有保存报告。打开解读后，可以选想留下的年份或话题。</p>}
        {chart.latestRevisionId ? <AppLink className="text-link" href={`/cases/${encodeURIComponent(chart.id)}/revisions/${encodeURIComponent(chart.latestRevisionId)}`}>查看当前解读<ArrowRight aria-hidden="true" /></AppLink> : null}
      </section>)}
    </>}
    {state.error ? <AppLink className="text-link report-library-manage" href="/cases">全部资料管理</AppLink> :
      <details className="report-library-manage"><summary>更多</summary>
        {!state.groups.some(group => group.error) && <button className="text-button" type="button" disabled={state.loading} onClick={() => setRetry(value => value + 1)}>刷新报告列表</button>}
        <AppLink className="text-link" href="/cases">全部资料管理</AppLink>
      </details>}
  </div>;
}
