import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import type { ResearchNoteRecord, RevisionRecord } from "@hakimi/contracts";
import { buildReadingTimeUncertainty, queryReadingExplanation, readReadingExplanationIndex, readingExplanationSearchQuery, annualReadingOpening,
  type ReadingConclusion, type ReadingExplanationIndex, type ReadingExplanationQuery, type ReadingExplanationTopic,
  type ReadingTimeUncertainty } from "../lib/reading-explanation-index";
import { decodeReadingReportBundle } from "../lib/local-reading-report-bundle";
import { isPackedReadingSnapshot, unpackReadingSnapshot } from "../lib/local-reading-snapshot-codec";
import { LOCAL_READING_SNAPSHOT_TAG } from "../lib/local-reading-record";
import { SCOPED_READING_REPORT_TAG } from "../lib/scoped-reading-report";
import { MAIN_ROUTE_READING_REPORT_TAG } from "../lib/main-route-reading-report";
import { frozenPlainConditionText, supportsFrozenPlainConditions } from "../lib/plain-reading-condition";
import { safeVisibleErrorMessage } from "../lib/visible-text";
import { readReadingNavigation, readingNavigationIdentity, readingTopicSelection, writeReadingNavigation,
  readReadingOverviewNavigation, writeReadingOverviewNavigation, type ReadingOverviewDetail, type ReadingOverviewNavigation } from "../lib/reading-navigation-context";
import { buildMainRouteReading, type MainRouteReading } from "../lib/main-route-reading";
import type { LocalAnnualOutlook } from "../lib/local-annual-outlook";
import type { LocalReadingTimeline } from "../lib/local-reading-timeline";
import { ReadingMainRouteCard } from "./reading-main-route-card";
import { useYearDeskSelection } from "./reading-year-desk";
import { ReadingYearsReview, reviewScope, type ReviewSelection } from "./reading-years-review";
import type { PreviousYearReader } from "../lib/reading-previous-year";
import { YearEventDrafts } from "./reading-year-event";
import { ReadingAnnualBasis } from "./reading-annual-basis";
import { PersonalGuide } from "./reading-personal-guide";
import { ReadingYearPicker } from "./reading-year-picker";
import { matchesReadingStage } from "../lib/reading-stage-groups";
import { AppLink } from "../lib/router";
import { periodHistoryIdentity, readPeriodStep, writePeriodStep, type ReadingPeriodStep } from "../lib/reading-period-history";
import { readRelationshipYear, type ReadingTimeSource, type RelationshipYearReading } from "../lib/reading-relationship-year";
import { ReadingPeachMonths, ReadingRelationshipPeriod, ReadingRelationshipMonth } from "./reading-relationship-period";
import { ReadingBranchGuide } from "./reading-branch-guide";
import { ReadingPlainSummaryCard } from "./reading-plain-summary-card";
import { ReadingMonthPreview } from "./reading-month-preview";
import { ReadingMonthChooser } from "./reading-month-chooser";
import { readingMonthNavigation } from "../lib/reading-month-navigation";
import { ReadingGlossaryHelp } from "./reading-glossary-text";
import { freezeCalendarSelection, type CalendarSelection } from "../lib/reading-calendar-selection";
import "./reading-explanation-workbench.css";
import "./reading-plain-summary.css";

