import { useState } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import { ReadingHandoverTime } from "./reading-handover-time";
import { annualDomains } from "../lib/main-route-reading";
import type { ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { comparableText, comparisonTime, handoverSentence, matchingSummary, nearestComparison, yearIntroduction,
  type ComparisonYear, type YearDomain } from "../lib/reading-year-comparison";
import { ReadingAnnualExplanation } from "./reading-annual-explanation";
import "./reading-year-comparison.css";

type Props = {
  revision?: RevisionRecord;
  branchId?: string | null;
  years: ComparisonYear[]; year: number; index: ReadingExplanationIndex;
  singleYear: boolean; onReadYear: (year: number) => void;
};

const headings = { career: "工作", wealth: "收入", relationship: "感情" };
function domainName(a: ComparisonYear, b: ComparisonYear, domain: YearDomain) {
  const labels = new Set([a, b].flatMap(y => y.segments.flatMap(s => {
    const label = s.passages[domain]?.item.label.split(" · ")[1];
    return label ? [label === "事业" || label === "财运" ? headings[domain] : label] : [];
  })));
  return [...labels].join(" / ") || headings[domain];
}

function PeriodWords({ year, domain }: { year: ComparisonYear; domain: YearDomain }) {
  const same = matchingSummary(year, year, domain);
  return <>{(same ? year.segments.slice(0,1) : year.segments).map(s => <p key={s.start}>
    {!same && year.segments.length > 1 && <small>{comparisonTime(s.start).slice(5)} 起{ s.luck && ` · ${s.luck}大运`}</small>}
    {s.passages[domain]?.heading ?? "这段没有可对照的年度解读。"}
  </p>)}</>;
}

function Basis({ periods, index, domain }: { periods: ComparisonYear[]; index: ReadingExplanationIndex; domain: YearDomain }) {
  const [open, setOpen] = useState(false);
  const entries = periods.flatMap(year => year.segments.flatMap(segment => {
    const item = segment.passages[domain]?.item;
    return item?.evidence.annualExplanation ? [{ year, segment, item }] : [];
  }));
  if (!entries.length) return null;
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>对照两年的{domainName(periods[0]!, periods[1]!, domain)}依据</summary>
    {open && entries.map(({ year, segment, item }, i) =>
      <ReadingAnnualExplanation key={item.stableId} conclusion={item} index={index} preceding={entries[i - 1]?.item}
        periodLabel={`${year.year}年 · ${year.ganZhi}${segment.luck ? " · " + segment.luck + "大运" : ""}${year.segments.length > 1 ? " · " + comparisonTime(segment.start) + "起" : ""}`}/>)}
  </details>;
}

function ChangeDate({ entry, revision, branchId }: Pick<Props, "revision" | "branchId"> & { entry: ComparisonYear }) {
  const change = handoverSentence(entry);
  const next = entry.segments[1];
  if (!change || !next || !revision) return change;
  const end = change.indexOf("（北京时间）");
  if (end < 1) return change;
  return <><ReadingHandoverTime revision={revision} instant={next.start} ganZhi={next.luck} branchId={branchId}>
    {change.slice(0, end)}
  </ReadingHandoverTime>{change.slice(end)}</>;
}

function ComparisonBody({ years, year, index, singleYear, onReadYear, revision, branchId }: Props) {
  const [anchor, setAnchor] = useState(year);
  const [other, setOther] = useState(() => nearestComparison(years, year)?.year);
  const first = years.find(y => y.year === anchor) ?? years.find(y => y.year === year);
  if (!first) return null;
  const second = years.find(y => y.year === other && y.year !== first.year) ?? nearestComparison(years, first.year);
  if (!second) return null;
  const pair = [first, second].sort((a,b) => a.year - b.year);
  const options = (skip: number) => years.map(y => <option key={y.year} value={y.year} disabled={y.year === skip}>{y.year} 年</option>);
  return <>
    <div className="reading-comparison-choice">
      {singleYear ? <span>{first.year} 年</span> :
        <select value={first.year} aria-label="先看哪一年" onChange={e => setAnchor(Number(e.target.value))}>{options(second.year)}</select>}
      <label>和 <select value={second.year} aria-label="与哪一年对照" onChange={e => setOther(Number(e.target.value))}>{options(first.year)}</select> 对照</label>
    </div>
    <section aria-label={`${pair[0]!.year}年与${pair[1]!.year}年对照`} aria-live="polite" className="reading-comparison-body">
      <div className="reading-comparison-pair">{pair.map(y => <div key={y.year}>
        <h4>{y.year} 年 · {y.ganZhi}</h4>
        <p>{handoverSentence(y) ? <ChangeDate entry={y} revision={revision} branchId={branchId} />
          : y.segments.length === 1 && y.segments[0]!.luck ? `${y.segments[0]!.luck}大运` : "这年有一段没有大运资料。"}</p>
      </div>)}</div>
      {annualDomains.map(domain => {
        const same = matchingSummary(first, second, domain);
        return <section key={domain}>
          <h4>{domainName(first, second, domain)}</h4>
          {same ? <div className="reading-comparison-common"><small>这两年的解读相近</small><p>{comparableText(pair[0]!.segments[0]!.passages[domain]!.heading, pair[0]!.year)}</p></div>
            : <div className="reading-comparison-pair">{pair.map(y => <div key={y.year}>
              <small>{y.year} 年</small><PeriodWords year={y} domain={domain} />
            </div>)}</div>}
          <Basis key={pair.map(p => p.year).join("-")} domain={domain} periods={pair} index={index}/>
        </section>;
      })}
      <button type="button" className="reading-comparison-open" onClick={() => onReadYear(second.year)}>读 {second.year} 年的原文 →</button>
    </section>
  </>;
}

export function ReadingYearComparison(props: Props) {
  const { years, year, singleYear } = props;
  const [open, setOpen] = useState(false);
  const current = years.find(y => y.year === year);
  if (!current) return null;
  const changes = (singleYear ? [current] : years).filter(handoverSentence);
  const intro = changes.length ? changes.map(y => <ChangeDate key={y.year} entry={y} revision={props.revision} branchId={props.branchId} />)
    : singleYear ? yearIntroduction(current, years.find(y => y.year === year - 1)) : null;
  const compare = nearestComparison(years, year);
  return <div className="reading-year-comparison">
    {intro && <p className="reading-comparison-intro">{intro}</p>}
    {compare && <details onToggle={e => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}>
      <summary>{singleYear ? `和 ${compare.year} 年比一比` : "选两年对照工作、收入和感情"}</summary>
      {open && <ComparisonBody {...props} />}
    </details>}
  </div>;
}
