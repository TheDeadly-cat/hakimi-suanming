import "fake-indexeddb/auto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import type { FullBackupEnvelope, FullBackupPayload, ResearchNoteRecord, RevisionRecord } from "@hakimi/contracts";
import { sha256BytesHex } from "@hakimi/integrity";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { CaseRepository, ResearchDatabase, ResearchRepository } from "@hakimi/storage";
import { applyPreparedFullBackup, createFullBackup, createFullBackupArchive, createFullBackupFromSnapshot,
  preflightFullBackupFile, prepareFullBackupFileImport } from "@hakimi/backup";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { buildBaziComprehensiveReading } from "../../../../packages/bazi-interpretation/src/comprehensive-reading";
import { buildReadingSynthesis } from "./local-reading-synthesis";
import { buildBriefReadingReport } from "./brief-reading-report";
import { buildLocalAnnualOutlook, type LocalAnnualOutlook } from "./local-annual-outlook";
import { buildReadingTimeline, type LocalReadingTimeline } from "./local-reading-timeline";
import { buildReadingExplanationIndex, readReadingExplanationIndex, READING_EXPLANATION_MARKER,
  type ReadingExplanationIndex } from "./reading-explanation-index";
import { decodeReadingReportBundle, encodeReadingReportBundle } from "./local-reading-report-bundle";
import { packReadingSnapshot, unpackReadingSnapshot } from "./local-reading-snapshot-codec";
import { LOCAL_READING_FEEDBACK_TAG, LOCAL_READING_SNAPSHOT_TAG } from "./local-reading-record";
import { LOCAL_READING_REVIEW_TAG } from "./local-reading-feedback";
import { LOCAL_READING_CONTEXT_TAG } from "./local-reading-context";
import { LOCAL_READING_CASE_REVIEW_TAG } from "./reading-case-review";
import { buildScopedReadingReport, encodeScopedReadingReport, SCOPED_READING_REPORT_TAG,
  type ScopedReadingReport } from "./scoped-reading-report";
import { readScopedReadingRecord, validateScopedReadingBackup } from "./scoped-reading-record";
import { buildMainRouteReading } from "./main-route-reading";
import { buildMainRouteReadingReport, decodeMainRouteReadingReport, encodeMainRouteReadingReport,
  MAIN_ROUTE_READING_REPORT_TAG, type MainRouteReadingReport } from "./main-route-reading-report";
import { buildMainRouteReadingRecordSourceRefs, readMainRouteReadingRecord } from "./main-route-reading-record";

const clocks = { case: "2026-11-15T01:00:00.000Z", index: "2026-11-15T01:05:00.000Z",
  report: "2026-11-15T01:10:00.000Z", note: "2026-11-15T01:15:00.000Z", backup: "2026-11-15T01:20:00.000Z" };
const options = { appVersion: "0.1.0-synthetic-main-route-mixed-backup", exportedAt: clocks.backup };
const databases: ResearchDatabase[] = [];
const receipts: Record<string, unknown>[] = [];
const caseName = "合成主走势人物 🌿 e\u0301";
const plainText = "# 合成旧式原文\r\n逐字保留 🌿 e\u0301\n并非新主走势报告。";
const maxReportBytes = 8 * 1024 * 1024;
const encoder = new TextEncoder();
let source: ReturnType<typeof repositories>, revision: RevisionRecord, nextRevision: RevisionRecord, otherRevision: RevisionRecord;
let index: ReadingExplanationIndex, annual: LocalAnnualOutlook, timeline: LocalReadingTimeline, scoped: ScopedReadingReport;
let three: MainRouteReadingReport, ten: MainRouteReadingReport, threeEncoded: string;
let sourceNotes: ResearchNoteRecord[], sourceSnapshot: FullBackupPayload, original: FullBackupEnvelope, originalZip: Uint8Array;
let legacyReport: { reading: string; archive: string; version: string };

