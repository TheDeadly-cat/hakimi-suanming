import type { ResearchNoteRecord } from "@hakimi/contracts";
import { canonicalStringify } from "@hakimi/integrity";
import { readReadingExplanationIndex } from "./reading-explanation-index";
import { decodeReadingReportBundle } from "./local-reading-report-bundle";
import { isPackedReadingSnapshot, unpackReadingSnapshot } from "./local-reading-snapshot-codec";
import { decodeScopedReadingReport, SCOPED_READING_REPORT_TAG } from "./scoped-reading-report";
import { assertScopedReadingRecordBinding } from "./scoped-reading-record";
import { decodeMainRouteReadingReport, MAIN_ROUTE_READING_REPORT_TAG } from "./main-route-reading-report";
import { assertMainRouteReadingRecordBinding } from "./main-route-reading-record";

type SaveKind = "complete" | "scoped" | "main_route";
const load = (body: string) => isPackedReadingSnapshot(body) ? unpackReadingSnapshot(body) : body;

// Ignore only creation metadata. All conclusions, original words, evidence,
// coverage, profile, personal context and provenance still have to match.
async function identity(body: string, kind: SaveKind, note?: ResearchNoteRecord) {
  const text = await load(body);
  if (kind === "complete") {
    const bundle = await decodeReadingReportBundle(text);
    if (!bundle) return null;
    const index = readReadingExplanationIndex(bundle.archive);
    if (!index) return null;
    return canonicalStringify({ version: bundle.version, reading: bundle.reading,
      archive: bundle.archive.split("<!-- hakimi-reading-explanation-index-")[0], index: { ...index, generatedAt: "" } });
  }
  const report = kind === "scoped" ? await decodeScopedReadingReport(text) : await decodeMainRouteReadingReport(text);
  if (!report) return null;
  if (note) {
    if (report.kind === "scoped_reading") assertScopedReadingRecordBinding(note, report);
    else assertMainRouteReadingRecordBinding(note, report);
  }
  // Browsing a different year can add unrelated months to the live index.
  // Those counters are validated on decode, but are outside the saved selection.
  const counts = report.kind === "scoped_reading" ? {
    source: { ...report.source, availableConclusionCount: report.index.conclusions.length },
    scope: { ...report.scope, omittedConclusionCount: 0 }
  } : {};
  return canonicalStringify({ ...report, ...counts, reportId: "", saveAttemptId: "", createdAt: "", reading: "",
    index: { ...report.index, generatedAt: "" } });
}

export async function findUnchangedSave(records: ResearchNoteRecord[], kind: SaveKind, body: string,
  caseId: string, revisionId: string, tag: string, refs: readonly string[]) {
  const candidates = records.filter(record => record.lifecycle === "active" && record.caseId === caseId
    && record.anchor.kind === "revision" && record.anchor.revisionId === revisionId && record.tags.includes(tag)
    && record.tags.includes(SCOPED_READING_REPORT_TAG) === (kind === "scoped")
    && record.tags.includes(MAIN_ROUTE_READING_REPORT_TAG) === (kind === "main_route")
    && (kind === "main_route" || JSON.stringify(record.sourceRefs) === JSON.stringify(refs)));
  if (!candidates.length) return;
  const wanted = await identity(body, kind);
  if (!wanted) return;
  for (const note of candidates) {
    try {
      if (await identity(note.body, kind, note) === wanted) return note;
    } catch {
      // A damaged older record must neither block a fresh save nor be reused.
    }
  }
}
