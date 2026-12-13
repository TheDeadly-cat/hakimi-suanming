import { personalPageTitles } from "../lib/personal-page-titles";
import {
  BookOpenText,
  CircleHelp,
  Columns3,
  Database,
  HardDrive,
  LayoutDashboard,
  Plus,
  Settings,
  WifiOff
} from "lucide-react";
import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { ReadingSectionLinks, ReadingSiteContext, type ReadingDestination } from "./reading-site-navigation";
import { CANDIDATE_SET_ROUTE, CASE_PROFILE_ROUTE, CASE_REVISE_ROUTE, CASE_REVISION_ROUTE, isCandidateReading } from "../lib/app-route-patterns";
import { CURRENT_RELEASE_ENGINEERING_IDENTITY } from "../lib/current-release";
import { useLocalAppSettings } from "../lib/local-app-settings";
import { AppLink } from "../lib/router";
import { useOnlineStatus } from "../lib/use-online-status";
import { PwaInstallBanner } from "./pwa-install-banner";
import { AppFeedbackDetails } from "./app-feedback-details";
import { parseChartRoute } from "../lib/transit-route";
import "./app-shell-polish.css";
import "./app-shell-reading.css";
import "./reading-landscape.css";
import "./app-shell-mobile-navigation.css";

type NavItem = {
  href: string;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  match: (pathname: string) => boolean;
};

const MAX_INTERNAL_ROUTE_PATH_LENGTH = 2_048;
type RoutePreloadPolicy = "enabled" | "offline" | "reduced_data";

function currentRoutePreloadPolicy(online: boolean): RoutePreloadPolicy {
  if (!online) return "offline";
  try {
    const connection = typeof navigator === "undefined"
      ? undefined
      : (navigator as Navigator & {
          connection?: { saveData?: boolean; effectiveType?: string };
        }).connection;
    if (connection?.saveData || connection?.effectiveType === "slow-2g" || connection?.effectiveType === "2g") {
      return "reduced_data";
    }
    if (
      typeof window !== "undefined"
      && typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-data: reduce)").matches
    ) {
      return "reduced_data";
    }
  } catch {
    // Capability hints are advisory; a read failure does not disable ordinary navigation.
  }
  return "enabled";
}

function routePreloadFamily(pathname: string): string {
  if (CASE_PROFILE_ROUTE.test(pathname)) return "/cases/:caseId";
  if (CANDIDATE_SET_ROUTE.test(pathname)) return "/candidate-sets/:candidateSetId";
  if (CASE_REVISE_ROUTE.test(pathname)) return "/cases/:caseId/revisions/:revisionId/revise";
  if (CASE_REVISION_ROUTE.test(pathname)) return "/cases/:caseId/revisions/:revisionId";
  return pathname;
}

function isCaseWorkflowPath(pathname: string): boolean {
  return pathname === "/cases"
    || CASE_PROFILE_ROUTE.test(pathname)
    || pathname === "/cases/research"
    || CANDIDATE_SET_ROUTE.test(pathname)
    || CASE_REVISION_ROUTE.test(pathname)
    || CASE_REVISE_ROUTE.test(pathname);
}

function isCompareWorkflowPath(pathname: string): boolean {
  return pathname === "/compare" || pathname === "/compare/pair";
}

function isSettingsPath(pathname: string): boolean {
  return pathname === "/settings" || pathname.startsWith("/settings/");
}

const navItems: NavItem[] = [
  {
    href: "/",
    label: "工作台",
    shortLabel: "工作台",
    icon: LayoutDashboard,
    match: (pathname) => pathname === "/"
  },
  {
    href: "/cases",
    label: "案例库",
    shortLabel: "案例",
    icon: Database,
    match: isCaseWorkflowPath
  },
  {
    href: "/compare",
    label: "对照台",
    shortLabel: "对照",
    icon: Columns3,
    match: isCompareWorkflowPath
  },
  {
    href: "/knowledge",
    label: "典籍与术语",
    shortLabel: "知识",
    icon: BookOpenText,
    match: (pathname) => pathname === "/knowledge"
  }
];

