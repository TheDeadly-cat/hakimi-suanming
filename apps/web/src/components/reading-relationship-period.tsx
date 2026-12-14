import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import type { RevisionRecord } from "@hakimi/contracts";
import { natalPillarLine } from "../lib/natal-chart-pillars";
import { describePeach, peachComparison, peachTiming, periodPeachSource } from "../lib/period-peach";
import type { RelationshipYearReading } from "../lib/reading-relationship-year";
import { MonthWords } from "./reading-month-words";
import { ReadingTransitChart } from "./reading-transit-chart";
import { ReadingHandoverTime } from "./reading-handover-time";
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
  revision?: RevisionRecord;
  branchId?: string | null;
  reading: RelationshipYearReading | null;
  onOpenMonth: (id: string, trigger: HTMLSelectElement) => void;
}

export function ReadingPeachMonths({ reading, revision, startInstant, endExclusiveInstant, onOpenMonth }: Interval & {
  reading: RelationshipYearReading;
  revision: RevisionRecord;
  onOpenMonth: (monthId: string) => void;
}) {
  if (reading.monthsStatus !== "ready") return null;
  const chart = peachComparison(revision);
  if (!chart) return null;
  const months = reading.months.filter(month => chart.targets.includes(month.ganZhi[1] ?? "")
    && month.periods.some(part => overlaps(part, { startInstant, endExclusiveInstant })));
  if (!months.length) return null;
  const yearHit = describePeach(chart, "流年", reading.ganZhi);
  return <p className="reading-peach-months">{chart.birth}。{yearHit && yearHit.summary}{months.map((month, i) =>
    <Fragment key={month.id}>{i > 0 && "和"}<button type="button" onClick={() => onOpenMonth(month.id)}>
      {month.label}的桃花
    </button></Fragment>)}每年都能查到。桃花说的是人缘，感情有没有变化，还要看这个月和出生盘有什么关系。</p>;
}

export function ReadingRelationshipPeriod({ reading, revision, branchId, startInstant, endExclusiveInstant, onOpenMonth }: PeriodProps) {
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
        ? <>从 <ReadingHandoverTime revision={revision} instant={period.startInstant} ganZhi={period.ganZhi} branchId={branchId}>{wallTime(period.startInstant)}</ReadingHandoverTime>（北京时间）起走{period.ganZhi}大运，
          这步运走到{yearMonth(period.sourceEndExclusiveInstant)}。</>
        : <>这段走{period.ganZhi}大运，从{yearMonth(period.sourceStartInstant)}走到{yearMonth(period.sourceEndExclusiveInstant)}。</>
      : "这段没有已确定的大运。"}
      {next && <>到 <ReadingHandoverTime revision={revision} instant={next.startInstant} ganZhi={next.ganZhi} branchId={branchId}>{wallTime(next.startInstant)}</ReadingHandoverTime>（北京时间）换入{next.ganZhi}大运。</>}</p>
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
  branchId?: string;
  reading: RelationshipYearReading;
  monthId: string;
  caseName?: string;
  revision: RevisionRecord;
  originStart?: string;
  onReturn: () => void;
  children?: ReactNode;
}

