import { verifyTimeObservation } from "./reported-time-window";
import type { FullBackupPayload, ResearchNoteRecord, RevisionRecord } from "@hakimi/contracts";
import { canonicalStringify } from "@hakimi/integrity";
import { LOCAL_READING_SNAPSHOT_TAG } from "./local-reading-record";
import { isPackedReadingSnapshot, unpackReadingSnapshot } from "./local-reading-snapshot-codec";
import { decodeScopedReadingReport, isScopedReadingReport, SCOPED_READING_REPORT_TAG, type ScopedReadingReport } from "./scoped-reading-report";
import { MAIN_ROUTE_READING_REPORT_TAG } from "./main-route-reading-report";
import { assertMainRouteReadingRecordBinding, readMainRouteReadingRecord } from "./main-route-reading-record";
import { calendarTitle } from "./reading-calendar-selection";

const titlePrefix = "hakimi.scoped-reading-title/v1:";
export function scopedReadingTitle(report: ScopedReadingReport): string {
  const choice = report.scope.selection;
  if (choice.kind === "summary") return "个人解读摘要";
  const path = choice.branchId === "forward" ? " · 按顺行假设" : choice.branchId === "backward" ? " · 按逆行假设" : "";
  if (choice.kind === "month") return `${report.index.conclusions[0]!.label}${path}`;
  if (choice.kind === "calendar") return calendarTitle(choice) + path;
  const topic = { career: "工作", wealth: "收支", relationship: "感情" }[choice.domain];
  return `${choice.year ? `${choice.year}年` : ""}${topic}解读${path}`;
}
export function scopedReadingTitleRefs(report: ScopedReadingReport): string[] {
  const ref = titlePrefix + scopedReadingTitle(report);
  return ref.length <= 500 ? [ref] : [];
}
/** Optional listing hint. Old records open without one. */
export function listedScopedReadingTitle(record: ResearchNoteRecord): string | null {
  if (!record.tags.includes(SCOPED_READING_REPORT_TAG)) return null;
  const refs = record.sourceRefs.filter(ref => ref.startsWith(titlePrefix));
  return refs.length === 1 ? refs[0]!.slice(titlePrefix.length).trim() || null : null;
}
export function assertScopedReadingRecordBinding(record: ResearchNoteRecord, report: ScopedReadingReport, revision?: RevisionRecord): void {
  const titleRefs = record.sourceRefs.filter(ref => ref.startsWith(titlePrefix));
  if (titleRefs.length && canonicalStringify(titleRefs) !== canonicalStringify(scopedReadingTitleRefs(report))) {
    throw new Error("报告标题和保存的原文不一致，请核对这份记录。");
  }
  if (!record.tags.includes(SCOPED_READING_REPORT_TAG) || !record.tags.includes(LOCAL_READING_SNAPSHOT_TAG)
    || record.anchor.kind !== "revision" || report.source.caseId !== record.caseId || report.source.revisionId !== record.anchor.revisionId
    || !Number.isFinite(Date.parse(record.createdAt)) || Date.parse(report.createdAt) > Date.parse(record.createdAt)) {
    throw new Error("这份范围报告与保存记录的归属、类型或时间不一致，未自动关联。");
  }
  if (revision && (revision.id !== report.source.revisionId || revision.caseId !== report.source.caseId
    || revision.manifest.resultHash !== report.source.chartResultHash || revision.manifest.ruleProfileDigest !== report.source.ruleProfileDigest
    || canonicalStringify(revision.input) !== canonicalStringify(report.index.sourceSnapshot.input)
    || canonicalStringify(revision.timeCalibration) !== canonicalStringify(report.index.sourceSnapshot.timeCalibration))) {
    throw new Error("范围报告与备份中的资料修订不一致，尚未恢复任何记录。");
  }
}

/** Legacy notes remain byte-preserved. A tagged or recognized scoped report is strict. */
export async function readScopedReadingRecord(record: ResearchNoteRecord): Promise<ScopedReadingReport | null> {
  const tagged = record.tags.includes(SCOPED_READING_REPORT_TAG);
  if (!tagged && !isScopedReadingReport(record.body) && !isPackedReadingSnapshot(record.body)) return null;
  let text = record.body;
  if (isPackedReadingSnapshot(text)) {
    try { text = await unpackReadingSnapshot(text); }
    catch (reason) { if (tagged) throw reason; return null; }
  }
  const report = await decodeScopedReadingReport(text);
  if (!report && tagged) throw new Error("这条范围报告的格式未能核对，原记录仍保留，未作为普通原文打开。");
  if (report) assertScopedReadingRecordBinding(record, report);
  return report;
}

/** Application-level semantic preflight, alongside the existing full-backup hashes. */
type ReadingBackupRecords = Pick<FullBackupPayload, "researchNotes" | "revisions"> & Partial<Pick<FullBackupPayload, "candidateSets">>;
export async function validateScopedReadingBackup(incoming: ReadingBackupRecords, current?: ReadingBackupRecords): Promise<void> {
  const observations = new Set<string>();
  const currentCandidates = new Map(current?.candidateSets?.map(record => [record.id, record]) ?? []);
  for (const record of incoming.candidateSets ?? []) {
    const parts = await verifyTimeObservation(record);
    const local = currentCandidates.get(record.id);
    if (local && (parts || await verifyTimeObservation(local)) && local.snapshotDigest !== record.snapshotDigest) {
      throw new Error("同一候选资料的出生时段或原始快照不同，已停止恢复。");
    }
    if (!parts) continue;
    if (observations.has(parts.observation.observationId)) throw new Error("出生时段原始记录重复，无法恢复。");
    observations.add(parts.observation.observationId);
  }
  const revisions = new Map(incoming.revisions.map(revision => [revision.id, revision]));
  const currentNotes = new Map(current?.researchNotes.map(note => [note.id, note]) ?? []);
  const reportIds = new Set<string>();
  const attemptIds = new Set<string>();
  for (const note of incoming.researchNotes) {
    const mainRoute = await readMainRouteReadingRecord(note);
    const report = mainRoute ?? await readScopedReadingRecord(note);
    const existing = currentNotes.get(note.id);
    if (existing && (existing.body !== note.body || mainRoute && canonicalStringify(existing) !== canonicalStringify(note))
      && (report || existing.tags.includes(SCOPED_READING_REPORT_TAG) || existing.tags.includes(MAIN_ROUTE_READING_REPORT_TAG))) {
      throw new Error("备份中有同一记录 ID、不同内容的范围报告，已停止恢复；本机原报告不会被覆盖。");
    }
    if (!report) continue;
    const revision = revisions.get(report.source.revisionId);
    if (!revision) throw new Error("备份中的范围报告缺少所属资料修订，尚未恢复任何记录。");
    if (report.kind === "main_route_reading") assertMainRouteReadingRecordBinding(note, report, revision);
    else assertScopedReadingRecordBinding(note, report, revision);
    if (reportIds.has(report.reportId) || attemptIds.has(report.saveAttemptId)) {
      throw new Error("备份包含重复的范围报告或保存尝试，已停止恢复，未创建重复报告。");
    }
    reportIds.add(report.reportId); attemptIds.add(report.saveAttemptId);
  }
}
