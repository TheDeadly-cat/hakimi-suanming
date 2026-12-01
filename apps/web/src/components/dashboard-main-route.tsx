import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { CaseRecord, RevisionRecord } from "@hakimi/contracts";
import { buildMainRouteReading } from "../lib/main-route-reading";
import { readReadingNavigation, readReadingOverviewNavigation, writeReadingNavigation, writeReadingOverviewNavigation,
  type ReadingOverviewNavigation } from "../lib/reading-navigation-context";
import type { ReadingExplanationIndex, ReadingExplanationQuery } from "../lib/reading-explanation-index";
import { navigate } from "../lib/router";
import { safeVisibleErrorMessage } from "../lib/visible-text";
import type { MainRoutePreviewInput } from "./local-reading-container";
import { ReadingMainRouteCard } from "./reading-main-route-card";

const PreviewSource = lazy(() => import("./local-reading-container").then(module => ({ default: module.LocalReadingContainer })));
const noAction = () => {};

function ReadyMainRoute({ source, index, caseName, href }: { source: MainRoutePreviewInput; index: ReadingExplanationIndex; caseName: string; href: string }) {
  const [query, setQuery] = useState(() => readReadingNavigation(index, source.revision));
  const [overview, setOverview] = useState(() => readReadingOverviewNavigation(index, source.revision));
  const [handoffError, setHandoffError] = useState("");
  const pendingYear = useRef<number | null>(null);
  useEffect(() => {
    if (pendingYear.current !== null && pendingYear.current === query.year && index.conclusions.some(item => item.scope.year === query.year)) {
      writeReadingNavigation(index, source.revision, query);
      writeReadingOverviewNavigation(index, source.revision, overview);
      pendingYear.current = null;
    }
  }, [index, source.revision, query, overview]);
  const result = useMemo(() => {
    try { return { model: buildMainRouteReading({ revision: source.revision, annual: source.annual, timeline: source.timeline,
      includeHour: source.includeHour, explanationIndex: index, selectedYear: query.year ?? (overview.range === "year" ? new Date().getFullYear() : undefined), range: overview.range,
      branchId: query.branchId === "locked" || query.branchId === "forward" || query.branchId === "backward" ? query.branchId : undefined }), error: null }; }
    catch (reason) { return { model: null, error: safeVisibleErrorMessage(reason, "这份资料的主判断暂时无法核对，请打开原解读。") }; }
  }, [source.revision, source.annual, source.timeline, source.includeHour, index, query.year, query.branchId, overview.range]);
  const select = (next: ReadingExplanationQuery, presentation: ReadingOverviewNavigation) => {
    // This is the reader's own source-validated context, never a second route cache.
    writeReadingNavigation(index, source.revision, next);
    writeReadingOverviewNavigation(index, source.revision, presentation);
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
      setHandoffError("浏览器没有保留这次阅读位置。请使用下方“继续阅读这份解读”，进入后重新选择年份与路径。");
      return;
    }
    navigate(href);
  };
  if (!result.model) return <p role="alert">{result.error}</p>;
  const model = result.model;
  return <div className="reading-explanation-workbench dashboard-main-route-card">
    <ReadingMainRouteCard model={model} index={index} caseName={caseName} range={overview.range} years={source.annual?.years.map(year => year.year) ?? []}
      editHref={`${href}/revise`} canLoadYear
      onRangeChange={range => select({ ...query, topic: "summary" }, { view: "main", range })}
      onYearChange={year => {
        const next = { topic: "summary" as const, year, branchId: model.selectedBranchId ?? query.branchId };
        if (source.annual?.years.some(item => item.year === year)) {
          select(next, { view: "main", range: overview.range });
        } else {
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

export function DashboardMainRoute({ caseRecord, revision, href }: { caseRecord: CaseRecord; revision: RevisionRecord; href: string }) {
  const pending = <p role="status">{caseRecord.alias} · 正在核对主判断与时间范围…</p>;
  return <div className="chart-reading-workbench dashboard-main-route-preview">
    <Suspense fallback={pending}><PreviewSource revision={revision} caseName={caseRecord.alias} readOnly
      onEditBirthData={noAction} onOpenDetails={noAction} onOpenTransit={noAction} onOpenRecords={noAction}
      renderMainRoutePreview={source => <DashboardPreview source={source} caseName={caseRecord.alias} href={href} />} />
    </Suspense>
  </div>;
}

function DashboardPreview({ source, caseName, href }: { source: MainRoutePreviewInput; caseName: string; href: string }) {
  const previous = useRef<MainRoutePreviewInput | null>(null);
  const ready = Boolean(source.index && !source.error && !source.loading);
  useEffect(() => { if (ready) previous.current = source; }, [source, ready]);
  const shown = ready ? source : previous.current?.revision.id === source.revision.id ? previous.current : null;
  return <>
    {source.error ? <p role="alert">{source.error} 可打开原解读核对。</p> : !ready && <p role="status">正在读取{caseName}的解读…</p>}
    {shown?.index && <div hidden={!ready}><ReadyMainRoute key={`${source.revision.caseId}:${source.revision.id}`}
      source={shown} index={shown.index} caseName={caseName} href={href} /></div>}
  </>;
}