export function ReadingRelationshipMonth({ reading, monthId, caseName, revision, branchId, originStart, onReturn, children }: MonthProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [showChart, setShowChart] = useState(false);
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
  const startTime = (part: Month["periods"][number]) => yearLuck.some(p =>
    p.sourceStartInstant === part.startInstant && p.ganZhi === part.dayunGanZhi)
    ? <ReadingHandoverTime revision={revision} branchId={branchId} instant={part.startInstant} ganZhi={part.dayunGanZhi}>{wallTime(part.startInstant)}</ReadingHandoverTime>
    : <time dateTime={part.startInstant}>{wallTime(part.startInstant)}</time>;
  const chart = month.periods.length ? peachComparison(revision) : null;
  const monthHit = chart?.targets.includes(month.ganZhi[1] ?? "");
  const comparison = chart && <PeachTable key={`${revision.id}/${reading.year}/${month.id}/${originStart}`} chart={chart} year={reading.ganZhi} month={month.ganZhi}
    luck={yearLuck} originStart={originStart} />;
  return <section className="reading-relationship-month" aria-label="流月感情解读" onKeyDown={event => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      onReturn();
    }
  }}>
    <div className="reading-month-context">{back}{caseName && <span className="reading-topic-person">{caseName}</span>}</div>
    <div className="reading-month-heading">
      <h3 tabIndex={-1} ref={heading}>{wallTime(month.startInstant).slice(0, 4)} 年{month.label.replace(/月$/u, "")}后的感情</h3>
      {children}
    </div>
    <p className="reading-period-note">
      <time dateTime={month.startInstant}>{wallTime(month.startInstant).slice(0, 16)}</time> 至
      {" "}<time dateTime={month.endExclusiveInstant}>{wallTime(month.endExclusiveInstant).slice(0, 16)}</time>{nextTerm && ` ${nextTerm}`}换月（北京时间）
    </p>
    <p>这段属于{reading.year}年的{reading.ganZhi}流年，流月是{month.ganZhi}。
      {coversMonth && month.periods.length === 1 && first?.dayunGanZhi && <>这段时间走{first.dayunGanZhi}大运。</>}
      {sameText && month.periods.length > 1 && month.periods.map((part, i) => <Fragment key={part.id}>
        {i === 0 ? "月初" : <>，{startTime(part)} 起</>}
        {part.dayunGanZhi ? `走${part.dayunGanZhi}大运` : "还没有大运覆盖"}{i === month.periods.length - 1 && "。"}
      </Fragment>)}</p>
    {monthHit && comparison}
    {monthHit && <h4>这个月的感情解读</h4>}
    {sameText && <MonthWords key={month.id} revision={revision} reading={reading} month={month}
      period={month.periods.find(part => part.startInstant === originStart) ?? first} />}
    {!sameText && (month.periods.length > 1 || (first && !coversMonth)) && <div className="reading-month-segments">{month.periods.map((part, i) =>
      <section key={part.startInstant}>
        <h4>{!coversMonth
          ? <>{startTime(part)} 起至 <time dateTime={part.endExclusiveInstant}>{wallTime(part.endExclusiveInstant)}</time> 前，</>
          : i === 0 ? "月初" : <>{startTime(part)} 起</>}
          {part.dayunGanZhi ? `走${part.dayunGanZhi}大运` : "还没有大运覆盖"}</h4>
        <MonthWords revision={revision} reading={reading} month={month} period={part} />
      </section>)}</div>}
    {month.gap && <p className="reading-period-note">{month.gap}</p>}
    <details onToggle={event => setShowChart(event.currentTarget.open)}>
      <summary>对照出生盘和这段年月</summary>
      <p className="reading-period-note">从 <time dateTime={month.startInstant}>{wallTime(month.startInstant)}</time> 起，
        到 <time dateTime={month.endExclusiveInstant}>{wallTime(month.endExclusiveInstant)}</time> 前（北京时间）。</p>
      {showChart && <ReadingTransitChart revision={revision} year={reading.ganZhi} month={month.ganZhi} luck={yearLuck} branchId={branchId} />}
      {!monthHit && comparison}
      <p>{natalPillarLine(revision)}</p>
      <p>按日干{revision.facts.pillars.day.stem}对照，流年{reading.ganZhi}的天干{reading.ganZhi[0]}是{reading.stemTenGod}，
        流月{month.ganZhi}的天干{month.ganZhi[0]}是{month.stemTenGod}。</p>
      {yearLuck.map(period => <p key={period.startInstant}>{period.ganZhi}大运的天干{period.ganZhi[0]}是{period.stemTenGod}。
        这步大运从 <ReadingHandoverTime revision={revision} branchId={branchId} instant={period.sourceStartInstant} ganZhi={period.ganZhi}>{wallTime(period.sourceStartInstant)}</ReadingHandoverTime> 起，
        到 <ReadingHandoverTime revision={revision} branchId={branchId} instant={period.sourceEndExclusiveInstant}>{wallTime(period.sourceEndExclusiveInstant)}</ReadingHandoverTime> 为止（北京时间）。</p>)}
    </details>
  </section>;
}