function repositories(label: string) {
  const database = new ResearchDatabase(`main-route-mixed-backup-${label}-${crypto.randomUUID()}`, { targetSchema: 13, releaseWritesLocked: false });
  databases.push(database);
  return { database, cases: new CaseRepository(database, () => clocks.case), research: new ResearchRepository(database, () => clocks.note) };
}
function remember(receipt: Record<string, unknown>) {
  receipts.push(receipt);
  process.stdout.write(JSON.stringify(receipt) + "\n");
}
async function restoreChecked(destination: CaseRepository, zip: Uint8Array) {
  const preparation = await prepareFullBackupFileImport(destination, zip, options);
  await validateScopedReadingBackup(preparation.incoming.payload, preparation.currentSafetyBackup.payload);
  return applyPreparedFullBackup(destination, preparation);
}
async function zipFor(payload: FullBackupPayload): Promise<Uint8Array> {
  return createFullBackupArchive(await createFullBackupFromSnapshot(payload, options));
}
async function routeReport(mode: "three_years" | "ten_years", ids?: { reportId: string; saveAttemptId: string }, selectedYear = 2026) {
  const model = buildMainRouteReading({ revision, annual, timeline, selectedYear, range: mode, explanationIndex: index });
  return buildMainRouteReadingReport({ revision, caseName, index, model, annual, timeline,
    reportId: ids?.reportId ?? crypto.randomUUID(), saveAttemptId: ids?.saveAttemptId ?? crypto.randomUUID(), createdAt: clocks.report });
}
async function packed(report: MainRouteReadingReport) {
  const encoded = await encodeMainRouteReadingReport(report);
  expect(encoder.encode(encoded).byteLength).toBeLessThanOrEqual(maxReportBytes);
  return packReadingSnapshot(encoded, { forceEnvelope: true });
}

