import { useEffect, useId, useMemo, useState } from "react";
import { liveQuery } from "dexie";
import { researchRepository } from "@hakimi/storage";
import type { MainRouteReading } from "../lib/main-route-reading";
import type { MainRouteReadingReport } from "../lib/main-route-reading-report";
import type { ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { comparisonTime } from "../lib/reading-year-comparison";
import { calendarPassages, yearPassages, type YearPassage } from "../lib/reading-years-passages";
import type { PreviousYearReader } from "../lib/reading-previous-year";
import { collectYearRecords, matchesYearRecordTopic, type YearRecord } from "../lib/reading-years-records";
import { inRecordMonth, inRecordYear, monthHasChange } from "../lib/reading-years-calendar";
import { AppLink } from "../lib/router";
import { formatDateTime } from "../lib/format";
import { Postscript, useLinkedConclusion } from "./reading-postscript";
import { ReadingYearEvent } from "./reading-year-event";
import "./reading-years-review.css";

type Model = MainRouteReading | MainRouteReadingReport["model"];
type Props = {
  model: Model;
  index: ReadingExplanationIndex;
  example?: boolean;
  canRecord?: boolean;
  savedAt?: string;
  reportId?: string;
  monthsLoading?: boolean;
  onRequestMonths?: (year: number) => void;
  previousYearReader?: PreviousYearReader;
  onBrowseYear?: (year: number) => void;
  selection?: ReviewSelection;
  onSelect?: (selection: ReviewSelection) => void;
};
type Records = Awaited<ReturnType<typeof collectYearRecords>>;
const topics = { career: "工作", wealth: "收入", relationship: "感情" } as const;
type Topic = keyof typeof topics;
export type ReviewSelection = {scope: string; year: number; month: number | null; topic: Topic | "all"};
export function reviewScope(model: Model, example?: boolean, reportId?: string) {
  return JSON.stringify([model.sourceBinding, model.selectedBranchId, model.range.mode,
    model.range.startYear, model.range.endYear, reportId, !!example]);
}
const keys = Object.keys(topics) as Topic[];
const months = Array.from({ length: 12 }, (_, n) => n + 1);
const sample: Records = {
  warnings: [],
  items: [
    { id: "example-a", kind: "event", year: 2024, month: 4, date: "2024-04", title: "", createdAt: "",
      text: "第一次自己带新人。花了两个下午，把交接要填的三张表并成了一张。" },
    { id: "example-b", kind: "postscript", year: 2024, month: 9, date: "2024-09", title: "工作", domain: "career", createdAt: "",
      text: "事情办得快了，但最后核对还是得我来。原以为能省半天，实际只省了一小时。" },
    { id: "example-c", kind: "event", year: 2026, month: 3, date: "2026-03", title: "", createdAt: "",
      text: "接手了每周的验收，交东西之前要多核对一遍。报酬还按原先的约定算。" }
  ]
};

function useReviewRecords({sourceBinding, selectedBranchId}: Model, example: boolean) {
  const { caseId, revisionId, chartResultHash, includeHour, ruleProfileDigest } = sourceBinding;
  const [reload, setReload] = useState(0);
  const [value, setValue] = useState<Records | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (example) return;
    const source = {sourceBinding: { caseId, revisionId, chartResultHash, includeHour, ruleProfileDigest }, selectedBranchId};
    let sequence = 0;
    setFailed(false);
    setValue(null);
    // The report reader and the live page share the same local records. Decode
    // immutable snapshots outside the Dexie tracking callback. A late result
    // from an earlier change is never allowed to replace a newer one.
    const subscription = liveQuery(() => Promise.all([
      researchRepository.listResearchNotesByCase(caseId, {includeArchived: true}),
      researchRepository.listEventsByCase(caseId)
    ])).subscribe({
      next: ([notes, events]) => {
        const request = ++sequence;
        void collectYearRecords(source, notes, events).then(result => {
          if (request === sequence) { setValue(result); setFailed(false); }
        }, () => { if (request === sequence) { setValue(null); setFailed(true); } });
      },
      error: () => { sequence++; setFailed(true); setValue(null); }
    });
    return () => { sequence++; subscription.unsubscribe(); };
  }, [caseId, revisionId, chartResultHash, includeHour, ruleProfileDigest, selectedBranchId, reload, example]);
  return {records: example ? sample : value, failed, retry: () => setReload(n => n + 1)};
}

