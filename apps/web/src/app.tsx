import { AlertTriangle, Home, RefreshCw } from "lucide-react";
import { Component, lazy, Suspense, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import { personalPageTitles } from "./lib/personal-page-titles";
import { AppShell } from "./components/app-shell";
import type { AppBootFailure } from "./lib/app-boot-failure";
import { CANDIDATE_SET_ROUTE, CASE_PROFILE_ROUTE, CASE_REVISE_ROUTE, CASE_REVISION_ROUTE, isCandidateReading } from "./lib/app-route-patterns";
import { CURRENT_RELEASE_ENGINEERING_IDENTITY } from "./lib/current-release";
import { LocalAppSettingsProvider } from "./lib/local-app-settings";
import { useAppLocation } from "./lib/router";
import { safeVisibleText } from "./lib/visible-text";
import { BootFailureRecoveryPage, type BootFailureRecoveryView } from "./pages/boot-failure-recovery-page";

const loadDashboardPage = () => import("./pages/dashboard-page");
const loadNewChartPage = () => import("./pages/new-chart-page");
const loadExampleReadingPage = () => import("./pages/example-reading-page");
const loadCaseLibraryPage = () => import("./pages/case-library-page");
const loadPersonProfilePage = () => import("./pages/person-profile-page");
const loadReadingReportsPage = () => import("./pages/reading-reports-page");
const loadResearchQueryPage = () => import("./pages/research-query-page");
const loadCandidateSetPage = () => import("./pages/candidate-set-page");
const loadChartPage = () => import("./pages/chart-page");
const loadComparePage = () => import("./pages/compare-page");
const loadPairResearchPage = () => import("./pages/pair-research-page");
const loadKnowledgePage = () => import("./pages/knowledge-page");
const loadDataManagementPage = () => import("./pages/data-management-page");
const loadPersonalPages = () => import("./pages/personal-page");
const loadSettingsPage = () => import("./pages/settings-page");
const loadHelpPage = () => import("./pages/help-page");
const loadCalendarDivergenceAuditPage = () => import("./pages/calendar-divergence-audit-page");
const loadTransitReviewInboxPage = () => import("./pages/transit-review-inbox-page");
const loadNotFoundPage = () => import("./pages/not-found-page");

const DashboardPage = lazy(() => loadDashboardPage().then((module) => ({ default: module.DashboardPage })));
const NewChartPage = lazy(() => loadNewChartPage().then((module) => ({ default: module.NewChartPage })));
const ExampleReadingPage = lazy(loadExampleReadingPage);
const CaseLibraryPage = lazy(() => loadCaseLibraryPage().then((module) => ({ default: module.CaseLibraryPage })));
const PersonProfilePage = lazy(() => loadPersonProfilePage().then((module) => ({ default: module.PersonProfilePage })));
const ReadingReportsPage = lazy(() => loadReadingReportsPage().then((module) => ({ default: module.ReadingReportsPage })));
const ResearchQueryPage = lazy(() => loadResearchQueryPage().then((module) => ({ default: module.ResearchQueryPage })));
const CandidateSetPage = lazy(() => loadCandidateSetPage().then((module) => ({ default: module.CandidateSetPage })));
const ChartPage = lazy(() => loadChartPage().then((module) => ({ default: module.ChartPage })));
const ComparePage = lazy(() => loadComparePage().then((module) => ({ default: module.ComparePage })));
const PairResearchPage = lazy(() => loadPairResearchPage().then((module) => ({ default: module.PairResearchPage })));
const KnowledgePage = lazy(() => loadKnowledgePage().then((module) => ({ default: module.KnowledgePage })));
const DataManagementPage = lazy(() => loadDataManagementPage().then((module) => ({ default: module.DataManagementPage })));
const PersonalPage = lazy(() => loadPersonalPages().then(({ PersonalPage }) => ({ default: PersonalPage })));
const ReadingHelpPage = lazy(() => loadPersonalPages().then(({ ReadingHelpPage }) => ({ default: ReadingHelpPage })));
const AboutPage = lazy(() => loadPersonalPages().then(({ AboutPage }) => ({ default: AboutPage })));
const SettingsPage = lazy(() => loadSettingsPage().then((module) => ({ default: module.SettingsPage })));
const HelpPage = lazy(() => loadHelpPage().then((module) => ({ default: module.HelpPage })));
const CalendarDivergenceAuditPage = lazy(() => loadCalendarDivergenceAuditPage().then((module) => ({ default: module.CalendarDivergenceAuditPage })));
const TransitReviewInboxPage = lazy(() => loadTransitReviewInboxPage().then((module) => ({ default: module.TransitReviewInboxPage })));
const NotFoundPage = lazy(() => loadNotFoundPage().then((module) => ({ default: module.NotFoundPage })));

const RELEASE_GOVERNANCE_ATTRIBUTES = {
  "data-release-identity": CURRENT_RELEASE_ENGINEERING_IDENTITY.dbGeneration,
  "data-target-schema": String(CURRENT_RELEASE_ENGINEERING_IDENTITY.targetSchema),
  "data-migration-id": CURRENT_RELEASE_ENGINEERING_IDENTITY.migrationId ?? "null",
  "data-engineering-evidence-only": "true",
  "data-formal-validation": "false",
  "data-scientific-validation": "false",
  "data-public-release-authorized": "false",
  "data-expert-truth-claimed": "false",
  "data-mutation-epoch-bypassed": "false"
} as const;

function loaderForPath(pathname: string): () => Promise<unknown> {
  if (pathname === "/") return loadDashboardPage;
  if (pathname === "/new") return loadNewChartPage;
  if (pathname === "/example") return loadExampleReadingPage;
  if (pathname === "/cases/research") return loadResearchQueryPage;
  if (pathname === "/cases") return loadCaseLibraryPage;
  if (pathname === "/reports") return loadReadingReportsPage;
  if (pathname === "/compare/pair") return loadPairResearchPage;
  if (pathname === "/compare") return loadComparePage;
  if (pathname === "/knowledge") return loadKnowledgePage;
  if (pathname === "/help/reference") return loadHelpPage;
  if (pathname === "/settings/diagnostics") return loadSettingsPage;
  if (pathname === "/settings/backup" || pathname === "/settings/display" || pathname === "/settings/profile") return loadDataManagementPage;
  if (personalPageTitles[pathname]) return loadPersonalPages;
  if (pathname === "/settings/data") return loadDataManagementPage;
  if (pathname === "/settings/calendar-divergence-audit") return loadCalendarDivergenceAuditPage;
  if (pathname === "/settings/transit-review-inbox") return loadTransitReviewInboxPage;
  if (CANDIDATE_SET_ROUTE.test(pathname)) return loadCandidateSetPage;
  if (CASE_REVISE_ROUTE.test(pathname)) return loadNewChartPage;
  if (CASE_REVISION_ROUTE.test(pathname)) return loadChartPage;
  if (CASE_PROFILE_ROUTE.test(pathname)) return loadPersonProfilePage;
  return loadNotFoundPage;
}

export async function preloadAppRoute(pathname: string): Promise<void> {
  await loaderForPath(pathname)();
}

function resolvePage(pathname: string, bootPending: boolean, search: string) {
  if (pathname === "/") return <DashboardPage />;
  if (pathname === "/new") return <NewChartPage bootPending={bootPending} presentation="simple" />;
  if (pathname === "/example") return <ExampleReadingPage />;
  if (pathname === "/cases/research") return <ResearchQueryPage />;
  if (pathname === "/cases") return <CaseLibraryPage />;
  if (pathname === "/reports") return <ReadingReportsPage />;
  if (pathname === "/compare/pair") return <PairResearchPage />;
  if (pathname === "/compare") return <ComparePage />;
  if (pathname === "/knowledge") return <KnowledgePage />;
  if (pathname === "/help") return <ReadingHelpPage />;
  if (pathname === "/help/reference") return <HelpPage />;
  if (pathname === "/settings") return <PersonalPage />;
  if (pathname === "/settings/about") return <AboutPage />;
  if (pathname === "/settings/backup") return <DataManagementPage key={pathname} view="backup" />;
  if (pathname === "/settings/profile") return <DataManagementPage key={pathname} view="profile" />;
  if (pathname === "/settings/display") return <DataManagementPage key={pathname} view="display" />;
  if (pathname === "/settings/data") return <DataManagementPage />;
  if (pathname === "/settings/calendar-divergence-audit") return <CalendarDivergenceAuditPage />;
  if (pathname === "/settings/transit-review-inbox") return <TransitReviewInboxPage />;
  if (pathname === "/settings/diagnostics") return <SettingsPage />;

  const candidateSetMatch = pathname.match(CANDIDATE_SET_ROUTE);
  if (candidateSetMatch) return <CandidateSetPage candidateSetId={candidateSetMatch[1].toLowerCase()} reading={isCandidateReading(search)} />;

  const reviseMatch = pathname.match(CASE_REVISE_ROUTE);
  if (reviseMatch) return <NewChartPage bootPending={bootPending} presentation="simple" caseId={reviseMatch[1].toLowerCase()} revisionId={reviseMatch[2].toLowerCase()} />;

  const chartMatch = pathname.match(CASE_REVISION_ROUTE);
  if (chartMatch) return <ChartPage caseId={chartMatch[1].toLowerCase()} revisionId={chartMatch[2].toLowerCase()} />;
  const profileMatch = pathname.match(CASE_PROFILE_ROUTE);
  if (profileMatch) return <PersonProfilePage caseId={profileMatch[1].toLowerCase()} />;
  return <NotFoundPage />;
}

const readerTitles = new Set(["首页", "填出生资料", "示例解读", "我的报告", "我的解读", "出生时段资料"]);

function resolvePageTitle(pathname: string, search: string): string {
  if (pathname === "/") return "首页";
  if (pathname === "/new") return "填出生资料";
  if (pathname === "/example") return "示例解读";
  if (pathname === "/cases/research") return "专业研究检索";
  if (pathname === "/cases") return "案例库";
  if (pathname === "/reports") return "我的报告";
  if (pathname === "/compare/pair") return "双案例结构研究";
  if (pathname === "/compare") return "正式命盘对照台";
  if (personalPageTitles[pathname]) return personalPageTitles[pathname]!;
  if (pathname === "/help/reference") return "帮助与安全边界";
  if (pathname === "/settings/data") return "数据管理与完整备份";
  if (pathname === "/settings/calendar-divergence-audit") return "连续历法差异审计";
  if (pathname === "/settings/transit-review-inbox") return "未核验审核收件箱";
  if (pathname === "/settings/diagnostics") return "设置与诊断";
  if (pathname === "/knowledge") {
    if (!search || search === "?") return "读懂报告里的词";
    const view = new URLSearchParams(search).get("view");
    if (view === "rights") return "来源权利台账";
    if (view === "coverage") return "依据覆盖审计";
    return "个人典籍与引用";
  }
  if (CANDIDATE_SET_ROUTE.test(pathname)) return isCandidateReading(search) ? "出生时段资料" : "未知时辰候选组";
  if (CASE_REVISE_ROUTE.test(pathname)) return "由历史修订派生新版";
  if (CASE_PROFILE_ROUTE.test(pathname)) return "个人档案";
  if (CASE_REVISION_ROUTE.test(pathname)) {
    const view = new URLSearchParams(search).get("view");
    if (view === "reading" || !search || search === "?") return "我的解读";
    if (view === "overview") return "命盘概览";
    if (view === "transit") return "命盘运限";
    if (view === "research") return "命盘研读";
    return "命盘结构";
  }
  return "页面未找到";
}

function RouteReadySignal({ onReady, routeKey }: { onReady?: (routeKey: string) => void; routeKey: string }) {
  const lastSignaledRouteKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!onReady || lastSignaledRouteKeyRef.current === routeKey) return;
    onReady(routeKey);
    lastSignaledRouteKeyRef.current = routeKey;
  }, [onReady, routeKey]);
  return null;
}

