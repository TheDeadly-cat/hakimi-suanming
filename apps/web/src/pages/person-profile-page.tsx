import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, RefreshCw } from "lucide-react";
import type { CaseBundle, ResearchNoteRecord } from "@hakimi/contracts";
import { caseRepository, researchRepository } from "@hakimi/storage";
import { PageHeading } from "../components/page-heading";
import { ReadingSavedRecord } from "../components/reading-saved-record";
import { matchesReview } from "../components/reading-postscript";
import { CASE_PROFILE_ROUTE } from "../lib/app-route-patterns";
import { formatDateTime } from "../lib/format";
import { LOCAL_READING_SNAPSHOT_TAG } from "../lib/local-reading-record";
import { CASE_REVIEW_EVALUATIONS, LOCAL_READING_CASE_REVIEW_TAG, parseReadingCaseReview } from "../lib/reading-case-review";
import { AppLink } from "../lib/router";
import { safeVisibleErrorMessage, safeVisibleText } from "../lib/visible-text";
import { birthCaption } from "../lib/birth-caption";
import "./person-profile-page.css";

type ProfileState = {
  caseId: string;
  status: "loading" | "ready" | "missing" | "trashed" | "error";
  bundle: CaseBundle | null;
  records: ResearchNoteRecord[];
  reports: ResearchNoteRecord[];
  reportsError: string | null;
  error: string | null;
};

function emptyState(caseId: string, status: ProfileState["status"] = "loading"): ProfileState {
  return { caseId, status, bundle: null, records: [], reports: [], reportsError: null, error: null };
}

function checkBundle(bundle: CaseBundle, caseId: string): void {
  if (bundle.caseRecord.id !== caseId || !Array.isArray(bundle.revisions)
    || bundle.revisions.length === 0
    || bundle.revisions.length !== bundle.caseRecord.revisionCount
    || bundle.revisions.some(revision => revision.caseId !== caseId)
    || new Set(bundle.revisions.map(revision => revision.id)).size !== bundle.revisions.length
    || !bundle.revisions.some(revision => revision.id === bundle.caseRecord.latestRevisionId)) {
    throw new Error("档案与修订的归属不一致，暂未显示。请到全部资料管理核对。");
  }
}

function revisionHref(caseId: string, revisionId: string): string {
  return `/cases/${encodeURIComponent(caseId)}/revisions/${encodeURIComponent(revisionId)}`;
}

const topics = { career: "工作", wealth: "收入", relationship: "感情", natal: "命盘", timing: "运势", other: "其他" };
const allRecords = { onlyNotes: false, year: "", topic: "" };

function postscriptPreview(record: ResearchNoteRecord) {
  if (!record.tags.includes(LOCAL_READING_CASE_REVIEW_TAG)) return null;
  const parsed = parseReadingCaseReview(record.body);
  if (parsed.kind !== "entry" || !matchesReview(record, parsed.value)) return null;
  const { target, fact, evaluation, correctionOf, correctionReason } = parsed.value;
  const { domain, scope } = target.conclusion;
  // A solar month can cross New Year. Neither the event date nor the date
  // this note was entered determines which year's reading it belongs to.
  const year = scope.level === "natal" ? "本命" : scope.year ?? "年份未注明";
  const topic = typeof domain === "string" && Object.hasOwn(topics, domain) ? domain : "other";
  const summary = correctionOf ? "更正 · " + correctionReason
    : fact.description.trim() || evaluation.notes.trim() || CASE_REVIEW_EVALUATIONS[evaluation.category];
  return { year, topic, occurredAt: safeVisibleText(fact.occurredAt, "未填写", 300), summary: safeVisibleText(summary, "查看后记", 84) };
}

