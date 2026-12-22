import "fake-indexeddb/auto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { canonicalStringify, sha256BytesHex } from "@hakimi/integrity";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { CaseRepository, ResearchDatabase, ResearchRepository } from "@hakimi/storage";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { buildBaziComprehensiveReading } from "../../../../packages/bazi-interpretation/src/comprehensive-reading";
import { exampleBirthInput } from "./example-birth-input";
import { annualPersonalGuide } from "./annual-personal-guide";
import { buildReadingContextRecord, LOCAL_READING_CONTEXT_TAG, resolveReadingContext } from "./local-reading-context";
import { buildContextualReadingBundle } from "./local-contextual-reading-record";
import { buildLocalAnnualOutlookRange } from "./local-annual-outlook";
import { ANNUAL_DOMAIN_READING_VERSION, buildAnnualDomainReading } from "./local-annual-domain-reading";
import { buildReadingAnnualEvents } from "./local-annual-event-record";
import { buildReadingAnnualLifeStories } from "./annual-life-story";
import { buildReadingSynthesis } from "./local-reading-synthesis";
import { buildBriefReadingReport } from "./brief-reading-report";
import { buildReadingExplanationIndex } from "./reading-explanation-index";
import { buildMainRouteReading } from "./main-route-reading";
import { buildMainRouteReadingReport, describeMainRouteReadingReport, encodeMainRouteReadingReport,
  MAIN_ROUTE_READING_REPORT_TAG } from "./main-route-reading-report";
import { buildMainRouteReadingRecordSourceRefs, readMainRouteReadingRecord } from "./main-route-reading-record";
import { LOCAL_READING_SNAPSHOT_TAG } from "./local-reading-record";
import { packReadingSnapshot } from "./local-reading-snapshot-codec";

const db = new ResearchDatabase("synthetic-main-route-context-" + crypto.randomUUID(), { targetSchema: 13, releaseWritesLocked: false });
const notes = new ResearchRepository(db);
const caseName = "合成在职背景";
const digest = (value: unknown) => sha256BytesHex(new TextEncoder().encode(canonicalStringify(value)));

async function fixture(relationship: "unspecified" | "single" | "separated" | "married" = "unspecified") {
  const calculated = await calculateChart(exampleBirthInput, WORKING_DEFAULT_RULE_PROFILE);
  const revision = (await new CaseRepository(db).createCase({ alias: caseName, calculated })).revisions[0]!;
  const target = { caseId: revision.caseId, anchor: { kind: "revision" as const, revisionId: revision.id }, lifecycle: "active" as const };
  const body = await buildReadingContextRecord(revision, null, { work: "employed", relationship,
    fromYear: 2026, toYear: 2028, notes: "仅供合成测试的在职背景，保留原文。\n下一行 🌿" });
  const record = await notes.createResearchNote({ ...target, body, tags: [LOCAL_READING_CONTEXT_TAG], sourceRefs: [] });
  const resolved = await resolveReadingContext({ revision, records: await notes.listResearchNotesByCase(revision.caseId) });
  expect(resolved.issues).toEqual([]);
  expect(resolved.latest?.ref.noteId).toBe(record.id);
  const assessment = buildBaziPreliminaryAssessment(revision);
  const comprehensive = buildBaziComprehensiveReading(revision, assessment);
  const annual = await buildLocalAnnualOutlookRange(revision, assessment, 2026, 2028);
  const annualDomains = { version: ANNUAL_DOMAIN_READING_VERSION, revisionId: revision.id, chartResultHash: revision.manifest.resultHash,
    includeHour: assessment.sourceBinding.includeHour, startYear: 2026, endYear: 2028,
    years: annual.years.map(year => buildAnnualDomainReading({ revision, assessment, year })) };
  const contextual = buildContextualReadingBundle({ revision, assessment, comprehensive, annualDomains, context: resolved.latest, referenceYear: 2026 })!;
  const annualEvents = buildReadingAnnualEvents({ revision, assessment, annual, annualDomains, contextual });
  const annualLifeStories = buildReadingAnnualLifeStories({ revision, assessment, annual, annualDomains, annualEvents, contextual });
  const synthesis = buildReadingSynthesis({ revision, assessment, comprehensive, annual });
  const report = buildBriefReadingReport(assessment, annual, { sourceRevision: revision, comprehensive, synthesis,
    annualDomains, annualEvents, annualLifeStories, contextual })!;
  const index = buildReadingExplanationIndex({ revision, assessment, report, synthesis,
    context: contextual.contextSource, generatedAt: new Date().toISOString() });
  return { revision, annual, index, target, record, context: contextual.contextSource };
}

let data: Awaited<ReturnType<typeof fixture>>;
beforeAll(async () => { data = await fixture(); });
afterAll(async () => { await db.delete(); });

it.each([["single", "相识"], ["separated", "不能推断会复合"], ["married", "日常安排"]] as const)(
  "uses only the stated relationship context: %s", async (state, limit) => {
    const { index, annual } = await fixture(state);
    const item = index.conclusions.find(c => c.scope.level === "year" && c.scope.year === 2028 && c.domain === "relationship")!;
    const guide = annualPersonalGuide(index, item, annual);
    expect(guide?.limit).toContain(limit);
    expect(guide?.change).not.toContain("确定关系");
    expect(guide?.trait).not.toContain("仅供合成测试");
  });

