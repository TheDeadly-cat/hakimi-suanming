import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CaseRecord, RevisionRecord } from "@hakimi/contracts";
import { buildMainRouteReading } from "../lib/main-route-reading";
import { readReadingNavigation, readReadingOverviewNavigation, writeReadingNavigation, writeReadingOverviewNavigation,
  type ReadingOverviewNavigation } from "../lib/reading-navigation-context";
import type { ReadingExplanationIndex, ReadingExplanationQuery } from "../lib/reading-explanation-index";
import { navigate } from "../lib/router";
import { periodHistoryIdentity, readPeriodStep, writePeriodStep } from "../lib/reading-period-history";
import { safeVisibleErrorMessage } from "../lib/visible-text";
import type { MainRoutePreviewInput } from "./local-reading-container";
import { ReadingMainRouteCard } from "./reading-main-route-card";

const PreviewSource = lazy(() => import("./local-reading-container").then(module => ({ default: module.LocalReadingContainer })));
const noAction = () => {};

type PreviewProps = { source: MainRoutePreviewInput; caseName: string; href: string;
  onSelection: (revision: RevisionRecord, query: ReadingExplanationQuery, presentation: ReadingOverviewNavigation) => void };

function ReadyMainRoute({ source, index, caseName, href, onSelection }: PreviewProps & { index: ReadingExplanationIndex }) {
  const identity = periodHistoryIdentity(source.revision, false);
  const [restored] = useState(() => {
    const step = readPeriodStep(identity);
    return step?.view === "overview" ? step : null;
  });
  const [query, setQuery] = useState<ReadingExplanationQuery>(() => restored
    ? { topic: "summary", year: restored.year, branchId: restored.branch } : readReadingNavigation(index, source.revision));
  const [overview, setOverview] = useState<ReadingOverviewNavigation>(() => restored
    ? { view: "main", range: "year" } : readReadingOverviewNavigation(index, source.revision));
  const card = useRef<HTMLDivElement>(null);
  const restoreSentence = useRef(Boolean(restored));
  const [handoffError, setHandoffError] = useState("");
  const pendingYear = useRef<number | null>(null);
  useEffect(() => {
    if (pendingYear.current !== null && pendingYear.current === query.year && index.conclusions.some(item => item.scope.year === query.year)) {
      writeReadingNavigation(index, source.revision, query);
      writeReadingOverviewNavigation(index, source.revision, overview);
      onSelection(source.revision, readReadingNavigation(index, source.revision), readReadingOverviewNavigation(index, source.revision));
      pendingYear.current = null;
    }
  }, [index, source.revision, query, overview, onSelection]);
  const result = useMemo(() => {
    try { return { model: buildMainRouteReading({ revision: source.revision, annual: source.annual, timeline: source.timeline,
      includeHour: source.includeHour, explanationIndex: index, selectedYear: query.year ?? (overview.range === "year" ? new Date().getFullYear() : undefined), range: overview.range,
      branchId: query.branchId === "locked" || query.branchId === "forward" || query.branchId === "backward" ? query.branchId : undefined }), error: null }; }
    catch (reason) { return { model: null, error: safeVisibleErrorMessage(reason, "这份资料的主判断暂时无法核对，请打开原解读。") }; }
  }, [source.revision, source.annual, source.timeline, source.includeHour, index, query.year, query.branchId, overview.range]);
  useLayoutEffect(() => {
    if (!restoreSentence.current || !restored) return;
    if (!source.annual?.years.some(year => year.year === restored.year)) {
      if (pendingYear.current !== restored.year) {
        pendingYear.current = restored.year;
        source.onRequestYear(restored.year);
      }
      return;
    }
    if (result.model?.primaryYear !== restored.year || result.model.selectedBranchId !== restored.branch) return;
    const line = card.current?.querySelector<HTMLButtonElement>('[data-reading-domain="relationship"] .reading-annual-opening');
    if (!line || line.closest("[hidden]") || !line.closest("details")?.open) return;
    restoreSentence.current = false;
    line.focus({ preventScroll: true });
    line.scrollIntoView?.({ block: "center", behavior: "instant" });
  }, [restored, result.model, source]);
  const clearReturn = () => {
    restoreSentence.current = false;
    if (readPeriodStep(identity)) writePeriodStep(identity, null, "replace");
  };
  const select = (next: ReadingExplanationQuery, presentation: ReadingOverviewNavigation) => {
    // This is the reader's own source-validated context, never a second route cache.
    clearReturn();
    writeReadingNavigation(index, source.revision, next);
    writeReadingOverviewNavigation(index, source.revision, presentation);
    onSelection(source.revision, readReadingNavigation(index, source.revision), readReadingOverviewNavigation(index, source.revision));
    setHandoffError("");
    setQuery(next); setOverview(presentation);
  };
  const open = (next: ReadingExplanationQuery, presentation: ReadingOverviewNavigation) => {
    select(next, presentation);
    const savedQuery = readReadingNavigation(index, source.revision);
    const savedOverview = readReadingOverviewNavigation(index, source.revision);
    if (savedQuery.topic !== next.topic || savedQuery.year !== next.year || savedQuery.branchId !== next.branchId
      || savedOverview.view !== presentation.view || savedOverview.range !== presentation.range
      || JSON.stringify(savedOverview.fromMain) !== JSON.stringify(presentation.fromMain)
      || JSON.stringify(savedOverview.detail) !== JSON.stringify(presentation.detail)) {
      setHandoffError("浏览器没有保留这次阅读位置。请点“回到上次读到的地方”，重新选一下想看的年份。");
      return;
    }
    const branch = model.selectedBranchId;
    if (next.topic === "relationship" && presentation.range === "year" && next.year && branch && branch !== "unresolved") {
      const origin = { originYear: next.year, year: next.year, branch };
      const recorded = writePeriodStep(identity, { view: "overview", ...origin }, "replace");
      const target = new URL(href, window.location.href).href;
      navigate(href, { focus: false, scroll: false });
      if (recorded && window.location.href === target) writePeriodStep(identity, { view: "year", ...origin }, "replace");
    } else navigate(href);
  };
  if (!result.model) return <p role="alert">{result.error}</p>;
  const model = result.model;
  return <div className="reading-explanation-workbench dashboard-main-route-card" ref={card}>
    <ReadingMainRouteCard model={model} index={index} caseName={caseName} range={overview.range} annual={source.annual} years={source.annual?.years.map(year => year.year) ?? []}
      editHref={`${href}/revise`} canLoadYear
      onRangeChange={range => select({ ...query, topic: "summary" }, { view: "main", range })}
      onYearChange={year => {
        const next = { topic: "summary" as const, year, branchId: model.selectedBranchId ?? query.branchId };
        if (source.annual?.years.some(item => item.year === year)) {
          select(next, { view: "main", range: overview.range });
        } else {
          clearReturn();
          pendingYear.current = year;
          setQuery(next); setOverview({ view: "main", range: overview.range });
          source.onRequestYear(year);
        }
      }}
      onBranchChange={branchId => select({ ...query, topic: "summary", branchId }, { ...overview, view: "main" })}
      onOpenDomain={(domain, year) => {
        if (!model.selectedBranchId || model.range.requestedStartYear === null) return;
        open({ topic: domain, year, branchId: model.selectedBranchId },
          { view: "main", range: overview.range, fromMain: { startYear: model.range.requestedStartYear,
            domainYear: year, branchId: model.selectedBranchId, domain } });
      }}
      onOpenYear={year => open({ topic: "summary", year: model.range.requestedStartYear ?? query.year ?? year, branchId: model.selectedBranchId ?? query.branchId },
        { view: "main", range: overview.range, detail: { kind: "year", year } })}
      onOpenPeriods={(label, periods) => {
        const first = periods[0]; if (!first) return;
        open({ topic: "summary", year: model.range.requestedStartYear ?? query.year ?? first.year, branchId: model.selectedBranchId ?? query.branchId },
          { view: "main", range: overview.range,
            detail: { kind: label === "转折前后" ? "turn" : "stage", year: first.year,
              periods: periods.map(period => ({ year: period.year, startInstant: period.startInstant, endExclusiveInstant: period.endExclusiveInstant })) } });
      }}>{source.chartTopics}</ReadingMainRouteCard>
    {handoffError ? <p role="alert">{handoffError}</p> : null}
  </div>;
}