function PersonalRecords({ records, related }: { records: ResearchNoteRecord[]; related: ResearchNoteRecord[] }) {
  const [filter, setFilter] = useState(allRecords);
  const [limit, setLimit] = useState(20);
  const { rows, years, domains, count } = useMemo(() => {
    const rows = records.map(record => ({ record, preview: postscriptPreview(record) }));
    const previews = rows.flatMap(row => row.preview ? [row.preview] : []);
    const years = [...new Set(previews.map(note => note.year))].sort((a, b) => (Number(b) || 0) - (Number(a) || 0));
    return { rows, years, domains: new Set<string>(previews.map(note => note.topic)), count: previews.length };
  }, [records]);
  const visible = filter.onlyNotes ? rows.filter(({ preview }) => preview
    && (!filter.year || filter.year === String(preview.year)) && (!filter.topic || filter.topic === preview.topic)) : rows;
  function choose(next: typeof allRecords) {
    setFilter(next);
    setLimit(20);
  }
  return <>
    {count > 0 && <>
      <div className="person-note-filters" role="group" aria-label="筛选个人记录">
        <label><input type="checkbox" checked={filter.onlyNotes} onChange={event => choose({ ...allRecords, onlyNotes: event.target.checked })} />只看后记</label>
        <label>解读年份<select value={filter.year} onChange={event => choose({ ...filter, onlyNotes: true, year: event.target.value })}>
          <option value="">全部年份</option>
          {years.map(year => <option key={year} value={year}>{typeof year === "number" ? year + "年" : year}</option>)}
        </select></label>
        <label>解读专题<select value={filter.topic} onChange={event => choose({ ...filter, onlyNotes: true, topic: event.target.value })}>
          <option value="">全部专题</option>
          {Object.entries(topics).map(([domain, label]) => domains.has(domain) && <option key={domain} value={domain}>{label}</option>)}
        </select></label>
        <button className="text-button" type="button" disabled={!filter.onlyNotes} onClick={() => choose(allRecords)}>清除筛选</button>
      </div>
      <p className="person-profile-help" role="status">{!filter.onlyNotes ? `其中有 ${count} 条后记。`
        : visible.length ? `找到 ${visible.length} 条后记。` : "没有符合条件的后记。可以换个年份或专题。"}</p>
    </>}
    {visible.slice(0, limit).map(({ record, preview }) => {
      const saved = <ReadingSavedRecord key={record.id} record={record} relatedRecords={related} reportLabel="个人笔记" />;
      if (!preview) return saved;
      return <div className="person-note" key={record.id}>
        <div className="person-note-dates">
          <span>发生日期　{preview.occurredAt}</span>
          <time dateTime={record.createdAt}>记录于 {formatDateTime(record.createdAt)}</time>
        </div>
        {saved}
        <p className="person-note-preview">{preview.summary}</p>
      </div>;
    })}
    {visible.length > limit && <button type="button" className="secondary-action" onClick={() => setLimit(value => value + 20)}>查看更多个人记录</button>}
  </>;
}

