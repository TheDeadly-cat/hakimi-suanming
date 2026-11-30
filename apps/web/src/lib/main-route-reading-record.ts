import type { ResearchNoteRecord, RevisionRecord } from "@hakimi/contracts";
import { canonicalStringify } from "@hakimi/integrity";
import { LOCAL_READING_FEEDBACK_TAG, LOCAL_READING_SNAPSHOT_TAG } from "./local-reading-record";
import { isPackedReadingSnapshot, unpackReadingSnapshot } from "./local-reading-snapshot-codec";
import { decodeMainRouteReadingReport, isMainRouteReadingReport, MAIN_ROUTE_READING_REPORT_TAG, type MainRouteReadingReport } from "./main-route-reading-report";
import { SCOPED_READING_REPORT_TAG } from "./scoped-reading-report";
import { LOCAL_READING_REVIEW_TAG } from "./local-reading-feedback";
import { LOCAL_READING_CONTEXT_TAG } from "./local-reading-context";
import { LOCAL_READING_CASE_REVIEW_TAG } from "./reading-case-review";

const summaryPrefix = "hakimi.main-route-summary/v1:";
export type MainRouteReadingRecordSummary = { caseName: string; scopeTitle: string; branchLabel: string; reportId: string };
export function mainRouteLibraryTitle(caseName: string, scopeTitle: string): string {
  const period = scopeTitle.replace(/ · 按当前修订的起运方向$/u, "");
  return `${caseName} · ${period}的解读`;
}
const summaryFor = (report: MainRouteReadingReport): MainRouteReadingRecordSummary => ({ caseName: report.caseName, scopeTitle: report.scope.title,
  branchLabel: report.scope.branchLabel, reportId: report.reportId });
export function buildMainRouteReadingRecordSourceRefs(report: MainRouteReadingReport): string[] {
  const result = summaryPrefix + JSON.stringify(summaryFor(report));
  if (result.length > 500) throw new Error("主走势的保存摘要过长，请缩短人物显示名后重试。");
  return [result];
}

/** Lightweight listing hint only. Opening still validates the complete snapshot. */
export function readMainRouteReadingRecordSummary(record: ResearchNoteRecord): MainRouteReadingRecordSummary | null {
  if (!record.tags.includes(MAIN_ROUTE_READING_REPORT_TAG)) return null;
  const values = record.sourceRefs.filter(value => value.startsWith("hakimi.main-route-summary/"));
  if (values.length !== 1 || !values[0]!.startsWith(summaryPrefix)) return null;
  try {
    const text = values[0]!.slice(summaryPrefix.length), raw: unknown = JSON.parse(text);
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || JSON.stringify(raw) !== text) return null;
    const value = raw as MainRouteReadingRecordSummary;
    if (Object.keys(value).sort().join(",") !== "branchLabel,caseName,reportId,scopeTitle" || typeof value.caseName !== "string" || !value.caseName || value.caseName.length > 80
      || typeof value.scopeTitle !== "string" || typeof value.branchLabel !== "string" || typeof value.reportId !== "string") return null;
    return value;
  } catch { return null; }
}

export function assertMainRouteReadingRecordBinding(record: ResearchNoteRecord, report: MainRouteReadingReport, revision?: RevisionRecord): void {
  const refs = record.sourceRefs.filter(value => value.startsWith("hakimi.main-route-summary/"));
  const conflictingTags = [SCOPED_READING_REPORT_TAG, LOCAL_READING_FEEDBACK_TAG, LOCAL_READING_REVIEW_TAG, LOCAL_READING_CONTEXT_TAG, LOCAL_READING_CASE_REVIEW_TAG];
  if (!record.tags.includes(MAIN_ROUTE_READING_REPORT_TAG) || record.tags.some(tag => conflictingTags.includes(tag))
    || !record.tags.includes(LOCAL_READING_SNAPSHOT_TAG) || record.anchor.kind !== "revision"
    || record.caseId !== report.source.caseId || record.anchor.revisionId !== report.source.revisionId || !Number.isFinite(Date.parse(record.createdAt))
    || Date.parse(record.createdAt) < Date.parse(report.createdAt) || canonicalStringify(refs) !== canonicalStringify(buildMainRouteReadingRecordSourceRefs(report))) {
    throw new Error("这份主走势快照与保存记录的人物、范围、摘要或时间不一致，未自动关联。");
  }
  const snapshot = report.index.sourceSnapshot;
  if (revision && (revision.id !== report.source.revisionId || revision.caseId !== report.source.caseId || revision.manifest.resultHash !== report.source.chartResultHash
    || revision.manifest.ruleProfileDigest !== report.source.ruleProfileDigest || canonicalStringify(revision.input) !== canonicalStringify(snapshot.input)
    || canonicalStringify(revision.ruleProfile) !== canonicalStringify(snapshot.ruleProfile) || canonicalStringify(revision.timeCalibration) !== canonicalStringify(snapshot.timeCalibration)
    || canonicalStringify({ engine: revision.manifest.engine, timeZoneDatabase: revision.manifest.timeZoneDatabase ?? null }) !== canonicalStringify(snapshot.engineVersions))) {
    throw new Error("主走势快照与备份中的资料修订不一致，尚未恢复任何记录。");
  }
}

/** Tagged or recognized reports fail closed; legacy unrecognized notes remain intact. */
export async function readMainRouteReadingRecord(record: ResearchNoteRecord): Promise<MainRouteReadingReport | null> {
  const tagged = record.tags.includes(MAIN_ROUTE_READING_REPORT_TAG) || record.sourceRefs.some(value => value.startsWith("hakimi.main-route-summary/"));
  if (!tagged && !isMainRouteReadingReport(record.body) && !isPackedReadingSnapshot(record.body)) return null;
  let body = record.body;
  if (isPackedReadingSnapshot(body)) {
    try { body = await unpackReadingSnapshot(body); }
    catch (error) { if (tagged) throw error; return null; }
  }
  const report = await decodeMainRouteReadingReport(body);
  if (!report && tagged) throw new Error("这条主走势快照的格式未能核对，原记录仍保留，未作为普通原文打开。");
  if (report) assertMainRouteReadingRecordBinding(record, report);
  return report;
}
