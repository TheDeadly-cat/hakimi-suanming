import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { RevisionRecord } from "@hakimi/contracts";
import type { MainRouteDomainNote, MainRouteReading, MainRouteRange, MainRouteStage } from "../lib/main-route-reading";
import { AppLink } from "../lib/router";
import { annualDomains } from "../lib/main-route-reading";
import { ReadingWindowPicker, ReadingYearPicker, yearOptions, type ChooseWindow } from "./reading-year-picker";
import { ReadingAnnualDomainBasis } from "./reading-annual-basis";
import { groupReadingStages } from "../lib/reading-stage-groups";
import { annualTopicTitle } from "../lib/reading-years-passages";
import { readAnnualLifeHeading, type ReadingExplanationIndex } from "../lib/reading-explanation-index";
import type { LocalAnnualOutlook } from "../lib/local-annual-outlook";
import { annualLead, annualShift } from "../lib/reading-annual-shift";
import { comparisonYears } from "../lib/reading-year-comparison";
import { ReadingYearComparison } from "./reading-year-comparison";
import { natalPortrait } from "../lib/natal-portrait";
import { YearActions, YearNavigation, YearNotes, useYearDeskSelection } from "./reading-year-desk";
import { readingContextPeriod } from "../lib/local-reading-context";
import "./reading-main-route-card.css";