beforeAll(async () => {
  source = repositories("source");
  const input = { schemaVersion: "1.0.0" as const, calendarType: "gregorian" as const, date: "1995-08-18", time: "08:26",
    timePrecision: "exact_minute" as const, timeZone: "Asia/Shanghai", sex: "male" as const, lunarLeapMonth: false,
    location: { label: "Synthetic main-route mixed backup", latitude: null, longitude: null, precision: "unknown" as const },
    sourceNote: "Synthetic engineering fixture; no daily user data or prediction acceptance." };
  const calculated = await calculateChart(input, WORKING_DEFAULT_RULE_PROFILE);
  const first = await source.cases.createCase({ alias: caseName, calculated });
  revision = first.revisions[0]!;
  const next = await source.cases.addRevision(revision.caseId, await calculateChart({ ...input, time: "10:26" }, WORKING_DEFAULT_RULE_PROFILE));
  nextRevision = next.revisions.find(item => item.id !== revision.id)!;
  const other = await source.cases.createCase({ alias: "合成另一人物", calculated });
  otherRevision = other.revisions[0]!;
  // Repository creation uses its real clock. Every report must follow all
  // persisted revisions, without changing their integrity-bound input.
  const recorded = Math.max(...[revision, nextRevision, otherRevision].map(item => Date.parse(item.createdAt)));
  clocks.index = new Date(recorded + 1).toISOString();
  clocks.report = new Date(recorded + 2).toISOString();
  clocks.note = new Date(recorded + 3).toISOString();
  clocks.backup = new Date(recorded + 4).toISOString();
  options.exportedAt = clocks.backup;
  const assessment = buildBaziPreliminaryAssessment(revision), comprehensive = buildBaziComprehensiveReading(revision, assessment);
  annual = await buildLocalAnnualOutlook(revision, assessment, 2026);
  timeline = buildReadingTimeline({ revision, annual });
  const synthesis = buildReadingSynthesis({ revision, assessment, comprehensive, annual, timeline });
  const brief = buildBriefReadingReport(assessment, annual, { sourceRevision: revision, comprehensive, synthesis, timeline })!;
  index = buildReadingExplanationIndex({ revision, assessment, report: brief, synthesis, generatedAt: clocks.index });
  scoped = await buildScopedReadingReport({ index, query: { topic: "summary" },
    reportId: crypto.randomUUID(), saveAttemptId: crypto.randomUUID(), createdAt: clocks.report });
  [three, ten] = await Promise.all([routeReport("three_years"), routeReport("ten_years")]);
  threeEncoded = await encodeMainRouteReadingReport(three);
  const oldIndex = structuredClone(index);
  oldIndex.sourceSnapshot.reportVersion = "hakimi.local-reading-edition/0.22.0";
  legacyReport = { version: oldIndex.sourceSnapshot.reportVersion, reading: "旧完整阅读原句\r\n🌿 e\u0301 保留。",
    archive: `# 合成旧完整档案\n${READING_EXPLANATION_MARKER}\n${JSON.stringify(oldIndex)}\n<!-- /hakimi-reading-explanation-index-v1 -->` };
  expect(readReadingExplanationIndex(legacyReport.archive)).toEqual(oldIndex);
  const common = { caseId: revision.caseId, anchor: { kind: "revision" as const, revisionId: revision.id }, sourceRefs: [], lifecycle: "active" as const };
  sourceNotes = [
    await source.research.createResearchNote({ ...common, tags: [LOCAL_READING_SNAPSHOT_TAG], body: plainText }),
    await source.research.createResearchNote({ ...common, tags: [LOCAL_READING_SNAPSHOT_TAG], body: await packReadingSnapshot(await encodeReadingReportBundle(legacyReport)) }),
    await source.research.createResearchNote({ ...common, tags: [LOCAL_READING_SNAPSHOT_TAG, SCOPED_READING_REPORT_TAG],
      body: await packReadingSnapshot(await encodeScopedReadingReport(scoped), { forceEnvelope: true }) }),
    await source.research.createResearchNote({ ...common, tags: [LOCAL_READING_SNAPSHOT_TAG, MAIN_ROUTE_READING_REPORT_TAG],
      sourceRefs: buildMainRouteReadingRecordSourceRefs(three), body: await packed(three) }),
    await source.research.createResearchNote({ ...common, tags: [LOCAL_READING_SNAPSHOT_TAG, MAIN_ROUTE_READING_REPORT_TAG],
      sourceRefs: buildMainRouteReadingRecordSourceRefs(ten), body: await packed(ten) })
  ];
  sourceSnapshot = await source.cases.readFullDataSnapshot();
  original = await createFullBackup(source.cases, options);
  originalZip = createFullBackupArchive(original);
}, 60_000);

async function rejectRecordMetadata(defect: string, mutate: (note: ResearchNoteRecord) => void) {
  const changed = structuredClone(original.payload), note = changed.researchNotes.find(item => item.id === sourceNotes[3]!.id)!;
  mutate(note);
  // The report itself is still valid and unchanged. Only its record metadata
  // conflicts with the reader; the application preflight must catch that.
  expect(note.body).toBe(sourceNotes[3]!.body);
  expect(await decodeMainRouteReadingReport(await unpackReadingSnapshot(note.body))).toEqual(three);
  const incomingZip = await zipFor(changed), checked = await preflightFullBackupFile(incomingZip);
  expect(checked.payload.researchNotes).toHaveLength(5);
  const destination = repositories(`reject-metadata-${defect}`), before = await destination.cases.readFullDataSnapshot();
  const replace = vi.spyOn(destination.cases, "replaceFullDataSnapshot");
  await expect(restoreChecked(destination.cases, incomingZip)).rejects.toThrow();
  expect(replace).not.toHaveBeenCalled();
  expect(await destination.cases.readFullDataSnapshot()).toEqual(before);
  expect(await source.cases.readFullDataSnapshot()).toEqual(sourceSnapshot);
  remember({ scenario: `record-metadata-${defect}`, result: "rejected-before-write", reportBodyUnchanged: true,
    outerZipPreflight: "passed", replaceCalls: replace.mock.calls.length, destinationUnchanged: true, sourceUnchanged: true });
}

