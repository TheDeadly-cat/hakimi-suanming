import { useEffect, useMemo, useState } from "react";
import { ArrowRight, RefreshCw, Search } from "lucide-react";
import type { CaseRecord, ResearchNoteRecord } from "@hakimi/contracts";
import { caseRepository, researchRepository } from "@hakimi/storage";
import { reportPersonLabel, reportTitle } from "../lib/reading-library-title";
import { ReadingSavedRecord } from "../components/reading-saved-record";
import { BirthTimeResults, SavedBirthTimes, useBirthTimePage } from "../components/saved-birth-times";
import { LOCAL_READING_SNAPSHOT_TAG } from "../lib/local-reading-record";
import { formatDateTime } from "../lib/format";
import { readMainRouteReadingRecordSummary } from "../lib/main-route-reading-record";
import { AppLink, useAppLocation } from "../lib/router";
import { safeVisibleErrorMessage, safeVisibleText } from "../lib/visible-text";
import { birthCaption } from "../lib/birth-caption";
import { CurrentReadingNavigation } from "../components/reading-site-navigation";
import { useDashboardReadingContext } from "../lib/use-dashboard-reading-context";
import "./reading-reports-page.css";

type ReportGroup = { chart: CaseRecord; reports: ResearchNoteRecord[]; error: string | null };

// Keep the report's own revision, including after a birth-time correction.
// A library without a selected report can only resume a verified prior reader.
function LibraryNavigation({ requestedCase }: { requestedCase: string | null }) {
  const { context } = useDashboardReadingContext();
  if (context.status !== "ready" || (requestedCase && requestedCase !== context.caseRecord.id)) return null;
  return <CurrentReadingNavigation href={context.href} person={context.caseRecord.alias} />;
}

export function ReadingReportsPage() {
  const params = new URLSearchParams(useAppLocation().search);
  const requestedCase = params.get("case"), reportId = params.get("report");
  if (!reportId && !requestedCase && params.get("view") === "birth-times") return <SavedBirthTimes />;
  return reportId ? <SavedReportPage key={JSON.stringify([requestedCase, reportId])} requestedCase={requestedCase} reportId={reportId} />
    : <ReportList key={requestedCase} requestedCase={requestedCase} />;
}

function SavedReportPage({ requestedCase, reportId }: { requestedCase: string | null; reportId: string }) {
  const [result, setResult] = useState<{ chart: CaseRecord; record: ResearchNoteRecord; earlierBirth: string | null } | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setError("");
    void Promise.all([caseRepository.listCases({ lifecycle: "active" }), researchRepository.getResearchNote(reportId)])
      .then(async ([cases, record]) => {
        const chart = cases.find(person => person.id === record?.caseId);
        if (!chart || !record || record.id !== reportId || (requestedCase && chart.id !== requestedCase)
          || record.lifecycle !== "active" || record.anchor.kind !== "revision" || !record.tags.includes(LOCAL_READING_SNAPSHOT_TAG)) {
          throw new Error("找不到这份已保存的报告，请回到「我的报告」查找。");
        }
        let earlierBirth: string | null = null;
        if (record.anchor.revisionId !== chart.latestRevisionId) {
          const previous = await caseRepository.getRevision(record.anchor.revisionId);
          if (!previous || previous.id !== record.anchor.revisionId || previous.caseId !== chart.id) {
            throw new Error("这份报告和出生记录对不上，请回到个人档案核对。");
          }
          earlierBirth = birthCaption(previous);
        }
        if (current) setResult({ chart, record, earlierBirth });
      })
      .catch(reason => { if (current) setError(safeVisibleErrorMessage(reason, "这份报告暂时打不开，请重试。")); });
    return () => { current = false; };
  }, [requestedCase, reportId, retry]);
  const caseId = result?.chart.id ?? requestedCase;
  return <div className="page page--reading-reports report-library-reader">
    <AppLink className="text-link" href={caseId ? `/reports?case=${encodeURIComponent(caseId)}` : "/reports"}>
      {caseId ? "返回这个人的报告" : "返回我的报告"}
    </AppLink>
    {!result && <h1 className="sr-only">已保存的报告</h1>}
    {result ? <>
      {result.record.anchor.kind === "revision" && <CurrentReadingNavigation
        href={`/cases/${encodeURIComponent(result.chart.id)}/revisions/${encodeURIComponent(result.record.anchor.revisionId)}`}
        person={result.chart.alias} />}
      {result.earlierBirth && <p className="report-birth-note">这份报告使用以前填写的出生资料（{result.earlierBirth}）。更改资料后，保存的原文仍会保留。</p>}
      <ReadingSavedRecord record={result.record} article reportLabel={reportPersonLabel(result.record, result.chart, result.earlierBirth)} />
      {result.chart.latestRevisionId && <AppLink className="text-link" href={`/cases/${encodeURIComponent(result.chart.id)}/revisions/${encodeURIComponent(result.chart.latestRevisionId)}`}>查看当前解读</AppLink>}
    </> : error ? <div><p role="alert">{error}</p><button className="secondary-action" type="button" onClick={() => setRetry(value => value + 1)}>重新读取</button></div>
      : <p role="status">正在打开保存的报告…</p>}
  </div>;
}