export interface PeachTableProps {
  chart: NonNullable<ReturnType<typeof peachComparison>>;
  year: string;
  month: string;
  luck: RelationshipYearReading["periods"];
  originStart?: string;
}

export function PeachTable({ chart, year, month, luck, originStart }: PeachTableProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const reason = useRef<HTMLParagraphElement>(null);
  const columns = [
    ...chart.natal.map(p => ({ id: p.name, label: p.label, pair: p.ganZhi, note: "", current: false })),
    ...luck.map((p, i) => ({
      id: p.startInstant, label: "大运", pair: p.ganZhi,
      note: luck.length === 1 ? "" : i === 0 ? "交运前" : "交运后",
      current: !!originStart && Date.parse(p.startInstant) <= Date.parse(originStart) && Date.parse(originStart) < Date.parse(p.endExclusiveInstant)
    })),
    { id: "transit-year", label: "流年", pair: year, note: "", current: false },
    { id: "transit-month", label: "流月", pair: month, note: "", current: false }
  ];
  const active = columns.find(column => column.id === (selected ?? "transit-month"));
  const hit = active && describePeach(chart, active.label, active.pair);
  const isOrigin = (id: string) => hit?.matched.some(origin => origin.position === id);
  const matches = (pair: string) => chart.targets.includes(pair[1] ?? "");
  const monthHit = matches(month);
  return <section className="reading-peach-comparison" aria-label="桃花查法">
    <p className="reading-peach-summary" aria-live="polite">{hit?.summary ?? `流月${month}的“${month[1]}”没有对上桃花。`}</p>
    <table aria-label="出生盘、大运、流年和流月的桃花对照">
      <thead><tr>{columns.map(c => <th key={c.id} scope="col" aria-current={c.current ? "true" : undefined}>
        {c.label}{c.note && <small>{c.note}{c.current && <strong>原句所在</strong>}</small>}
      </th>)}</tr></thead>
      <tbody>
        <tr>{columns.map(c => <td key={c.id}>
          <span>{c.pair[0]}</span>
          <span>{isOrigin(c.id) ? <mark data-peach-origin>{c.pair[1]}</mark>
            : hit && c.id === active?.id ? <mark data-peach-target data-peach-month={c.id === "transit-month" || undefined}>{c.pair[1]}</mark>
            : c.pair[1]}</span>
        </td>)}</tr>
        <tr>{columns.map(c => <td key={c.id}>
          {isOrigin(c.id) && <small>起查</small>}
          {matches(c.pair) && <button type="button" aria-label={`${c.label}${c.pair}的桃花`}
            aria-pressed={c.id === active?.id} onClick={() => {
              setSelected(c.id);
              reason.current?.focus({ preventScroll: true });
              reason.current?.scrollIntoView?.({ block: "nearest" });
            }}>桃花</button>}
        </td>)}</tr>
      </tbody>
    </table>
    <div className="reading-peach-guide">
    <h4>桃花为什么{hit ? "落在这里" : "没有对上"}？</h4>
    <p ref={reason} tabIndex={-1} className="reading-peach-reason">
      {selected && active && hit && `看${active.label}${active.pair}下面的“${active.pair[1]}”。`}
      {chart.explanation}
      {monthHit && peachTiming(chart, year, luck.map(period => period.ganZhi))}
    </p>
    <p>桃花是传统上谈人缘的说法。{monthHit && `每年到这个节气，月支都是${month[1]}。只凭这个字，不能断定哪一年会遇到喜欢的人。`}<a href={periodPeachSource.url} target="_blank" rel="noreferrer">{periodPeachSource.label}</a></p>
    </div>
  </section>;
}
