import { useEffect, useState } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import {
  hourTrialUnavailable, originalCivilClock, tryNeighbouringHour,
  type HourDirection, type HourTrialResult, type RepeatedHourChoice
} from "../lib/reading-hour-trial";
import "./reading-hour-trial.css";

type Props = { revision: RevisionRecord; onReturn?: () => void };
type Request = { direction: HourDirection; choice?: RepeatedHourChoice };

export function ReadingHourTrial(props: Props) {
  return <TrialForRevision key={props.revision.id + "/" + props.revision.manifest.resultHash + "/" + props.revision.input.timePrecision} {...props} />;
}

function TrialForRevision({ revision, onReturn }: Props) {
  const [request, setRequest] = useState<Request | null>(null);
  const [result, setResult] = useState<HourTrialResult | null>(null);
  const unavailable = hourTrialUnavailable(revision);
  const changedPillars = result?.kind === "compared" ? result.comparison.columns.filter(p => p.changed).map(p => p.label) : [];
  useEffect(() => {
    if (!request) return;
    let active = true;
    void tryNeighbouringHour(revision, request.direction, request.choice)
      .then(value => { if (active) setResult(value); })
      .catch(() => { if (active) setResult({ kind: "unavailable", message: "这次没能排出命盘，可以再试一次。" }); });
    return () => { active = false; };
  }, [revision, request]);
  function select(next: Request | null) {
    setResult(null);
    setRequest(next);
  }
  function back() {
    select(null);
    onReturn?.();
  }
  return <section className="reading-hour-trial" aria-label="相邻时辰试排">
    {unavailable ? <p>{unavailable}</p> : <>
      <p>原盘用的是{revision.input.calendarType === "lunar" ? "农历换算后的公历时间" : "出生地的钟表时间"} <strong>{originalCivilClock(revision)}</strong>。想看看早两个小时或晚两个小时，命盘会差在哪里？</p>
      <div className="reading-hour-trial__actions">
        <button type="button" aria-pressed={request?.direction === -1} onClick={() => select({ direction: -1 })}>前一个时辰</button>
        <button type="button" aria-pressed={request?.direction === 1} onClick={() => select({ direction: 1 })}>后一个时辰</button>
        {request && <button type="button" className="reading-hour-trial__back" onClick={back}>回到原盘</button>}
      </div>
      {request && !result && <p role="status">正在重排四柱…</p>}
      {result?.kind === "unavailable" && <p role="status">{result.message}</p>}
      {result?.kind === "gap" && <p role="status">{result.clock} 在当地拨快钟表时被跳过了，没有对应的时刻。可以试另一边。</p>}
      {result?.kind === "overlap" && request && <div role="group" aria-label="选择重复的钟点">
        <p>{result.clock} 在当地拨慢钟表时出现过两次。想按哪一次试排？</p>
        <div className="reading-hour-trial__actions">{(["earlier", "later"] as const).map((choice, index) =>
          <button key={choice} type="button" onClick={() => select({ direction: request.direction, choice })}>
            第{index === 0 ? "一" : "二"}次（UTC{result.offsets[index]}）
          </button>)}</div>
      </div>}
      {result?.kind === "compared" && <div className="reading-hour-trial__result" aria-live="polite">
        <h4>如果出生在 {result.clock}</h4>
        {result.repeated && <p>{result.repeated}</p>}
        <table aria-label="原盘和试排的四柱">
          <thead><tr><td></td>{result.comparison.columns.map(pillar => <th key={pillar.label} scope="col">{pillar.label}</th>)}</tr></thead>
          <tbody><tr><th scope="row">原盘</th>{result.comparison.columns.map(pillar => <td key={pillar.label}>{pillar.before}</td>)}</tr>
            <tr><th scope="row">试排</th>{result.comparison.columns.map(pillar => <td key={pillar.label}>{pillar.changed ? <strong>{pillar.after}</strong> : pillar.after}</td>)}</tr></tbody>
        </table>
        <p>{changedPillars.length ? changedPillars.join("、") + "变了。" : "四柱相同。"}</p>
        {result.comparison.differences.map(line => <p key={line}>{line}</p>)}
        <h5>原盘哪些说法还能沿用？</h5>
        {result.comparison.retained.length ? result.comparison.retained.map(line => <p key={line}>{line}</p>)
          : <p>日主、夫妻宫和时柱天干的十神都变了，读这些位置时要用试排的字。</p>}
        <p className="reading-hour-trial__scope">这里只比较出生盘。报告里的年份仍按原来的出生时间解读。</p>
      </div>}
    </>}
    {unavailable && onReturn && <button type="button" className="reading-hour-trial__back" onClick={back}>回到原盘</button>}
  </section>;
}