interface Props {
  revision?: RevisionRecord;
  model: MainRouteReading; caseName: string; range: MainRouteRange; years: number[]; index?: ReadingExplanationIndex;
  annual?: LocalAnnualOutlook | null;
  children?: ReactNode; moreReadings?: ReactNode;
  review?: ReactNode;
  reviewYear?: number;
  onReviewYears?: (fromSelected?: boolean) => void;
  onMonths?: (year: number) => void;
  saveAction?: ReactNode;
  example?: boolean;
  birthChartId?: string;
  editHref?: string;
  canLoadYear?: boolean;
  deskSelection?: ReturnType<typeof useYearDeskSelection>;
  onChooseWindow?: ChooseWindow;
  onRangeChange: (range: MainRouteRange) => void;
  onYearChange: (year: number) => void;
  onBranchChange: (branchId: string) => void;
  onOpenYear: (year: number, interval?: { startInstant: string; endExclusiveInstant: string }) => void;
  onOpenDomain?: (domain: MainRouteDomainNote["domain"], year: number) => void;
  onOpenPeriods: (label: string, periods: { year: number; startInstant: string; endExclusiveInstant: string }[]) => void;
}
const date = (instant: string) => new Date(Date.parse(instant) + 8 * 3_600_000).toISOString().slice(0, 10);
const time = (instant: string) => new Date(Date.parse(instant) + 8 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");

function RangeOverview({ model }: { model: MainRouteReading }) {
  // A handover is a boundary, not necessarily a change of direction. Keep
  // every actual change, including a reversal in the middle of a decade.
  const shifts = model.stages.filter((stage, n, all) => {
    const prior = all[n - 1];
    return !prior || stage.state !== prior.state || stage.startInstant !== prior.endExclusiveInstant;
  });
  if (shifts.length < 2) return null;
  return <div className="reading-range-shifts" aria-label="各阶段起点与变化" role="group">
    {shifts.map(stage => {
      const day = date(stage.startInstant);
      return <span key={stage.id}><time dateTime={stage.startInstant}>
        {day.slice(0, 4)}年{Number(day.slice(5, 7))}月{Number(day.slice(8, 10))}日起
      </time> {stage.caption}</span>;
    })}
  </div>;
}

export function ReadingMainRouteCard({ model, revision, caseName, range, years, index, annual, children, moreReadings, review, reviewYear, onReviewYears, birthChartId, editHref, canLoadYear, deskSelection, onChooseWindow, onRangeChange, onYearChange, onBranchChange, onOpenYear, onOpenDomain, onOpenPeriods, onMonths, example, saveAction }: Props) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const readings = useMemo(() => comparisonYears(model, annual, index), [model, annual, index]);
  const [expanded, setExpanded] = useState(false);
  const localSelection = useYearDeskSelection();
  const selection = deskSelection ?? localSelection;
  const setNotesTopic = selection.onTopic;
  const gaps = model.gaps.filter(gap => gap.kind !== "missing_background");
  const pieces = [
    ...groupReadingStages(model).map(stages => {
      const stage = stages[0]!;
      return { key: stage.id, year: stage.startYear, at: stage.startInstant, stage, stages, end: stages.at(-1)!.endExclusiveInstant };
    }),
    ...gaps.map((gap, n) => ({ key: `gap:${gap.year}:${n}`, year: gap.year, at: gap.startInstant ?? `${gap.year}-01-01`, gap }))
  ].sort((a, b) => a.year - b.year || a.at.localeCompare(b.at));
  const shown = expanded ? pieces : pieces.slice(0, 3);
  const needsInput = model.status === "choose_branch";
  const multiYear = model.status === "ready" && range !== "year";
  const [opening, ...otherTopics] = model.summary;
  const missingSex = needsInput && model.keyCondition?.startsWith("出生性别未填写");
  // The selection changes the detail links, never the overview or its saved range.
  const detailYear = range === "year" || reviewYear === undefined ? model.primaryYear
    : model.stages.some(stage => stage.yearLinks.some(link => link.year === reviewYear)) ? reviewYear : null;
  const titles = useMemo(() => new Map(index?.conclusions.map(item => [item.stableId, item.label] as const)), [index]);
  const noteLabel = (note: MainRouteDomainNote) => annualTopicTitle(titles.get(note.conclusionId)) ?? note.domainLabel;
  const domains = new Map(model.domainNotes.filter(note => note.target.year === detailYear).map(note => [note.domain, noteLabel(note)]));
  const annualRows = range === "year" && model.status === "ready" && model.summary.length === annualDomains.length
    && model.summary.every(line => line.indexOf("：") > 0) ? model.summary : null;
  const current = annualRows && readings.find(item => item.year === model.primaryYear);
  const yearStamp = current?.ganZhi;
  const source = index?.sourceSnapshot;
  const desk = current && index && source && revision
    && source.caseId === model.sourceBinding.caseId && source.caseId === revision.caseId
    && source.revisionId === model.sourceBinding.revisionId && source.revisionId === revision.id
    && source.chartResultHash === model.sourceBinding.chartResultHash && source.chartResultHash === revision.manifest.resultHash
    && source.includeHour === model.sourceBinding.includeHour && source.ruleProfileDigest === model.sourceBinding.ruleProfileDigest
    ? { current, index, revision } : null;
  const lead = desk && annualLead(desk.current);
  const portrait = desk ? natalPortrait(desk.index) : null;
  const birthdayName = annualRows && /^我的命盘 · \d{4}-\d\d-\d\d$/u.test(caseName);
  const annualTitle = birthdayName ? `我的${model.primaryYear}年` : caseName ? `${caseName}的${model.primaryYear}年` : `${model.primaryYear}年的解读`;
  const turnDate = model.nextTurningPoint ? date(model.nextTurningPoint.atInstant) : null;
  const distinctMeaning = (stage: MainRouteStage, other: MainRouteStage) => {
    const notesFor = (value: MainRouteStage) => model.domainNotes.filter(note => value.yearLinks.some(link =>
      link.startInstant === note.target.startInstant && link.endExclusiveInstant === note.target.endExclusiveInstant));
    const notes = notesFor(stage), neighbor = notesFor(other);
    for (const domain of annualDomains) {
      const peers = neighbor.filter(item => item.domain === domain);
      const note = notes.find(item => item.domain === domain && !peers.some(peer => peer.text === item.text && peer.direction === item.direction));
      if (!note) continue;
      const original = index?.conclusions.find(item => item.stableId === note.conclusionId);
      const reading = (original && readAnnualLifeHeading(original)) || note.text;
      return stage.startYear !== stage.endYear ? `${note.target.year}年，${reading.replace(/^今年/u, "")}` : reading;
    }
    if (stage.topic !== other.topic) return stage.topic;
    if (stage.headline !== other.headline) return stage.headline;
    if (stage.summary !== other.summary) return stage.summary;
    return stage.conditions.find(value => !value.startsWith("判断区间 ") && !other.conditions.includes(value)) ?? stage.topic;
  };
  const shortcut = canLoadYear && onChooseWindow && <ReadingWindowPicker onChoose={onChooseWindow} />;
  const controls = <div className="reading-main-route-controls">
      <label>查看范围<select value={range} onChange={event => onRangeChange(event.target.value as MainRouteRange)}>
        <option value="three_years">从所选年起三年</option><option value="year">所选一年</option><option value="ten_years">从所选年起十年</option>
      </select></label>
      {range !== "year" && <label>起始年份<select value={model.range.requestedStartYear ?? ""} onChange={event => onYearChange(Number(event.target.value))} disabled={!years.length}>
        {!years.length ? <option value="">暂无年度结果</option> : null}
        {yearOptions(years, canLoadYear).map(year => <option value={year} key={year}>{year}年</option>)}
      </select></label>}
      {range !== "year" && shortcut}
      {model.branches.length > 1 && model.selectedBranchId ? <label>查看路径<select value={model.selectedBranchId} onChange={event => onBranchChange(event.target.value)}>
        {model.branches.map(branch => <option value={branch.id} key={branch.id}>{branch.label}</option>)}
      </select></label> : null}
    </div>;
  const controlsAndEvidence = <>{!review && controls}
    <details className="reading-main-route-evidence"><summary>为什么这样判断 · 条件与依据</summary>
      {annualRows && model.primaryYear !== null && <button className="reading-main-route-primary" type="button" onClick={() => onOpenYear(model.primaryYear!)}>
        看 {model.primaryYear} 年重点</button>}
      {model.keyConditionPlain && <p className="reading-main-route-condition"><strong>关键条件：</strong>{model.keyConditionPlain}</p>}
      {model.status === "ready" ? <section><h4>{model.range.label}的综合判断</h4><p>{model.headline}</p></section> : null}
      {model.nextTurningPoint ? <p>排盘规则在 {time(model.nextTurningPoint.atInstant)}（北京时间）切换。这一时刻用来划分解读范围，现实中的事情没有对应的确定发生时间。</p> : null}
      {model.keyCondition ? <section><h4>关键条件原句</h4><p>{model.keyCondition}</p></section> : null}
      {model.domainNotes.length ? <details><summary>同一范围的各专题原文</summary>{model.domainNotes.map(note => <section key={note.conclusionId}>
        <h4>{note.target.year}年 · {noteLabel(note)} · {note.directionLabel}</h4><p>{time(note.target.startInstant)}起至{time(note.target.endExclusiveInstant)}前</p><p>{note.text}</p>
      </section>)}</details> : null}
      {model.stages.map(stage => <section key={stage.id}><h4>{time(stage.startInstant)}起至{time(stage.endExclusiveInstant)}前 · {stage.caption}</h4>
        <p>{stage.headline}</p><p>{stage.summary}</p><ul>{stage.conditions.map((line, n) => <li key={n}>{line}</li>)}</ul>
        <details><summary>原判断与来源</summary><ul>{stage.evidence.map((line, n) => <li key={n}>{line}</li>)}</ul>
          <p>来源编号：{stage.sourceIds.join("、")}</p><p>版本：{stage.sourceVersions.join("、")}</p></details>
      </section>)}
      <ul>{model.conditions.map((line, n) => <li key={n}>{line}</li>)}</ul>
      <ul>{model.limitations.map((line, n) => <li key={n}>{line}</li>)}</ul>
      <details><summary>展示版本</summary><p>{model.version}</p><p>{model.sourceVersions.join("、")}</p></details>
    </details></>;
  const picker = range === "year" && <><ReadingYearPicker year={model.range.requestedStartYear ?? undefined} years={years} label="起始年份" compact={Boolean(annualRows)} canLoadYear={canLoadYear}
    onChange={year => { if (year !== undefined) onYearChange(year); }} />{shortcut}</>;
  const chartLink = birthChartId && range === "year" && <a className="reading-jump-to-pillars" href={`#${birthChartId}`}>看出生盘，查十神和神煞 ↓</a>;
  return <section className="reading-main-route" aria-labelledby={`${id}-heading`} data-main-route-version={model.version} data-range={range}>
    <div className={desk ? "reading-year-desk" : "reading-year-plain"}>
    {desk && <YearNavigation name={caseName} revision={desk.revision} current={desk.current} readings={readings}
      picker={picker} editHref={editHref} example={example} onMonths={onMonths} onStages={() => onRangeChange("three_years")}
      onChange={year => { if (year !== model.primaryYear) onYearChange(year); }} />}
    <div className="reading-year-body">
    {birthdayName && <p className="reading-main-route-note">{caseName}</p>}
    {!annualRows && <p className="reading-main-route-identity"><strong>{caseName || "当前档案"}</strong><span>{model.range.label}</span></p>}
    <div className="reading-main-route-heading">
      <h2 ref={heading} tabIndex={-1} id={`${id}-heading`} className={annualRows ? "reading-main-route-identity" : undefined}>{needsInput ? "这份资料还不能确定一条走势" : annualRows ? annualTitle : multiYear ? model.headline : model.status === "ready" && opening ? opening : model.headline}</h2>
      {yearStamp && <span className="reading-year-seal" aria-label={yearStamp + "年"}>{yearStamp}</span>}
      {!desk && picker}
    </div>
    {multiYear && <RangeOverview model={model} />}
    {lead && <p className="reading-year-portrait">{lead}</p>}
    {portrait && <details className="year-birth-habit"><summary>平时的特点</summary><p>{portrait.lead}</p></details>}
    {model.version === "hakimi.main-route-reading/0.2.4" && source &&
      <p className="reading-main-route-note">{readingContextPeriod(source)}</p>}
    {desk && <YearActions year={desk.current.year} onRecords={onReviewYears && (() => onReviewYears(true))} saveAction={saveAction} />}
    <div className="reading-year-intro">
    {index && model.primaryYear !== null && readings.length > 0 && <ReadingYearComparison
      key={`${model.sourceBinding.revisionId}/${model.selectedBranchId}/${range}/${model.primaryYear}`}
      years={readings} year={model.primaryYear} index={index} singleYear={range === "year"}
      revision={revision?.id === model.sourceBinding.revisionId && revision?.manifest.resultHash === model.sourceBinding.chartResultHash ? revision : undefined}
      branchId={model.selectedBranchId}
      onReadYear={year => {
        if (range !== "year") { onOpenYear(year); return; }
        onYearChange(year);
        heading.current?.focus({ preventScroll: true });
        heading.current?.scrollIntoView?.({ block: "start" });
      }} />}
    {annualRows && onReviewYears && <button className="reading-years-open" type="button" onClick={() => onReviewYears()}>对照往年经历<span aria-hidden="true"> →</span></button>}
    {!desk && chartLink}
    </div>
    <div className="reading-main-route-summary">
      {multiYear && opening && <div className="reading-range-first">
        <span>起始时段</span><h3>{opening}</h3>
      </div>}
      {annualRows ? <div className="reading-annual-domains">{annualRows.map((line, n) => {
        const domain = annualDomains[n]!, separator = line.indexOf("："), label = line.slice(0, separator), meaning = line.slice(separator + 1);
        const shift = current ? annualShift(readings, current.year, domain) : undefined;
        const meaningText = <span id={`${id}-${domain}-meaning`}>{meaning}</span>;
        return <div className="reading-annual-domain" key={domain} data-reading-domain={domain}
          onFocusCapture={() => setNotesTopic(domain)} onClick={() => setNotesTopic(domain)}>
          {onOpenDomain && domains.has(domain) ? <button className="reading-annual-opening" type="button" aria-label={label} aria-describedby={`${id}-${domain}-meaning`} onClick={() => onOpenDomain(domain, model.primaryYear!)}>
            <strong>{label}<ChevronRight size={14} aria-hidden="true" /></strong>{meaningText}</button> : <p className="reading-annual-opening"><strong>{label}</strong>{meaningText}</p>}
          <div className="reading-annual-support">
            {shift && <p className="reading-year-difference">{shift}</p>}
            <ReadingAnnualDomainBasis brief model={model} index={index} topicLabel={label}
              domain={domain} label={`看${label}依据`} visibility={desk ? selection.basis(domain) : undefined} />
          </div>
        </div>;
      })}</div> : needsInput ? <p>{missingSex ? "出生性别未填写。补上这项资料，就能按所选规则确定各阶段的先后顺序。" : "现有资料给出了两种可能的阶段顺序。请先核对出生资料和排盘规则。"}</p>
        : (model.status === "ready" ? otherTopics : model.summary).map((line, n) => <p key={n}>{line}</p>)}
    </div>
    </div>
    {desk && <YearNotes revision={desk.revision} index={desk.index} model={model} annual={annual} chartLink={chartLink}
      {...selection} />}
    </div>
    {model.status === "ready" && gaps.length > 0 ? <p className="reading-main-route-note">所选范围内有些时段还没有解读，日期见下方。</p> : null}
    {model.assumption ? <p className="reading-main-route-assumption">{model.assumption}</p> : null}
    {needsInput && editHref ? <AppLink className="primary-action" href={missingSex ? `${editHref}?focus=sex` : editHref}>补充资料</AppLink> : null}
    {needsInput ? <details className="reading-main-route-branches"><summary>专业查看 · 比较两种假设</summary>
      <fieldset><legend>先选一条假设路径来查看</legend>
      {model.branches.map(branch => <button key={branch.id} type="button" onClick={() => onBranchChange(branch.id)}>{branch.label}</button>)}
      <p>这些结果彼此平行，选择只用于阅读，不表示哪条更可能。</p>
    </fieldset></details> : null}
    {review && <div className="reading-review-start" tabIndex={-1}>{controls}{review}</div>}
    {!annualRows && detailYear !== null ? <button className="reading-main-route-primary" type="button" onClick={() => onOpenYear(detailYear)}>
      看 {detailYear} 年重点<span aria-hidden="true"> →</span></button> : null}
    {!annualRows && detailYear !== null && onOpenDomain && domains.size > 0 ? <nav className="reading-main-route-domains" aria-label={`${detailYear} 年领域解读`}>
      {(["career", "wealth", "relationship"] as const).filter(domain => domains.has(domain)).map(domain =>
        <button key={domain} type="button" onClick={() => onOpenDomain(domain, detailYear)}>{domains.get(domain)}</button>)}
    </nav> : null}
    {!desk && saveAction}
    {children}
    {(!annualRows || gaps.length > 0) && pieces.length ? <>
      <ol className="reading-main-route-stages reading-stage-timeline" aria-label="按实际时间排列的阶段与缺口">
        {shown.map((piece, n) => {
          const neighbor = "stage" in piece && [pieces[n - 1], pieces[n + 1]].find(item => item && "stage" in item && item.stage.caption === piece.stage.caption);
          const explanation = "stage" in piece && neighbor && "stage" in neighbor ? distinctMeaning(piece.stage, neighbor.stage) : null;
          const stageReadings = "stage" in piece ? readings.flatMap(y => y.segments.filter(s =>
            piece.stages.some(stage => stage.yearLinks.some(link => link.year === y.year && link.startInstant === s.start && link.endExclusiveInstant === s.end)))) : [];
          const luck = [...new Set(stageReadings.flatMap(s => s.luck ? [s.luck] : []))];
          const examples = annualDomains.flatMap(domain => {
            const first = stageReadings[0]?.passages[domain];
            return first && stageReadings.every(s => s.passages[domain]?.heading === first.heading) ? [first.heading] : [];
          });
          return <li key={piece.key} data-state={"stage" in piece ? piece.stage.state : "gap"}>
          {"stage" in piece ? <button type="button" onClick={() => onOpenPeriods(`${date(piece.at)}至${date(piece.end)}前 · ${piece.stage.caption}`, piece.stages.flatMap(stage => stage.yearLinks))}>
            <span>{date(piece.at)}—{date(piece.end)}前</span>
            <strong>{piece.stage.caption}{luck.length > 0 && ` · ${luck.join("、")}大运`}</strong>
            {(explanation || examples[0]) && <span className="reading-stage-example">{explanation || examples[0]}</span>}
            <small>查看这一阶段{piece.stage.startYear !== piece.stages.at(-1)!.endYear ? `的逐年解读` : `的 ${piece.stage.startYear} 年解读`} →</small>
          </button> : <div><span>{piece.gap.year}年</span><strong>结果缺口</strong><small>{piece.gap.message}</small></div>}
        </li>; })}
      </ol>
      {pieces.length > 3 ? <button className="reading-main-route-expand" type="button" aria-expanded={expanded}
        onClick={() => setExpanded(value => !value)}>{expanded ? "收起其余阶段" : `展开其余 ${pieces.length - 3} 个阶段与缺口`}</button> : null}
    </> : null}
    {model.nextTurningPoint && turnDate ? <p className="reading-main-route-turn"><strong>下一阶段约从 {turnDate.slice(0, 4)} 年 {Number(turnDate.slice(5, 7))} 月开始</strong>
      <button type="button" onClick={() => onOpenPeriods("转折前后", [model.nextTurningPoint!.before, model.nextTurningPoint!.after])}>查看转折前后</button></p>
      : model.status === "ready" && !annualRows ? <p className="reading-main-route-note">所选范围内未记录进一步的判断转折。</p> : null}
    {model.range.coverageNote ? <p className="reading-main-route-note">{model.range.coverageNote}</p> : null}
    {range === "year" ? <details className="reading-more-methods"><summary>更多读法</summary>{controlsAndEvidence}{moreReadings}</details>
      : controlsAndEvidence}
  </section>;
}
