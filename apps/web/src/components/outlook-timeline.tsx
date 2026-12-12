import { useEffect, useId, useState, type FormEvent } from "react";
import { LOCAL_DETAILED_QUERY_RANGE, type LocalLifeDecade, type LocalLifeOutlook, type LocalMonthlyPeriod } from "../lib/local-detailed-outlook";
import type { LocalAnnualYear } from "../lib/local-annual-outlook";
import type { LocalReadingAnnualLifeStories } from "../lib/annual-life-story";
import type { LocalPersonalReadingEntry } from "../lib/local-personal-reading";
import { annualAnswerForYear } from "../lib/annual-answer-navigation";
import { plainYearCaption, plainYearTopic } from "../lib/plain-year-overview";
import { plainOutlookCaption } from "../lib/plain-outlook-reading";

export type OutlookFocus = "life" | "year" | "month";

function FindYear({ year, onYearChange }: { year: number; onYearChange: (year: number) => void }) {
  const id = useId();
  const [draft, setDraft] = useState(String(year));
  const [error, setError] = useState("");
  const { fromYear, monthlyToYear } = LOCAL_DETAILED_QUERY_RANGE;
  useEffect(() => { setDraft(String(year)); setError(""); }, [year]);
  function select(value: number) {
    setError("");
    setDraft(String(value));
    onYearChange(value);
  }
  function query(event: FormEvent) {
    event.preventDefault();
    const value = Number(draft);
    if (!/^\d{4}$/u.test(draft) || value < fromYear || value > monthlyToYear) {
      setError(`请输入 ${fromYear}—${monthlyToYear} 之间的年份。`);
      return;
    }
    select(value);
  }
  return <form className="outlook-year-form" onSubmit={query} noValidate>
    <input type="number" aria-label="查询年份" min={fromYear} max={monthlyToYear} inputMode="numeric" value={draft}
      onChange={event => setDraft(event.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? id : undefined} />
    <button type="submit">查看这一年</button>
    <button type="button" onClick={() => select(new Date().getFullYear())}>回到今年</button>
    {error && <p className="outlook-error" id={id} role="alert">{error}</p>}
  </form>;
}

interface TimelineProps {
  focus: OutlookFocus;
  life: LocalLifeOutlook | null;
  decade?: LocalLifeDecade;
  background: LocalLifeDecade[];
  year: number;
  years: LocalAnnualYear[];
  stories?: LocalReadingAnnualLifeStories | null;
  personalSources?: Record<string, LocalPersonalReadingEntry[]>;
  personalReady: boolean;
  months?: LocalMonthlyPeriod[];
  month?: LocalMonthlyPeriod;
  onSelectDecade: (id: string) => void;
  onYearChange: (year: number) => void;
  onSelectMonth: (id: string) => void;
  onFollowAnchor: (focus: "life" | "year") => void;
}

const day = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" });
function monthStart(instant: string, year: number) {
  const date = day.format(new Date(instant));
  return date.startsWith(`${year}/`) ? `${date.slice(5)} 起` : `次年 ${date.slice(5)}`;
}

export function OutlookTimeline({ focus, life, decade, background, year, years, stories, personalSources, personalReady,
  months, month, onSelectDecade, onYearChange, onSelectMonth, onFollowAnchor }: TimelineProps) {
  return <div className="outlook-timeline" data-focus={focus}>
    <div className="outlook-timeline-title">
      <p aria-live="polite" aria-atomic="true">{focus === "life" && decade
        ? `${decade.ganZhi}大运 · ${decade.startYear}—${decade.endYear}年`
        : `${year}年${focus === "month" && month ? ` · ${month.label} ${month.ganZhi}` : ""}`}</p>
      <FindYear year={year} onYearChange={onYearChange} />
    </div>
    <div id="reading-life" tabIndex={-1} onFocus={event => { if (event.currentTarget === event.target) onFollowAnchor("life"); }}>
      {life && decade && <>
        <div className="outlook-timeline-row outlook-decades">
          <h3>大运</h3>
          <div role="group" aria-label="人生大运总览">
            {life.branches.map(branch => {
              const stages = life.decades.filter(item => item.branchId === branch.id);
              return stages.length ? <div key={branch.id} className="outlook-period-overview">
                {stages.map(item => <button key={item.id} type="button"
                  aria-pressed={focus === "life" ? item.id === decade.id : background.includes(item)}
                  onClick={() => onSelectDecade(item.id)}>
                  {life.branches.length > 1 && <span>{branch.label}</span>}
                  <span>{item.startYear}–{item.endYear}</span><strong>{item.ganZhi}</strong>
                  <span className="sr-only">大运{item.isCurrent ? "，当前大运" : ""}</span>
                </button>)}
              </div> : null;
            })}
          </div>
        </div>
        <label className="outlook-compact-decades">大运
          <select aria-label="选择人生阶段" value={focus === "life" ? decade.id : ""}
            onChange={event => onSelectDecade(event.target.value)}>
            {focus !== "life" && <option value="" disabled>{background.length === 1
              ? `${background[0]!.ganZhi}大运 · 选择阶段` : background.length > 1 ? "涉及多步大运" : "选择大运"}</option>}
            {life.decades.map(item => <option key={item.id} value={item.id}>
              {life.branches.length > 1 ? `${item.branchLabel} · ` : ""}{item.startYear}—{item.endYear} · {item.ganZhi}大运{item.isCurrent ? " · 当前阶段" : ""}
            </option>)}
          </select>
        </label>
      </>}
    </div>
    <div id="reading-yearly" tabIndex={-1} onFocus={event => { if (event.currentTarget === event.target) onFollowAnchor("year"); }}>
      {years.length > 0 && <div className="outlook-timeline-row">
        <h3>流年</h3>
        <div className="outlook-period-overview outlook-annual-overview" role="group" aria-label={years.length === 10 ? "十年流年总览" : "流年总览"}>
          {years.map(item => {
            const answer = personalReady && stories ? annualAnswerForYear(item, stories) : null;
            const revised = answer?.branches.some(branch => branch.segments.some(segment =>
              personalSources?.[`${item.year}:${segment.id}`]?.some(entry => entry.state === "adopted" && !entry.issues.length)));
            return <button key={item.year} type="button" aria-pressed={item.year === year} onClick={() => onYearChange(item.year)}>
              <span>{item.year}</span><strong>{item.yearGanZhi ?? "待定"}</strong>
              {personalReady && <span className="outlook-year-preview">
                {answer && <span className="outlook-year-answer">{revised ? "已有个人修订，展开查看" : plainYearTopic(item)}</span>}
                <span className="outlook-year-direction">{plainYearCaption(item)}</span>
              </span>}
            </button>;
          })}
        </div>
      </div>}
      {!!months?.length && <div className="outlook-timeline-row">
        <h3>流月</h3>
        <div className="outlook-period-overview outlook-months" role="group" aria-label={`${year}年节令月份`}>
          {months.map(item => <button key={item.id} type="button" aria-pressed={focus === "month" && item.id === month?.id}
            onClick={() => onSelectMonth(item.id)}>
            <span>{item.label}</span><strong>{item.ganZhi}</strong>
            <time dateTime={item.startInstant}>{monthStart(item.startInstant, year)}</time>
            <span className="sr-only">{plainOutlookCaption(item.judgment)}</span>
          </button>)}
        </div>
      </div>}
    </div>
  </div>;
}
