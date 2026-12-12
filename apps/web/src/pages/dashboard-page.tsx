import {
  ArrowRight,
  Bookmark,
  BookOpenText,
  CalendarDays,
  Database,
  FileUp,
  GitCompareArrows,
  HardDriveDownload,
  Layers3,
  RefreshCw
} from "lucide-react";
import { type ComponentProps, lazy, Suspense, useEffect, useMemo, useState } from "react";
import { AppLink } from "../lib/router";
import { periodHistoryIdentity, readPeriodStep, writePeriodStep } from "../lib/reading-period-history";
import { useResearchSubjectPage } from "../lib/use-cases";
import { useDashboardReadingContext } from "../lib/use-dashboard-reading-context";
import { RECENT_SAVED_VIEW_INDEX_LIMIT, useRecentSavedViews } from "../lib/use-recent-saved-views";
import { formatDateTime } from "../lib/format";
import { safeVisibleText } from "../lib/visible-text";
import {
  FULL_BACKUP_EXPORT_MARKER_KEY,
  inspectFullBackupExportMarker,
  type FullBackupExportMarkerInspection
} from "../lib/backup-health";
import {
  presentBaziResearchSubject,
  presentBaziSavedView
} from "../lib/research-workspace-presentation";
import { CurrentReadingNavigation } from "../components/reading-site-navigation";
import readingMountainsUrl from "../assets/reading-mountains-v1.png";
import "./dashboard-page.css";

const DashboardRecentReport = lazy(() => import("../components/dashboard-recent-report").then(module => ({ default: module.DashboardRecentReport })));
const DashboardMainRoute = lazy(() => import("../components/dashboard-main-route").then(module => ({ default: module.DashboardMainRoute })));

function YearPreview({ caseRecord, revision, href, onSelection }: ComponentProps<typeof DashboardMainRoute>) {
  const identity = periodHistoryIdentity(revision, false);
  const [expanded, setExpanded] = useState(() => readPeriodStep(identity)?.view === "overview");
  const [requested, setRequested] = useState(expanded);
  return <details className="dashboard-year-preview" open={expanded} onToggle={event => {
    if (event.target !== event.currentTarget) return;
    const open = event.currentTarget.open;
    setExpanded(open);
    if (open) setRequested(true);
    else if (readPeriodStep(identity)) writePeriodStep(identity, null, "replace");
  }}>
    <summary>在这里翻看年份</summary>
    {requested && <Suspense fallback={<p role="status">正在打开解读…</p>}>
      <DashboardMainRoute caseRecord={caseRecord} revision={revision} href={href} onSelection={onSelection} />
    </Suspense>}
  </details>;
}