export function DashboardMainRoute({ caseRecord, revision, href, onSelection = noAction }: {
  caseRecord: CaseRecord; revision: RevisionRecord; href: string; onSelection?: PreviewProps["onSelection"]
}) {
  const pending = <p role="status">{caseRecord.alias} · 正在核对主判断与时间范围…</p>;
  return <div className="chart-reading-workbench dashboard-main-route-preview">
    <Suspense fallback={pending}><PreviewSource revision={revision} caseName={caseRecord.alias} readOnly
      onEditBirthData={noAction} onOpenDetails={noAction} onOpenTransit={noAction} onOpenRecords={noAction}
      renderMainRoutePreview={source => <DashboardPreview source={source} caseName={caseRecord.alias} href={href} onSelection={onSelection} />} />
    </Suspense>
  </div>;
}

function DashboardPreview({ source, caseName, href, onSelection }: PreviewProps) {
  const previous = useRef<MainRoutePreviewInput | null>(null);
  const ready = Boolean(source.index && !source.error && !source.loading);
  useEffect(() => { if (ready) previous.current = source; }, [source, ready]);
  const shown = ready ? source : previous.current?.revision.id === source.revision.id ? previous.current : null;
  return <>
    {source.error ? <p role="alert">{source.error} 可打开原解读核对。</p> : !ready && <p role="status">正在读取{caseName}的解读…</p>}
    {shown?.index && <div hidden={!ready}><ReadyMainRoute key={`${source.revision.caseId}:${source.revision.id}`}
      source={shown} index={shown.index} caseName={caseName} href={href} onSelection={onSelection} /></div>}
  </>;
}