const mobileNavItems: NavItem[] = [
  {
    ...navItems[0]!,
    label: "首页",
    shortLabel: "首页",
    match: (pathname) => pathname === "/" || pathname === "/new" || pathname === "/example"
  },
  {
    ...navItems[1]!,
    href: "/reports",
    label: "档案",
    shortLabel: "档案",
    match: (pathname) => isCaseWorkflowPath(pathname) || pathname === "/reports" || isCompareWorkflowPath(pathname)
  },
  { ...navItems[3]!, label: "学习", shortLabel: "学习" },
  {
    href: "/settings",
    label: "我的",
    shortLabel: "我的",
    icon: Settings,
    match: (pathname) => isSettingsPath(pathname) || pathname === "/help" || pathname === "/help/reference"
  }
];

type RouteContext = {
  group: string;
  label: string;
};

function routeContextForLocation(pathname: string, search: string): RouteContext {
  const view = new URLSearchParams(search).get("view");
  if (pathname === "/") return { group: "首页", label: "我的命盘" };
  if (pathname === "/new") return { group: "首页", label: "填写出生资料" };
  if (pathname === "/example") return { group: "首页", label: "示例解读" };
  if (pathname === "/cases/research") return { group: "案例工作流", label: "专业研究检索" };
  if (pathname === "/cases") return { group: "案例工作流", label: "案例库" };
  if (CASE_PROFILE_ROUTE.test(pathname)) return { group: "个人档案", label: "资料与保存报告" };
  if (pathname === "/reports") return { group: "命盘解读", label: "我的报告" };
  if (CANDIDATE_SET_ROUTE.test(pathname)) return isCandidateReading(search) ? { group: "档案", label: "出生时段资料" } : { group: "案例工作流", label: "未知时辰候选组" };
  if (CASE_REVISE_ROUTE.test(pathname)) return { group: "案例工作流", label: "修改出生资料" };
  if (CASE_REVISION_ROUTE.test(pathname)) {
    if (parseChartRoute(search).view === "reading") return { group: "命盘解读", label: "本盘判断" };
    if (view === "overview") return { group: "案例工作流", label: "命盘概览" };
    if (view === "transit") return { group: "案例工作流", label: "命盘运限" };
    if (view === "research") return { group: "案例工作流", label: "命盘研读" };
    return { group: "案例工作流", label: "命盘结构" };
  }
  if (pathname === "/compare/pair") return { group: "核对工作流", label: "双案例结构研究" };
  if (pathname === "/compare") return { group: "核对工作流", label: "命盘结构对照台" };
  if (pathname === "/knowledge") {
    if (!search || search === "?") return { group: "学习", label: "读懂报告里的词" };
    if (view === "rights") return { group: "知识工作流", label: "来源权利台账" };
    if (view === "coverage") return { group: "知识工作流", label: "依据覆盖审计" };
    return { group: "知识工作流", label: "个人典籍与引用" };
  }
  if (personalPageTitles[pathname]) return { group: "个人", label: personalPageTitles[pathname]! };
  if (pathname === "/help/reference") return { group: "支持", label: "帮助与安全边界" };
  if (pathname === "/settings/data") return { group: "支持", label: "数据管理与完整备份" };
  if (pathname === "/settings/calendar-divergence-audit") return { group: "支持", label: "连续历法差异审计" };
  if (pathname === "/settings/transit-review-inbox") return { group: "支持", label: "未核验审核收件箱" };
  if (pathname === "/settings/diagnostics") return { group: "支持", label: "设置与诊断" };
  return { group: "路径恢复", label: "页面未找到" };
}

function ReadingMark() {
  return <svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true">
    <path fill="#20605d" d="M20 1a19 19 0 0 1 18 25L27 14l-5 6-7-9L2 25A19 19 0 0 1 20 1Z"/>
    <circle cx="24" cy="10" r="3.6" fill="#fff9e8"/>
    <path fill="#20605d" d="M2 28 15 15l12 15-12-8-9 11ZM24 22l3-4 10 10-3 5Z"/>
    <path fill="#a54835" d="M8 34q13-6 24 0-13 10-24 0Z"/>
  </svg>;
}

function Brand({ reading = false }: { reading?: boolean }) {
  return (
    <AppLink href="/" className="brand" aria-label={reading ? "哈基米八字首页" : "哈基米八字研究台首页"}>
      {reading ? <ReadingMark /> : <img src="/brand-mark.svg" alt="" width="40" height="40" />}
      <span>
        <strong>哈基米</strong>
        <small>{reading ? "八字" : "八字研究台"}</small>
      </span>
    </AppLink>
  );
}