it.each([
  ["scoped", SCOPED_READING_REPORT_TAG], ["feedback", LOCAL_READING_FEEDBACK_TAG], ["review", LOCAL_READING_REVIEW_TAG],
  ["context", LOCAL_READING_CONTEXT_TAG], ["case-review", LOCAL_READING_CASE_REVIEW_TAG]
])("rejects conflicting reserved %s metadata in a valid main-route mixed ZIP before any restore", async (label, tag) => {
  await rejectRecordMetadata(`conflicting-${label}`, note => { note.tags.push(tag!); });
}, 60_000);

it.each(["missing-summary", "duplicate-summary", "lost-type-tag"])("rejects inconsistent %s metadata in a valid main-route mixed ZIP before any restore", async defect => {
  await rejectRecordMetadata(defect, note => {
    if (defect === "missing-summary") note.sourceRefs = [];
    // Two different summary entries pass the generic sourceRefs uniqueness
    // check, but one report must still have exactly one bound summary.
    else if (defect === "duplicate-summary") note.sourceRefs.push(note.sourceRefs[0]!.replace(three.reportId, crypto.randomUUID()));
    else note.tags = note.tags.filter(tag => tag !== MAIN_ROUTE_READING_REPORT_TAG);
  });
}, 60_000);

afterAll(async () => {
  vi.restoreAllMocks();
  for (const database of databases) { database.close(); await database.delete(); }
  // A unique external run directory preserves earlier receipts, including
  // failed runs. No repository/CI artifacts are written unless requested.
  const directory = process.env.HAKIMI_MAIN_ROUTE_BACKUP_EVIDENCE_DIR;
  if (directory) {
    const runDirectory = path.join(directory, `mixed-backup-${new Date().toISOString().replaceAll(":", "-")}-${crypto.randomUUID().slice(0, 8)}`);
    await mkdir(runDirectory, { recursive: true });
    await writeFile(path.join(runDirectory, "mixed-backup-receipts.json"), JSON.stringify({
      schema: "synthetic-main-route-mixed-backup-receipts/1", generatedAt: new Date().toISOString(),
      scope: "Synthetic Schema 13 ZIP integration; no native browser, daily data, human or device acceptance.",
      completedScenarios: receipts
    }, null, 2), { encoding: "utf8", flag: "wx" });
    if (originalZip) await writeFile(path.join(runDirectory, "synthetic-main-route-mixed-full-backup.zip"), originalZip, { flag: "wx" });
    process.stdout.write(`MAIN_ROUTE_BACKUP_EVIDENCE=${runDirectory}\n`);
  }
});

