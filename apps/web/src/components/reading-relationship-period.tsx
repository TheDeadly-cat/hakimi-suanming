import { useLayoutEffect, useRef } from "react";
import { ArrowLeft } from "lucide-react";
import type { RevisionRecord } from "@hakimi/contracts";
import { natalPillarLine } from "../lib/natal-chart-pillars";
import type { RelationshipYearReading } from "../lib/reading-relationship-year";
import "./reading-relationship-period.css";

type Month = RelationshipYearReading["months"][number];
type Interval = { startInstant: string; endExclusiveInstant: string };

function overlaps(first: Interval, second: Interval) {
  return Date.parse(first.startInstant) < Date.parse(second.endExclusiveInstant)
    && Date.parse(second.startInstant) < Date.parse(first.endExclusiveInstant);
}

function wallTime(instant: string) {
  return new Date(Date.parse(instant) + 8 * 3_600_000).toISOString().slice(0, 19).replace("T", " ");
}
function yearMonth(instant: string) {
  const time = wallTime(instant);
  return `${time.slice(0, 4)}年${Number(time.slice(5, 7))}月`;
}

function monthOption(month: Month, readingYear: number) {
  const [year, number, day] = wallTime(month.startInstant).slice(0, 10).split("-").map(Number);
  const start = `${year === readingYear ? "" : year + "年"}${number}月${day}日起`;
  return `${start} · ${month.label.replace(/月$/u, "")}（${month.ganZhi}月）`;
}

interface PeriodProps extends Interval {
  reading: RelationshipYearReading | null;
  onOpenMonth: (id: string, trigger: HTMLSelectElement) => void;
}

export function ReadingRelationshipPeriod({ reading, startInstant, endExclusiveInstant, onOpenMonth }: PeriodProps) {
  if (!reading) return <p className="reading-period-note">这段的大运和流月资料暂未齐全。</p>;
  const interval = { startInstant, endExclusiveInstant };
  const period = reading.periods.find(item => Date.parse(item.startInstant) <= Date.parse(startInstant)
    && Date.parse(endExclusiveInstant) <= Date.parse(item.endExclusiveInstant));
  const months = reading.months.filter(month => overlaps(month, interval));
  const next = reading.periods.find(item => item.startInstant === endExclusiveInstant);
  const entersLuck = period && period.startInstant === period.sourceStartInstant;
  return <div className="reading-relationship-period">
    <p>{reading.year} 年是{reading.ganZhi}流年。{period
      ? entersLuck
        ? <>从 <time dateTime={period.startInstant}>{wallTime(period.startInstant)}</time>（北京时间）起走{period.ganZhi}大运，
          这步运走到{yearMonth(period.sourceEndExclusiveInstant)}。</>
        : <>这段走{period.ganZhi}大运，从{yearMonth(period.sourceStartInstant)}走到{yearMonth(period.sourceEndExclusiveInstant)}。</>
      : "这段没有已确定的大运。"}
      {next && <>到 <time dateTime={next.startInstant}>{wallTime(next.startInstant)}</time>（北京时间）换入{next.ganZhi}大运。</>}</p>
    {reading.monthsStatus === "ready" && months.length > 0
      ? <select aria-label="看这段的流月" value="" data-relationship-month-picker onChange={event => {
        if (event.currentTarget.value) onOpenMonth(event.currentTarget.value, event.currentTarget);
      }}>
        <option value="" disabled>看这段的流月</option>
        {months.map(month => <option key={month.id} value={month.id}>{monthOption(month, reading.year)}</option>)}
      </select>
      : <p className="reading-period-note" role="status">{reading.monthsStatus === "loading"
        ? "正在读取这一年的节令月…" : "这段暂时没有可读的流月资料。"}</p>}
  </div>;
}

interface MonthProps {
  reading: RelationshipYearReading;
  monthId: string;
  revision: RevisionRecord;
  onReturn: () => void;
}

function MonthWords({ period }: { period: Month["periods"][number] }) {
  return <>
    {period.personal && <p className="reading-period-note">这段采用了保存的个人原文。</p>}
    <p className="reading-month-meaning">{period.text}</p>
    {period.support?.map(reason => <p key={reason}>{reason}</p>)}
    <p>{period.basis}</p>
  </>;
}

