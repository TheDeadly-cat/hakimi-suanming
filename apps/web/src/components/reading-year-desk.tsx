import { useId, useState, type ReactNode } from "react";
import { BookOpen, CalendarDays, ChartNoAxesColumn, NotebookPen } from "lucide-react";
import type { RevisionRecord } from "@hakimi/contracts";
import { annualDomains, type MainRouteReading } from "../lib/main-route-reading";
import type { LocalAnnualOutlook } from "../lib/local-annual-outlook";
import type { ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { comparisonTime, type ComparisonYear, type YearDomain } from "../lib/reading-year-comparison";
import { knownNatalPillars } from "../lib/natal-chart-pillars";
import { AppLink } from "../lib/router";
import { annualDomainSegments } from "./reading-annual-basis";
import { PersonalGuide } from "./reading-personal-guide";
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

interface NotesProps {
  index: ReadingExplanationIndex;
  revision: RevisionRecord;
  model: MainRouteReading;
  annual?: LocalAnnualOutlook | null;
  chartLink?: ReactNode;
  saveAction?: ReactNode;
  onRecords?: () => void;
  topic: YearDomain;
  onTopic: (domain: YearDomain) => void;
}

export function YearNotes({ index, revision, model, annual, chartLink, saveAction, onRecords, topic, onTopic }: NotesProps) {
  const pillars = knownNatalPillars(revision);
  const segments = annualDomainSegments(model, topic, index);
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
          aria-label={labels[domain] + "要点"} onClick={() => onTopic(domain)}>{labels[domain]}</button>)}
      </div>
      <div aria-live="polite" className="year-desk-guides" key={topic}>
        {segments.map(({ period, conclusion }) => <div key={period.startInstant}>
          {segments.length > 1 && <strong>{comparisonTime(period.startInstant)} 起（北京时间）</strong>}
          {conclusion ? <PersonalGuide item={conclusion} index={index} annual={annual} fallback={
            <p>这段保留原有的{labels[topic]}解读，可在正文展开依据核对。</p>} /> : <p>这一时段缺少可核对的{labels[topic]}依据。</p>}
        </div>)}
        {!segments.length && <p>这一年缺少分段依据。</p>}
      </div>
    </div>
    <div className="year-desk-actions">
      {onRecords && <button type="button" onClick={onRecords}><NotebookPen />{model.primaryYear} 年经历与后记</button>}
      {saveAction}
    </div>
  </aside>;
}
