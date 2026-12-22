import type { BirthReadingProbe } from "../lib/birth-reading-probes";
import { candidatesInReportedWindow, formatReportedWindow, observationRecordParts, reportedWindowFromInput } from "../lib/reported-time-window";
import { useEffect, useRef, useState } from "react";
import type { CandidateSetRecord } from "@hakimi/contracts";
import { candidateRouteKey, prepareCandidateMainRoutes, type CandidateMainRoute, type CandidateMainRouteProgress, type CandidateMainRouteSource } from "../lib/candidate-main-route";
import "./candidate-main-route-panel.css";

const time = (value: string) => new Date(Date.parse(value) + 8 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");
const branch = { locked: "按现有顺逆规则", forward: "顺行假设", backward: "逆行假设" };
const choice = { unique: "唯一时区瞬时点", earlier: "DST较早瞬时点", later: "DST较晚瞬时点" };
const exampleLabel = (source: CandidateMainRouteSource) => "例时 " + source.representativeTime
  + (source.choice === "unique" ? "" : source.choice === "earlier" ? " · 较早时刻" : " · 较晚时刻")
  + (source.branchId === "locked" ? "" : " · " + branch[source.branchId]);

function readingSummary(result: CandidateMainRoute) {
  if (result.status === "incomplete") return "还有示例盘或年份没有核对完整，暂时不能判断它们是否一致。";
  if (result.status === "divergent") return "展开有分歧的时段，可以并排看每张示例盘的判断和条件。";
  return "同一段时间里，各种情况的判断方向一致，原因和适用条件仍要分别看。";
}

// Each interval is the intersection computed by prepareCandidateMainRoutes.
// A stage may cover several intervals. Never substitute a nearby stage by date.
function IntervalComparison({ result, interval, record, reading }: {
  result: CandidateMainRoute; interval: CandidateMainRoute["intervals"][number]; record: CandidateSetRecord; reading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const covers = (range: { startInstant: string; endExclusiveInstant: string }) =>
    Date.parse(range.startInstant) <= Date.parse(interval.startInstant) && Date.parse(range.endExclusiveInstant) >= Date.parse(interval.endExclusiveInstant);
  return <details className="candidate-interval-comparison" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>对照这段的判断和条件</summary>
    {open && <div className="candidate-interval-rows">
      {interval.members.map(member => {
        const outcome = result.outcomes.find(item => candidateRouteKey(item.source) === member.routeKey);
        const stage = outcome?.status === "ready" ? outcome.route.stages.find(item => item.id === member.stageId) : null;
        const source = outcome?.source;
        const probe = record.candidateSet.candidates.find(item => item.candidateId === source?.candidateId);
        if (!stage || !source || !probe || stage.state !== member.state || stage.branchId !== source.branchId || !covers(stage)) {
          return <p key={member.routeKey}>这条判断与时段未能对应，请重新核对。</p>;
        }
        // The short topic describes only the first year of a multi-year stage.
        const showTopic = covers(stage.target) && stage.topic !== "阅读这一年的具体事项";
        return <section key={member.routeKey}>
          <h3>{probe.branch}时 · {exampleLabel(source)}</h3>
          <strong>{stage.caption}</strong>
          {reading ? showTopic && <p>这段主要看{stage.topic}。</p> : <p>{stage.headline}</p>}
          <details><summary>看原判断和适用条件</summary>
            {reading && <p>{stage.headline}</p>}
            <p>{stage.summary}</p>
            {stage.conditions.map((condition, i) => <p key={i}>{condition}</p>)}
          </details>
        </section>;
      })}
    </div>}
  </details>;
}

type CandidatePanelProps = { record: CandidateSetRecord; reading?: boolean; probes?: BirthReadingProbe[] };
export function CandidateMainRoutePanel({ record, reading, probes }: CandidatePanelProps) {
  const observation = observationRecordParts(record)?.observation;
  if ((observation?.paperChart || observation?.minute) && !probes?.length) return null;
  return <CandidateMainRouteContent key={`${record.id}:${record.snapshotDigest}:${record.candidateSet.resultHash}`}
    record={record} reading={reading} probes={probes ?? candidatesInReportedWindow(record.candidateSet)} />;
}
function CandidateMainRouteContent({ record, reading, probes }: CandidatePanelProps & { probes: BirthReadingProbe[] }) {
  const [startYear, setStartYear] = useState(() => Math.max(1900, Math.min(new Date().getFullYear(), 2098)));
  const [years, setYears] = useState(3);
  const [status, setStatus] = useState<"idle" | "working" | "done" | "failed">("idle");
  const [progress, setProgress] = useState<CandidateMainRouteProgress | null>(null);
  const [result, setResult] = useState<CandidateMainRoute | null>(null);
  const [message, setMessage] = useState("");
  const [selectedRoute, setSelectedRoute] = useState("");
  const [showAll, setShowAll] = useState(false);
  const active = useRef(true), sequence = useRef(0), inFlight = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; sequence.current += 1; }; }, []);
  const invalidate = () => { sequence.current += 1; inFlight.current = false; setStatus("idle"); setProgress(null); setResult(null); setSelectedRoute(""); setShowAll(false); setMessage(""); };
  const endYear = Math.min(2100, startYear + years - 1);
  const validYear = Number.isInteger(startYear) && startYear >= 1900 && startYear <= 2100;
  const input = record.candidateSet.input;
  const birthYear = input.calendarType === "gregorian" ? Number(input.date.slice(0, 4)) : null;
  const beforeBirth = validYear && birthYear !== null && endYear < birthYear;
  const run = async () => {
    if (inFlight.current || beforeBirth || !validYear) return;
    const request = ++sequence.current;
    const current = () => active.current && sequence.current === request;
    inFlight.current = true; setStatus("working"); setProgress(null); setResult(null); setMessage(""); setSelectedRoute(""); setShowAll(false);
    try {
      const value = await prepareCandidateMainRoutes(record, { startYear, endYear,
        isCancelled: () => !current(), onProgress: next => { if (current()) setProgress(next); } });
      if (current()) {
        if (value.source.recordId !== record.id || value.source.snapshotDigest !== record.snapshotDigest
          || value.source.candidateSetResultHash !== record.candidateSet.resultHash || value.range.startYear !== startYear
          || value.range.endYear !== endYear) throw new Error("候选走势来源或范围已改变。");
        setResult(value); setStatus("done");
      }
    } catch {
      if (current()) { setStatus("failed"); setMessage(reading ? "这次没能核对完，可以重试。出生资料没有改动。" : "全部候选尚未核对完成。可以重试本地计算；原资料和出生时刻未改动。"); }
    } finally { if (current()) inFlight.current = false; }
  };
  const picked = result?.outcomes.find(outcome => candidateRouteKey(outcome.source) === selectedRoute && outcome.status === "ready");
  const window = reportedWindowFromInput(record.candidateSet.input);
  const singleExample = probes.length === 1 && probes[0]!.variants.length === 1;
  const oneRoute = singleExample && result?.status === "common" && result.expectedRouteCount === 1;
  const headline = reading && result?.status === "divergent" && result.firstDivergence
    ? "候选从" + time(result.firstDivergence.atInstant).slice(0, 10) + "起出现分歧，暂不能确定哪种情况适用。"
    : reading && result?.status === "incomplete" ? "还有部分判断需要核对" : result?.headline;
  const intervals = result ? showAll ? result.intervals : result.intervals.slice(0, 3) : [];
  return <section className="candidate-main-route" aria-label="未知时刻的候选共同走势" data-candidate-record={record.id}>
    {!reading && <p className="candidate-main-route-kicker">{record.alias} · 出生时刻仍未确定</p>}
    <h2>{oneRoute ? "仅按 " + probes[0]!.representativeTime + " 这个例时查看走势"
      : headline ?? (singleExample ? "查看这个例时的年度走势" : "换个出生时间，年度判断会变吗？")}</h2>
    {!result ? <p>{singleExample ? "只算这一张示例盘，不能推及整个出生时段。"
      : reading ? "逐一核对示例盘。遇到不同的判断，可以展开同一段时间，看看各自的条件。"
      : "尚未逐候选核对，不能先给共同主线。会检查" + (window ? formatReportedWindow(window) + " 时段内的 " : "") +
        probes.length + " 个代表时刻、每个时间变体和所有顺逆分支，不选一份代替其余结果。"}</p> : <>
      <p>{result.range.startYear}—{result.range.endYear}年 · 已核对 {result.checkedProbeCount}/{result.expectedProbeCount} 个时段、
        {result.checkedVariantCount}/{result.expectedVariantCount} 张示例盘、{result.checkedRouteCount}/{result.expectedRouteCount} {reading ? "种情况" : "条路线"}</p>
      <p>{oneRoute ? "只有一个示例时刻可用，以下判断只适用于这张盘。" : reading ? readingSummary(result) : result.summary}</p>
      <p className="candidate-main-route-note">走势区间按北京时间显示，出生例时按出生地的钟表时间显示。</p>
      {result.firstDivergence ? <p><strong>首个分歧区间始于 {time(result.firstDivergence.atInstant)}（北京时间）。</strong>
        {result.firstDivergence.factors.length ? `需核实的资料：${result.firstDivergence.factors.map(factor => ({ birth_time: "出生时刻", dst_choice: reading ? "当地时钟回拨前还是回拨后" : "重复墙上时刻的先后选择", direction: reading ? "决定大运顺行或逆行的出生资料" : "顺逆方向所依赖的资料" })[factor]).join("、")}。` : ""}</p> : null}
      {intervals.length ? <ol className="candidate-main-route-intervals" aria-label="全部候选逐区间核对结果">
        {intervals.map(interval => <li key={interval.id} data-status={interval.status}>
          <span>{time(interval.startInstant)}起至{time(interval.endExclusiveInstant)}前</span>
          <strong>{interval.label}</strong><small>{interval.members.length}/{result.expectedRouteCount} {reading ? "种情况有判断" : "条路线有对应判断"}
            {interval.missingProbeIds.length ? `；另有 ${interval.missingProbeIds.length} ${reading ? "个例时无法排盘" : "个探针未解析"}` : ""}</small>
          {interval.status === "divergent" && <IntervalComparison result={result} interval={interval} record={record} reading={reading} />}
        </li>)}
      </ol> : null}
      {result.intervals.length > 3 ? <button type="button" onClick={() => setShowAll(value => !value)} aria-expanded={showAll}>
        {showAll ? "收起其余区间" : `展开其余 ${result.intervals.length - 3} 个实际区间`}</button> : null}
      {result.issues.length ? <details className="candidate-main-route-issues"><summary>{reading ? "查看未核对完的原因（技术详情）" : "查看尚未完成的核对"}</summary>
        <ul>{result.issues.map((issue, i) => <li key={i}>{issue}</li>)}</ul></details> : null}
    </>}
    <div className="candidate-main-route-controls">
      <label>候选走势起始年<input type="number" min={1900} max={2100} value={startYear} disabled={status === "working"}
        onChange={event => { invalidate(); setStartYear(Number(event.target.value)); }} /></label>
      <label>候选走势范围<select value={years} disabled={status === "working"} onChange={event => { invalidate(); setYears(Number(event.target.value)); }}>
        <option value={1}>一年</option><option value={3}>近三年</option><option value={10}>十年</option>
      </select></label>
    </div>
    {beforeBirth && <p role="alert">这段时间早于出生年份，请把起始年改为 {birthYear} 年或以后。</p>}
    {validYear && endYear < startYear + years - 1 && <p>年度数据到 2100 年为止，本次只核对 {startYear}—2100 年。</p>}
    <button type="button" className="primary-action" disabled={status === "working" || !validYear || beforeBirth}
      onClick={() => { void run(); }}>{status === "working" ? "正在核对全部候选" : status === "idle" ? "核对全部候选的走势" : "重新核对全部候选"}</button>
    {status === "working" ? <><p role="status">{reading
      ? progress ? `已核对 ${progress.completedVariants}/${progress.totalVariants} 张示例盘，全部核对后再显示结果。` : "正在核对出生资料。"
      : <>{progress ? `已处理 ${progress.completedVariants}/${progress.totalVariants} 个时间变体；需逐一核对 ${progress.totalRoutes} 条路线。` : "正在核对整组资料的来源与计算摘要。"}尚未宣布共同结论。</>}</p>
      <button type="button" onClick={() => { invalidate(); setMessage(reading ? "已取消核对，出生资料没有改动。" : "已取消本轮核对，未用部分结果形成共同主线。"); }}>取消本轮核对</button></> : null}
    {message ? <p role={status === "failed" ? "alert" : "status"}>{message}</p> : null}
    {result ? <>
      <details className="candidate-main-route-assumptions"><summary>{reading ? "单独查看每种情况的走势和条件" : "分别查看假设路线及各自条件"}</summary>
        <p>{reading ? "选择一个例时只影响下方显示，不会修改出生时间。" : "这里的具体时刻仅是计算探针；明确选择后只展示该假设，不会把它变成真实出生时间。"}</p>
        <label>选择一条候选假设<select value={selectedRoute} onChange={event => setSelectedRoute(event.target.value)}>
          <option value="">{reading ? "请选择要查看的情况" : "不选择任何候选作主盘"}</option>
          {result.outcomes.filter(outcome => outcome.status === "ready").map(outcome => <option key={candidateRouteKey(outcome.source)} value={candidateRouteKey(outcome.source)}>
            {reading ? exampleLabel(outcome.source) : outcome.source.representativeTime + "探针 · " + choice[outcome.source.choice] + " · " + branch[outcome.source.branchId]}
          </option>)}
        </select></label>
        {picked?.status === "ready" ? <div className="candidate-main-route-selected" data-candidate-route={selectedRoute}>
          <h3>仅按 {reading ? exampleLabel(picked.source) : <>{picked.source.representativeTime} 探针 · {choice[picked.source.choice]} · {branch[picked.source.branchId]}</>}</h3>
          <p>{picked.route.headline}</p>
          {picked.route.stages.map(stage => <section key={stage.id}><h4>{time(stage.startInstant)}起至{time(stage.endExclusiveInstant)}前 · {stage.caption}</h4>
            <p>{stage.headline}</p><p>{stage.summary}</p><ul>{stage.conditions.map((condition, i) => <li key={i}>{condition}</li>)}</ul>
            <details><summary>{reading ? "查看这项判断的依据和版本" : "本条假设的独立依据"}</summary><ul>{stage.evidence.map((line, i) => <li key={i}>{line}</li>)}</ul>
              <p>来源：{stage.sourceIds.join("、")}</p><p>版本：{stage.sourceVersions.join("、")}</p></details>
          </section>)}
          <details><summary>{reading ? "查看示例盘来源（技术详情）" : "候选来源身份"}</summary><p>原记录：{picked.source.recordId}</p><p>整组结果：{picked.source.candidateSetResultHash}</p>
            <p>{reading ? "示例盘编号" : "变体"}：{picked.source.variantId} · {picked.source.chartResultHash}</p><p>{reading ? "本次计算编号" : "计算用临时身份"}：{picked.source.syntheticRevisionId}（未写入档案）</p></details>
        </div> : null}
      </details>
      <details><summary>{reading ? "查看判断范围、限制和版本" : "范围与展示版本"}</summary><ul>{result.limitations.map(line => <li key={line}>{reading ? line.replaceAll("探针", "例时") : line}</li>)}</ul><p>{result.sourceVersions.join("、")}</p></details>
    </> : <p className="candidate-main-route-note">只计算年度，不会把例时写成出生时间或改动已存的资料。</p>}
  </section>;
}