function ReadingHeader({ pathname, readingHref, person }: { pathname: string; readingHref?: string; person?: string }) {
  return <header className="reading-site-header" aria-label="哈基米八字">
    <div className="reading-site-header__inner">
      <AppLink href="/" className="reading-site-brand" aria-label="哈基米八字首页">
        <ReadingMark /><span>哈基米八字</span>
      </AppLink>
      {person && <span className="reading-site-person" title={person}>{person}</span>}
      <nav aria-label="主导航">
        <AppLink href="/" aria-current={pathname === "/" ? "page" : undefined}>首页</AppLink>
        {readingHref ? <ReadingSectionLinks key={readingHref} href={readingHref} here={CASE_REVISION_ROUTE.test(pathname)} />
          : <AppLink href="/new" aria-current={pathname === "/new" ? "page" : undefined}>填出生资料</AppLink>}
        <AppLink href="/reports" aria-current={pathname === "/reports" ? "page" : undefined}>我的报告</AppLink>
      </nav>
    </div>
  </header>;
}

function DesktopSidebar({ pathname, context }: { pathname: string; context: RouteContext }) {
  const settingsActive = isSettingsPath(pathname);
  const helpActive = pathname === "/help/reference";
  return (
    <aside className="desktop-sidebar" aria-label="研究台侧栏">
      <Brand />
      <AppLink
        href="/new"
        className={`primary-action sidebar-create ${pathname === "/new" ? "is-active" : ""}`}
        aria-label="新建排盘"
        aria-current={pathname === "/new" ? "page" : undefined}
        data-label="新建排盘"
      >
        <Plus aria-hidden="true" />
        <span>新建排盘</span>
      </AppLink>
      <p className="sidebar-nav-label" aria-hidden="true">研究工作流</p>
      <nav aria-label="主导航" className="sidebar-nav">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.match(pathname);
          return (
            <AppLink
              key={item.href}
              href={item.href}
              className={`nav-item ${active ? "is-active" : ""}`}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              data-label={item.label}
            >
              <Icon aria-hidden="true" />
              <span>{item.label}</span>
            </AppLink>
          );
        })}
      </nav>
      <div className="sidebar-route-context" aria-label={`当前位置：${context.group}，${context.label}`}>
        <small>{context.group}</small>
        <strong>{context.label}</strong>
        <span aria-hidden="true">LOCAL RESEARCH</span>
      </div>
      <div className="sidebar-footer">
        <div className="storage-status" title="数据保存在当前浏览器，不会自动云同步">
          <HardDrive aria-hidden="true" />
          <span>本地保存</span>
          <strong>未自动云同步</strong>
        </div>
        <AppLink
          href="/help/reference"
          className={`nav-item ${helpActive ? "is-active" : ""}`}
          aria-label="帮助与安全边界"
          aria-current={helpActive ? "page" : undefined}
          data-label="帮助与安全边界"
        >
          <CircleHelp aria-hidden="true" />
          <span>帮助与安全边界</span>
        </AppLink>
        <AppLink
          href="/settings/diagnostics"
          className={`nav-item ${settingsActive ? "is-active" : ""}`}
          aria-label="设置与诊断"
          aria-current={settingsActive ? "page" : undefined}
          data-label="设置与诊断"
        >
          <Settings aria-hidden="true" />
          <span>设置与诊断</span>
        </AppLink>
      </div>
    </aside>
  );
}

