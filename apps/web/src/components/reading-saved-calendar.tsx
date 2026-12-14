import { useEffect, useId, useRef, useState } from "react";
import { Postscript, useLinkedConclusion, useSavingPostscript } from "./reading-postscript";
import type { ScopedReadingReport } from "../lib/scoped-reading-report";
import type { CalendarMonth, CalendarSelection } from "../lib/reading-calendar-selection";
import { ReadingGlossaryText } from "./reading-glossary-text";
import "./reading-saved-calendar.css";

const date = (instant: string) => new Date(Date.parse(instant) + 8 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");
function SavedMonth({ calendar, month, report }: {
  calendar: CalendarSelection; month: CalendarMonth; report: ScopedReadingReport;
}) {
  const { natal, yearGanZhi } = calendar;
  const parts = month.periods.map(part => ({ ...part, item: report.index.conclusions.find(c => c.stableId === part.id)! }));
  const shared = parts.length > 1 && parts.every(p => p.item.text === parts[0]!.item.text && p.item.origin === parts[0]!.item.origin
    && p.basis === parts[0]!.basis && JSON.stringify(p.support) === JSON.stringify(parts[0]!.support));
  const columns = [
    { label: "年柱", pair: natal.year, origin: month.peach?.origins.includes("year") },
    { label: "月柱", pair: natal.month }, { label: "日柱", pair: natal.day, origin: month.peach?.origins.includes("day") },
    { label: "时柱", pair: natal.hour }, ...parts.map((p,i) => ({ label: parts.length === 1 ? "大运" : i ? "交运后" : "交运前", pair: p.luck ?? "—" })),
    { label: "流年", pair: yearGanZhi }, { label: "流月", pair: month.ganZhi, target: !!month.peach }
  ];
  return <section className="saved-calendar-month" aria-label={month.label + "的感情原文"}>
    <h3>{month.label} · {month.ganZhi}</h3>
    <p className="saved-calendar-date">{date(month.startInstant)} 至 {date(month.endExclusiveInstant)} 前（北京时间）</p>
    {month.peach && <p>{month.peach.summary}</p>}
    <table aria-label="保存时的出生盘、大运、流年和流月">
      <thead><tr>{columns.map((c,i) => <th key={i} scope="col">{c.label}</th>)}</tr></thead>
      <tbody><tr>{columns.map((c,i) => <td key={i}>{c.pair[0]}<br />
        {("origin" in c && c.origin) || ("target" in c && c.target) ? <><mark>{c.pair[1]}</mark><small>{"target" in c ? "桃花" : "起查"}</small></> : c.pair[1]}
      </td>)}</tr></tbody>
    </table>
    {month.peach && <p>{month.peach.explanation}{month.peach.timing}</p>}
    {shared && <p>{parts.map((p,i) => (i ? date(p.startInstant) + "起" : "月初") + (p.luck ? "走" + p.luck + "大运" : "还未交运")).join("，")}。前后两段的感情解读相同。</p>}
    {(shared ? parts.slice(0,1) : parts).map(p => <section key={p.id} data-saved-scoped-conclusion={p.id}>
      {parts.length > 1 && <h4>{shared ? "这两段的解读" : date(p.startInstant) + "起" + (p.luck ? " · " + p.luck + "大运" : "")}</h4>}
      {p.item.origin === "personal" && <p>当时采用的个人原文</p>}
      <ReadingGlossaryText text={p.item.text} className="reading-month-meaning" />
      {p.support.map(reason => <p key={reason}>{reason}</p>)}<p>{p.basis}</p>
      {(shared ? parts : [p]).map(item => <Postscript key={item.id} conclusion={item.id}
        label={parts.length > 1 ? date(item.startInstant) + " 起" : month.label} />)}
    </section>)}
  </section>;
}

export function ReadingSavedCalendar({ calendar, report }: { calendar: CalendarSelection; report: ScopedReadingReport }) {
  const [selected, setSelected] = useState(0);
  const linked = useLinkedConclusion();
  const saving = useSavingPostscript();
  useEffect(() => {
    const found = calendar.months.findIndex(item => item.periods.some(period => period.id === linked));
    if (found >= 0) setSelected(found);
  }, [linked, calendar]);
  const id = useId();
  const picker = useRef<HTMLSelectElement>(null);
  const month = calendar.months[selected] ?? calendar.months[0]!;
  const highlighted = calendar.months.filter(m => m.peach);
  if (calendar.range === "month") return <SavedMonth month={month} calendar={calendar} report={report} />;
  return <section className="saved-calendar" aria-label="保存的逐月感情解读">
    <h3>{calendar.year} 年每个月的感情</h3>
    {!!highlighted.length && <p>按出生盘查，这一年的{highlighted.map((m,i) => <span key={m.startInstant}>
      {i > 0 && "、"}<button type="button" className="reading-text-button" aria-controls={id} disabled={saving}
        onClick={() => { setSelected(calendar.months.indexOf(m)); picker.current?.focus(); }}>{m.label}的桃花</button>
    </span>)}都能在流月上找到。</p>}
    <select aria-label="查看保存的流月" ref={picker} aria-controls={id} disabled={saving} value={selected} onChange={e => setSelected(Number(e.target.value))}>
      {calendar.months.map((m,i) => <option key={m.startInstant} value={i}>{date(m.startInstant).slice(0,10)} 起 · {m.label}（{m.ganZhi}）</option>)}
    </select>
    <div id={id} aria-live="polite"><SavedMonth key={month.startInstant} month={month} calendar={calendar} report={report} /></div>
  </section>;
}
