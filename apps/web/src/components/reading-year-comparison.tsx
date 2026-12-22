import { useLayoutEffect, useRef, useState } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import { ReadingHandoverTime } from "./reading-handover-time";
import { annualDomains } from "../lib/main-route-reading";
import { buildLocalReadingAgeContext } from "../lib/local-reading-age-context";
import type { ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { comparableText, comparisonClues, comparisonTime, handoverSentence, matchingSummary, nearestComparison, yearIntroduction,
  type ComparisonClue, type ComparisonYear, type YearDomain } from "../lib/reading-year-comparison";
import { describePeach, peachComparison } from "../lib/period-peach";
import { ReadingPillarEvidence } from "./reading-pillar-evidence";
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

function Clue({ clue, year, period }: { clue: ComparisonClue; year: number; period?: string }) {
  const [active, setActive] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  useLayoutEffect(() => {
    if (active || !returning.current) return;
    returning.current = false;
    button.current?.focus({ preventScroll: true });
    button.current?.scrollIntoView?.({ block: "nearest" });
  }, [active]);
  return <>
    <button ref={button} type="button" aria-haspopup="dialog"
      aria-label={`${year}年${period ?? ""}，${clue.label}，在盘上查看`} onClick={() => setActive(true)}>{clue.label}</button>
    {active && <ReadingPillarEvidence evidence={clue.evidence} onReturn={() => { returning.current = true; setActive(false); }} />}
  </>;
}

function PeriodWords({ year, domain, index, common }: {
  year: ComparisonYear; domain: YearDomain; index: ReadingExplanationIndex; common: boolean;
}) {
  const same = matchingSummary(year, year, domain);
  const readings = comparisonClues(year, domain, index);
  const shared = same ? [...(readings[0]?.clues ?? [])].filter(([key]) => readings.every(r => r.clues.has(key))) : [];
  const sharedKeys = new Set(shared.map(([key]) => key));
  return <div>
    <small>{year.year} 年</small>
    {same && !common && <p>{year.segments[0]!.passages[domain]!.heading}</p>}
    {!!shared.length && <div className="reading-comparison-clues">
      {shared.map(([key, clue]) => <Clue key={key} clue={clue} year={year.year} />)}
    </div>}
    {readings.map(({ segment, clues }, i) => {
      const own = [...clues].filter(([key]) => !sharedKeys.has(key));
      if (same && !own.length) return null;
      const when = readings.length === 1 ? "" : handoverSentence(year) ? (i ? "交运后" : "交运前")
        : comparisonTime(segment.start) + " 起";
      return <div key={segment.start}>
        {!same && <p>{when && <small>{when}{segment.luck && ` · ${segment.luck}大运`}</small>}
          {segment.passages[domain]?.heading ?? "这段没有可对照的年度解读。"}</p>}
        {!!own.length && <div className="reading-comparison-clues">
          {same && when && <span>{when}</span>}
          {own.map(([key, clue]) => <Clue key={key} clue={clue} year={year.year} period={when} />)}
        </div>}
      </div>;
    })}
  </div>;
}

function PeachContrast({ pair, revision, index }: { pair: ComparisonYear[]; revision?: RevisionRecord; index: ReadingExplanationIndex }) {
  const source = index.sourceSnapshot;
  if (!revision || revision.id !== source.revisionId || revision.caseId !== source.caseId ||
    revision.manifest.resultHash !== source.chartResultHash || revision.manifest.ruleProfileDigest !== source.ruleProfileDigest ||
    !source.wordPillars || source.wordPillars.year !== revision.facts.pillars.year.ganZhi ||
    source.wordPillars.day !== revision.facts.pillars.day.ganZhi ||
    pair.some(y => !y.segments.every(s => s.passages.relationship
      && buildLocalReadingAgeContext(revision.timeCalibration.utcInstant, s.start, s.end).stage === "adult"))) return null;
  const chart = peachComparison(revision);
  if (!chart) return null;
  const rows = pair.map(y => ({ year: y.year, branch: y.ganZhi[1], hit: describePeach(chart, "流年", y.ganZhi) }));
  if (!rows.some(row => row.hit)) return null;
  return <p className="reading-comparison-peach"><strong>另查流年桃花　</strong>
    {rows.map(({ year, branch, hit }) => <span key={year}>{year}年{hit ? `从${hit.matched.map(m => m.label + m.branch).join("和")}查到流年${branch}`
      : `的${branch}没有对上`}。</span>)}这里按年支和日支分别查，只作人缘参考。
  </p>;
}

function Basis({ periods, index, domain }: { periods: ComparisonYear[]; index: ReadingExplanationIndex; domain: YearDomain }) {
  const [open, setOpen] = useState(false);
  const entries = periods.flatMap(year => {
    const rows = year.segments.flatMap(segment => {
      const item = segment.passages[domain]?.item;
      return item?.evidence.annualExplanation ? [{ year, segment, item, shared: false }] : [];
    });
    const first = rows[0];
    const shared = first && handoverSentence(year) && rows.length === 2 && matchingSummary(year, year, domain)
      && rows.every(({ item }) => item.evidence.annualExplanation === first.item.evidence.annualExplanation
        && item.evidence.annualWords && !item.evidence.annualWords.anchors.some(a => a.dayun)
        && JSON.stringify(item.evidence.annualWords.anchors) === JSON.stringify(first.item.evidence.annualWords?.anchors));
    return shared ? [{ ...first, shared: true }] : rows;
  });
  if (!entries.length) return null;
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>对照两年的{domainName(periods[0]!, periods[1]!, domain)}依据</summary>
    {open && entries.map(({ year, segment, item, shared }, i) =>
      <ReadingAnnualExplanation key={item.stableId} conclusion={item} index={index} preceding={entries[i - 1]?.item}
        periodLabel={shared ? `${year.year}年 · ${year.ganZhi} · 交运前后这段说明相同`
          : `${year.year}年 · ${year.ganZhi}${segment.luck ? " · " + segment.luck + "大运" : ""}${year.segments.length > 1 ? " · " + comparisonTime(segment.start) + "起" : ""}`}/>)}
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

function ComparisonBody({ years, index, singleYear, onReadYear, revision, branchId, first, second, setAnchor, setOther }: Props & {
  first: ComparisonYear; second: ComparisonYear; setAnchor: (n: number) => void; setOther: (n: number) => void;
}) {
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
        return <section key={`${domain}/${first.year}/${second.year}`}>
          <h4>{domainName(first, second, domain)}</h4>
          {same && <p className="reading-comparison-common">两年概括相同　{comparableText(pair[0]!.segments[0]!.passages[domain]!.heading, pair[0]!.year)}</p>}
          <div className="reading-comparison-pair">{pair.map(y =>
            <PeriodWords key={y.year} year={y} domain={domain} index={index} common={same} />)}
          </div>
          {domain === "relationship" && <PeachContrast pair={pair} index={index} revision={revision} />}
          <Basis key={pair.map(p => p.year).join("-")} domain={domain} periods={pair} index={index}/>
        </section>;
      })}
      <div className="reading-comparison-links">{(singleYear ? [second] : pair).map(item =>
        <button key={item.year} type="button" className="reading-comparison-open" onClick={() => onReadYear(item.year)}>读 {item.year} 年的原文 →</button>)}</div>
    </section>
  </>;
}

export function ReadingYearComparison(props: Props) {
  const { years, year, singleYear } = props;
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState(year);
  const [other, setOther] = useState(() => nearestComparison(years, year)?.year);
  const current = years.find(y => y.year === year);
  if (!current) return null;
  const changes = (singleYear ? [current] : years).filter(handoverSentence);
  const intro = changes.length ? changes.map(y => <ChangeDate key={y.year} entry={y} revision={props.revision} branchId={props.branchId} />)
    : singleYear ? yearIntroduction(current, years.find(y => y.year === year - 1)) : null;
  const first = singleYear ? current : years.find(y => y.year === anchor) ?? current;
  const compare = years.find(y => y.year === other && y.year !== first.year) ?? nearestComparison(years, first.year);
  return <div className="reading-year-comparison">
    {intro && <p className="reading-comparison-intro">{intro}</p>}
    {compare && <details onToggle={e => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}>
      <summary>{singleYear ? `和 ${compare.year} 年比一比` : "选两年对照各专题"}</summary>
      {open && <ComparisonBody {...props} first={first} second={compare} setAnchor={setAnchor} setOther={setOther} />}
    </details>}
  </div>;
}