function RecordText({ item, reportId }: { item: YearRecord; reportId?: string }) {
  const kind = item.kind === "postscript" ? "后记" : item.kind === "event" ? "经历" : "反馈";
  const title = item.kind === "event" && item.text.startsWith(item.title.replace(/…$/u, "")) ? "" : item.title;
  return <article className="years-record">
    <header><strong>{item.date || "发生日期未填"}</strong><span>{kind}{item.correction && " · 更正"}</span></header>
    {title && <p className="years-record-title">{title}</p>}
    {item.text && <p>{item.text}</p>}
    {item.evaluation && <p className="years-evaluation">我的评价　{item.evaluation}</p>}
    {item.detail && <p>{item.detail}</p>}
    {item.correction && <p>更正说明　{item.correction}</p>}
    {item.original && item.original.length <= 105 && <blockquote>当时的原句　{item.original}</blockquote>}
    {item.original && item.original.length > 105 && <details><summary>对照{item.reportId && item.reportId !== reportId ? "这条记录的" : "当时的"}原句</summary>
      <blockquote>{item.original}</blockquote></details>}
    <footer>{item.createdAt && <time dateTime={item.createdAt}>记于 {formatDateTime(item.createdAt)}</time>}
      {item.href && <AppLink className="text-link" href={item.href} navigationOptions={{ focus: false, scroll: false }}>
        {item.kind === "event" ? "查看这件事" : "回到后记原文"} →</AppLink>}</footer>
  </article>;
}

function PeriodText({heading, text}: {heading: string; text: string}) {
  if (heading === text || !heading) return <p>{text}</p>;
  return <><p>{heading}</p><details><summary>展开原句</summary><p>{text}</p></details></>;
}