function SavedReportLink({ chart, record }: { chart: CaseRecord; record: ResearchNoteRecord }) {
  return <AppLink className="report-library-entry" href={`/reports?case=${encodeURIComponent(chart.id)}&report=${encodeURIComponent(record.id)}`}>
    <span>{reportTitle(record, chart)}</span><time dateTime={record.createdAt}>{formatDateTime(record.createdAt)}</time>
  </AppLink>;
}

function ProfileLinks({ chart }: { chart: CaseRecord }) {
  const name = safeVisibleText(chart.alias, "我的命盘", 80);
  return <div className="report-library-person">
    <AppLink className="report-profile-link" href={`/cases/${encodeURIComponent(chart.id)}`}>{name}的个人档案</AppLink>
    {chart.latestRevisionId && <AppLink className="text-link" href={`/cases/${encodeURIComponent(chart.id)}/revisions/${encodeURIComponent(chart.latestRevisionId)}`}>查看当前解读<ArrowRight aria-hidden="true" /></AppLink>}
  </div>;
}

function ReportList({ requestedCase }: { requestedCase: string | null }) {
  const [query, setQuery] = useState("");
  const [retry, setRetry] = useState(0);
  const term = query.trim().normalize("NFKC").toLocaleLowerCase("zh-CN");
  const birthTimes = useBirthTimePage(term, !requestedCase, retry);
  const noBirthTimes = !birthTimes.loading && !birthTimes.error && !birthTimes.entries.length;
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
  const groups = useMemo(() => state.groups.filter((group) => !term
    || group.chart.alias.normalize("NFKC").toLocaleLowerCase("zh-CN").includes(term)
    || group.reports.some(record => readMainRouteReadingRecordSummary(record)?.caseName.normalize("NFKC").toLocaleLowerCase("zh-CN").includes(term))), [state.groups, term]);
  const total = state.groups.reduce((sum, group) => sum + group.reports.length, 0);
  const newestGroup = !state.loading && !query.trim() && !state.groups.some(group => group.error)
    ? groups.find(group => group.reports.length && (!requestedCase || group.chart.id === requestedCase)) : undefined;
  const newest = newestGroup?.reports[0];
  return <div className="page page--reading-reports">
    <LibraryNavigation requestedCase={requestedCase} />
    <header className="report-library-heading">
      <h1>我的报告</h1>
      {(!requestedCase || state.groups.length > 0) && <label className="report-search"><Search aria-hidden="true" />
        <span className="sr-only">按名字找报告</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="输入名字或昵称" maxLength={80} />
      </label>}
    </header>
    {requestedCase && <AppLink href="/reports" className="text-link">查看全部报告</AppLink>}
    {(state.error || state.groups.some(group => group.error)) && <button className="secondary-action" type="button" onClick={() => setRetry(value => value + 1)}><RefreshCw aria-hidden="true" />重新读取</button>}
    {newestGroup && newest && <section className="report-library-recent" aria-label="最近保存">
      <p>最近保存 · <time dateTime={newest.createdAt}>{formatDateTime(newest.createdAt)}</time></p>
      <AppLink className="report-library-feature-link" aria-labelledby="open-recent-reading" aria-describedby="recent-reading-title"
        href={`/reports?case=${encodeURIComponent(newestGroup.chart.id)}&report=${encodeURIComponent(newest.id)}`}>
        <h2 id="recent-reading-title">{reportTitle(newest, newestGroup.chart)}</h2>
        <span className="text-link" id="open-recent-reading">打开这份原文 <ArrowRight aria-hidden="true" /></span>
      </AppLink>
      {newestGroup.reports.length === 1 && <ProfileLinks chart={newestGroup.chart} />}
    </section>}
    {state.loading ? <p role="status">正在读取本机报告…</p> : state.error ? <p className="inline-error" role="alert">{state.error}</p> : <>
      {!state.groups.length && !term && noBirthTimes && <section className="report-library-empty"><h2>还没有保存的报告</h2><p>看完解读，点一下保存，下次就能在这里接着读。</p>
        <AppLink href="/new" className="primary-action">排我的命盘<ArrowRight aria-hidden="true" /></AppLink></section>}
      {term && !groups.length && noBirthTimes && <p role="status">没有找到这个名字，请换一个关键词。</p>}
      {groups.filter(group => group !== newestGroup || group.reports.length > 1).map(({ chart, reports, error }) => {
        const name = safeVisibleText(chart.alias, "我的命盘", 80);
        const visible = reports.slice(0, 3).filter(record => record.id !== newest?.id);
        return <section key={chart.id} className="report-library-group" aria-label={`${name}的报告`}>
          <header><h2><AppLink className="report-profile-link" href={`/cases/${encodeURIComponent(chart.id)}`} aria-label={`${name}的个人档案`}>{name}</AppLink></h2>
            {chart.latestRevisionId && <AppLink className="text-link" href={`/cases/${encodeURIComponent(chart.id)}/revisions/${encodeURIComponent(chart.latestRevisionId)}`}>查看当前解读<ArrowRight aria-hidden="true" /></AppLink>}
          </header>
          {error ? <p role="alert">{error}</p> : reports.length ? <>
            {visible.map(record => <SavedReportLink chart={chart} record={record} key={record.id} />)}
            {reports.length > 3 && <details className="report-library-older"><summary>查看更早的 {reports.length - 3} 份报告</summary>
              {reports.slice(3).map(record => <SavedReportLink chart={chart} record={record} key={record.id} />)}
            </details>}
          </> : <p>这张命盘还没有保存报告。</p>}
        </section>;
      })}
    </>}
    {!requestedCase && <section className="report-library-group report-library-times" aria-label="出生时段资料">
      <AppLink href="/reports?view=birth-times" className="text-link">出生时段资料<ArrowRight aria-hidden="true" /></AppLink>
      <BirthTimeResults page={birthTimes} />
    </section>}
    {state.error ? <AppLink className="text-link report-library-manage" href="/cases">全部资料管理</AppLink> :
      <details className="report-library-manage"><summary>更多</summary>
        {total > 0 && <p>共 {total} 份报告，保存在当前浏览器。</p>}
        {!state.groups.length && !state.loading && <AppLink className="text-link" href="/cases">查看时辰待考与回收站</AppLink>}
        {!state.groups.some(group => group.error) && <button className="text-button" type="button" disabled={state.loading} onClick={() => setRetry(value => value + 1)}>刷新报告列表</button>}
        <AppLink className="text-link" href="/cases">全部资料管理</AppLink>
      </details>}
  </div>;
}