function FirstReading() {
  return <>
    <section className="dashboard-opening" aria-labelledby="empty-title">
      <img className="dashboard-opening__landscape" src={readingMountainsUrl} alt="" />
      <div className="dashboard-opening__copy">
        <h1 id="empty-title">读一读你的八字</h1>
        <p>从今年的工作、收入和感情说起。</p>
        <div className="dashboard-reading-context__actions">
          <AppLink href="/new" className="primary-action">用我的出生资料 <ArrowRight aria-hidden="true" /></AppLink>
          <AppLink href="/example" className="text-link dashboard-example" aria-labelledby="example-link-label" aria-describedby="example-subject">
            <span id="example-link-label">先看一个例子</span><small id="example-subject">小林的年度解读</small>
          </AppLink>
        </div>
      </div>
    </section>
    <article className="dashboard-excerpt" aria-labelledby="dashboard-peach-title">
      <header><p>小禾的解读节选 · 虚构示例</p><h2 id="dashboard-peach-title">“桃花”是什么意思？</h2></header>
      <div>
        <p>见面聊得投缘，分开后还想再约，这就是两个人之间的吸引力。小禾的八字里，出生那一天带“桃花”，传统上就用它来谈这种感觉。</p>
        <AppLink href="/example?sample=day-stars" className="text-link">读小禾的例子 <ArrowRight aria-hidden="true" /></AppLink>
      </div>
    </article>
  </>;
}
const DASHBOARD_RECENT_SUBJECT_LIMIT = 4;
const DASHBOARD_RECENT_SAVED_VIEW_DISPLAY_LIMIT = 6;
const DASHBOARD_SUBJECT_TAG_LIMIT = 256;
const MAX_DASHBOARD_IDENTIFIER_LENGTH = 512;
const DASHBOARD_SUBJECT_PAGE_QUERY = { limit: DASHBOARD_RECENT_SUBJECT_LIMIT };
const UNSAFE_DASHBOARD_IDENTIFIER_PATTERN = /[\s/\\?#%\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/u;
const UNSAFE_DASHBOARD_HREF_PATTERN = /[\\\u0000-\u0020\u007f-\u009f\u00a0\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/u;

const DASHBOARD_SAFETY_ATTRIBUTES = {
  "data-release-identity": "legacy-v13",
  "data-release-family": "legacy-v13",
  "data-schema-family": "legacy-v13",
  "data-db-generation": "13",
  "data-target-schema": "13",
  "data-migration-id": "null",
  "data-engineering-evidence-only": "true",
  "data-formal-truth-established": "false",
  "data-expert-conclusion-established": "false",
  "data-expert-truth-claimed": "false",
  "data-scientific-validity-claimed": "false",
  "data-public-release-authorized": "false",
  "data-system-share-allowed": "false",
  "data-mutation-mode": "read-only-no-mutation",
  "data-mutation-epoch-bypassed": "false",
  "data-mutation-epoch-state": "not_bypassed",
  "data-record-write-performed": "false",
  "data-record-write-state": "not_started",
  "data-chart-or-storage-mutation-performed": "false",
  "data-result": "null"
} as const;

function readDashboardBackupMarker(): FullBackupExportMarkerInspection {
  if (typeof window === "undefined") {
    return { status: "storage_unavailable", exportedAt: null, exportedAtMs: null };
  }
  try {
    return inspectFullBackupExportMarker(window.localStorage);
  } catch {
    return { status: "storage_unavailable", exportedAt: null, exportedAtMs: null };
  }
}

function safeDashboardIdentifier(value: unknown): value is string {
  return typeof value === "string"
    && value.length > 0
    && value.length <= MAX_DASHBOARD_IDENTIFIER_LENGTH
    && value === value.trim()
    && !UNSAFE_DASHBOARD_IDENTIFIER_PATTERN.test(value);
}

function safeDashboardInternalHref(value: unknown): value is string {
  if (
    typeof value !== "string"
    || value.length === 0
    || value.length > 2_048
    || value !== value.trim()
    || !value.startsWith("/")
    || value.startsWith("//")
    || UNSAFE_DASHBOARD_HREF_PATTERN.test(value)
  ) return false;
  try {
    const decodedValue = decodeURIComponent(value);
    const decodedPath = decodedValue.split(/[?#]/u, 1)[0] ?? "";
    return decodedPath.startsWith("/")
      && !decodedPath.startsWith("//")
      && !UNSAFE_DASHBOARD_HREF_PATTERN.test(decodedValue)
      && !decodedPath.split("/").some((segment) => segment === "." || segment === "..");
  } catch {
    return false;
  }
}

function duplicateIds(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates].sort();
}

function orderByUpdatedAt<T extends { id: string; updatedAt: string }>(records: readonly T[]): T[] {
  return records
    .map((record) => ({ record, timestamp: Date.parse(record.updatedAt) }))
    .sort((left, right) => {
      const leftTimestamp = Number.isFinite(left.timestamp) ? left.timestamp : Number.NEGATIVE_INFINITY;
      const rightTimestamp = Number.isFinite(right.timestamp) ? right.timestamp : Number.NEGATIVE_INFINITY;
      if (rightTimestamp !== leftTimestamp) return rightTimestamp - leftTimestamp;
      return left.record.id < right.record.id ? -1 : left.record.id > right.record.id ? 1 : 0;
    })
    .map(({ record }) => record);
}

function dashboardRecordAlias(value: unknown): string {
  return safeVisibleText(value, "未命名记录", 120);
}

function dashboardSavedViewName(value: unknown): string {
  return safeVisibleText(value, "未命名保存视图", 120);
}

function shortDashboardReference(value: string): string {
  const visible = safeVisibleText(value, "不可显示", 240);
  return visible.length > 24 ? `${visible.slice(0, 12)}…${visible.slice(-8)}` : visible;
}

function dashboardDuplicateCaption(values: readonly string[]): string {
  const visible = values.slice(0, 8).map(shortDashboardReference);
  return `${visible.join("、")}${values.length > visible.length ? `，另有 ${values.length - visible.length} 个未展开` : ""}`;
}

function dashboardBackupMarkerCaption(marker: FullBackupExportMarkerInspection): string {
  switch (marker.status) {
    case "recorded": return "导出后仍需人工验档";
    case "missing": return "未发现导出提醒";
    case "storage_unavailable": return "标记存储不可读";
    case "invalid": return "标记时间格式无效";
    case "future": return "标记晚于设备时间";
    case "clock_unavailable": return "设备时间不可校验";
  }
}

function dashboardBackupMarkerIssueDetail(marker: FullBackupExportMarkerInspection): string {
  switch (marker.status) {
    case "storage_unavailable":
      return "浏览器无法读取本机备份标记；这不等于没有备份，也不能证明已有备份。";
    case "invalid":
      return "本机备份标记不是有效 UTC 时间；当前不会把它当作导出记录。";
    case "future":
      return "本机备份标记晚于当前设备时间；请核对设备时钟和实际备份文件。";
    case "clock_unavailable":
      return "当前设备时间无法用于校验本机备份标记；请核对系统时钟和实际备份文件。";
    case "missing":
      return "本机没有完整备份导出提醒；这不等于已确认没有外部备份文件。";
    case "recorded":
      return "本机存在完整备份导出提醒，但它不是文件可打开或可恢复的证据。";
  }
}

export function DashboardPage() {
  const { subjects, total, loading, error, refresh: refreshSubjects } = useResearchSubjectPage(DASHBOARD_SUBJECT_PAGE_QUERY);
  const { context: readingContext, refresh: refreshReadingContext, updatePreview } = useDashboardReadingContext();
  const {
    savedViews,
    loading: savedViewsLoading,
    error: savedViewsError,
    refresh: refreshSavedViews
  } = useRecentSavedViews();
  const subjectIntegrityError = useMemo(() => {
    if (loading || error) return null;
    if (!Number.isSafeInteger(total) || total < 0 || total < subjects.length) {
      return `案例索引总数 ${total} 与当前页 ${subjects.length} 条记录不一致。`;
    }
    if (subjects.length > DASHBOARD_RECENT_SUBJECT_LIMIT) {
      return `案例索引返回 ${subjects.length} 条记录，超过首页约定的 ${DASHBOARD_RECENT_SUBJECT_LIMIT} 条上限。`;
    }
    if (subjects.some((subject) => (
      !safeDashboardIdentifier(subject.id)
      || typeof subject.alias !== "string"
      || typeof subject.updatedAt !== "string"
      || !subject.alias.trim()
      || subject.alias !== subject.alias.trim()
      || !subject.updatedAt.trim()
      || subject.updatedAt !== subject.updatedAt.trim()
    ))) {
      return "案例索引包含类型无效、空白或带首尾空格的 ID / 别名 / 更新时间，已拒绝建立首页最近记录。";
    }
    if (subjects.some((subject) => (
      !Array.isArray(subject.tags)
      || subject.tags.some((tag) => typeof tag !== "string")
    ))) {
      return "案例索引包含类型无效的标签列表，已拒绝建立首页标签摘要。";
    }
    const excessiveTagSubject = subjects.find((subject) => subject.tags.length > DASHBOARD_SUBJECT_TAG_LIMIT);
    if (excessiveTagSubject) {
      return `记录“${dashboardRecordAlias(excessiveTagSubject.alias)}”包含 ${excessiveTagSubject.tags.length} 个标签，超过首页 ${DASHBOARD_SUBJECT_TAG_LIMIT} 项安全处理上限。`;
    }
    const duplicates = duplicateIds(subjects.map((subject) => subject.id));
    if (duplicates.length) return `案例索引包含重复记录：${dashboardDuplicateCaption(duplicates)}。`;
    const invalidTimestamp = subjects.find((subject) => !Number.isFinite(Date.parse(subject.updatedAt)));
    if (invalidTimestamp) return `记录“${dashboardRecordAlias(invalidTimestamp.alias)}”的更新时间无法解析。`;
    try {
      const invalidRouteSubject = subjects.find((subject) => (
        !safeDashboardInternalHref(presentBaziResearchSubject(subject).href)
      ));
      return invalidRouteSubject
        ? `记录“${dashboardRecordAlias(invalidRouteSubject.alias)}”没有通过首页内部路由绑定校验。`
        : null;
    } catch {
      return "案例索引无法生成可验证的首页内部路由。";
    }
  }, [error, loading, subjects, total]);
  const savedViewIntegrityError = useMemo(() => {
    if (savedViewsLoading || savedViewsError) return null;
    if (savedViews.length > RECENT_SAVED_VIEW_INDEX_LIMIT) {
      return `保存视图索引返回 ${savedViews.length} 条记录，超过首页 ${RECENT_SAVED_VIEW_INDEX_LIMIT} 条安全处理上限。`;
    }
    if (savedViews.some((view) => (
      !safeDashboardIdentifier(view.id)
      || typeof view.name !== "string"
      || typeof view.updatedAt !== "string"
      || !view.name.trim()
      || view.name !== view.name.trim()
      || !view.updatedAt.trim()
      || view.updatedAt !== view.updatedAt.trim()
    ))) {
      return "保存视图包含类型无效、空白或带首尾空格的 ID / 名称 / 更新时间，已拒绝建立首页快捷入口。";
    }
    const duplicates = duplicateIds(savedViews.map((view) => view.id));
    if (duplicates.length) return `保存视图包含重复记录：${dashboardDuplicateCaption(duplicates)}。`;
    const invalidTimestamp = savedViews.find((view) => !Number.isFinite(Date.parse(view.updatedAt)));
    if (invalidTimestamp) return `保存视图“${dashboardSavedViewName(invalidTimestamp.name)}”的更新时间无法解析。`;
    try {
      const invalidRouteView = savedViews.find((view) => (
        !safeDashboardInternalHref(presentBaziSavedView(view).href)
      ));
      return invalidRouteView
        ? `保存视图“${dashboardSavedViewName(invalidRouteView.name)}”没有通过首页内部路由绑定校验。`
        : null;
    } catch {
      return "保存视图索引无法生成可验证的首页内部路由。";
    }
  }, [savedViews, savedViewsError, savedViewsLoading]);
  const subjectError = error ?? subjectIntegrityError;
  const savedViewError = savedViewsError ?? savedViewIntegrityError;
  const subjectIndexState = loading ? "reading" : subjectError ? "unavailable" : "readable";
  const savedViewIndexState = savedViewsLoading ? "reading" : savedViewError ? "unavailable" : "readable";
  const visibleSubjectError = subjectError
    ? safeVisibleText(subjectError, "案例索引返回了不可显示的错误。", 800)
    : null;
  const visibleSavedViewError = savedViewError
    ? safeVisibleText(savedViewError, "保存视图索引返回了不可显示的错误。", 800)
    : null;
  const orderedSubjects = useMemo(
    () => subjectError ? [] : orderByUpdatedAt(subjects),
    [subjectError, subjects]
  );
  const orderedSavedViews = useMemo(
    () => savedViewError ? [] : orderByUpdatedAt(savedViews),
    [savedViewError, savedViews]
  );
  const visibleSavedViews = orderedSavedViews.slice(0, DASHBOARD_RECENT_SAVED_VIEW_DISPLAY_LIMIT);
  const latest = subjectError ? undefined : orderedSubjects[0];
  const [backupMarker, setBackupMarker] = useState<FullBackupExportMarkerInspection>(readDashboardBackupMarker);
  const lastFullBackupExportedAt = backupMarker.exportedAt;
  const backupMarkerUnavailable = backupMarker.status === "storage_unavailable"
    || backupMarker.status === "clock_unavailable";
  const backupMarkerInvalid = backupMarker.status === "invalid" || backupMarker.status === "future";
  const backupExportedAtMs = backupMarker.exportedAtMs;
  const backupMarkerIssueDetail = dashboardBackupMarkerIssueDetail(backupMarker);
  const latestKnownUpdateMs = useMemo(() => {
    const timestamps: number[] = [];
    if (!subjectError && orderedSubjects[0]) timestamps.push(Date.parse(orderedSubjects[0].updatedAt));
    if (!savedViewError && orderedSavedViews[0]) timestamps.push(Date.parse(orderedSavedViews[0].updatedAt));
    return timestamps.length ? Math.max(...timestamps) : null;
  }, [orderedSavedViews, orderedSubjects, savedViewError, subjectError]);
  const latestKnownUpdateIso = latestKnownUpdateMs === null
    ? null
    : new Date(latestKnownUpdateMs).toISOString();
  const knownUpdatesAfterBackup = Boolean(
    backupExportedAtMs !== null
    && Number.isFinite(backupExportedAtMs)
    && latestKnownUpdateMs !== null
    && latestKnownUpdateMs > backupExportedAtMs
  );
  const hasKnownLocalRecords = (!subjectError && total > 0)
    || (!savedViewsLoading && !savedViewError && savedViews.length > 0);

  useEffect(() => {
    const refreshBackupMarker = () => setBackupMarker(readDashboardBackupMarker());
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === FULL_BACKUP_EXPORT_MARKER_KEY) refreshBackupMarker();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") refreshBackupMarker();
    };
    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", refreshBackupMarker);
    document.addEventListener("visibilitychange", handleVisibility);
    refreshBackupMarker();
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", refreshBackupMarker);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const refreshDashboardIndexes = () => {
    void refreshSubjects();
    void refreshSavedViews();
    void refreshReadingContext();
  };

  const recordsPulse = loading ? "读取中" : subjectError ? "不可用" : total;
  const backupPulse = loading || savedViewsLoading
    ? "检查中"
    : subjectError || savedViewError
      ? "暂不可判定"
    : !hasKnownLocalRecords
      ? "暂无可见资料"
      : backupMarkerUnavailable || backupMarkerInvalid
        ? "暂不可判定"
      : knownUpdatesAfterBackup
        ? "可见资料已更新"
      : lastFullBackupExportedAt
        ? "有导出记录"
        : "待处理";
  const backupTone = !loading && !savedViewsLoading && (
    Boolean(subjectError)
    || Boolean(savedViewError)
    || (hasKnownLocalRecords && (
      backupMarkerUnavailable
      || backupMarkerInvalid
      || knownUpdatesAfterBackup
      || !lastFullBackupExportedAt
    ))
  ) ? "attention" : "quiet";
  const savedViewPulse = savedViewsLoading ? "读取中" : savedViewError ? "不可用" : String(savedViews.length);
  const dashboardState = loading || savedViewsLoading
    ? "loading"
    : subjectError || savedViewError
      ? "degraded"
      : backupTone === "attention" && !latest
        ? "attention"
        : "ready";
  const backupPanelStateClass = backupMarker.status === "invalid"
    ? "marker-invalid"
    : backupMarker.status === "future"
      ? "marker-future"
      : backupMarkerUnavailable
        ? "marker-unavailable"
        : knownUpdatesAfterBackup
          ? "known-updates-after-export"
          : lastFullBackupExportedAt
            ? "has-export-record"
            : "needs-attention";
  const chooseReport = <>
    <div>
      <h1 id="dashboard-reading-person-title">{readingContext.status === "checking" ? "正在打开上次的阅读" : "继续上次的阅读"}</h1>
      <p role="status">{readingContext.status === "checking" ? "正在读取出生资料…"
        : readingContext.status === "unavailable" ? "上次阅读的资料已不可用或暂时无法核对，请重新选择。"
          : "到「我的报告」里按名字找人，继续看解读。"}</p>
    </div>
    {readingContext.status !== "checking" && <div className="dashboard-reading-context__actions">
      <AppLink href="/reports" className="primary-action">打开我的报告 <ArrowRight aria-hidden="true" /></AppLink>
      <AppLink href="/example" className="text-link">先看一个例子</AppLink>
    </div>}
  </>;
  const currentReadingPanel = <section className="dashboard-reading-context" aria-label={readingContext.status === "ready" ? dashboardRecordAlias(readingContext.caseRecord.alias) : undefined}
    aria-labelledby={readingContext.status === "ready" ? undefined : "dashboard-reading-person-title"} data-reading-context-state={readingContext.status}>
        {readingContext.status === "ready" ? <>
          <CurrentReadingNavigation href={readingContext.href} person={dashboardRecordAlias(readingContext.caseRecord.alias)} />
          <img className="dashboard-return-landscape" src={readingMountainsUrl} alt="" />
          <Suspense fallback={<p role="status">正在打开上次的阅读…</p>}>
            <DashboardRecentReport key={readingContext.caseRecord.id} caseId={readingContext.caseRecord.id}>
              <p className="dashboard-reading-caption dashboard-person-summary">
                上次阅读 <AppLink href={`/reports?case=${encodeURIComponent(readingContext.caseRecord.id)}`}>这个人的报告</AppLink>
              </p>
              <h1>{dashboardRecordAlias(readingContext.caseRecord.alias)}的解读</h1>
            </DashboardRecentReport>
          </Suspense>
          {readingContext.revision.id !== readingContext.caseRecord.latestRevisionId
            ? <p className="dashboard-reading-history-note">这是上次查看的旧资料，不会自动切到新资料。</p> : null}
          <div className="dashboard-reading-context__actions">
            <AppLink href={readingContext.href} className="dashboard-continue-link"
              aria-labelledby="dashboard-continue-title" aria-describedby="dashboard-continue-position">
              <span id="dashboard-continue-title">回到上次读到的地方</span>
              <span id="dashboard-continue-position">{dashboardRecordAlias(readingContext.caseRecord.alias)}
                {readingContext.position && " · " + readingContext.position}</span>
              <ArrowRight aria-hidden="true" />
            </AppLink>
            <AppLink href="/new" className="text-link">用另一份出生资料</AppLink>
            <AppLink href="/example" className="text-link">先看一个例子</AppLink>
          </div>
          <YearPreview key={readingContext.revision.id} caseRecord={readingContext.caseRecord} revision={readingContext.revision} href={readingContext.href} onSelection={updatePreview} />
        </> : readingContext.status === "none" ? <Suspense fallback={chooseReport}><DashboardRecentReport>{chooseReport}</DashboardRecentReport></Suspense> : chooseReport}
      </section>;

  const availabilityPanel = loading ? (
        <div className="dashboard-skeleton" role="status" aria-label="正在读取本地案例">
          <span />
          <span />
          <span />
        </div>
      ) : subjectError ? (
        <section className="dashboard-library-unavailable" aria-labelledby="dashboard-library-unavailable-title">
          <div className="empty-mark" aria-hidden="true"><Database /></div>
          <div>
            <h1 id="dashboard-library-unavailable-title">资料暂时打不开</h1>
            <p role="alert">请先重试。如果仍然打不开，可以检查备份或查看诊断信息。</p>
            <details className="dashboard-library-error-detail">
              <summary>查看诊断信息</summary>
              <p>{visibleSubjectError}</p>
              <AppLink href="/settings/diagnostics">打开诊断页面</AppLink>
            </details>
            <div className="button-row">
              <button
                type="button"
                className="secondary-action dashboard-library-retry"
                data-retry-scope="subject-and-saved-view-indexes"
                disabled={loading || savedViewsLoading}
                aria-busy={loading || savedViewsLoading}
                onClick={refreshDashboardIndexes}
              >
                <RefreshCw aria-hidden="true" />{loading || savedViewsLoading ? "正在读取资料" : "重试"}
              </button>
              <AppLink href="/settings/data" className="secondary-action">检查数据与备份</AppLink>
              <AppLink href="/example" className="text-link">先看一个例子</AppLink>
              <AppLink href="/help" className="text-link">查看本地数据说明</AppLink>
            </div>
          </div>
        </section>
      ) : total === 0 ? <FirstReading /> : null;

  return (
    <div
      className="page page--dashboard"
      data-state={dashboardState}
      data-subject-index-state={subjectIndexState}
      data-saved-view-index-state={savedViewIndexState}
      data-backup-marker-status={backupMarker.status}
      data-backup-evidence-state={backupPanelStateClass}
      data-known-updates-after-export={String(knownUpdatesAfterBackup)}
      data-dashboard-authority="source-bound-reading-and-index-summary"
      {...DASHBOARD_SAFETY_ATTRIBUTES}
      aria-busy={loading || savedViewsLoading}
    >
      {loading || subjectError ? availabilityPanel
        : readingContext.status === "ready" ? currentReadingPanel
          : total === 0 && readingContext.status !== "checking" ? availabilityPanel : currentReadingPanel}
      <details className="dashboard-more-tools"><summary>专业工具</summary>
        <nav className="dashboard-tool-links" aria-label="命盘与依据">
          <AppLink href="/cases"><Database aria-hidden="true" />浏览案例库</AppLink>
          <AppLink href="/compare"><GitCompareArrows aria-hidden="true" />命盘结构对照</AppLink>
          <AppLink href="/settings/diagnostics#settings-rule-packs"><CalendarDays aria-hidden="true" />排盘规则</AppLink>
          <AppLink href="/knowledge?view=rights"><BookOpenText aria-hidden="true" />核对知识来源</AppLink>
        </nav>
        <details className="dashboard-overview-tools"><summary>导入资料与备份</summary>
          <nav className="dashboard-tool-links" aria-label="本机资料操作">
            <AppLink href="/cases?import=csv"><FileUp aria-hidden="true" />CSV 批量导入</AppLink>
            <AppLink href="/settings/data"><HardDriveDownload aria-hidden="true" />完整备份与恢复</AppLink>
          </nav>
          {!loading && !subjectError && hasKnownLocalRecords ? (
            <section className={`dashboard-panel dashboard-panel--backup ${backupPanelStateClass}`} aria-labelledby="backup-health-title">
              <div className="dashboard-panel-heading">
                <h2 id="backup-health-title">备份记录</h2>
                <HardDriveDownload aria-hidden="true" />
              </div>
              {backupMarkerUnavailable || backupMarkerInvalid ? (
                <div className="dashboard-panel-message is-error" role={backupMarkerInvalid ? "alert" : "status"}>
                  <strong>备份状态暂不可判定</strong>
                  <small>{backupMarkerIssueDetail} 请打开数据管理页核对文件与导出记录。</small>
                </div>
              ) : knownUpdatesAfterBackup && latestKnownUpdateIso && lastFullBackupExportedAt ? (
                <div className="dashboard-panel-message is-warning" role="status">
                  <strong>可见资料晚于上次导出记录</strong>
                  <small>上次导出记录为 {formatDateTime(lastFullBackupExportedAt)}，当前已读取资料最近更新于 {formatDateTime(latestKnownUpdateIso)}。这已经足以提示重新备份，但仍不代表其他分区没有更晚变化。</small>
                </div>
              ) : lastFullBackupExportedAt ? (
                <div className="dashboard-panel-message">
                  <strong>上次完整备份导出记录：{formatDateTime(lastFullBackupExportedAt)}</strong>
                  <small>{savedViewError ? "保存视图索引当前不可读，无法完整比较已知更新时间。" : "当前首页已读取的案例与保存视图没有显示更晚时间。"} 这仍只表示导出曾被请求或保存；请人工确认文件可打开，不能据此证明十六分区完整可恢复。</small>
                </div>
              ) : (
                <div className="dashboard-panel-message is-warning" role="status">
                  <strong>尚未确认完整备份</strong>
                  <small>要换电脑或清理浏览器，先导出完整备份，并确认文件能打开。平时重读保存的解读，点「我的报告」。</small>
                </div>
              )}
              <AppLink href="/settings/data" className="text-link">导出完整备份 <ArrowRight aria-hidden="true" /></AppLink>
            </section>
          ) : null}
        </details>
        <details className="dashboard-overview-tools"><summary>工作台概览与资料统计</summary>
          <dl className="dashboard-pulse" aria-label="本机工作台摘要" aria-live="polite" aria-atomic="true" aria-busy={loading || savedViewsLoading}>
            <div data-tone={subjectError ? "attention" : "quiet"}>
              <dt>本地命盘与记录</dt>
              <dd><strong>{recordsPulse}</strong><small>{subjectError ? "未取得可靠计数" : "当前浏览器"}</small></dd>
            </div>
            <div data-tone={savedViewError ? "attention" : "quiet"}>
              <dt>近期视图</dt>
              <dd><strong>{savedViewPulse}</strong><small>仅显示已保存条件</small></dd>
            </div>
            <div data-tone={backupTone}>
              <dt>完整备份</dt>
              <dd><strong>{backupPulse}</strong><small>{dashboardBackupMarkerCaption(backupMarker)}</small></dd>
            </div>
          </dl>
          <div className="dashboard-grid">
            <section className="flat-section dashboard-recent" aria-labelledby="dashboard-recent-title">
              <div className="section-heading-row">
                <div><p className="eyebrow">最近更新的档案</p><h2 id="dashboard-recent-title">{loading ? "正在读取本地记录" : subjectError ? "案例库不可用" : total ? `${total} 条本地记录` : "等待第一条记录"}</h2></div>
                <AppLink href="/cases" className="text-link">查看案例库 <ArrowRight aria-hidden="true" /></AppLink>
              </div>
              {!loading && !subjectError && total > orderedSubjects.length ? <p className="dashboard-recent-scope">首页按更新时间仅展示最近 {orderedSubjects.length} 条；完整的 {total} 条记录请进入案例库核对。</p> : null}
              <div className="recent-list" data-has-records={!subjectError && orderedSubjects.length > 0}>
                {!subjectError ? orderedSubjects.map((item, index) => {
                  const presentation = presentBaziResearchSubject(item);
                  return (
                    <AppLink key={item.id} href={presentation.href} className="recent-row">
                      <span
                        className="recent-icon"
                        data-recency-rank={String(index + 1).padStart(2, "0")}
                        data-record-kind={presentation.kind}
                        aria-hidden="true"
                      >
                        {presentation.kind === "candidate_set" ? <Layers3 /> : <Database />}
                      </span>
                      <span><strong>{dashboardRecordAlias(item.alias)}</strong><small>{safeVisibleText(presentation.detail, "记录详情不可显示", 160)} · {formatDateTime(item.updatedAt)}</small></span>
                      <ArrowRight aria-hidden="true" />
                    </AppLink>
                  );
                }) : null}
                {!loading && subjectError ? <p className="muted-copy">案例库读取失败；这里没有显示空库结论或近似记录。</p> : null}
                {!loading && !subjectError && !orderedSubjects.length ? <p className="muted-copy">保存命盘后，可以从这里继续阅读。</p> : null}
              </div>
            </section>

            <aside className="dashboard-side-stack" aria-label="研究快捷入口">
              <section className="dashboard-panel dashboard-panel--saved" aria-labelledby="saved-view-title">
                <div className="dashboard-panel-heading">
                  <h2 id="saved-view-title">保存的研究筛选条件</h2>
                  <Bookmark aria-hidden="true" />
                </div>
                {savedViewsLoading ? <p className="dashboard-panel-message" role="status">正在读取本机保存视图…</p> : null}
                {savedViewError ? (
                  <div className="dashboard-panel-message is-error" role="alert">
                    <strong>保存视图暂不可读</strong>
                    <small>{visibleSavedViewError}；没有执行或近似恢复任何查询。</small>
                    <button type="button" className="secondary-action dashboard-inline-retry" disabled={savedViewsLoading} aria-busy={savedViewsLoading} onClick={() => void refreshSavedViews()}>
                      <RefreshCw aria-hidden="true" />{savedViewsLoading ? "正在读取" : "重新读取"}
                    </button>
                  </div>
                ) : null}
                {!savedViewsLoading && !savedViewError ? (
                  <div className="saved-view-list">
                    {orderedSavedViews.length > visibleSavedViews.length ? <p className="dashboard-saved-view-scope">首页仅展示最近 {visibleSavedViews.length} / {orderedSavedViews.length} 个保存视图；完整条件请进入专业研究检索核对。</p> : null}
                    {visibleSavedViews.map((view, index) => {
                      const presentation = presentBaziSavedView(view);
                      return (
                        <AppLink key={view.id} href={presentation.href} className="saved-view-row">
                          <span className="saved-view-row__rank" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                          <span><strong>{dashboardSavedViewName(view.name)}</strong><small>{safeVisibleText(presentation.label, "视图类型不可显示", 160)} · {formatDateTime(view.updatedAt)}</small></span>
                          <ArrowRight aria-hidden="true" />
                        </AppLink>
                      );
                    })}
                    {!visibleSavedViews.length ? <p className="dashboard-panel-message">在专业研究检索中保存常用条件后，会出现在这里。</p> : null}
                  </div>
                ) : null}
                <AppLink href="/cases/research" className="text-link">打开专业研究检索 <ArrowRight aria-hidden="true" /></AppLink>
              </section>
            </aside>
          </div>
        </details>
      </details>
    </div>
  );
}
