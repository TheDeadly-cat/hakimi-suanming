import { useId, useState, type ReactNode } from "react";
import { BookOpen, CalendarDays, ChartNoAxesColumn, NotebookPen } from "lucide-react";
import type { RevisionRecord } from "@hakimi/contracts";
import { annualDomains, type MainRouteReading } from "../lib/main-route-reading";
import type { LocalAnnualOutlook } from "../lib/local-annual-outlook";
import type { ReadingExplanationIndex } from "../lib/reading-explanation-index";
import type { ComparisonYear, YearDomain } from "../lib/reading-year-comparison";
import { knownNatalPillars } from "../lib/natal-chart-pillars";
import { AppLink } from "../lib/router";
import { annualDomainSegments } from "./reading-annual-basis";
import { TopicGuide } from "./reading-topic-guide";
import { revealReadingSection } from "./reading-section-navigation";
import "./reading-year-desk.css";

const labels = { career: "工作", wealth: "收入", relationship: "感情" };

interface NavigationProps {
  name: string;
  revision: RevisionRecord;
  current: ComparisonYear;
  readings: ComparisonYear[];
  example?: boolean;
  editHref?: string;
  picker: ReactNode;
  onChange: (year: number) => void;
  onMonths?: (year: number) => void;
  onStages: () => void;
}

function openOutlook() {
  const target = revealReadingSection("reading-outlook");
  (revealReadingSection("reading-yearly") ?? target)?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: "start" });
}

export function YearNavigation({ name, revision, current, readings, example, editHref, picker, onChange, onMonths, onStages }: NavigationProps) {
  const [opened, setOpened] = useState(false);
  const id = useId();
  const input = revision.input;
  const exact = input.timePrecision === "exact_minute" || input.timePrecision === "exact_second";
  const start = Math.max(0, Math.min(readings.indexOf(current) - 2, readings.length - 5));
  const luck = [...new Set(current.segments.map(s => s.luck))];
  return <div className="year-desk-nav" data-expanded={opened}>
    <button type="button" className="year-desk-toggle" aria-expanded={opened} aria-controls={id + "-profile " + id + "-years"}
      onClick={() => setOpened(!opened)}>{opened ? "收起导航" : "资料与年份"}</button>
    <div className="year-desk-profile" id={id + "-profile"}>
      <strong>{name}</strong>
      <p>{input.calendarType === "lunar" ? input.lunarLeapMonth ? "农历闰月" : "农历" : "公历"} {input.date}</p>
      <p>{exact ? input.time : knownNatalPillars(revision).length === 4 ? "大致时段" : "时辰不详"} · {input.location.label}</p>
      {editHref && <AppLink href={editHref}>核对出生资料 →</AppLink>}
    </div>
    {picker}
    <nav className="year-desk-links" id={id + "-years"} aria-label="年份与大运">
      <div className="year-desk-luck">大运 <b>{luck.map(value => value ?? "未列").join(" → ")}</b></div>
      <div className="year-desk-sequence">
        {readings.slice(start, start + 5).map(row => <button type="button" key={row.year}
          aria-current={current.year === row.year ? "date" : undefined} onClick={() => { setOpened(false); onChange(row.year); }}>
          <span>{row.year} 年</span><span>{row.ganZhi}</span>
        </button>)}
      </div>
      {onMonths && <button type="button" onClick={() => onMonths(current.year)}><CalendarDays />看 {current.year} 年月份</button>}
      <button type="button" onClick={onStages}><ChartNoAxesColumn />看三年与十年走势</button>
      {!example && <button type="button" onClick={openOutlook}><BookOpen />查看大运流年</button>}
      {!example && <AppLink href={`/reports?case=${encodeURIComponent(revision.caseId)}`}><NotebookPen />这个人的历史报告</AppLink>}
    </nav>
  </div>;
}

/** The workbench owns this state across temporary gaps while a year loads. */
export function useYearDeskSelection() {
  const [topic, onTopic] = useState<YearDomain>("career");
  const [guideOpen, onGuideOpen] = useState(false);
  const [openByDomain, setOpenByDomain] = useState<Partial<Record<YearDomain, boolean>>>({});
  return { topic, onTopic, guideOpen, onGuideOpen, basis: (domain: YearDomain) => ({
    open: openByDomain[domain] ?? false,
    change: (open: boolean) => setOpenByDomain(previous => ({ ...previous, [domain]: open }))
  }) };
}

export function YearActions({ year, onRecords, saveAction }: {
  year: number; onRecords?: () => void; saveAction?: ReactNode;
}) {
  if (!onRecords && !saveAction) return null;
  return <div className="year-desk-actions">
    {onRecords && <button type="button" onClick={onRecords}><NotebookPen />{year} 年经历与后记</button>}
    {saveAction}
  </div>;
}

interface NotesProps {
  index: ReadingExplanationIndex;
  revision: RevisionRecord;
  model: MainRouteReading;
  annual?: LocalAnnualOutlook | null;
  chartLink?: ReactNode;
  topic: YearDomain;
  onTopic: (domain: YearDomain) => void;
  guideOpen: boolean;
  onGuideOpen: (open: boolean) => void;
}

export function YearNotes({ index, revision, model, annual, chartLink, topic, onTopic, guideOpen, onGuideOpen }: NotesProps) {
  const pillars = knownNatalPillars(revision);
  const segments = annualDomainSegments(model, topic, index);
  const label = (domain: YearDomain) => model.summary[annualDomains.indexOf(domain)]?.split("：")[0] || labels[domain];
  return <aside className="year-desk-notes" aria-label="命盘与解读依据">
    <div className="year-desk-chart">
      <div className="year-desk-pillars">
        {pillars.map(p => <div key={p.name} data-position={p.name}>
          <span>{p.label}</span><b>{p.stem}</b><b>{p.branch}</b><span>{p.name === "day" ? "日主" : p.stemTenGod}</span>
        </div>)}
      </div>
      {chartLink}
    </div>
    <div className="year-desk-annotations">
      <div role="group" aria-label="按专题看命盘依据" className="year-desk-topics">
        {annualDomains.map(domain => <button key={domain} type="button" aria-pressed={topic === domain}
          aria-label={label(domain) + "要点"} onClick={() => onTopic(domain)}>{label(domain)}</button>)}
      </div>
      <div aria-live="polite" className="year-desk-guides" key={topic}>
        <TopicGuide segments={segments} index={index} annual={annual} label={label(topic)}
          open={guideOpen} onOpen={onGuideOpen} />
      </div>
    </div>
  </aside>;
}