function build(range: "year" | "three_years", index = data.index) {
  return buildMainRouteReading({ revision: data.revision, annual: data.annual, selectedYear: 2026, range, explanationIndex: index });
}

async function reportFor(range: "year" | "three_years", index = data.index) {
  return buildMainRouteReadingReport({ revision: data.revision, annual: data.annual, model: build(range, index), index,
    caseName, reportId: crypto.randomUUID(), saveAttemptId: crypto.randomUUID(), createdAt: new Date().toISOString() });
}

it.each(["year", "three_years"] as const)("retains the contextual %s wording, every interval and its sources after reopening", async range => {
  const report = await reportFor(range);
  const years = range === "year" ? [2026] : [2026, 2027, 2028];
  const originals = data.index.conclusions.filter(c => c.scope.level === "year" && years.includes(c.scope.year!));
  const ref = data.context.reference;
  const source = `context-record/${ref.noteId}/${ref.editVersion}/${ref.bodySha256}`;
  expect(report.source.presentationVersion).toBe("hakimi.main-route-reading/0.2.4");
  expect(report.model.summary.join("")).not.toMatch(/暂无解读|暂时没有解读/u);
  if (range === "year") expect(report.model.summary).toHaveLength(3);
  // This chart changes decade in 2028. Each side has three independent topics.
  expect(originals).toHaveLength(range === "year" ? 3 : 12);
  expect(report.model.domainNotes).toHaveLength(originals.length);
  expect(report.index.conclusions).toEqual(originals);
  for (const original of originals) {
    expect(original.origin).toBe("contextual");
    expect(original.sourceVersions).toContain(source);
    expect(report.reading).toContain(original.text);
    expect(report.model.domainNotes.find(n => n.conclusionId === original.stableId)).toMatchObject({
      domain: original.domain, text: original.text, sourceSubjects: original.sourceSubjects, sourceVersions: original.sourceVersions,
      target: { year: original.scope.year, branchId: original.scope.branchId,
        startInstant: original.scope.startInstant, endExclusiveInstant: original.scope.endExclusiveInstant }
    });
  }
  const encoded = await encodeMainRouteReadingReport(report);
  const saved = await notes.createResearchNote({ ...data.target, tags: [LOCAL_READING_SNAPSHOT_TAG, MAIN_ROUTE_READING_REPORT_TAG],
    sourceRefs: buildMainRouteReadingRecordSourceRefs(report), body: await packReadingSnapshot(encoded, { forceEnvelope: true }) });
  db.close();
  await db.open();
  const records = await notes.listResearchNotesByCase(data.revision.caseId);
  expect(records.find(r => r.id === data.record.id)).toEqual(data.record);
  const reopened = await readMainRouteReadingRecord(records.find(r => r.id === saved.id)!);
  expect(reopened).toEqual(report);
  expect(reopened!.index.sourceSnapshot.context).toEqual(data.context);
  expect(await encodeMainRouteReadingReport(reopened!)).toBe(encoded);
});

it("does not accept contextual conclusions under an older presentation even with consistent model metadata", async () => {
  const original = await reportFor("three_years");
  for (const version of ["hakimi.main-route-reading/0.2.3", "hakimi.main-route-reading/0.2.2"] as const) {
    const copy = structuredClone(original);
    copy.model.version = copy.source.presentationVersion = version;
    copy.model.sourceVersions[0] = version;
    copy.source.modelSha256 = await digest(copy.model);
    copy.reading = describeMainRouteReadingReport(copy);
    await expect(encodeMainRouteReadingReport(copy)).rejects.toThrow();
  }
});

it("rejects a different revision, a different context note or a missing background before showing the annual overview", () => {
  const otherRevision = structuredClone(data.context), otherNote = structuredClone(data.context);
  otherRevision.document.sourceBinding.revisionId = crypto.randomUUID();
  otherNote.reference.noteId = crypto.randomUUID();
  for (const context of [otherRevision, otherNote, null]) {
    const index = { ...data.index, sourceSnapshot: { ...data.index.sourceSnapshot, context } };
    expect(() => build("year", index)).toThrow();
  }
});

it("checks the original background body even when the report and snapshot metadata match a changed note", async () => {
  const context = structuredClone(data.context);
  context.document.context.notes += "未保存的修改";
  const index = { ...data.index, sourceSnapshot: { ...data.index.sourceSnapshot, context } };
  await expect(reportFor("year", index)).rejects.toThrow();
  const copy = structuredClone(await reportFor("year"));
  copy.index.sourceSnapshot.context = context;
  copy.source.personalContextSha256 = await digest(context);
  copy.source.sourceSnapshotSha256 = await digest(copy.index.sourceSnapshot);
  copy.reading = describeMainRouteReadingReport(copy);
  await expect(encodeMainRouteReadingReport(copy)).rejects.toThrow();
});