function YearText({ row, previous, topic, month, saved, loading }: {
  row: YearPassage; topic: Topic | "all"; month: number | null; saved: boolean;
  previous?: YearPassage; loading?: boolean
}) {
  const linked = useLinkedConclusion();
  const calendar = month ? calendarPassages(row, previous, month, topic) : null;
  const segments = calendar?.segments ?? row.segments.map(segment => ({ ...segment, year: row.year }));
  const selected = topic === "all" ? keys : [topic];
  const turns = calendar?.turns ?? row.turns;
  const monthly = calendar?.months ?? [];
  const previousMissing = month && month <= 2 && !segments.some(s => s.year === row.year - 1);
  const missingMonthText = [...new Set(segments.map(s => s.year))].filter(y => !monthly.some(m => m.year === y));
  const periodStarts = [...new Set(monthly.map(m => m.start))];
  return <>
    {turns.map((turn, n) => <p className="years-change" key={n}><strong>{comparisonTime(turn.at)} 起</strong> {turn.label.replace(/^\d{4}-\d\d-\d\d \d\d:\d\d(?::\d\d)?\s*（UTC\+08）[：:]\s*/u, "")}</p>)}
    {month !== 1 && row.gaps.map((gap, n) => <p className="years-hint" key={n}>{gap}</p>)}
    {month && <div className="years-months">
      {loading && <p className="years-hint" role="status">正在整理月度解读…</p>}
      {previousMissing && !loading && <p className="years-hint">{row.year === 1900 ? "立春前的时段超出可查范围。"
        : saved ? `立春前的时段属于 ${row.year - 1} 年解读，这份报告没有保存那段原文。`
        : previous?.gaps[0] ?? `暂时没有 ${row.year - 1} 年立春起算的解读，立春前的时段留空。`}</p>}
      {periodStarts.map(start => {
        const lines = monthly.filter(m => m.start === start);
        const period = lines[0]!;
        return <div className="years-calendar-period" key={start} data-source-year={period.year}>
          <div className="years-segment-title"><strong>{period.year !== row.year && period.year + " 年 · "}{period.label.split(" · ")[0]}</strong>
            <span>{comparisonTime(start)} 至 {comparisonTime(period.end)} 前</span></div>
          {lines.map(m => <details key={m.id}>
            <summary>{m.title ?? topics[m.domain]}　{m.heading || "查看这段时间的原文"}</summary>
            <p>{m.heading && m.text.startsWith(m.heading + "\n\n") ? m.text.slice(m.heading.length + 2) : m.text}</p>
            {saved && !linked && <Postscript conclusion={m.id} label={m.label} />}
          </details>)}
        </div>;
      })}
      {!loading && !monthly.length && (!previousMissing || segments.length > 0) && <p className="years-hint">{!segments.length ? "这个月未落在已有的解读时段里。"
        : saved ? "这份报告没有保存这个月的原文。下方保留当时的年度解读。" : "这个月暂时没有可对照的月度原文。"}</p>}
      {!loading && monthly.length > 0 && missingMonthText.map(y => <p className="years-hint" key={y}>
        {saved ? "这份报告没有保存" : "暂时没有"}{y} 年解读中对应的月度原文。</p>)}
    </div>}
    {!segments.length && !month && !row.gaps.length && <p>这一年没有可用的解读，仍能查看当年的记录。</p>}
    {segments.map(segment => <div key={segment.start} className="years-segment" data-source-year={segment.year}>
      <div className="years-segment-title"><strong>{segment.year !== row.year && segment.year + " 年 · "}{segment.caption}</strong>
        <span>{comparisonTime(segment.start)} 至 {comparisonTime(segment.end)} 前</span></div>
      {selected.map(key => {
        const passage = segment.topics[key];
        const label = passage?.title ?? topics[key];
        return <div className="years-topic" key={key}>
          <strong>{label}</strong><div>{passage ? <>
            <PeriodText heading={passage.heading} text={passage.text} />
            {saved && !linked && <Postscript conclusion={passage.id} label={label} />}
          </> : <p className="years-hint">这一时段暂无该项原文。</p>}</div>
        </div>;
      })}
    </div>)}
  </>;
}

function usePreviousYear(row: YearPassage, prior: YearPassage | undefined, branch: Model["selectedBranchId"],
  month: number | null, reader?: PreviousYearReader) {
  const year = row.year;
  const requested = month !== null && month <= 2 && year > 1900 && !!reader
    && !!branch && branch !== "unresolved" && (!prior || (!!prior.segments.length && !prior.months.length));
  const [result, setResult] = useState<{ reader: PreviousYearReader; year: number; value?: Awaited<ReturnType<PreviousYearReader>> }>();
  // Comparison is keyed by person, revision, branch, range and report. Within
  // that scope a late answer cannot follow the user to another civil year.
  const ready = result && result.reader === reader && result.year === year ? result : undefined;
  useEffect(() => {
    if (!requested || ready) return;
    let active = true;
    void reader(year, branch).then(value => {
      if (active) setResult({ reader, year, value });
    }, () => { if (active) setResult({ reader, year }); });
    return () => { active = false; };
  }, [requested, ready, year, reader, branch]);
  const projection = ready?.value;
  const supplement = projection?.prior;
  const loading = requested && !ready;
  if (!supplement || supplement.year !== year - 1) return { previous: prior, row, loading };
  // In-range annual words and dates always come from the original row. A
  // separately prepared month must fall wholly within its original interval.
  if (prior) return { row, loading, previous: prior.months.length ? prior : { ...prior,
    months: supplement.months.filter(m => prior.segments.some(s => s.start <= m.start && m.end <= s.end)) } };
  const end = supplement.segments.at(-1)?.end, start = row.segments[0]?.start;
  if (start && end && Date.parse(end) > Date.parse(start)) return { row, loading };
  const boundary = projection.boundaryTurn;
  const includeTurn = boundary && boundary.at === start && end === start && !row.turns.some(t => t.at === start);
  return { previous: supplement, loading, row: includeTurn ? { ...row, turns: [boundary, ...row.turns] } : row };
}