export interface ReadingNavigationSelection {
  calendar?: CalendarSelection;
  topic: ReadingExplanationTopic; year?: number; comparisonYear?: number; branchId?: string; monthId?: string; isReady: boolean;
}
export interface MainRouteSaveSelection { model: MainRouteReading | null; isReady: boolean }
interface Props {
  index: ReadingExplanationIndex; revision: RevisionRecord; records: ResearchNoteRecord[];
  example?: boolean;
  chartTopics?: ReactNode;
  outlookChoice?: { year: number };
  timeReadingSource?: ReadingTimeSource;
  onTimeUncertaintyChange?: (value: ReadingTimeUncertainty) => void;
  onRequestYear?: (year: number, span?: number) => void; monthsLoading?: boolean; loading?: boolean;
  previousYearReader?: PreviousYearReader;
  onSelectionChange?: (selection: ReadingNavigationSelection) => void;
  onMainRouteSelectionChange?: (selection: MainRouteSaveSelection) => void;
  saveScopeAction?: ReactNode;
  saveMainRouteAction?: ReactNode;
  mainRouteSource?: { caseName: string; annual: LocalAnnualOutlook | null; timeline: LocalReadingTimeline | null; includeHour: boolean; canEdit?: boolean };
}
const topics: { id: ReadingExplanationTopic; label: string }[] = [
  { id: "summary", label: "一页摘要" }, { id: "career", label: "事业发展" }, { id: "wealth", label: "收入与开支" },
  { id: "relationship", label: "感情与婚姻" }, { id: "year_comparison", label: "年份对照" }, { id: "month", label: "关键月份" },
  { id: "uncertainty", label: "出生时间" }, { id: "report_comparison", label: "对照旧报告" }
];
const formatTime = (value: string) => new Date(Date.parse(value) + 8 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");
export const readingMonthOptionLabel = (item: ReadingConclusion) => item.scope.startInstant && item.scope.endExclusiveInstant
  && Number.isFinite(Date.parse(item.scope.startInstant)) && Number.isFinite(Date.parse(item.scope.endExclusiveInstant))
  ? `${formatTime(item.scope.startInstant)}—${formatTime(item.scope.endExclusiveInstant)}前 · ${item.label}` : item.label;
export const readingConclusionScopeText = (item: ReadingConclusion) => item.scope.level === "natal" ? "本命整体倾向，不对应某个确定事件"
  : !item.scope.startInstant || !item.scope.endExclusiveInstant || !Number.isFinite(Date.parse(item.scope.startInstant)) || !Number.isFinite(Date.parse(item.scope.endExclusiveInstant))
    ? "当时未记录完整起止范围，不能补猜日期。"
    : `${formatTime(item.scope.startInstant)}起至${formatTime(item.scope.endExclusiveInstant)}前（北京时间）；${item.scope.branchId === "forward" ? "顺行路径" : item.scope.branchId === "backward" ? "逆行路径" : "已确定路径"}`;
const list = (items: readonly string[], empty: string) => items.length ? <ul>{items.map((text, i) => <li key={i}>{text}</li>)}</ul> : <p>{empty}</p>;
const logicalId = (id: string) => id.slice(id.indexOf("/") + 1);
type RouteDetail = ReadingOverviewDetail & { label?: string };
function periodQuery(step: ReadingPeriodStep): ReadingExplanationQuery {
  return { topic: step.view === "overview" ? "summary" : "relationship", year: step.year, branchId: step.branch };
}
const restoredRouteDetail = (detail?: ReadingOverviewDetail): RouteDetail | null => detail
  ? { ...detail, label: detail.kind === "turn" ? "转折前后" : detail.kind === "stage" ? "所选阶段" : undefined } : null;

function Evidence({ index, conclusion }: { index: ReadingExplanationIndex; conclusion: ReadingConclusion }) {
  const [open, setOpen] = useState(false);
  const ruleOnlySourceIds = [...new Set(conclusion.evidence.ruleApplications.flatMap(rule => rule.sourceIds))]
    .filter(id => !conclusion.evidence.citations.includes(id));
  return <details className="reading-explanation-evidence" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>查看依据 · {conclusion.label}</summary>
    {open ? <div>
      <h4>本盘事实</h4>{list(conclusion.evidence.facts, "这一项没有额外列出计算事实；不从其他领域借用事实。")}
      <h4>采用规则</h4>{conclusion.evidence.ruleApplications.length ? conclusion.evidence.ruleApplications.map((rule, i) => {
        const limits = rule.limitations.map(raw => supportsFrozenPlainConditions(conclusion.sourceVersions)
          && supportsFrozenPlainConditions(index.sourceSnapshot.sourceVersions) ? frozenPlainConditionText(rule.ruleId, raw) : raw);
        const annotated = limits.some((text, n) => text !== rule.limitations[n]);
        return <div key={`${rule.ruleId}-${i}`}>
        <strong>{rule.title}</strong><p>{rule.decision}</p>{list(rule.support, "此规则没有可单列的支持事实。")}
        {rule.limitations.length ? <><p>{annotated ? "当前辅助解释 · 本项条件与禁止推断：" : "本项限制（原字句，不是实际发生的结论）："}</p>{list(limits, "")}
          {annotated ? <details><summary>查看规则限制原字句</summary>{list(rule.limitations, "")}</details> : null}</> : null}
      </div>; }) : <p>{conclusion.origin === "personal" ? "个人原文，不作自动规则背书。" : "未保存逐句的规则映射，不能把规则名称当作已经证明。"}</p>}
      <h4>支持与限制</h4>{list(conclusion.evidence.support, "未单列进一步支持。")}{list(conclusion.evidence.limits, "仍限于原报告所列条件。")}
      <h4>适用范围</h4><p>{readingConclusionScopeText(conclusion)}</p><p>{conclusion.origin === "personal" ? "已采用个人原文" : conclusion.origin === "contextual" ? "包含已确认生活背景" : "本地规则解释"}</p>
      <h4>尚未确定</h4>{list(conclusion.evidence.unknowns, "没有新增的未定项；上述条件和范围仍然适用，事件并非已证实。")}
      {conclusion.evidence.citations.length ? <><h4>相关原文</h4>{conclusion.evidence.citations.map(id => {
        const source = index.sources.find(item => item.id === id)!;
        return <blockquote key={id}><p>{source.excerpt}</p><cite>{/^https?:\/\//u.test(source.url) ? <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a> : source.title} · {source.locator}</cite><p>{source.interpretation}</p></blockquote>;
      })}<p>原文关联不等于它已经证明整句现代生活解释；不把“有引用”当成语义验证。</p></> : null}
      {ruleOnlySourceIds.length ? <details><summary>查看规则级来源</summary>
        <p>以下说明所采用规则的出处，不属于本条生活解释的逐句验证。</p>
        {ruleOnlySourceIds.map(id => {
          const source = index.sources.find(item => item.id === id);
          return source ? <blockquote key={id}><p>{source.excerpt}</p><cite>{/^https?:\/\//u.test(source.url)
            ? <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a> : source.title} · {source.locator}</cite><p>{source.interpretation}</p></blockquote>
            : <p key={id}>原规则记录了来源编号 {id}；这份索引当时未保存对应材料，未用新版材料补写。</p>;
        })}
      </details> : null}
      <details><summary>当时的版本与来源编号</summary><p>生成：{formatTime(index.generatedAt)}；报告：{index.sourceSnapshot.reportVersion}</p>
        {list(conclusion.sourceSubjects, "未单列来源编号。")}{list(conclusion.sourceVersions, "未单列版本。")}</details>
    </div> : null}
  </details>;
}
export { Evidence as ReadingConclusionEvidence };

function AnnualConclusion({ index, item, annual, monthLinks, children }: { index: ReadingExplanationIndex; item: ReadingConclusion; annual?: LocalAnnualOutlook | null; monthLinks?: ReactNode; children?: ReactNode }) {
  const { text: meaning, usesOriginal: useOriginalText } = annualReadingOpening(item);
  const condition = item.origin === "personal" ? "请结合记录时的情况阅读。"
    : item.domain === "wealth" || item.domain === "relationship" ? null
    : item.evidence.facts.includes("同时保留较长期的压力背景，不能只读眼前有利作用。") ? "之前遇到的难处，这段时间可能还在。"
      : null;
  return <>
    <p className="reading-summary-explanation" tabIndex={-1}>{meaning}</p>
    {monthLinks}
    {item.scope.startInstant && Number.isFinite(Date.parse(item.scope.startInstant)) &&
      <p className="reading-explanation-scope">从 {formatTime(item.scope.startInstant).slice(0, 10)} 起的这段时间</p>}
    {condition && <p className="reading-explanation-limit">{condition}</p>}
    <PersonalGuide index={index} item={item} annual={annual} />
    {item.scope.level === "year" && <ReadingAnnualBasis index={index} conclusion={item}>{children}</ReadingAnnualBasis>}
    <details><summary>{useOriginalText ? "查看这段的依据" : "读这段的原文与依据"}</summary>
      <p className="reading-explanation-scope">{readingConclusionScopeText(item)}</p>
      {!useOriginalText && <p className="reading-explanation-original">{item.text}</p>}
      <ReadingGlossaryHelp text={`${item.label} ${item.text}`} />
      <Evidence index={index} conclusion={item} />
    </details>
  </>;
}

export function ReadingExplanationWorkbench(props: Props) {
  const identity = readingNavigationIdentity(props.index, props.revision) ?? `unmatched:${props.revision.id}`;
  return <YearEventDrafts key={JSON.stringify([identity, !!props.example])}>
    <ReadingExplanationContent {...props} />
  </YearEventDrafts>;
}

function ReadingExplanationContent({ index: liveIndex, revision, records, example = false, chartTopics, outlookChoice, timeReadingSource, onTimeUncertaintyChange, onRequestYear, onSelectionChange, onMainRouteSelectionChange, saveScopeAction, saveMainRouteAction, mainRouteSource, monthsLoading, loading = false, previousYearReader }: Props) {
  const componentId = useId();
  const periodIdentity = periodHistoryIdentity(revision, example);
  const [step, setStep] = useState(() => timeReadingSource ? readPeriodStep(periodIdentity) : null);
  const [yearRequest, setYearRequest] = useState<{ year: number; index: ReadingExplanationIndex; previous: RelationshipYearReading | null } | null>(null);
  const index = yearRequest?.index ?? liveIndex;
  const [query, setBaseQuery] = useState<ReadingExplanationQuery>(() => step ? periodQuery(step)
    : loading || example ? { topic: "summary" } : readReadingNavigation(index, revision));
  const [navigationRestored, setNavigationRestored] = useState(!!step || example || !loading);
  const [overview, setOverview] = useState<ReadingOverviewNavigation>(() => example || step?.originYear != null ? { view: "main", range: "year" } : readReadingOverviewNavigation(index, revision));
  function setQuery(next: ReadingExplanationQuery) {
    if (step) {
      writePeriodStep(periodIdentity, null, "replace");
      setStep(null);
    }
    setYearRequest(null);
    setBaseQuery(next);
  }
  const currentYear = new Date().getFullYear();
  const previousStageWindow = useRef<{ range: "three_years" | "ten_years"; year?: number } | null>(null);
  const [routeDetail, setRouteDetail] = useState<RouteDetail | null>(() => restoredRouteDetail(overview.detail));
  // Loading another year's month index can temporarily remove the overview.
  // Keep the selection here, bound to the overview's case, branch and range.
  const [reviewSelection, setReviewSelection] = useState<ReviewSelection>();
  // This component is keyed by the reader's revision, unlike the annual
  // card which temporarily disappears during an asynchronous change of year.
  const deskSelection = useYearDeskSelection();
  const routeDetailRef = useRef<HTMLElement>(null);
  const detailTrigger = useRef<HTMLElement | null>(null);
  const mainReturn = useRef<{ query: ReadingExplanationQuery; overview: ReturnType<typeof readReadingOverviewNavigation>;
    detail: RouteDetail | null; scrollY: number; trigger: HTMLElement | null; domain?: ReadingExplanationTopic } | null>(null);
  const restoreMainPosition = useRef(false);
  useLayoutEffect(() => {
    if (!loading && routeDetail && routeDetailRef.current) {
      routeDetailRef.current.focus({ preventScroll: true });
      routeDetailRef.current.scrollIntoView?.({ block: "start", behavior: "instant" });
    }
  }, [routeDetail, loading]);
  const restoredMonthYear = useRef(query.topic === "month" ? query.year : undefined);
  useEffect(() => {
    if (!loading && !navigationRestored) {
      const restored = readReadingNavigation(index, revision);
      restoredMonthYear.current = restored.topic === "month" ? restored.year : undefined;
      setQuery(restored);
      setOverview(readReadingOverviewNavigation(index, revision));
      setRouteDetail(restoredRouteDetail(readReadingOverviewNavigation(index, revision).detail));
      setNavigationRestored(true);
    }
  }, [index, revision, loading, navigationRestored]);
  useEffect(() => {
    if (navigationRestored && restoredMonthYear.current && onRequestYear) {
      const year = restoredMonthYear.current;
      restoredMonthYear.current = undefined;
      onRequestYear(year);
    }
  }, [onRequestYear, navigationRestored]);
  const [question, setQuestion] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The visible month is not a saved topic. Only a concrete conclusion ID
  // selected by the reader may enter the existing scope-save contract.
  const [monthAnchor, setMonthAnchor] = useState<string>();
  const resultRef = useRef<HTMLDivElement>(null);
  const workbenchRef = useRef<HTMLElement>(null);
  const pendingYearFocus = useRef<{ year: number; control: string; trigger: Element; top: number } | null>(null);
  const returnPoint = useRef<{ revisionId: string; conclusionId: string; scrollY: number; trigger: HTMLButtonElement; topic: ReadingExplanationTopic } | null>(null);
  const pendingFocus = useRef<"open" | "return" | "topic" | "chapter" | "review" | null>(null);
  const periodFocus = useRef<"overview" | "year" | null>(step && step.view !== "month" ? step.view : null);
  function visitPeriod(next: ReadingPeriodStep) {
    pendingFocus.current = null;
    returnPoint.current = null;
    restoreMainPosition.current = false;
    setYearRequest(null);
    setSelectedId(null);
    setRouteDetail(null);
    setNavigationRestored(true);
    if (next.originYear !== null) setOverview({ view: "main", range: "year" });
    setBaseQuery(periodQuery(next));
    setStep(next);
    periodFocus.current = next.view === "month" ? null : next.view;
    if (timeReadingSource?.requestedYear !== next.year) onRequestYear?.(next.year);
  }
  const restorePeriod = useRef(visitPeriod);
  useLayoutEffect(() => { restorePeriod.current = visitPeriod; });
  const hasTimeSource = Boolean(timeReadingSource);
  useEffect(() => {
    if (!hasTimeSource) return;
    const restore = () => {
      const stored = readPeriodStep(periodIdentity);
      if (stored) restorePeriod.current(stored);
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [periodIdentity, hasTimeSource]);
  const periodBranch = useMemo(() => {
    if (query.topic !== "relationship" || !query.year) return undefined;
    if (query.branchId) return query.branchId;
    const branches = new Set(index.conclusions.filter(item => item.domain === "relationship" && item.scope.year === query.year)
      .map(item => item.scope.branchId));
    return branches.size === 1 ? [...branches][0] ?? undefined : undefined;
  }, [index, query.topic, query.year, query.branchId]);
  const relationshipYear = useMemo(() => query.year && periodBranch
    ? readRelationshipYear(revision, timeReadingSource, query.year, periodBranch) : null,
    [revision, timeReadingSource, query.year, periodBranch]);
  const visibleRelationshipYear = yearRequest ? yearRequest.previous : relationshipYear;
  const targetReady = useMemo(() => yearRequest && periodBranch && !loading
    && liveIndex.conclusions.some(item => item.domain === "relationship" && item.scope.year === yearRequest.year && item.scope.branchId === periodBranch)
    && readRelationshipYear(revision, timeReadingSource, yearRequest.year, periodBranch)?.monthsStatus === "ready",
    [yearRequest, periodBranch, loading, liveIndex, revision, timeReadingSource]);
  useEffect(() => {
    if (!yearRequest || !targetReady || step?.view !== "year") return;
    const next: ReadingPeriodStep = { ...step, year: yearRequest.year, segmentStart: undefined };
    writePeriodStep(periodIdentity, next, "replace");
    restorePeriod.current(next);
  }, [yearRequest, targetReady, step, periodIdentity]);
  function returnOnePeriod() {
    if (!step || step.view === "overview") return;
    const parent: ReadingPeriodStep | null = step.view === "month"
      ? { view: "year", year: step.year, originYear: step.originYear, branch: step.branch, segmentStart: step.segmentStart }
      : step.originYear !== null ? { view: "overview", year: step.originYear, originYear: step.originYear, branch: step.branch } : null;
    if (!parent) return;
    if (readPeriodStep(periodIdentity)?.view === step.view && window.history.length > 1) window.history.back();
    else {
      writePeriodStep(periodIdentity, parent, "replace");
      visitPeriod(parent);
    }
  }
  const [oldId, setOldId] = useState("");
  const [oldResult, setOldResult] = useState<{ key: string; index: ReadingExplanationIndex | null; reading: string } | null>(null);
  const [oldError, setOldError] = useState("");
  const [timeState, setTimeState] = useState<"idle" | "busy">("idle");
  const [timeError, setTimeError] = useState("");
  const reports = records.filter(record => record.tags.includes(LOCAL_READING_SNAPSHOT_TAG)
    && !record.tags.includes(SCOPED_READING_REPORT_TAG) && !record.tags.includes(MAIN_ROUTE_READING_REPORT_TAG));
  const oldRecord = reports.find(record => record.id === oldId);
  const oldKey = oldRecord ? `${oldRecord.id}:${oldRecord.editVersion}:${oldRecord.body}` : "";
  useEffect(() => {
    if (!oldRecord) return;
    let current = true;
    setOldError("");
    void (async () => {
      const text = isPackedReadingSnapshot(oldRecord.body) ? await unpackReadingSnapshot(oldRecord.body) : oldRecord.body;
      const bundle = await decodeReadingReportBundle(text);
      let savedIndex: ReadingExplanationIndex | null = null;
      try {
        savedIndex = bundle ? readReadingExplanationIndex(bundle.archive) : null;
        if (savedIndex && (oldRecord.anchor.kind !== "revision" || savedIndex.sourceSnapshot.caseId !== oldRecord.caseId
          || savedIndex.sourceSnapshot.revisionId !== oldRecord.anchor.revisionId || savedIndex.sourceSnapshot.reportVersion !== bundle!.version
          || Date.parse(savedIndex.generatedAt) > Date.parse(oldRecord.createdAt))) throw new Error("旧报告的案例、修订、版本或生成时间未能对应，未用于来源对照；原文仍保留。");
      } catch (reason) {
        savedIndex = null;
        if (current) setOldError(safeVisibleErrorMessage(reason, "旧报告依据索引未能对应，原文仍保留。"));
      }
      if (current) setOldResult({ key: oldKey, index: savedIndex, reading: bundle?.reading ?? text });
    })().catch(reason => { if (current) setOldError(safeVisibleErrorMessage(reason, "旧报告未能打开，原记录保留。")); });
    return () => { current = false; };
  }, [oldRecord, oldKey]);
  const previous = oldResult?.key === oldKey ? oldResult : null;
  const answer = useMemo(() => queryReadingExplanation(index, { ...query, previousIndex: previous?.index }), [index, query, previous]);
  const mainVisible = Boolean(mainRouteSource && answer.topic === "summary" && overview.view === "main");
  // An explicit year choice in the time strip follows the annual overview.
  // Background requests, a multi-year window and an open passage own their
  // own dates; none should silently replace the sentence being read.
  const lastOutlookChoice = useRef(outlookChoice);
  useLayoutEffect(() => {
    if (!outlookChoice || lastOutlookChoice.current === outlookChoice) return;
    lastOutlookChoice.current = outlookChoice;
    if (!mainVisible || overview.range !== "year" || routeDetail || !navigationRestored) return;
    if (step?.view === "overview") {
      writePeriodStep(periodIdentity, null, "replace");
      setStep(null);
    }
    setBaseQuery({ topic: "summary", year: outlookChoice.year, branchId: query.branchId });
  }, [outlookChoice, mainVisible, overview.range, routeDetail, navigationRestored, step, periodIdentity, query.branchId]);
  const origin = overview.fromMain;
  const dashboardReturn = origin && origin.domain === query.topic && origin.domainYear === query.year && origin.branchId === query.branchId
    && answer.conclusions.some(item => item.origin === "calculated" && item.scope.level === "year" && item.domain === origin.domain
      && item.scope.year === origin.domainYear && item.scope.branchId === origin.branchId) ? origin : null;
  const mainRouteResult = useMemo(() => { try { return { value: mainRouteSource ? buildMainRouteReading({ revision, annual: mainRouteSource.annual,
    timeline: mainRouteSource.timeline, includeHour: mainRouteSource.includeHour, explanationIndex: index,
    selectedYear: query.year ?? (overview.range === "year" ? currentYear : undefined), range: overview.range,
    branchId: query.branchId === "locked" || query.branchId === "forward" || query.branchId === "backward" ? query.branchId : undefined }) : null, error: null };
    } catch (reason) { return { value: null, error: safeVisibleErrorMessage(reason, "当前人物与走势来源未能对应，请重新打开这份资料。") }; } },
  [revision, mainRouteSource?.annual, mainRouteSource?.timeline, mainRouteSource?.includeHour, index, query.year, query.branchId, overview.range, currentYear]);
  const mainRoute = mainRouteResult.value;
  const reviewYear = mainRoute && reviewSelection?.scope === reviewScope(mainRoute, example) ? reviewSelection.year : undefined;
  useLayoutEffect(() => {
    // Invalidate a confirmation before the changed selection becomes interactive.
    onMainRouteSelectionChange?.({ model: mainVisible ? mainRoute : null,
      isReady: mainVisible && navigationRestored && !loading && mainRoute?.status === "ready" });
  }, [onMainRouteSelectionChange, mainRoute, mainVisible, navigationRestored, loading]);
  const validRouteDetail = routeDetail && mainRoute?.status === "ready"
    && routeDetail.year >= mainRoute.range.startYear! && routeDetail.year <= mainRoute.range.endYear!
    && (routeDetail.kind === "year" ? index.conclusions.some(item => item.scope.level === "year"
      && item.scope.year === routeDetail.year && item.scope.branchId === mainRoute.selectedBranchId) : (routeDetail.kind === "turn"
      ? mainRoute.turningPoints.some(point => routeDetail.periods?.length === 2
        && [point.before, point.after].every((link, n) => link.year === routeDetail.periods![n]!.year
          && link.startInstant === routeDetail.periods![n]!.startInstant && link.endExclusiveInstant === routeDetail.periods![n]!.endExclusiveInstant))
      : matchesReadingStage(mainRoute, routeDetail.periods)))
    ? routeDetail : null;
  useLayoutEffect(() => {
    if (!mainVisible || loading || !restoreMainPosition.current || !mainReturn.current) return;
    const previous = mainReturn.current;
    restoreMainPosition.current = false;
    const target = previous.trigger?.isConnected ? previous.trigger
      : (previous.domain && workbenchRef.current?.querySelector<HTMLElement>(`[data-reading-domain="${previous.domain}"] .reading-annual-opening`))
        || workbenchRef.current?.querySelector<HTMLElement>(".reading-annual-domains button, .reading-route-detail, .reading-main-route-primary");
    target?.focus({ preventScroll: true });
    window.scrollTo({ top: previous.scrollY, behavior: "instant" });
  }, [mainVisible, loading, routeDetail]);
  useLayoutEffect(() => {
    if (!periodFocus.current || !step || loading || yearRequest || step.view === "month") return;
    const reader = workbenchRef.current;
    const line = step.view === "overview"
      ? reader?.querySelector<HTMLElement>('[data-reading-domain="relationship"] .reading-annual-opening')
      : [...(reader?.querySelectorAll<HTMLElement>("article[data-period-start]") ?? [])]
        .find(article => !step.segmentStart || article.dataset.periodStart === step.segmentStart)?.querySelector<HTMLElement>(".reading-summary-explanation");
    if (!line) return;
    periodFocus.current = null;
    line.focus({ preventScroll: true });
    line.scrollIntoView?.({ block: "center", behavior: "instant" });
    // A browser Back after reload can restore the previous scroll offset after React commits.
    // Only correct that offset while the exact returning sentence still holds focus.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!line.isConnected || document.activeElement !== line) return;
      const rect = line.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) line.scrollIntoView?.({ block: "center", behavior: "instant" });
    }));
  }, [step, loading, yearRequest, mainVisible, answer, index]);
  const selectedMonthId = answer.topic === "month" && selectedId && index.conclusions.some(item => item.stableId === selectedId && item.scope.level === "month")
    ? selectedId : query.monthId;
  const calendar = useMemo(() => onSelectionChange && relationshipYear && periodBranch && !yearRequest
    ? freezeCalendarSelection(revision, relationshipYear, periodBranch, step?.view === "month" ? step.monthStart : undefined) : undefined,
    [onSelectionChange, relationshipYear, periodBranch, yearRequest, revision, step]);
  useLayoutEffect(() => {
    onSelectionChange?.({ topic: answer.topic, year: query.year, comparisonYear: query.comparisonYear, calendar,
      branchId: calendar?.branchId ?? query.branchId, monthId: selectedMonthId,
      isReady: !mainVisible && navigationRestored && !loading && !yearRequest && (step?.view !== "month" || calendar?.range === "month")
        && !(relationshipYear?.monthsStatus === "loading") && answer.status === "answered" && !(answer.topic === "month" && monthsLoading) });
  }, [onSelectionChange, answer.topic, answer.status, query.year, query.comparisonYear, query.branchId, selectedMonthId, loading, monthsLoading, navigationRestored, mainVisible, step, yearRequest, calendar, relationshipYear?.monthsStatus]);
  useEffect(() => {
    if (!example && !loading && navigationRestored) writeReadingNavigation(index, revision, { ...query, topic: answer.topic });
  }, [index, revision, query, answer.topic, loading, navigationRestored, example]);
  useEffect(() => {
    if (!example && mainRouteSource && !loading && navigationRestored) writeReadingOverviewNavigation(index, revision,
      { ...overview, detail: routeDetail ? { kind: routeDetail.kind, year: routeDetail.year, periods: routeDetail.periods } : undefined });
  }, [index, revision, overview, routeDetail, loading, navigationRestored, Boolean(mainRouteSource), example]);
  const years = [...new Set(index.conclusions.flatMap(item => item.scope.year === null ? [] : [item.scope.year]))].sort((a, b) => a - b);
  function requestYear(year: number) {
    const trigger = document.activeElement;
    pendingYearFocus.current = trigger?.closest(".reading-year-picker, .year-desk-sequence")
      ? { year, control: trigger.getAttribute("aria-label") ?? "sequence", trigger, top: window.scrollY } : null;
    onRequestYear?.(year);
  }
  useLayoutEffect(() => {
    const pending = pendingYearFocus.current;
    if (!pending || loading) return;
    const active = document.activeElement;
    if (pending.year !== query.year || (active !== pending.trigger && active !== document.body)) {
      pendingYearFocus.current = null;
      return;
    }
    // The first render can still show the old index and the original button.
    // Only restore focus after the requested year has replaced that button.
    if (active === pending.trigger || !index.conclusions.some(item => item.scope.year === pending.year)) return;
    const reader = workbenchRef.current;
    const control = pending.control === "sequence" ? reader?.querySelector<HTMLElement>(".year-desk-sequence [aria-current]")
      : [...(reader?.querySelectorAll<HTMLElement>(".reading-year-picker :is(select,button)") ?? [])]
        .find(item => item.getAttribute("aria-label") === pending.control);
    const picker = reader?.querySelector<HTMLElement>(".reading-year-picker select");
    if (!control && !picker) return;
    pendingYearFocus.current = null;
    control?.focus({ preventScroll: true });
    if (document.activeElement === document.body) picker?.focus({ preventScroll: true });
    if (window.scrollY !== pending.top) window.scrollTo({ top: pending.top, behavior: "instant" });
  }, [loading, query.year, index, mainRoute]);
  const branches = [...new Set(index.conclusions.flatMap(item => item.scope.branchId ? [item.scope.branchId] : []))];
  const summaryItems = answer.conclusions;
  const selected = selectedId ? index.conclusions.find(item => item.stableId === selectedId) : null;
  useLayoutEffect(() => {
    if (loading || !pendingFocus.current) return;
    if (pendingFocus.current === "topic" || pendingFocus.current === "chapter" || pendingFocus.current === "review") {
      const reader = workbenchRef.current;
      const annualDetail = query.year && answer.status === "answered" && ["career", "wealth", "relationship"].includes(answer.topic);
      let target: HTMLElement | null | undefined;
      if (pendingFocus.current === "review") {
        target = reader?.querySelector<HTMLElement>(".reading-review-start")
          ?? reader?.querySelector<HTMLElement>(".reading-main-route-heading h2, [role='alert']");
      } else if (pendingFocus.current === "chapter") {
        target = reader?.querySelector<HTMLElement>(".reading-main-route-heading h2, [role='alert']");
      } else if (!mainVisible && answer.topic === "summary") {
        target = reader?.querySelector<HTMLElement>(".reading-summary-group > h3");
      } else {
        target = reader?.querySelector<HTMLElement>(annualDetail || answer.topic === "month" ? ".reading-primary-selectors" : ".reading-navigation-heading") ?? reader;
      }
      if (!target) return;
      pendingFocus.current = null;
      if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView?.({ block: "start", behavior: "instant" });
    } else if (pendingFocus.current === "open" && selected) {
      const heading = resultRef.current?.querySelector<HTMLHeadingElement>("h3");
      if (!heading) return;
      pendingFocus.current = null;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView?.({ block: "start", behavior: "instant" });
    } else if (pendingFocus.current === "return" && !selected) {
      pendingFocus.current = null;
      const point = returnPoint.current;
      returnPoint.current = null;
      if (point?.revisionId === revision.id) {
        const article = [...(resultRef.current?.querySelectorAll<HTMLElement>("[data-reading-conclusion]") ?? [])]
          .find(element => element.dataset.readingConclusion === point.conclusionId);
        const trigger = point.trigger.isConnected ? point.trigger : article?.querySelector<HTMLButtonElement>(".reading-text-button");
        if (!trigger) return;
        trigger.focus({ preventScroll: true });
        window.scrollTo({ top: point.scrollY, behavior: "instant" });
      }
    }
  }, [selected, loading, revision.id, query, answer.status, answer.topic, mainVisible, mainRoute]);
  const monthNavigation = answer.topic === "month" ? readingMonthNavigation(query.year && answer.status === "answered"
    ? index.conclusions.filter(item => item.scope.level === "month" && item.scope.year === query.year
      && (!query.branchId || item.scope.branchId === query.branchId)) : [], selectedMonthId ?? monthAnchor,
    mainRouteSource?.annual?.revisionId === revision.id && mainRouteSource.annual.chartResultHash === revision.manifest.resultHash
      ? mainRouteSource.annual.years.find(item => item.year === query.year)?.dayunSegments : undefined) : null;
  const shown = selected ? [selected] : (!query.monthId && monthNavigation?.period?.items) || summaryItems;
  const compact = !selected && (answer.topic === "summary" || (answer.topic === "month" && !query.monthId));
  const openConclusion = (conclusion: ReadingConclusion, trigger: HTMLButtonElement) => {
    returnPoint.current = { revisionId: revision.id, conclusionId: conclusion.stableId, scrollY: window.scrollY, trigger, topic: answer.topic };
    pendingFocus.current = "open";
    setSelectedId(conclusion.stableId);
  };
  const choose = (topic: ReadingExplanationTopic, year?: number) => {
    const branch = mainRoute?.selectedBranchId;
    if (timeReadingSource && mainVisible && overview.range === "year" && topic === "relationship" && year
      && (branch === "forward" || branch === "backward" || branch === "locked")) {
      const original: ReadingPeriodStep = { view: "overview", originYear: year, year, branch };
      const next: ReadingPeriodStep = { ...original, view: "year" };
      if (writePeriodStep(periodIdentity, original, "replace")) writePeriodStep(periodIdentity, next, "push");
      visitPeriod(next);
      return;
    }
    if (mainVisible) mainReturn.current = { query: { ...query, year: query.year ?? mainRoute?.range.requestedStartYear ?? undefined,
      branchId: mainRoute?.selectedBranchId ?? query.branchId }, overview, detail: validRouteDetail,
      scrollY: window.scrollY, trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null, domain: topic };
    returnPoint.current = null; pendingFocus.current = "topic"; setSelectedId(null);
    setRouteDetail(null);
    if (topic === "summary") setOverview(previous => ({ ...previous, view: "natal" }));
    const from = mainVisible && mainRoute?.primaryYear ? { ...query, year: year ?? validRouteDetail?.year ?? reviewYear ?? mainRoute.primaryYear,
      branchId: mainRoute.selectedBranchId ?? query.branchId } : query;
    const next = readingTopicSelection(index, from, topic);
    setQuery(next);
    if (next.year && (topic === "month" || (topic === "relationship" && timeReadingSource && next.year !== timeReadingSource.requestedYear))) onRequestYear?.(next.year);
  };
  function openRelationshipMonth(item: ReadingConclusion, monthId: string) {
    const start = item.scope.startInstant, branch = item.scope.branchId;
    const month = visibleRelationshipYear?.months.find(entry => entry.id === monthId);
    if (!start || !item.scope.year || !month || (branch !== "locked" && branch !== "forward" && branch !== "backward")) return;
    const parent: ReadingPeriodStep = { view: "year", originYear: step?.originYear ?? null, year: item.scope.year, branch, segmentStart: start };
    const next: ReadingPeriodStep = { ...parent, view: "month", segmentStart: start, monthStart: month.startInstant };
    if (writePeriodStep(periodIdentity, parent, "replace")) writePeriodStep(periodIdentity, next, "push");
    visitPeriod(next);
  }

  const summaryLead = summaryItems.find(item => item.stableId.endsWith("/natal:pattern")) ?? summaryItems.find(item => item.domain === "natal");
  const summaryLife = summaryItems.find(item => item.domain !== "natal");
  const moreSummaryItems = summaryItems.filter(item => item !== summaryLead && item !== summaryLife);
  const summaryOverview = answer.topic === "summary" && !mainVisible ? <div className={`reading-summary-groups${mainRouteSource ? " reading-natal-chapters" : ""}`} hidden={Boolean(selected)}>
      <section className="reading-summary-group" aria-label="当前解释">
        <h3>{mainRouteSource?.caseName ? `${mainRouteSource.caseName}平时怎么做事` : "平时怎么做事"}</h3>
        {summaryLead ? <ReadingPlainSummaryCard index={index} conclusion={summaryLead} chapterHeading onOpen={trigger => openConclusion(summaryLead, trigger)} />
          : <p>这份解读还没有写到做事习惯。</p>}
      </section>
      <section className="reading-summary-group" aria-label="相关生活主题">
        {summaryLife ? <ReadingPlainSummaryCard index={index} conclusion={summaryLife} onOpen={trigger => openConclusion(summaryLife, trigger)} /> : <p>这份解读还没有写到其他生活话题。</p>}
      </section>
      <section className="reading-summary-group reading-summary-uncertainty" aria-label="待确定事项">
        {!index.sourceSnapshot.includeHour && <p>出生时间还没确定，依赖时辰的部分没有写进这份解读。</p>}
        <details><summary>这些话是根据什么说的？</summary>
          <p>解读使用的是填写的出生资料。</p>
          <p>具体年份和月份需要另选对应范围。</p>
          {branches.length > 1 ? <p>年度内容有多条路径，分别查看只表示阅读选择，不表示确认其中一条。</p> : null}
          {list(index.limitations, "未单列整体限制；每条结论的条件与未定项仍须分别核对。")}
          <button type="button" onClick={() => choose("uncertainty")}>查看出生时间的影响</button>
        </details>
      </section>
      {moreSummaryItems.length ? <details className="reading-summary-more"><summary>展开其余 {moreSummaryItems.length} 条摘要、条件与原文</summary>
        {moreSummaryItems.map(conclusion => <ReadingPlainSummaryCard key={conclusion.stableId} index={index} conclusion={conclusion}
          onOpen={trigger => openConclusion(conclusion, trigger)} />)}
      </details> : null}
    </div> : null;
  const detailPanel = validRouteDetail ? <section className="reading-route-detail" aria-label="所选年份原结论" ref={routeDetailRef} tabIndex={-1}>
      <h3>{validRouteDetail.label ?? `${validRouteDetail.year} 年重点`}</h3>
      {validRouteDetail.periods?.map((period, n) => {
        const stage = mainRoute?.stages.find(value => value.yearLinks.some(link => link.year === period.year
          && link.startInstant === period.startInstant && link.endExclusiveInstant === period.endExclusiveInstant));
        return <div key={period.startInstant}>
          <p>{validRouteDetail.kind === "turn" ? (n === 0 ? "变化前" : "变化后") : `${period.year} 年`} · {stage?.caption} · {stage?.topic}</p>
          <details><summary>排盘依据 · 规则切换时间</summary><p>{formatTime(period.startInstant)}起至{formatTime(period.endExclusiveInstant)}前（北京时间）</p>
            {stage && <><p>{stage.headline}</p><p>{stage.summary}</p></>}</details>
        </div>;
      })}
      {index.conclusions.filter(item => item.scope.level === "year"
        && item.scope.branchId === mainRoute?.selectedBranchId
        && (validRouteDetail.periods ? validRouteDetail.periods.some(period => item.scope.year === period.year
          && item.scope.startInstant === period.startInstant && item.scope.endExclusiveInstant === period.endExclusiveInstant)
          : item.scope.year === validRouteDetail.year))
        .map(item => <article key={item.stableId} data-route-conclusion={item.stableId}><h4>{item.label}</h4>
          <AnnualConclusion item={item} index={index} annual={mainRouteSource?.annual} /></article>)}
      <div className="reading-route-detail-actions">
        <button type="button" onClick={() => choose("month")}>看 {validRouteDetail.year} 年月份</button>
        <button type="button" onClick={() => {
          const trigger = detailTrigger.current?.isConnected ? detailTrigger.current
            : workbenchRef.current?.querySelector<HTMLButtonElement>(".reading-main-route-primary");
          setRouteDetail(null);
          trigger?.focus();
        }}>收起详情</button>
      </div>
    </section> : null;
  // The same interactive pillars must remain available from an annual reading,
  // a single topic and a month. Keep them outside the period history itself.
  const birthChart = chartTopics && <div id={`${componentId}-birth-chart`} tabIndex={-1} className="reading-birth-chart-target">
    {chartTopics}
  </div>;
  if (step?.view === "month") {
    const original = index.conclusions.find(item => item.domain === "relationship" && item.scope.level === "year"
      && item.scope.year === step.year && item.scope.branchId === step.branch && item.scope.startInstant === step.segmentStart);
    const month = relationshipYear?.months.find(entry => entry.startInstant === step.monthStart && original?.scope.endExclusiveInstant
      && entry.startInstant < original.scope.endExclusiveInstant && step.segmentStart < entry.endExclusiveInstant);
    const findingMonth = loading || timeReadingSource?.loading || timeReadingSource?.requestedYear !== step.year;
    return <section className="reading-explanation-workbench" ref={workbenchRef} aria-label="按问题阅读与查看依据">
      {month && relationshipYear ? <ReadingRelationshipMonth reading={relationshipYear} monthId={month.id}
        revision={revision} caseName={mainRouteSource?.caseName} branchId={periodBranch} originStart={step.segmentStart} onReturn={returnOnePeriod}>{saveScopeAction}</ReadingRelationshipMonth> : <>
        <p role="status">{timeReadingSource?.error || (findingMonth
          ? `正在找回 ${step.year} 年的这段流月。` : "这份报告里没有找到刚才选的月份。")}</p>
        <button type="button" onClick={returnOnePeriod}>回到这段感情原文</button>
      </>}
      {birthChart}
    </section>;
  }
  if (loading && !yearRequest) return <section className="reading-explanation-workbench" aria-label="按问题阅读与查看依据" aria-busy="true">
    <p role="status">正在核对所选年份与当前资料，完成后继续显示你刚才选择的专题。</p>
  </section>;
  const annualOverview = mainVisible && overview.range === "year" && Boolean(mainRoute);
  const annualTopic = Boolean(mainRouteSource && query.year && ["career", "wealth", "relationship"].includes(answer.topic));
  const focusedTopic = annualTopic || Boolean(mainRouteSource && monthNavigation);
  const natalChapter = Boolean(mainRouteSource && summaryOverview && !selected);
  const structureLink = mainRouteSource && !example && <AppLink href={`/cases/${encodeURIComponent(revision.caseId)}/revisions/${encodeURIComponent(revision.id)}?view=structure`}>看命盘依据</AppLink>;
  const topicMenu = <div className="reading-explanation-topics reading-primary-topics" aria-label="解读专题">
      {mainRouteSource ? <button type="button" aria-pressed={mainVisible} onClick={() => { setQuery({ ...query, topic: "summary", question: undefined });
        setOverview(previous => ({ ...previous, view: "main" })); setSelectedId(null); setRouteDetail(null); }}>综合走势</button> : null}
      {topics.slice(0, 6).map(topic => <button type="button" key={topic.id}
      aria-pressed={!mainVisible && answer.topic === topic.id && !selected} onClick={() => choose(topic.id)}>{mainRouteSource && topic.id === "summary" ? "本命理解" : topic.label}</button>)}</div>;
  const searchTools = <><form className="reading-explanation-question" onSubmit={event => {
      event.preventDefault(); returnPoint.current = null; pendingFocus.current = "topic"; setSelectedId(null);
      const next = readingExplanationSearchQuery(question, query.branchId); setQuery(next);
      if (next.year && queryReadingExplanation(index, next).topic === "month") onRequestYear?.(next.year);
    }}>
      <label htmlFor={`${componentId}-question`}>在这份报告中查找</label><div><input id={`${componentId}-question`} value={question} maxLength={500}
        onChange={event => setQuestion(event.target.value)} aria-describedby={`${componentId}-search-help`}
        placeholder={`例如：${years[0] ?? "某"}年收入、对照两个年份、关键月份`} /><button type="submit">查找报告</button></div>
      <p id={`${componentId}-search-help`}>输入年份或想看的事，比如“收入”。</p>
    </form>
    <details open={topics.slice(6).some(topic => topic.id === answer.topic) || undefined}>
      <summary>出生时间与旧报告</summary>
      <div className="reading-explanation-topics" aria-label="更多解读专题">{topics.slice(6).map(topic => <button type="button" key={topic.id}
        aria-pressed={answer.topic === topic.id && !selected} onClick={() => choose(topic.id)}>{topic.label}</button>)}</div>
    </details></>;
  function requestWindow(year: number | undefined, range: ReadingOverviewNavigation["range"]) {
    const annual = mainRouteSource?.annual;
    if (!year || !annual) return;
    const span = range === "ten_years" ? 10 : range === "three_years" ? 3 : 1;
    if (year < annual.startYear || Math.min(2100, year + span - 1) > annual.endYear) onRequestYear?.(year, span);
  }
  const personNavigation = mainRouteSource && <nav className="reading-person-navigation" aria-label="人物解读">
      <button type="button" disabled={!mainRouteSource.annual} aria-pressed={mainVisible && overview.range === "year" && (query.year ?? currentYear) === currentYear}
        onClick={() => {
          const year = currentYear;
          pendingFocus.current = "chapter";
          if (overview.range !== "year") previousStageWindow.current = { range: overview.range, year: query.year };
          setSelectedId(null); setRouteDetail(null);
          setOverview({ view: "main", range: "year" });
          setQuery({ topic: "summary", year, branchId: query.branchId }); onRequestYear?.(year);
        }}>看今年</button>
      <button type="button" aria-pressed={!mainVisible && answer.topic === "summary"} onClick={() => choose("summary")}>看懂自己</button>
      <button type="button" aria-pressed={mainVisible && overview.range !== "year"} onClick={() => {
        const last = previousStageWindow.current;
        pendingFocus.current = "chapter";
        setSelectedId(null); setRouteDetail(null);
        const year = overview.range === "year" ? last?.year ?? query.year : query.year;
        const range = overview.range === "year" ? last?.range ?? "three_years" : overview.range;
        setQuery({ topic: "summary", year, branchId: query.branchId });
        setOverview({ view: "main", range });
        requestWindow(year, range);
      }}>看阶段变化</button>
      {!annualOverview && !focusedTopic && structureLink}
    </nav>;
  return <section className={`reading-explanation-workbench${annualTopic ? " reading-annual-topic" : ""}`} ref={workbenchRef} tabIndex={-1} aria-label="按问题阅读与查看依据">
    {!annualOverview && !focusedTopic && !natalChapter && personNavigation}
    {mainVisible && mainRouteResult.error ? <p role="alert">{mainRouteResult.error}</p> : null}
    {mainVisible && mainRoute ? <ReadingMainRouteCard model={mainRoute} revision={revision} index={index} caseName={mainRouteSource!.caseName} range={overview.range} annual={mainRouteSource!.annual}
      deskSelection={deskSelection}
      onChooseWindow={(year, range) => {
        pendingFocus.current = "chapter";
        setSelectedId(null); setRouteDetail(null); setReviewSelection(undefined);
        setQuery({ topic: "summary", year, branchId: query.branchId });
        setOverview({ view: "main", range });
        if (range === "year") onRequestYear?.(year);
        else requestWindow(year, range);
      }}
      saveAction={saveMainRouteAction} example={example}
      onMonths={year => choose("month", year)}
      onReviewYears={onRequestYear && ((fromSelected = false) => {
        const year = Math.max(1900, (mainRoute.primaryYear ?? currentYear) - (fromSelected ? 0 : 2));
        pendingFocus.current = "review";
        setReviewSelection(undefined);
        setSelectedId(null); setRouteDetail(null);
        setQuery({topic: "summary", year, branchId: query.branchId});
        setOverview({view: "main", range: "three_years"});
        onRequestYear(year, 3);
      })}
      reviewYear={validRouteDetail?.year ?? reviewYear}
      review={overview.range !== "year" && !validRouteDetail && mainRoute.status === "ready" &&
        <ReadingYearsReview model={mainRoute} index={index} example={example} canRecord={mainRouteSource!.canEdit}
          monthsLoading={monthsLoading || loading} onRequestMonths={onRequestYear} previousYearReader={previousYearReader}
          onBrowseYear={onRequestYear && (year => {
            pendingFocus.current = "review";
            setReviewSelection(undefined);
            setQuery({topic: "summary", year, branchId: query.branchId});
            requestWindow(year, overview.range);
          })}
          selection={reviewSelection} onSelect={setReviewSelection} />}
      birthChartId={chartTopics ? `${componentId}-birth-chart` : undefined}
      editHref={mainRouteSource!.canEdit ? `/cases/${encodeURIComponent(revision.caseId)}/revisions/${encodeURIComponent(revision.id)}/revise` : undefined}
      canLoadYear={Boolean(onRequestYear)} moreReadings={annualOverview ? <>{topicMenu}{searchTools}{structureLink}</> : undefined}
      years={mainRouteSource!.annual?.years.map(year => year.year) ?? []}
      onRangeChange={range => { setOverview(previous => ({ ...previous, range })); setRouteDetail(null); requestWindow(query.year, range); }}
      onYearChange={year => {
        setQuery({ topic: "summary", year, branchId: query.branchId }); setRouteDetail(null);
        if (overview.range !== "year") requestWindow(year, overview.range);
        else if ((!example && timeReadingSource && year !== timeReadingSource.requestedYear) ||
          !mainRouteSource!.annual?.years.some(item => item.year === year)) requestYear(year);
      }}
      onBranchChange={branchId => { setQuery({ ...query, branchId }); setRouteDetail(null); }}
      onOpenDomain={choose}
      onOpenYear={(year, interval) => {
        detailTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setQuery({ topic: "summary", year: mainRoute.range.requestedStartYear ?? query.year ?? year, branchId: mainRoute.selectedBranchId ?? query.branchId });
        setOverview(previous => ({ ...previous, view: "main" })); setRouteDetail({ kind: interval ? "stage" : "year", year, periods: interval ? [{ year, ...interval }] : undefined });
        onRequestYear?.(year);
      }} onOpenPeriods={(label, periods) => {
        const first = periods[0]; if (!first) return;
        detailTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        // Detail coordinates are subordinate to the selected overview window.
        // Opening a one-year stage must not silently narrow a three-year view.
        setQuery({ topic: "summary", year: mainRoute.range.requestedStartYear ?? query.year ?? first.year, branchId: mainRoute.selectedBranchId ?? query.branchId });
        setOverview(previous => ({ ...previous, view: "main" }));
        setRouteDetail({ kind: label === "转折前后" ? "turn" : "stage", year: first.year, label, periods }); onRequestYear?.(first.year);
      }}>
      {detailPanel}
      {birthChart}
    </ReadingMainRouteCard> : null}
    {mainVisible && !mainRoute ? saveMainRouteAction : null}
    {mainRouteSource && summaryOverview}
    {!annualOverview && !focusedTopic && <h3 className="reading-navigation-heading" tabIndex={-1}>想先看什么</h3>}
    <div className={focusedTopic ? "reading-topic-toolbar" : undefined}>
    {focusedTopic && mainRouteSource?.caseName && <span className="reading-topic-person">{mainRouteSource.caseName}</span>}
    {!mainVisible && step?.view === "year" && step.originYear !== null
      ? <button type="button" className="reading-return-button" onClick={returnOnePeriod}><ArrowLeft size={15} aria-hidden="true" /> 回到报告里的感情原句</button>
      : !mainVisible && (mainReturn.current || dashboardReturn) ? <button type="button" className="reading-return-button" onClick={() => {
      const previous = mainReturn.current ?? (dashboardReturn ? {
        query: { topic: "summary" as const, year: dashboardReturn.startYear, branchId: dashboardReturn.branchId },
        overview: { view: "main" as const, range: overview.range }, detail: null, scrollY: 0, trigger: null
      } : null);
      if (!previous) return;
      mainReturn.current = previous;
      pendingFocus.current = null; returnPoint.current = null; restoreMainPosition.current = true;
      setQuery(previous.query); setOverview(previous.overview); setRouteDetail(previous.detail); setSelectedId(null);
      if (previous.query.year && !years.includes(previous.query.year)) onRequestYear?.(previous.query.year);
    }}><ArrowLeft size={15} aria-hidden="true" /> 返回刚才的综合走势</button> : null}
    {!annualOverview && !focusedTopic && topicMenu}
    {!mainVisible && !["uncertainty", "report_comparison"].includes(answer.topic) ? <div className="reading-explanation-selectors reading-primary-selectors">
      <ReadingYearPicker year={query.year} years={years} label="年份" compact={focusedTopic} includeNatal={!monthNavigation} canLoadYear={Boolean(onRequestYear)} onChange={year => {
        if (year && query.year && periodBranch && timeReadingSource && onRequestYear) {
          const branch = periodBranch;
          if (branch === "locked" || branch === "forward" || branch === "backward") {
            if (!step || step.view !== "year") {
              const current: ReadingPeriodStep = { view: "year", originYear: null, year: query.year, branch };
              writePeriodStep(periodIdentity, current, "replace");
              setStep(current);
            }
            setYearRequest({ year, index, previous: visibleRelationshipYear });
            onRequestYear(year);
            return;
          }
        }
        if (!mainReturn.current && dashboardReturn) mainReturn.current = {
          query: { topic: "summary", year: dashboardReturn.startYear, branchId: dashboardReturn.branchId },
          overview: { view: "main", range: overview.range }, detail: null, scrollY: 0, trigger: null
        };
        setSelectedId(null); setQuery({ ...query, question: undefined, topic: answer.topic, year, monthId: undefined });
        if (year && (answer.topic === "month" || !years.includes(year))) requestYear(year);
      }}/>
      {answer.topic === "year_comparison" ? <label>对照年份<select value={query.comparisonYear ?? ""} onChange={event => setQuery({ ...query, question: undefined, topic: answer.topic, comparisonYear: event.target.value ? Number(event.target.value) : undefined })}>
        <option value="">选择年份</option>{years.map(year => <option key={year} value={year}>{year}年</option>)}</select></label> : null}
    </div> : null}
    </div>
    {yearRequest && <div role="status">{timeReadingSource?.requestedYear === yearRequest.year && !timeReadingSource.loading && !targetReady
      ? <><p>{yearRequest.year}年的资料暂未齐全，仍显示{query.year}年的感情原文。</p>
        {timeReadingSource.error && <button type="button" onClick={() => onRequestYear?.(yearRequest.year)}>重新读取 {yearRequest.year} 年</button>}</>
      : <p>正在找{yearRequest.year}年的解读，下面仍是{query.year}年的原文。</p>}</div>}
    {!mainVisible && answer.topic === "summary" && query.year ? <p className="reading-explanation-limit">本命理解不对应某一年。{mainRouteSource ? "查看所选年份的变化，请切到综合走势或具体专题。" : `已选 ${query.year} 年，点上方专题查看；概览仍为本命整体。`}</p> : null}
    {!["summary", "uncertainty", "report_comparison"].includes(answer.topic) ? <ReadingBranchGuide index={index} branches={branches} selected={query.branchId}
      needed={answer.status === "needs_selection"}
      onChange={branchId => { setSelectedId(null); setQuery({ ...query, branchId, monthId: undefined }); }} /> : null}
    {monthNavigation && <ReadingMonthChooser navigation={monthNavigation} topicId={query.monthId} openId={selectedId ?? undefined}
      onChange={(anchor, monthId) => {
        setMonthAnchor(anchor); setSelectedId(null); returnPoint.current = null;
        setQuery({ ...query, topic: "month", question: undefined, monthId });
      }} />}
    {summaryOverview && !selected ? birthChart : null}
    {!mainRouteSource && summaryOverview}
    {answer.topic === "report_comparison" ? <div className="reading-explanation-selectors"><label>选择旧报告<select value={oldId} onChange={event => setOldId(event.target.value)}>
      <option value="">选择已保存报告</option>{reports.map(record => <option key={record.id} value={record.id}>{formatTime(record.createdAt)} · 保存记录 {record.editVersion}</option>)}</select></label>
      {oldKey && !previous && !oldError ? <p role="status">正在按当时的版本读取旧报告…</p> : null}
      {oldError ? <p role="alert">{oldError}</p> : null}
      {previous && !previous.index ? <p>这份旧报告没有保存逐条依据索引，无法可靠归因输入、规则或文案变化；下面保留当时原文。</p> : null}
      {previous ? <details><summary>查看旧报告完整原文</summary><pre className="reading-explanation-original">{previous.reading}</pre></details> : null}
    </div> : null}
    {answer.topic === "uncertainty" ? <div className="reading-explanation-time">
      <dl><div><dt>输入来源</dt><dd>使用填写资料，未独立核验原始证明。</dd></div><div><dt>四柱边界</dt><dd>{index.uncertainty.note}</dd></div>
        <div><dt>整篇解释</dt><dd>尚未评估整体稳定性；四柱样本相同也不能替代这一项。</dd></div></dl>
      <button type="button" disabled={timeState === "busy" || index.uncertainty.pillarStatus === "unavailable"} onClick={() => { setTimeState("busy"); setTimeError("");
        void buildReadingTimeUncertainty(revision).then(value => onTimeUncertaintyChange?.(value))
          .catch(reason => setTimeError(safeVisibleErrorMessage(reason, "时间边界检查未完成，当前仍显示未评估。"))).finally(() => setTimeState("idle"));
      }}>{timeState === "busy" ? "正在检查七个时间样本…" : "检查出生时间前后的四柱变化"}</button>
      {index.uncertainty.offsetsMinutes.length ? <p>仅检查偏移分钟：{index.uncertainty.offsetsMinutes.join("、")}。变化柱位：{index.uncertainty.changedPillars.join("、") || "未见变化或仍有未完成样本"}。</p> : null}
      {timeError ? <p role="alert">{timeError}</p> : null}
    </div> : null}
    {!mainVisible && (selected || answer.status !== "answered" || !["career", "wealth", "relationship", "month"].includes(answer.topic)) ?
      <p role="status">{selected ? "以下是所选结论的完整原文。" : answer.summary}</p> : null}
    {monthsLoading && answer.topic === "month" ? <p role="status">正在按所选年份整理流月，已有本命与年度结论仍可阅读。</p> : null}
    {answer.scopeNotes.map((note, i) => <p className="reading-explanation-limit" key={i}>{note}</p>)}
    {answer.changes?.length ? <dl>{answer.changes.map((change, i) => <div key={i}><dt>{change.label}</dt><dd>{change.detail}</dd></div>)}</dl> : null}
    {!mainVisible && (!summaryOverview || selected) ? <div className="reading-explanation-results" ref={resultRef}>
      {selected && returnPoint.current ? <button type="button" className="reading-return-button" onClick={() => { pendingFocus.current = "return"; setSelectedId(null); }}>
        {returnPoint.current.topic === "summary" ? "返回刚才的摘要" : "返回刚才的列表"}
      </button> : null}
      {shown.map(conclusion => <article key={conclusion.stableId} data-reading-conclusion={conclusion.stableId} data-period-start={conclusion.scope.startInstant ?? undefined}>
        <h3 tabIndex={-1}>{conclusion.label}</h3>
        {conclusion.scope.level === "year" && !selected && ["career", "wealth", "relationship"].includes(answer.topic)
          ? <AnnualConclusion index={index} item={conclusion} annual={mainRouteSource?.annual} monthLinks={
              answer.topic === "relationship" && visibleRelationshipYear && conclusion.scope.startInstant && conclusion.scope.endExclusiveInstant &&
              <ReadingPeachMonths reading={visibleRelationshipYear} revision={revision} startInstant={conclusion.scope.startInstant}
                endExclusiveInstant={conclusion.scope.endExclusiveInstant} onOpenMonth={id => openRelationshipMonth(conclusion, id)} />
            }>
            {answer.topic === "relationship" && timeReadingSource && conclusion.scope.startInstant && conclusion.scope.endExclusiveInstant &&
              <ReadingRelationshipPeriod reading={visibleRelationshipYear} revision={revision} branchId={conclusion.scope.branchId} startInstant={conclusion.scope.startInstant}
                endExclusiveInstant={conclusion.scope.endExclusiveInstant} onOpenMonth={id => openRelationshipMonth(conclusion, id)} />}</AnnualConclusion> : <>
        {conclusion.scope.level !== "natal" && !compact && !(monthNavigation?.period && conclusion.scope.branchId === "locked") ? <p className="reading-explanation-scope">{readingConclusionScopeText(conclusion)}</p> : null}
        {answer.topic === "month" && conclusion.scope.level === "month"
          ? <ReadingMonthPreview index={index} conclusion={conclusion} full={!compact} showScope={!monthNavigation?.period || conclusion.scope.branchId !== "locked"} />
          : <p className="reading-explanation-original">{conclusion.text}</p>}
        {!compact ? <ReadingGlossaryHelp text={`${conclusion.label} ${conclusion.text}`} /> : null}
        {compact ? <button type="button" className="reading-text-button" onClick={event => openConclusion(conclusion, event.currentTarget)}>读完整结论</button> : null}
        {answer.topic === "report_comparison" && previous?.index ? <details><summary>对照这条结论的旧原文</summary><p className="reading-explanation-original">
          {previous.index.conclusions.find(item => logicalId(item.stableId) === logicalId(conclusion.stableId))?.text ?? "旧报告没有同范围条目，不视为判断反转。"}</p></details> : null}
        <Evidence index={index} conclusion={conclusion} />
        </>}
      </article>)}
    </div> : null}
    {!mainVisible ? saveScopeAction : null}
    {!annualOverview && (focusedTopic ? <details className="reading-more-methods"><summary>更多读法</summary>{topicMenu}{searchTools}{structureLink}</details> : searchTools)}
    {(annualOverview || focusedTopic || natalChapter) && personNavigation}
    {!(mainVisible && mainRoute) && !(summaryOverview && !selected) && birthChart}
  </section>;
}