function MobileTopBar({ pathname, context, readingMode = false }: { pathname: string; context: RouteContext; readingMode?: boolean }) {
  const settingsActive = isSettingsPath(pathname);
  const helpActive = pathname === (readingMode ? "/help" : "/help/reference");
  return (
    <header className="mobile-topbar">
      <Brand reading={readingMode} />
      <div className="mobile-route-context" aria-label={`当前位置：${context.group}，${context.label}`}>
        <small>{context.group}</small>
        <strong>{context.label}</strong>
      </div>
      <div className="mobile-topbar-actions">
        <AppLink
          href={readingMode ? "/help" : "/help/reference"}
          className={`icon-button ${helpActive ? "is-active" : ""}`}
          aria-label={readingMode ? "使用帮助" : "帮助与安全边界"}
          aria-current={helpActive ? "page" : undefined}
        >
          <CircleHelp aria-hidden="true" />
        </AppLink>
        <AppLink
          href={readingMode ? "/settings" : "/settings/diagnostics"}
          className={`icon-button ${settingsActive ? "is-active" : ""}`}
          aria-label={readingMode ? "个人设置" : "设置与诊断"}
          aria-current={settingsActive ? "page" : undefined}
        >
          <Settings aria-hidden="true" />
        </AppLink>
      </div>
    </header>
  );
}

function MobileBottomNav({ pathname }: { pathname: string }) {
  return (
    <nav className="mobile-bottom-nav" aria-label="手机主导航">
      {mobileNavItems.map((item) => {
        const Icon = item.icon;
        const active = item.match(pathname);
        return (
          <AppLink
            key={item.href}
            href={item.href}
            className={`mobile-nav-item ${active ? "is-active" : ""}`}
            aria-label={item.label}
            aria-current={active ? "page" : undefined}
          >
            <Icon aria-hidden="true" />
            <span>{item.shortLabel}</span>
          </AppLink>
        );
      })}
    </nav>
  );
}

function CompactRouteContext({ context }: { context: RouteContext }) {
  return (
    <div className="compact-route-context" aria-label={`当前位置：${context.group}，${context.label}`}>
      <span>{context.group}</span>
      <strong>{context.label}</strong>
      <small aria-hidden="true">LOCAL RESEARCH</small>
    </div>
  );
}

function shortReleaseDigest(value: string | null): string {
  if (!value) return "未登记";
  if (value.length <= 24) return value;
  return `${value.slice(0, 12)}…${value.slice(-8)}`;
}

function ResearchPreviewBoundary() {
  const identity = CURRENT_RELEASE_ENGINEERING_IDENTITY;
  const evidenceId = identity.evidenceId || null;
  const evidenceState = !identity.evidenceBound
    ? "unbound"
    : evidenceId
      ? "bound"
      : "incomplete";
  const evidenceSummary = !identity.evidenceBound
    ? "工程证据未绑定"
    : evidenceId
      ? "工程证据标识已绑定"
      : "证据绑定声明不完整";
  return (
    <div
      className="preview-banner"
      role="note"
      aria-label="研究预览边界"
      data-db-generation={identity.dbGeneration}
      data-release-identity={identity.dbGeneration}
      data-release-family={identity.dbGeneration}
      data-schema-family={identity.dbGeneration}
      data-target-schema={identity.targetSchema}
      data-migration-id={identity.migrationId ?? "null"}
      data-engineering-evidence-state={evidenceState}
      data-engineering-evidence-only="true"
      data-current-build-evidence-verified="false"
      data-mutation-epoch-bypassed="false"
      data-public-release-authorized="false"
      data-expert-truth-established="false"
      data-formal-truth-established="false"
      data-expert-truth-claimed="false"
    >
      <span className="preview-banner__level">
        <i aria-hidden="true" />
        本地研究预览
      </span>
      <p>这里仅展示登记的工程身份与证据标识；本页不校验当前源码或构建是否仍与证据包一致，也不代表专家真值或公开发布授权。</p>
      <AppLink href="/help/reference" className="preview-banner__link">了解边界</AppLink>
      <details className="preview-banner__details">
        <summary>
          <span>登记工程身份</span>
          <strong><code>{identity.dbGeneration}</code> · Schema <code>{identity.targetSchema}</code> · migration <code>{identity.migrationId ?? "null"}</code></strong>
          <small data-evidence-state={evidenceState}>{evidenceSummary} · 当前构建未在此校验</small>
        </summary>
        <dl className="preview-banner__ledger" aria-label="当前工程发布身份详情">
          <div><dt>数据库代际</dt><dd><code>{identity.dbGeneration}</code></dd></div>
          <div><dt>目标 Schema</dt><dd><code>{identity.targetSchema}</code></dd></div>
          <div><dt>migrationId</dt><dd><code>{identity.migrationId ?? "null"}</code></dd></div>
          <div><dt>构建版本</dt><dd><code>{identity.buildVersion ?? "未登记"}</code></dd></div>
          <div><dt>存储清单摘要</dt><dd><code title={identity.manifestDigest ?? undefined}>{shortReleaseDigest(identity.manifestDigest)}</code></dd></div>
          <div data-evidence-state={evidenceState}>
            <dt>Release Evidence</dt>
            <dd>
              <span className="preview-banner__evidence-summary">{evidenceSummary}</span>
              {evidenceId ? <code className="preview-banner__evidence-id">{evidenceId}</code> : null}
            </dd>
          </div>
          <div className="preview-banner__authorization"><dt>验证与授权边界</dt><dd>登记的工程证据标识未在此校验当前工作树或构建；工程证据不等于专家真值，也不表示已获公开发布授权。</dd></div>
        </dl>
      </details>
    </div>
  );
}