it("exports, preflights and restores legacy plain/full/scoped plus three- and ten-year routes with exact body bytes and frozen identities", async () => {
  expect([...originalZip.slice(0, 2)]).toEqual([0x50, 0x4b]);
  const checked = await preflightFullBackupFile(originalZip);
  expect(checked.payload.researchNotes).toHaveLength(5);
  await validateScopedReadingBackup(checked.payload);
  const destination = repositories("fresh"), preparation = await prepareFullBackupFileImport(destination.cases, originalZip, options);
  expect(preparation.currentSafetyBackup.payload.researchNotes).toEqual([]);
  await validateScopedReadingBackup(preparation.incoming.payload, preparation.currentSafetyBackup.payload);
  await applyPreparedFullBackup(destination.cases, preparation);
  destination.database.close(); await destination.database.open();
  const restored = await destination.cases.readFullDataSnapshot();
  // Full-backup export canonicalizes table order; compare repository reads
  // with repository reads, and separately compare the canonical re-export.
  expect(restored).toEqual(sourceSnapshot);
  const digests = [];
  for (const expected of sourceNotes) {
    const actual = await destination.research.getResearchNote(expected.id);
    expect(actual).toEqual(expected);
    const before = encoder.encode(expected.body), after = encoder.encode(actual!.body);
    expect(after).toEqual(before);
    digests.push({ id: expected.id, bodyUtf8Bytes: before.byteLength,
      originalSha256: await sha256BytesHex(before), restoredSha256: await sha256BytesHex(after) });
  }
  expect(restored.researchNotes.find(note => note.id === sourceNotes[0]!.id)!.body).toBe(plainText);
  expect(await readMainRouteReadingRecord(sourceNotes[0]!)).toBeNull();
  const oldText = await unpackReadingSnapshot(restored.researchNotes.find(note => note.id === sourceNotes[1]!.id)!.body);
  expect(await decodeReadingReportBundle(oldText)).toEqual(legacyReport);
  expect(await readScopedReadingRecord(restored.researchNotes.find(note => note.id === sourceNotes[2]!.id)!)).toEqual(scoped);
  const routes = [];
  for (const [offset, expected] of [three, ten].entries()) {
    const actualNote = restored.researchNotes.find(note => note.id === sourceNotes[offset + 3]!.id)!;
    const actual = await readMainRouteReadingRecord(actualNote);
    expect(actual).toEqual(expected);
    expect(await decodeMainRouteReadingReport(await unpackReadingSnapshot(actualNote.body))).toEqual(expected);
    expect(actual!.caseName).toBe(caseName);
    expect(actual!.source.caseId).toBe(revision.caseId);
    expect(actual!.source.revisionId).toBe(revision.id);
    expect(actual!.scope.mode).toBe(offset === 0 ? "three_years" : "ten_years");
    expect(actual!.model.range.startYear).toBe(2026);
    expect(actual!.model.range.endYear).toBe(offset === 0 ? 2028 : 2035);
    expect(actual!.model.stages).toEqual(expected.model.stages);
    expect(actual!.model.headline).toBe(expected.model.headline);
    expect(actual!.source).toEqual(expected.source);
    expect(actual!.model.sourceVersions).toEqual(expected.model.sourceVersions);
    routes.push({ reportId: actual!.reportId, caseName: actual!.caseName, source: actual!.source,
      scope: actual!.scope, headline: actual!.model.headline, stageCount: actual!.model.stages.length,
      stagesSha256: await sha256BytesHex(encoder.encode(JSON.stringify(actual!.model.stages))) });
  }
  const reexported = await createFullBackup(destination.cases, options), reexportedZip = createFullBackupArchive(reexported);
  expect(reexported.digests).toEqual(original.digests);
  expect((await preflightFullBackupFile(reexportedZip)).payload).toEqual(original.payload);
  remember({ scenario: "mixed-fresh-restore-and-reexport", result: "passed", databaseSchema: 13,
    zipBytes: originalZip.byteLength, zipSha256: await sha256BytesHex(originalZip), records: 5,
    reopened: true, bodyByteExact: true, reexportDigestsEqual: true, maxReportBytes, digests, routes });
}, 60_000);