class RouteIntegrityBoundary extends Component<{
  children: ReactNode;
  onFailure: (error: Error) => void;
}, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    this.props.onFailure(error);
  }

  render() {
    return this.state.failed
      ? <div className="route-loading" role="status">正在切换到只读恢复模式…</div>
      : this.props.children;
  }
}

function BootFailureShell({
  failure,
  view
}: {
  failure: AppBootFailure;
  view: BootFailureRecoveryView;
}) {
  return (
    <div className="boot-failure-shell">
      <a className="skip-link" href="#main-content">跳到主要内容</a>
      <header className="boot-failure-header">
        <div className="boot-failure-brand">
          <img src="/brand-mark.svg" alt="" width="40" height="40" />
          <span><strong>哈基米</strong><small>八字研究台</small></span>
        </div>
        <strong>只读恢复模式</strong>
      </header>
      <main id="main-content" tabIndex={-1}>
        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">已打开：{view === "backup" ? "只读安全备份" : "启动恢复诊断"}</p>
        <BootFailureRecoveryPage failure={failure} view={view} />
      </main>
    </div>
  );
}

function BootVerificationNotice({ routeMountAllowed }: { routeMountAllowed: boolean }) {
  return (
    <div
      {...RELEASE_GOVERNANCE_ATTRIBUTES}
      className="app-boot-verification"
      data-cache-confirmation="pending"
      data-route-mount={routeMountAllowed ? "mounted-inert" : "blocked"}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-busy="true"
    >
      <div>
        <span className="button-busy-dot" aria-hidden="true" />
        <strong>{routeMountAllowed ? "正在打开页面" : "正在读取本机资料"}</strong>
        <p>请稍候，页面准备好后即可使用。</p>
      </div>
    </div>
  );
}