const MemoizedDesktopSidebar = memo(DesktopSidebar);
const MemoizedMobileTopBar = memo(MobileTopBar);
const MemoizedMobileBottomNav = memo(MobileBottomNav);
const MemoizedCompactRouteContext = memo(CompactRouteContext);
const MemoizedResearchPreviewBoundary = memo(ResearchPreviewBoundary);

type AppShellProps = {
  pathname: string;
  search?: string;
  children: ReactNode;
  onPreloadRoute?: (pathname: string) => Promise<void>;
};

export function AppShell({ pathname, search = "", children, onPreloadRoute }: AppShellProps) {
  const [reading, register] = useState<ReadingDestination | null>(null);
  const readingSite = useMemo(() => ({ pathname, search, register }), [pathname, search]);
  const readingHref = reading?.owner === pathname + search ? reading.href : undefined;
  const releaseIdentity = CURRENT_RELEASE_ENGINEERING_IDENTITY;
  const online = useOnlineStatus();
  const { settings } = useLocalAppSettings();
  const routeContext = useMemo(() => routeContextForLocation(pathname, search), [pathname, search]);
  const readingMode = routeContext.group === "路径恢复" || Boolean(personalPageTitles[pathname]) || pathname === "/" || pathname === "/new" || pathname === "/example" || pathname === "/cases" || pathname === "/reports"
    || CASE_PROFILE_ROUTE.test(pathname)
    || (CANDIDATE_SET_ROUTE.test(pathname) && isCandidateReading(search))
    || (pathname === "/knowledge" && (!search || search === "?"))
    || CASE_REVISE_ROUTE.test(pathname)
    || (CASE_REVISION_ROUTE.test(pathname) && parseChartRoute(search).view === "reading");
  const currentRouteFamily = useMemo(() => routePreloadFamily(pathname), [pathname]);
  const preloadPolicy = currentRoutePreloadPolicy(online);
  const focusNavigationKey = `${pathname}\u0000${routeContext.group}\u0000${routeContext.label}`;
  const mainRef = useRef<HTMLElement>(null);
  const previousFocusNavigationKeyRef = useRef(focusNavigationKey);
  const preloadedRouteFamiliesRef = useRef(new Set<string>());
  const routePreloadEpochRef = useRef(0);

  const handleRoutePreloadIntent = ({ target }: { target: EventTarget | null }) => {
    if (currentRoutePreloadPolicy(online) !== "enabled" || !onPreloadRoute || !(target instanceof Element)) return;
    const link = target.closest("a[href]");
    const href = link?.getAttribute("href");
    if (
      !(link instanceof HTMLAnchorElement)
      || !href?.startsWith("/")
      || link.hasAttribute("download")
      || (link.target && link.target !== "_self")
    ) return;

    let routeUrl: URL;
    try {
      routeUrl = new URL(link.href, window.location.href);
    } catch {
      return;
    }
    if (routeUrl.pathname.length > MAX_INTERNAL_ROUTE_PATH_LENGTH) return;
    const routeFamily = routePreloadFamily(routeUrl.pathname);
    if (
      routeUrl.origin !== window.location.origin
      || routeFamily === currentRouteFamily
      || preloadedRouteFamiliesRef.current.has(routeFamily)
    ) return;

    const preloadEpoch = routePreloadEpochRef.current;
    preloadedRouteFamiliesRef.current.add(routeFamily);
    try {
      void onPreloadRoute(routeUrl.pathname).catch(() => {
        if (routePreloadEpochRef.current === preloadEpoch) {
          preloadedRouteFamiliesRef.current.delete(routeFamily);
        }
      });
    } catch {
      if (routePreloadEpochRef.current === preloadEpoch) {
        preloadedRouteFamiliesRef.current.delete(routeFamily);
      }
    }
  };

  useEffect(() => {
    if (previousFocusNavigationKeyRef.current === focusNavigationKey) return;
    previousFocusNavigationKeyRef.current = focusNavigationKey;
    mainRef.current?.focus({ preventScroll: true });
  }, [focusNavigationKey]);

  useEffect(() => {
    routePreloadEpochRef.current += 1;
    preloadedRouteFamiliesRef.current.clear();
  }, [onPreloadRoute]);

  return (
    <div
      className={`app-shell${readingMode ? " app-shell--reading" : ""}`}
      data-density={settings.preferredDensity}
      data-route-group={routeContext.group}
      data-route-context={routeContext.label}
      data-online={online ? "true" : "false"}
      data-route-preload-policy={preloadPolicy}
      data-release-identity={releaseIdentity.dbGeneration}
      data-release-family={releaseIdentity.dbGeneration}
      data-schema-family={releaseIdentity.dbGeneration}
      data-db-generation={releaseIdentity.dbGeneration}
      data-target-schema={releaseIdentity.targetSchema}
      data-migration-id={releaseIdentity.migrationId ?? "null"}
      data-engineering-evidence-only="true"
      data-release-evidence-bound={releaseIdentity.evidenceBound ? "true" : "false"}
      data-current-build-evidence-verified="false"
      data-mutation-epoch-bypassed="false"
      data-public-release-authorized="false"
      data-expert-truth-established="false"
      data-formal-truth-established="false"
      data-expert-truth-claimed="false"
      onFocusCapture={handleRoutePreloadIntent}
      onPointerDownCapture={handleRoutePreloadIntent}
      onPointerOver={handleRoutePreloadIntent}
    >
      <a className="skip-link" href="#main-content">跳到主要内容</a>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {online ? "浏览器报告当前在线。" : "浏览器报告当前离线；部分联网功能不可用。"}
      </span>
      {readingMode ? <ReadingHeader pathname={pathname} readingHref={readingHref} person={readingHref ? reading?.person : undefined} /> : <MemoizedDesktopSidebar pathname={pathname} context={routeContext} />}
      <MemoizedMobileTopBar pathname={pathname} context={routeContext} readingMode={readingMode} />
      <div className="app-column">
        {!online ? (
          <div className="global-status" role="note" data-offline-cache-verified="false">
            <WifiOff aria-hidden="true" />
            <span>
              <strong>浏览器报告当前离线</strong>
              <small>当前已加载的本地功能可继续使用；这不证明全部页面或资源已缓存，在线地点搜索不可用。</small>
            </span>
          </div>
        ) : null}
        {readingMode ? null : <><PwaInstallBanner /><MemoizedResearchPreviewBoundary /><MemoizedCompactRouteContext context={routeContext} /></>}
        {pathname === "/cases" ? (
          <nav className="archive-section-nav" aria-label="档案内容">
            <AppLink href="/cases" aria-current="page">命盘资料</AppLink>
            <AppLink href="/reports">已保存报告</AppLink>
          </nav>
        ) : null}
        <main ref={mainRef} className="app-main" id="main-content" tabIndex={-1} aria-label={`${routeContext.label}主要内容`}>
          <ReadingSiteContext.Provider value={readingMode ? readingSite : null}>{children}</ReadingSiteContext.Provider>
        </main>
        {readingMode ? <footer className="reading-site-footer">
          <nav aria-label="其他页面">
            <AppLink href="/knowledge" aria-current={pathname === "/knowledge" ? "page" : undefined}>学习</AppLink>
            <AppLink href="/settings" aria-current={pathname === "/settings" ? "page" : undefined}>我的</AppLink>
          </nav>
          <AppFeedbackDetails pathname={pathname} search={search} />
        </footer> : <AppFeedbackDetails pathname={pathname} search={search} />}
      </div>
      <MemoizedMobileBottomNav pathname={pathname} />
    </div>
  );
}