it.each(["valid-route", "legacy-downgrade"] as const)("rejects a same-ID %s replacement and preserves the complete destination", async replacementKind => {
  const destination = repositories(`same-id-${replacementKind}`);
  await restoreChecked(destination.cases, originalZip);
  const before = await destination.cases.readFullDataSnapshot(), changed = structuredClone(original.payload);
  const changedNote = changed.researchNotes.find(note => note.id === sourceNotes[3]!.id)!;
  if (replacementKind === "valid-route") {
    const replacement = await routeReport("three_years", { reportId: three.reportId, saveAttemptId: three.saveAttemptId }, 2027);
    changedNote.body = await packed(replacement);
    changedNote.sourceRefs = buildMainRouteReadingRecordSourceRefs(replacement);
  } else {
    changedNote.body = "不能以旧原文替换已保存的主走势快照。";
    changedNote.tags = [LOCAL_READING_SNAPSHOT_TAG];
    changedNote.sourceRefs = [];
  }
  const incomingZip = await zipFor(changed);
  await preflightFullBackupFile(incomingZip);
  const replace = vi.spyOn(destination.cases, "replaceFullDataSnapshot");
  await expect(restoreChecked(destination.cases, incomingZip)).rejects.toThrow("同一记录 ID、不同内容");
  expect(replace).not.toHaveBeenCalled();
  expect(await destination.cases.readFullDataSnapshot()).toEqual(before);
  remember({ scenario: `same-id-${replacementKind}`, result: "rejected-before-write", outerZipPreflight: "passed",
    replaceCalls: replace.mock.calls.length, destinationUnchanged: true });
}, 60_000);

it.each(["cross-revision", "cross-person", "bad-metadata", "bad-hash", "missing-marker", "unknown-version",
  "duplicate-report-id", "duplicate-save-attempt-id", "duplicate-scoped-report-id", "duplicate-scoped-save-attempt-id"])("rejects %s inside an otherwise valid mixed ZIP before restoring any record", async defect => {
  const changed = structuredClone(original.payload), note = changed.researchNotes.find(item => item.id === sourceNotes[3]!.id)!;
  if (defect === "cross-revision") note.anchor = { kind: "revision", revisionId: nextRevision.id };
  else if (defect === "cross-person") {
    note.caseId = otherRevision.caseId;
    note.anchor = { kind: "revision", revisionId: otherRevision.id };
  } else if (defect === "missing-marker") note.body = "专用标记丢失，不能作为普通原文恢复。";
  else if (defect === "unknown-version") {
    const newline = threeEncoded.indexOf("\n");
    note.body = await packReadingSnapshot(threeEncoded.slice(0, newline).replace("v1", "v99") + threeEncoded.slice(newline), { forceEnvelope: true });
  } else if (defect.startsWith("duplicate-")) {
    const conflicting = defect.includes("scoped-") ? scoped : three;
    const duplicate = await routeReport("three_years", {
      reportId: defect.endsWith("report-id") ? conflicting.reportId : crypto.randomUUID(),
      saveAttemptId: defect.endsWith("save-attempt-id") ? conflicting.saveAttemptId : crypto.randomUUID()
    });
    changed.researchNotes.push({ ...structuredClone(note), id: crypto.randomUUID(),
      sourceRefs: buildMainRouteReadingRecordSourceRefs(duplicate), body: await packed(duplicate) });
  } else {
    const newline = threeEncoded.indexOf("\n"), raw = JSON.parse(threeEncoded.slice(newline + 1));
    if (defect === "bad-metadata") raw.caseName = "另一份报告的人物名";
    else raw.sha256 = "0".repeat(64);
    note.body = await packReadingSnapshot(threeEncoded.slice(0, newline + 1) + JSON.stringify(raw), { forceEnvelope: true });
  }
  const incomingZip = await zipFor(changed), checked = await preflightFullBackupFile(incomingZip);
  expect(checked.payload.researchNotes).toHaveLength(defect.startsWith("duplicate-") ? 6 : 5);
  const destination = repositories(`reject-${defect}`), before = await destination.cases.readFullDataSnapshot();
  const replace = vi.spyOn(destination.cases, "replaceFullDataSnapshot");
  await expect(restoreChecked(destination.cases, incomingZip)).rejects.toThrow();
  expect(replace).not.toHaveBeenCalled();
  expect(await destination.cases.readFullDataSnapshot()).toEqual(before);
  expect(await source.cases.readFullDataSnapshot()).toEqual(sourceSnapshot);
  remember({ scenario: defect, result: "rejected-before-write", outerZipPreflight: "passed", replaceCalls: replace.mock.calls.length,
    destinationUnchanged: true, sourceUnchanged: true });
}, 60_000);