export function ReadingRelationshipMonth({ reading, monthId, revision, onReturn }: MonthProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const month = reading.months.find(item => item.id === monthId);
  useLayoutEffect(() => {
    if (!month) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView?.({ block: "nearest" });
  }, [month?.id]);
  const back = <button type="button" className="reading-period-return" onClick={onReturn}>
    <ArrowLeft size={15} aria-hidden="true" />回到这段感情原文
  </button>;
  if (!month) return <section aria-label="流月感情解读">{back}<p role="status">这段流月资料暂时无法打开。</p></section>;
  const first = month.periods[0];
  const nextTerm = reading.months.find(item => item.startInstant === month.endExclusiveInstant)?.label.replace(/月$/u, "");
  const coversMonth = first?.startInstant === month.startInstant && month.periods.at(-1)?.endExclusiveInstant === month.endExclusiveInstant
    && month.periods.every((period, i) => !i || period.startInstant === month.periods[i - 1]?.endExclusiveInstant);
  const sameText = first && coversMonth && month.periods.every(period => period.text === first.text && period.basis === first.basis
    && period.personal === first.personal && (period.support?.length ?? 0) === (first.support?.length ?? 0)
    && (period.support ?? []).every((fact, i) => fact === first.support?.[i]));
  const yearLuck = reading.periods.filter(period => overlaps(month, period));
  return <section className="reading-relationship-month" aria-label="流月感情解读">
    {back}
    <h3 tabIndex={-1} ref={heading}>{wallTime(month.startInstant).slice(0, 4)} 年{month.label.replace(/月$/u, "")}后的感情</h3>
    <p className="reading-period-note">从 <time dateTime={month.startInstant}>{wallTime(month.startInstant)}</time> 起，
      到 <time dateTime={month.endExclusiveInstant}>{wallTime(month.endExclusiveInstant)}</time>{nextTerm && ` ${nextTerm}`}换月（北京时间）。</p>
    <p>这段属于{reading.year}年的{reading.ganZhi}流年，流月是{month.ganZhi}。
      {coversMonth && month.periods.length === 1 && first?.dayunGanZhi && <>这段时间走{first.dayunGanZhi}大运。</>}</p>
    {sameText && <MonthWords period={first} />}
    {(month.periods.length > 1 || (first && !coversMonth)) && <div className="reading-month-segments">{month.periods.map((part, i) =>
      <section key={part.startInstant}>
        <h4>{!coversMonth
          ? <><time dateTime={part.startInstant}>{wallTime(part.startInstant)}</time> 起至 <time dateTime={part.endExclusiveInstant}>{wallTime(part.endExclusiveInstant)}</time> 前，</>
          : i === 0 ? "月初" : <><time dateTime={part.startInstant}>{wallTime(part.startInstant)}</time> 起</>}
          {part.dayunGanZhi ? `走${part.dayunGanZhi}大运` : "还没有大运覆盖"}</h4>
        {!sameText && <MonthWords period={part} />}
      </section>)}</div>}
    {month.gap && <p className="reading-period-note">{month.gap}</p>}
    <details>
      <summary>对照出生盘和这段年月</summary>
      <p>{natalPillarLine(revision)}</p>
      <p>按日干{revision.facts.pillars.day.stem}对照，流年{reading.ganZhi}的天干{reading.ganZhi[0]}是{reading.stemTenGod}，
        流月{month.ganZhi}的天干{month.ganZhi[0]}是{month.stemTenGod}。</p>
      {yearLuck.map(period => <p key={period.startInstant}>{period.ganZhi}大运的天干{period.ganZhi[0]}是{period.stemTenGod}。
        这步大运从 <time dateTime={period.sourceStartInstant}>{wallTime(period.sourceStartInstant)}</time> 起，
        到 <time dateTime={period.sourceEndExclusiveInstant}>{wallTime(period.sourceEndExclusiveInstant)}</time> 为止（北京时间）。</p>)}
    </details>
  </section>;
}