export function PersonProfilePage({ caseId }: { caseId: string }) {
  const [retry, setRetry] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLimit, setHistoryLimit] = useState(20);
  const [personalOpen, setPersonalOpen] = useState(false);
  const [revisionLimit, setRevisionLimit] = useState(20);
  const [state, setState] = useState<ProfileState>(() => emptyState(caseId));
  useEffect(() => {
    let current = true;
    setState(emptyState(caseId));
    setHistoryOpen(false);
    setHistoryLimit(20);
    setPersonalOpen(false);
    setRevisionLimit(20);
    if (!CASE_PROFILE_ROUTE.test(`/cases/${caseId}`)) {
      setState({ ...emptyState(caseId, "error"), error: "档案地址无效，请从档案列表重新打开。" });
      return;
    }
    void (async () => {
      const [loaded, notes] = await Promise.allSettled([
        caseRepository.getCase(caseId), researchRepository.listResearchNotesByCase(caseId)
      ]);
      if (!current) return;
      if (loaded.status === "rejected") throw loaded.reason;
      const bundle = loaded.value;
      if (!bundle) { setState(emptyState(caseId, "missing")); return; }
      checkBundle(bundle, caseId);
      if (bundle.caseRecord.deletedAt !== null) { setState(emptyState(caseId, "trashed")); return; }
      const revisionIds = new Set(bundle.revisions.map(revision => revision.id));
      const records = notes.status === "fulfilled" ? notes.value.filter(record => record.caseId === caseId && record.lifecycle === "active") : [];
      const candidates = notes.status === "fulfilled" ? notes.value.filter(record => record.lifecycle === "active" && record.tags.includes(LOCAL_READING_SNAPSHOT_TAG)) : [];
      const reports = candidates.filter(record => record.caseId === caseId && record.anchor.kind === "revision" && revisionIds.has(record.anchor.revisionId))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
      const duplicateReports = new Set(reports.map(record => record.id)).size !== reports.length;
      const reportsError = notes.status === "rejected"
        ? safeVisibleErrorMessage(notes.reason, "已保存报告暂未读到，请重新读取。")
        : duplicateReports ? "报告列表出现重复记录，暂未显示，请重新读取。"
          : reports.length !== candidates.length ? "有报告与这份档案或修订不一致，已暂时隐藏；其余报告仍可查看。" : null;
      setState({ caseId, status: "ready", bundle, records, reports: duplicateReports ? [] : reports, reportsError, error: null });
    })().catch(reason => {
      if (current) setState({ ...emptyState(caseId, "error"), error: safeVisibleErrorMessage(reason, "个人档案暂未读到，请重新读取。") });
    });
    return () => { current = false; };
  }, [caseId, retry]);

  const active = state.caseId === caseId ? state : emptyState(caseId);
  const bundle = active.status === "ready" ? active.bundle : null;
  const latestRevision = bundle?.revisions.find(revision => revision.id === bundle.caseRecord.latestRevisionId);
  const revisions = bundle ? [...bundle.revisions].sort((a, b) => b.revisionNumber - a.revisionNumber) : [];
  const alias = bundle ? safeVisibleText(bundle.caseRecord.alias, "我的命盘", 80) : "个人档案";
  const olderReports = active.reports.slice(1);
  const personalRecords = useMemo(() => {
    const revisionIds = new Set(bundle?.revisions.map(revision => revision.id));
    return active.records.filter(record => !record.tags.includes(LOCAL_READING_SNAPSHOT_TAG)
      && (record.anchor.kind !== "revision" || revisionIds.has(record.anchor.revisionId)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
  }, [active.records, bundle]);
  return <div className="page page--person-profile">
    <PageHeading eyebrow="个人档案" title={bundle ? `${alias}的档案` : "个人档案"}
      description="这里可以修改出生资料，也能找回以前保存的解读。"
      actions={<><AppLink href="/reports" className="secondary-action"><ArrowLeft aria-hidden="true" />返回档案列表</AppLink>
        <AppLink href="/cases" className="secondary-action">全部资料管理</AppLink>
        <button type="button" className="secondary-action" disabled={active.status === "loading"} onClick={() => setRetry(value => value + 1)}><RefreshCw aria-hidden="true" />重新读取</button></>} />
    {active.status === "loading" ? <p role="status">正在读取这份档案…</p> : null}
    {active.status === "missing" ? <p role="alert">这份档案不存在或已从当前浏览器删除，请到全部资料管理核对。</p> : null}
    {active.status === "trashed" ? <p role="alert">这份档案已移入回收站。请在全部资料管理的回收站恢复后再打开。<AppLink href="/cases" className="secondary-action">前往资料管理</AppLink></p> : null}
    {active.error ? <p role="alert" className="inline-error">{active.error}</p> : null}
    {bundle && latestRevision ? <>
      <section className="person-profile-section" aria-labelledby="person-profile-current">
        <header><h2 id="person-profile-current">出生资料</h2>
          <AppLink className="text-link" href={revisionHref(caseId, latestRevision.id) + "/revise"}>修改出生资料</AppLink></header>
        <dl className="person-profile-facts">
          <div><dt>生日和出生时间</dt><dd>{birthCaption(latestRevision)}</dd></div>
          <div><dt>出生地</dt><dd>{safeVisibleText(latestRevision.input.location.label, "未填写", 160)}</dd></div>
          <div><dt>出生时间精度</dt><dd>{latestRevision.input.timePrecision === "exact_second" ? "精确到秒" : latestRevision.input.timePrecision === "exact_minute" ? "精确到分钟" : "出生时间待确认"}</dd></div>
          <div><dt>出生地时区</dt><dd>{safeVisibleText(latestRevision.input.timeZone, "未记录", 120)}</dd></div>
        </dl>
        <AppLink className="primary-action" href={revisionHref(caseId, latestRevision.id)}>继续当前阅读<ArrowRight aria-hidden="true" /></AppLink>
        {bundle.caseRecord.tags.length ? <p className="person-profile-tags">标签：{bundle.caseRecord.tags.map(tag => safeVisibleText(tag, "", 80)).join("、")}</p> : null}
        {bundle.caseRecord.notes ? <details><summary>档案备注</summary><p className="person-profile-notes">{safeVisibleText(bundle.caseRecord.notes, "", 20_000)}</p></details> : null}
      </section>
      <section className="person-profile-section" aria-labelledby="person-profile-saved">
        <header><h2 id="person-profile-saved">已保存的报告</h2><span>{active.reports.length} 份可查看</span></header>
        <p className="person-profile-help">改过出生资料，之前保存的报告仍保留原文。</p>
        {active.reportsError ? <p role="alert" className="inline-error">{active.reportsError}</p> : null}
        {active.reports[0] ? <ReadingSavedRecord key={active.reports[0].id} record={active.reports[0]} relatedRecords={active.records} reportLabel="打开保存时原文 · 最新报告" /> : !active.reportsError ? <p>还没有保存报告。继续当前阅读后，可保存需要的解读。</p> : null}
        {olderReports.length ? <details className="person-profile-history" open={historyOpen} onToggle={event => setHistoryOpen(event.currentTarget.open)}>
          <summary>更早的 {olderReports.length} 份保存报告</summary>
          {historyOpen ? <>{olderReports.slice(0, historyLimit).map(record => <ReadingSavedRecord key={record.id} record={record} relatedRecords={active.records} reportLabel="打开保存时原文 · 历史报告" />)}
            {olderReports.length > historyLimit ? <button type="button" className="secondary-action" onClick={() => setHistoryLimit(value => value + 20)}>再显示 {Math.min(20, olderReports.length - historyLimit)} 份报告</button> : null}</> : null}
        </details> : null}
      </section>
      <section className="person-profile-section" aria-labelledby="person-profile-notes">
        <h2 id="person-profile-notes">个人记录</h2>
        {active.records.length === 0 && active.reportsError ? <p>个人记录暂时无法读取，请重新读取档案。</p> :
          personalRecords.length === 0 ? <p>这里会收录你写下的后记、反馈和笔记。</p> :
          <details className="person-profile-history" open={personalOpen} onToggle={event => setPersonalOpen(event.currentTarget.open)}>
            <summary>查看 {personalRecords.length} 条反馈和笔记
              {!personalOpen && personalRecords.some(record => record.tags.includes(LOCAL_READING_CASE_REVIEW_TAG))
                && <span className="person-note-hint">按年份和专题找后记</span>}
            </summary>
            {personalOpen && <PersonalRecords key={caseId} records={personalRecords} related={active.records} />}
          </details>}
      </section>
      <section className="person-profile-section" aria-labelledby="person-profile-revisions">
        <header><h2 id="person-profile-revisions">出生资料记录</h2><span>共 {revisions.length} 份</span></header>
        <p className="person-profile-help">选一份记录，按当时填写的生日和时间重新查看解读。要读保存时的原文，请看上方的报告。</p>
        <ol className="person-profile-revisions">{revisions.slice(0, revisionLimit).map(revision => <li key={revision.id}>
          <div><h3>{revision.id === latestRevision.id ? "当前资料" : "以前填写的资料"}</h3><p>{birthCaption(revision)}</p><time dateTime={revision.createdAt}>{formatDateTime(revision.createdAt)} 保存</time></div>
          <AppLink className="secondary-action" href={revisionHref(caseId, revision.id)}>按第 {revision.revisionNumber} 次资料阅读<ArrowRight aria-hidden="true" /></AppLink>
        </li>)}</ol>
        {revisions.length > revisionLimit ? <button type="button" className="secondary-action" onClick={() => setRevisionLimit(value => value + 20)}>继续查看更早的资料</button> : null}
      </section>
    </> : null}
  </div>;
}