function Comparison({ rows, model, reportId, savedAt, example = false, canRecord, monthsLoading, onRequestMonths, previousYearReader, onBrowseYear, scope, selection, onSelect }: Props & {rows: YearPassage[]; scope: string}) {
  const { records, failed, retry } = useReviewRecords(model, example);
  const [local, setLocal] = useState<ReviewSelection>({scope, year: rows[0]!.year, month: null, topic: "all"});
  const active = selection?.scope === scope ? selection : local;
  const {month, topic} = active;
  const select = onSelect ?? setLocal;
  const title = useId();
  const selectedRow = rows.find(item => item.year === active.year) ?? rows[0]!;
  const year = selectedRow.year;
  const { row, previous, loading } = usePreviousYear(selectedRow, rows.find(item => item.year === year - 1),
    model.selectedBranchId, month, savedAt || reportId ? undefined : previousYearReader);
  const items = records?.items ?? [];
  const entries = items.filter(item => inRecordYear(item, year));
  const unplaced = items.filter(item => item.year === null);
  const otherYears = [...new Set(items.flatMap(item =>
    item.year !== null && item.year >= 1900 && item.year <= 2100 && !rows.some(r => inRecordYear(item, r.year)) ? [item.year] : []
  ))].sort((a,b) => b-a);
  const byTopic = entries.filter(item => matchesYearRecordTopic(item, topic));
  const visible = byTopic.filter(item => !month || inRecordMonth(item, year, month))
    .sort((a,b) => Number(!a.date) - Number(!b.date) || a.date.localeCompare(b.date, "zh-CN", {numeric: true}) || a.createdAt.localeCompare(b.createdAt));
  const outside = month ? byTopic.filter(item => !item.month || Number(item.date.slice(0, 4)) !== year && item.kind !== "event") : [];
  function pickMonth(value: number | null) {
    select({...active, month: value});
    if (!savedAt && !reportId && value && value !== 1 && !row.months.length) onRequestMonths?.(year);
  }
  const b = model.sourceBinding;
  return <section className="years-review" aria-labelledby={title}>
    <div className="years-review-heading">
      <h3 id={title}>走势与经历对照</h3>
      <div className="years-topics" role="group" aria-label="按专题对照">
        {(["all", ...keys] as const).map(key =>
          <button type="button" aria-pressed={key === topic} key={key} onClick={() => select({...active, topic: key})}>
            {key === "all" ? "全部" : selectedRow.segments[0]?.topics[key]?.title ?? topics[key]}
          </button>)}
      </div>
    </div>
    {example && <p className="years-hint">小林的经历和后记均为虚构示例。<AppLink href="/new">用我的出生资料 →</AppLink></p>}
    <div className="years-rail" role="group" aria-label="逐年对照">
      {rows.map(r => {
        const count = items.filter(i => inRecordYear(i,r.year)).length;
        const captions = [...new Set(r.segments.map(s => s.caption))];
        return <button key={r.year} type="button" aria-pressed={year === r.year} onClick={() => select({...active,year:r.year,month:null})}>
          <strong>{r.year}年</strong>
          <span className="years-trend">{captions.length === 1 ? captions[0] : captions.length ? "分段看" : "暂无解读"}</span>
          <small>{r.turns.length > 0 && <span aria-label="有转折">◆ </span>}{records ? count ? count + "条记录" : "未记录" : failed ? "未读到" : "读取中"}</small>
        </button>;
      })}
    </div>
    <div className="years-month" role="group" aria-label={year + "年公历月份"}>
      <button type="button" aria-pressed={!month} onClick={() => pickMonth(null)}>全年</button>
      {months.map(m => {
        const count = byTopic.filter(i => inRecordMonth(i,year,m)).length;
        const turn = row.turns.some(t => monthHasChange(t.at,year,m)) || previous?.turns.some(t => monthHasChange(t.at,year,m));
        const label = [turn && "解读转折", count && count + "条记录"].filter(Boolean).join("，");
        return <button key={m} type="button" aria-pressed={m === month} data-change={turn || undefined} data-recorded={!!count || undefined}
          aria-label={m + "月" + (label ? "，" + label : "")} title={label || undefined} onClick={() => pickMonth(month === m ? null : m)}>{m}月</button>;
      })}
    </div>
    <div className="years-key"><span>公历月份</span><span>解读转折</span><span>有记录</span></div>
    <div className="years-pair">
      <div className="years-reading">
        <h4>{year}年{month && month + "月"} · {savedAt ? "保存时的解读" : "当前解读"}</h4>
        {savedAt && <small>保存于 {formatDateTime(savedAt)}</small>}
        <YearText key={year + "/" + month + "/" + topic} row={month ? row : selectedRow} previous={previous}
          topic={topic} month={month} saved={Boolean(savedAt)} loading={loading || monthsLoading} />
      </div>
      <div className="years-notes">
        <h4>{example ? "小林的经历与后记" : "真实经历与后记"}</h4>
        {topic !== "all" && byTopic.some(item => !item.domain && !item.domains?.length) && <p className="years-hint">未标专题的经历也列在这里。</p>}
        {failed ? <p role="alert">这次没能读到记录。 <button type="button" onClick={retry}>重新读取</button></p>
          : !records ? <p role="status">正在核对记录和原报告…</p> : <>
            {records.warnings.map(warning => <p className="years-hint" key={warning}>{warning}</p>)}
            {visible.map(item => <RecordText key={item.kind + "/" + item.id} item={item} reportId={reportId} />)}
            {!visible.length && <p className="years-empty">{month ? "这个月" : "这一年"}{topic === "all" ? "" : "在这个专题下"}{records.warnings.length ? "还没有可核对的记录。" : "还没有记录。"}</p>}
            {outside.length > 0 && <details><summary>未注明月份或发生在其他年份的记录（{outside.length}）</summary>
              {outside.map(item => <RecordText key={item.kind + "/" + item.id} item={item} reportId={reportId} />)}</details>}
          </>}
        {canRecord && !example && records && <ReadingYearEvent caseId={b.caseId} revisionId={b.revisionId}
          branchId={model.selectedBranchId} year={year} initialMonth={month ?? undefined} />}
        {!savedAt && !example && <p className="years-hint">想为某句话写后记？保存这份解读，在报告原句旁点「写后记」。</p>}
      </div>
    </div>
    {unplaced.length > 0 && <details><summary>没有对应年份的记录（{unplaced.length}）</summary>
      {unplaced.map(item => <RecordText key={item.kind + "/" + item.id} item={item} reportId={reportId} />)}</details>}
    {onBrowseYear && !savedAt && !example && otherYears.length > 0 && <div className="years-more">
      <span>其他有记录的年份</span>
      {otherYears.map(y => <button type="button" className="reading-text-button" key={y} onClick={() => onBrowseYear(y)}>{y}年 →</button>)}
    </div>}
    <p className="years-foot">解读按节气划分，转折时间用北京时间。经历按实际日期显示，后记跟随原解读的年份。时间相近不代表判断应验。</p>
  </section>;
}

export function ReadingYearsReview(props: Props) {
  const {model, index} = props;
  const rows = useMemo(() => yearPassages(model,index), [model,index]);
  if (model.range.mode === "year" || model.status !== "ready" || !rows.length) return null;
  const scope = reviewScope(model, props.example, props.reportId);
  return <Comparison key={scope} scope={scope} {...props} rows={rows}/>;
}
