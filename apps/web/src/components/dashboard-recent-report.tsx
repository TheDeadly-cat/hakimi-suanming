import { useEffect, useState, type ReactNode } from "react";
import { liveQuery } from "dexie";
import { caseRepository } from "@hakimi/storage";
import { LOCAL_READING_SNAPSHOT_TAG } from "../lib/local-reading-record";
import { mainRouteLibraryTitle, readMainRouteReadingRecordSummary } from "../lib/main-route-reading-record";
import { listedScopedReadingTitle } from "../lib/scoped-reading-record";
import { safeVisibleText } from "../lib/visible-text";
import { AppLink } from "../lib/router";

type RecentReport = { id: string; caseId: string; title: string; createdAt: string };

async function newestSavedReport(caseId?: string): Promise<RecentReport | null> {
  const db = caseRepository.database;
  return db.transaction("r", db.cases, db.researchNotes, async () => {
    const charts = await caseRepository.listCases({ lifecycle: "active" });
    const people = new Map(charts.filter(chart => !caseId || chart.id === caseId).map(chart => [chart.id, chart.alias]));
    let newest: RecentReport | null = null;
    const notes = caseId ? db.researchNotes.where("[caseId+lifecycle]").equals([caseId, "active"])
      : db.researchNotes.where("tags").equals(LOCAL_READING_SNAPSHOT_TAG);
    // Stream records without unpacking snapshots or retaining their bodies on the homepage.
    await notes.each(note => {
      const alias = people.get(note.caseId);
      if (alias === undefined || note.lifecycle !== "active" || note.anchor.kind !== "revision"
        || !note.tags.includes(LOCAL_READING_SNAPSHOT_TAG)) return;
      if (newest && (newest.createdAt > note.createdAt || (newest.createdAt === note.createdAt && newest.id <= note.id))) return;
      const summary = readMainRouteReadingRecordSummary(note);
      const title = summary ? mainRouteLibraryTitle(summary.caseName, summary.scopeTitle) : `${alias} · ${listedScopedReadingTitle(note) ?? "阅读报告"}`;
      newest = { id: note.id, caseId: note.caseId, createdAt: note.createdAt, title: safeVisibleText(title, "已保存的报告", 200) };
    });
    return newest;
  });
}

export function DashboardRecentReport({ caseId, children }: { caseId?: string; children?: ReactNode }) {
  const [recent, setRecent] = useState<RecentReport | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const subscription = liveQuery(() => newestSavedReport(caseId)).subscribe({
      next: value => { setRecent(value); setFailed(false); },
      error: () => { setRecent(null); setFailed(true); }
    });
    return () => subscription.unsubscribe();
  }, [caseId]);
  if (failed) return <><p role="status">最近保存的报告暂时读不到，可以到「我的报告」里再试。</p>{children}</>;
  if (!recent || (caseId && recent.caseId !== caseId)) return <>{children}</>;
  return <><section className="dashboard-saved-reading" aria-label="最近保存">
    <div><p>最近保存</p>{caseId ? <h2>{recent.title}</h2> : <h1 id="dashboard-reading-person-title">{recent.title}</h1>}</div>
    <AppLink className="primary-action" href={`/reports?case=${encodeURIComponent(recent.caseId)}&report=${encodeURIComponent(recent.id)}`}>打开这份报告</AppLink>
  </section>{!caseId && <div className="dashboard-reading-context__actions">
    <AppLink href="/reports" className="text-link">打开我的报告</AppLink>
    <AppLink href="/new" className="text-link">用另一份出生资料</AppLink>
    <AppLink href="/example" className="text-link">先看一个例子</AppLink>
  </div>}</>;
}
