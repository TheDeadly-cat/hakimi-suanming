import { useMemo, useState } from "react";
import type { ReadingExplanationIndex, ReadingConclusion } from "../lib/reading-explanation-index";
import { ReadingAnnualBasis } from "./reading-annual-basis";
import { ReadingConclusionEvidence } from "./reading-explanation-workbench";

const date = (value: string) => new Date(Date.parse(value) + 8 * 3_600_000).toISOString().slice(0,16).replace("T"," ");
const terms = ["立春","惊蛰","清明","立夏","芒种","小暑","立秋","白露","寒露","立冬","大雪","小寒"];
function monthTerm(item: ReadingConclusion) {
  const term = terms.find(t => item.label.includes(t));
  // Avoid inferring a solar term from a calendar date on older archives.
  return term ? term + "月" : item.scope.startInstant?.slice(0,10) ?? item.label;
}
const domainNames = { career: "工作", wealth: "收入", relationship: "感情", timing: "年月", natal: "出生盘" };

export function ReadingSavedPeriods({ index }: { index: ReadingExplanationIndex }) {
  const periods = useMemo(() => index.conclusions.filter(item => item.scope.level !== "natal" && item.scope.year
    && item.scope.startInstant && item.scope.endExclusiveInstant
    && Number.isFinite(Date.parse(item.scope.startInstant)) && Number.isFinite(Date.parse(item.scope.endExclusiveInstant)))
    .sort((a,b) => Date.parse(a.scope.startInstant!) - Date.parse(b.scope.startInstant!)), [index]);
  const years = [...new Set(periods.map(p => p.scope.year!))];
  const [year, setYear] = useState(years[0]);
  const [month, setMonth] = useState("");
  const [branch, setBranch] = useState("");
  if (!years.length) return null;
  const inYear = periods.filter(c => c.scope.year === year);
  const branches = [...new Set(inYear.map(c => c.scope.branchId))];
  const path = branches.length === 1 ? branches[0] : branch;
  const entries = inYear.filter(c => c.scope.branchId === path);
  const months = [...new Set(entries.filter(c => c.scope.level === "month").map(monthTerm))];
  const items = entries.filter(c => month ? c.scope.level === "month" && monthTerm(c) === month : c.scope.level === "year");
  const starts = [...new Set(items.map(c => c.scope.startInstant!))];
  return <details className="reading-saved-periods">
    <summary>按年份和月份找原文 <small>{years[0]}{years.length > 1 ? "—" + years.at(-1) : ""} 年</small></summary>
    <div className="reading-saved-period-picker">
      <select aria-label="原文年份" value={year} onChange={e => { setYear(Number(e.target.value)); setBranch(""); setMonth(""); }}>
        {years.map(y => <option key={y} value={y}>{y} 年</option>)}
      </select>
      {branches.length > 1 && <select aria-label="保存的大运方向" value={branch} onChange={e => { setBranch(e.target.value); setMonth(""); }}>
        <option value="">请选择大运方向</option>
        {branches.filter(Boolean).map(b => <option value={b!} key={b}>{b === "forward" ? "顺行" : b === "backward" ? "逆行" : "原记录"}</option>)}
      </select>}
      {months.length > 0 && <select aria-label="原文月份" value={month} onChange={e => setMonth(e.target.value)}>
        <option value="">全年</option>
        {months.map(m => <option key={m} value={m}>{m}</option>)}
      </select>}
    </div>
    {!items.length && <p role="status">{branches.length > 1 && !branch ? "这份资料有两种大运方向，请先选择。" : "这份报告中没有这段原文。"}</p>}
    {starts.map(start => {
      const segment = items.filter(c => c.scope.startInstant === start);
      return <section key={start}>
        <h3>{year}年{month} · {starts.length > 1 ? date(start) + " 起" : "保存时的解读"}</h3>
        <p className="saved-calendar-date">{date(start)} 至 {date(segment[0]!.scope.endExclusiveInstant!)} 前（北京时间）</p>
        {segment.map(item => <section key={item.stableId}>
          <h4>{domainNames[item.domain]}</h4>
          <p className="reading-explanation-original">{item.text}</p>
          {item.scope.level === "year" ? <ReadingAnnualBasis saved conclusion={item} index={index} /> : <ReadingConclusionEvidence conclusion={item} index={index} />}
        </section>)}
      </section>;
    })}
  </details>;
}