function RouteLoadingNotice() {
  return (
    <div
      {...RELEASE_GOVERNANCE_ATTRIBUTES}
      className="route-loading"
      data-route-state="loading"
      role="status"
      aria-label="正在打开页面"
      aria-live="polite"
      aria-atomic="true"
      aria-busy="true"
    >
      <div className="route-loading__heading">
        <span className="button-busy-dot" aria-hidden="true" />
        <div><strong>正在打开页面</strong><small>请稍候</small></div>
      </div>
      <div className="route-loading__skeleton" aria-hidden="true"><span /><span /></div>
    </div>
  );
}

function RuntimeFailureShell({ failure }: { failure: Pick<AppBootFailure, "source" | "error"> }) {
  const visibleFailureSource = safeVisibleText(failure.source, "运行时阶段未识别", 80);

  return (
    <div className="boot-failure-shell">
      <a className="skip-link" href="#main-content">跳到主要内容</a>
      <header className="boot-failure-header">
        <div className="boot-failure-brand">
          <img src="/brand-mark.svg" alt="" width="40" height="40" />
          <span><strong>哈基米</strong><small>八字研究台</small></span>
        </div>
        <strong>运行时故障</strong>
      </header>
      <main id="main-content" tabIndex={-1}>
        <div
          {...RELEASE_GOVERNANCE_ATTRIBUTES}
          className="page page--boot-recovery"
          data-runtime-failure-source={visibleFailureSource}
          data-route-mount="failed"
          data-runtime-recovery="full-document-reload-only"
        >
          <section className="error-panel app-boot-failure" role="alert" aria-labelledby="runtime-failure-title">
            <AlertTriangle aria-hidden="true" />
            <div>

              <h1 id="runtime-failure-title">当前页面运行失败</h1>

              <details><summary>查看诊断信息</summary><p>故障阶段：<code>{visibleFailureSource}</code></p></details>
              <p><strong>请重新载入当前页面。</strong>如果重复出现，请先保留浏览器资料，再从一次正常启动的设置页导出完整备份。</p>
              <div className="app-runtime-failure-actions" aria-label="运行时故障恢复动作">
                <button type="button" className="primary-action" onClick={() => window.location.reload()}><RefreshCw aria-hidden="true" />重新载入当前页</button>
                <a href="/" className="secondary-action" data-navigation="full-document"><Home aria-hidden="true" />重新启动到工作台</a>
              </div>

            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export function App({
  onRouteReady,
  routeMountAllowed = true,
  bootPending = false,
  bootFailure = null,
  runtimeFailure = null,
  onRouteFailure
}: {
  onRouteReady?: (routeKey: string) => void;
  routeMountAllowed?: boolean;
  bootPending?: boolean;
  bootFailure?: AppBootFailure | null;
  runtimeFailure?: Pick<AppBootFailure, "source" | "error"> | null;
  onRouteFailure?: (error: Error) => "boot" | "runtime";
} = {}) {
  const location = useAppLocation();
  const [routeFailure, setRouteFailure] = useState<AppBootFailure | null>(null);
  const [routeRuntimeFailure, setRouteRuntimeFailure] = useState<Pick<AppBootFailure, "source" | "error"> | null>(null);
  const effectiveBootFailure = bootFailure ?? routeFailure;
  const effectiveRuntimeFailure = runtimeFailure ?? routeRuntimeFailure;
  const recoveryView: BootFailureRecoveryView = ["/settings/data", "/settings/backup"].includes(location.pathname) ? "backup" : "diagnostic";
  const pageTitle = effectiveBootFailure
    ? recoveryView === "backup" ? "只读安全备份" : "启动恢复诊断"
    : effectiveRuntimeFailure ? "页面运行故障"
    : !routeMountAllowed ? "启动完整性检查"
    : resolvePageTitle(location.pathname, location.search);

  useEffect(() => {
    document.title = `${pageTitle} · ${readerTitles.has(pageTitle) ? "哈基米八字" : "哈基米八字研究台"}`;
  }, [pageTitle]);

  if (effectiveBootFailure) {
    return <BootFailureShell failure={effectiveBootFailure} view={recoveryView} />;
  }

  if (effectiveRuntimeFailure) {
    return <RuntimeFailureShell failure={effectiveRuntimeFailure} />;
  }

  if (!routeMountAllowed) {
    return (
      <main
        {...RELEASE_GOVERNANCE_ATTRIBUTES}
        id="main-content"
        className="app-boot-preflight-shell"
        data-cache-confirmation="pending"
        data-route-mount="blocked"
        tabIndex={-1}
        aria-busy="true"
        aria-label="启动完整性检查"
      >
        <BootVerificationNotice routeMountAllowed={false} />
      </main>
    );
  }

  return (
    <>
      {bootPending ? <BootVerificationNotice routeMountAllowed /> : null}
      <div className={bootPending ? "app-boot-pending-content" : undefined} inert={bootPending ? true : undefined} aria-hidden={bootPending ? true : undefined}>
        <LocalAppSettingsProvider>
          <AppShell onPreloadRoute={preloadAppRoute} pathname={location.pathname} search={location.search}>
            <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">已打开：{pageTitle}</p>
            <RouteIntegrityBoundary onFailure={(error) => {
              const phase = onRouteFailure?.(error) ?? (bootPending ? "boot" : "runtime");
              if (phase === "boot") {
                setRouteFailure({ storageReady: true, source: "route", error });
              } else {
                setRouteRuntimeFailure({ source: "route", error });
              }
            }}>
              <Suspense fallback={<RouteLoadingNotice />}>
                {resolvePage(location.pathname, bootPending, location.search)}
                <RouteReadySignal onReady={onRouteReady} routeKey={`${location.pathname}${location.search}`} />
              </Suspense>
            </RouteIntegrityBoundary>
          </AppShell>
        </LocalAppSettingsProvider>
      </div>
    </>
  );
}
