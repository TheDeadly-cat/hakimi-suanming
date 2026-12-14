import { beforeAll, describe, expect, it, vi } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type RevisionRecord } from "@hakimi/contracts";
import { canonicalStringify } from "@hakimi/integrity";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { buildBaziComprehensiveReading } from "../../../../packages/bazi-interpretation/src/comprehensive-reading";
import { buildBriefReadingReport } from "./brief-reading-report";
import { buildReadingSynthesis } from "./local-reading-synthesis";
import { buildLocalAnnualOutlook, type LocalAnnualOutlook } from "./local-annual-outlook";
import { buildReadingTimeline } from "./local-reading-timeline";
import { buildReadingExplanationIndex, type ReadingExplanationIndex } from "./reading-explanation-index";
import * as mainRoute from "./main-route-reading";
import { decodeReadingReportBundle, ReadingReportCapacityError } from "./local-reading-report-bundle";
import { packReadingSnapshot, unpackReadingSnapshot } from "./local-reading-snapshot-codec";
import { ANNUAL_RELATIONSHIP_TIMING_SOURCES, ANNUAL_RELATIONSHIP_TIMING_SOURCES_VERSION } from "./annual-relationship-timing-sources";
import { buildMainRouteReadingReport, decodeMainRouteReadingReport, describeMainRouteReadingReport, describeMainRouteReadingScope,
  encodeMainRouteReadingReport, MAIN_ROUTE_READING_REPORT_MARKER, type MainRouteReadingReport } from "./main-route-reading-report";

const createdAt = "2026-11-15T00:00:00.000Z";
const bytes = (value: string) => new TextEncoder().encode(value).byteLength;
const hash = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))), byte => byte.toString(16).padStart(2, "0")).join("");
let revision: RevisionRecord, uncertain: RevisionRecord, annual: LocalAnnualOutlook, parallel: LocalAnnualOutlook, index: ReadingExplanationIndex, parallelIndex: ReadingExplanationIndex;
async function fixture(sex: "male" | "unspecified") {
  const chart = await calculateChart({ schemaVersion: "1.0.0", calendarType: "gregorian", date: "1995-08-18", time: "08:26", timePrecision: "exact_minute",
    timeZone: "Asia/Shanghai", sex, lunarLeapMonth: false, location: { label: "Synthetic saved main-route fixture", latitude: null, longitude: null, precision: "unknown" }, sourceNote: "synthetic" }, WORKING_DEFAULT_RULE_PROFILE);
  const revision = storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: crypto.randomUUID(), caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-11-07T00:00:00.000Z" });
  const assessment = buildBaziPreliminaryAssessment(revision), comprehensive = buildBaziComprehensiveReading(revision, assessment), annual = await buildLocalAnnualOutlook(revision, assessment, 2026);
  const timeline = buildReadingTimeline({ revision, annual }), synthesis = buildReadingSynthesis({ revision, assessment, comprehensive, annual, timeline });
  const brief = buildBriefReadingReport(assessment, annual, { sourceRevision: revision, comprehensive, synthesis, timeline })!;
  const index = buildReadingExplanationIndex({ revision, assessment, report: brief, synthesis, generatedAt: "2026-11-07T01:00:00.000Z" });
  return { revision, annual, index };
}
beforeAll(async () => {
  const first = await fixture("male"), second = await fixture("unspecified");
  ({ revision, annual, index } = first); uncertain = second.revision; parallel = second.annual; parallelIndex = second.index;
});
function build(options: { annual?: LocalAnnualOutlook; index?: ReadingExplanationIndex; range?: "year" | "three_years" | "ten_years"; selectedYear?: number;
  revision?: RevisionRecord; branchId?: "forward" | "backward" } = {}) {
  const r = options.revision ?? revision, a = options.annual ?? annual, i = options.index ?? index;
  const model = mainRoute.buildMainRouteReading({ revision: r, annual: a, explanationIndex: i, selectedYear: options.selectedYear ?? 2026,
    range: options.range ?? "three_years", branchId: options.branchId });
  return buildMainRouteReadingReport({ revision: r, annual: a, index: i, model, caseName: "保存时人物 🌿 e\u0301", reportId: crypto.randomUUID(), saveAttemptId: crypto.randomUUID(), createdAt });
}
async function rehash(report: MainRouteReadingReport) {
  report.source.modelSha256 = await hash(canonicalStringify(report.model)); report.source.evidenceSha256 = await hash(canonicalStringify(report.evidence));
  report.source.sourceSnapshotSha256 = await hash(canonicalStringify(report.index.sourceSnapshot)); report.source.personalContextSha256 = await hash(canonicalStringify(report.index.sourceSnapshot.context));
  report.reading = describeMainRouteReadingReport(report);
  return report;
}
const clone = (report: MainRouteReadingReport) => structuredClone(report);

describe("frozen multi-year main-route snapshot", () => {
  it("freezes only the selected year's three displayed topic lines and its actual evidence", async () => {
    const report = await build({ range: "year", selectedYear: 2027 });
    const reopened = await decodeMainRouteReadingReport(await encodeMainRouteReadingReport(report));
    expect(reopened).toEqual(report);
    expect(reopened!.scope).toMatchObject({ mode: "year", startYear: 2027, endYear: 2027 });
    expect(reopened!.model.summary).toHaveLength(3);
    expect(reopened!.evidence.years.map(item => item.year)).toEqual([2027]);
    for (const line of reopened!.model.summary) expect(reopened!.reading).toContain(line);
    expect(reopened!.index.conclusions.every(item => item.scope.year === 2027)).toBe(true);
  });

  it.each(["three_years", "ten_years"] as const)("round-trips the actual %s producer, complete intervals and original wording", async range => {
    const report = await build({ range }), encoded = await encodeMainRouteReadingReport(report), packed = await packReadingSnapshot(encoded, { forceEnvelope: true });
    const reopened = await decodeMainRouteReadingReport(await unpackReadingSnapshot(packed));
    expect(reopened).toEqual(report); expect(reopened!.scope.requestedEndYear).toBe(range === "three_years" ? 2028 : 2035);
    expect(reopened!.model.summary[0]).toContain("办事可能比平时费劲。");
    expect(reopened!.reading.indexOf(reopened!.model.summary[0]!)).toBeLessThan(reopened!.reading.indexOf(reopened!.model.headline));
    expect(reopened!.model.keyConditionPlain).toBe("原先能借上的力，现在未必借得上。");
    expect(new Set(reopened!.model.stages.flatMap(item => item.yearLinks.map(link => link.year))).size).toBe(range === "three_years" ? 3 : 10);
    if (range === "ten_years") expect(reopened!.model.stages.length).toBeGreaterThan(3);
    expect(reopened!.evidence.years.flatMap(item => item.judgmentSegments)).toHaveLength(reopened!.model.stages.flatMap(item => item.yearLinks).length);
    expect(reopened!.model.turningPoints.some(item => item.year === 2028 && item.kind === "handover")).toBe(true);
    expect(reopened!.caseName).toBe("保存时人物 🌿 e\u0301"); expect(Object.isFrozen(reopened!.model.stages)).toBe(true);
    expect(Object.isFrozen(index.sourceSnapshot.input.location)).toBe(false);
    const actions = annual.years[0]!.judgmentSegments[0]!.judgment.axes.find(item => item.stemActions)?.stemActions?.items;
    if (actions) expect(Object.isFrozen(actions)).toBe(false);
    expect(await encodeMainRouteReadingReport(reopened!)).toBe(encoded); expect(bytes(encoded)).toBeLessThan(8 * 1024 * 1024);
    await expect(decodeReadingReportBundle(encoded)).rejects.toThrow();
  });

  it("preserves an existing 0.2.3 annual snapshot after the live uncertainty wording changes", async () => {
    const saved = clone(await build({ range: "year", selectedYear: 2026 }));
    expect(saved.source.presentationVersion).toBe("hakimi.main-route-reading/0.2.3");
    saved.model.summary = [saved.model.summary[0]!, "收入：这段没看出收入或开销有什么特别的变化。", "感情：今年感情上没什么特别的。"];
    await rehash(saved);
    const original = await encodeMainRouteReadingReport(saved);
    const reopened = await decodeMainRouteReadingReport(original);
    expect(reopened!.model.summary).toEqual(saved.model.summary);
    expect(reopened!.reading).toBe(saved.reading);
    expect(await encodeMainRouteReadingReport(reopened!)).toBe(original);
  });

  it("keeps the saved wording and original export order of the previous presentation", async () => {
    const saved = clone(await build());
    saved.model.version = saved.source.presentationVersion = "hakimi.main-route-reading/0.2.1";
    saved.model.sourceVersions[0] = saved.model.version;
    saved.model.summary = ["这段先看整体节奏。"];
    await rehash(saved);
    const reopened = await decodeMainRouteReadingReport(await encodeMainRouteReadingReport(saved));
    expect(reopened!.reading).toBe(saved.reading);
    expect(reopened!.reading).toContain(["## 保存时的主判断", saved.model.headline, saved.model.summary[0]].join("\n"));
  });

  it("keeps 0.2.2 multi-year text byte-for-byte and rejects that version on a one-year report", async () => {
    for (const range of ["three_years", "year"] as const) {
      const saved = clone(await build({ range }));
      const original = saved.reading;
      saved.source.presentationVersion = saved.model.version = "hakimi.main-route-reading/0.2.2";
      saved.model.sourceVersions[0] = saved.model.version;
      await rehash(saved);
      if (range === "year") {
        await expect(encodeMainRouteReadingReport(saved)).rejects.toThrow();
      } else {
        expect(saved.reading).toBe(original.replaceAll("hakimi.main-route-reading/0.2.3", "hakimi.main-route-reading/0.2.2"));
        const reopened = await decodeMainRouteReadingReport(await encodeMainRouteReadingReport(saved));
        expect(reopened?.reading).toBe(saved.reading);
      }
    }
  });

  it("preserves same-year segments, a missing interval and a missing year without filling gaps", async () => {
    const source = structuredClone(annual), split = source.years.find(item => item.year === 2028)!;
    expect(split.judgmentSegments).toHaveLength(2); const omitted = split.judgmentSegments.shift()!;
    source.years = source.years.filter(item => item.year !== 2027);
    const saved = await build({ annual: source }), reopened = await decodeMainRouteReadingReport(await encodeMainRouteReadingReport(saved));
    expect(reopened!.model.gaps).toEqual(saved.model.gaps);
    expect(reopened!.model.gaps.some(item => item.year === 2027 && item.kind === "unavailable_year")).toBe(true);
    expect(reopened!.model.gaps.some(item => item.year === 2028 && item.startInstant === omitted.startInstant && item.endExclusiveInstant === omitted.endExclusiveInstant)).toBe(true);
    expect(reopened!.model.headline).toContain("缺口");
    expect(reopened!.model.stages.flatMap(item => item.yearLinks).some(item => item.startInstant === omitted.startInstant)).toBe(false);
  });

  it("freezes full domain original text, evidence and conditions while reopening never calls the current model", async () => {
    const source = structuredClone(index), segment = annual.years[0]!.judgmentSegments[0]!;
    source.conclusions.push({ stableId: `${revision.id}/frozen-domain`, label: "领域原文", domain: "career", text: "原结论\r\n不能偷换条件 🌿 e\u0301 <script>文本</script>",
      scope: { level: "year", year: 2026, branchId: segment.branchId, startInstant: segment.startInstant, endExclusiveInstant: segment.endExclusiveInstant },
      sourceSubjects: ["frozen-source-subject"], sourceVersions: [segment.judgment.version, segment.judgment.policyVersion], direction: "favorable", origin: "calculated", personalTextIds: [],
      evidence: { facts: ["原事实"], support: ["原支持"], limits: ["完整原条件不可截断。"], unknowns: ["原未知项"], citations: [], ruleApplications: [] } });
    const report = await build({ index: source }), encoded = await encodeMainRouteReadingReport(report);
    const spy = vi.spyOn(mainRoute, "buildMainRouteReading").mockImplementation(() => { throw new Error("live producer must not run"); });
    try {
      const reopened = await decodeMainRouteReadingReport(encoded);
      expect(reopened!.model.domainNotes.find(item => item.conclusionId.endsWith("/frozen-domain"))!.text).toBe(source.conclusions.at(-1)!.text);
      expect(reopened!.reading).toContain("完整原条件不可截断。"); expect(reopened!.reading).toBe(report.reading); expect(spy).not.toHaveBeenCalled();
    } finally { spy.mockRestore(); }
  });

  it("keeps a clipped request explicit and rejects a missing range, unknown hour or unselected branch", async () => {
    const partial = await build({ selectedYear: 2034 });
    expect(partial.scope).toMatchObject({ requestedStartYear: 2034, requestedEndYear: 2036, startYear: 2034, endYear: 2035 });
    expect(partial.model.range.coverageNote).toContain("未补算");
    await expect(build({ selectedYear: 2045 })).rejects.toThrow();
    await expect(build({ revision: uncertain, annual: parallel, index: parallelIndex })).rejects.toThrow();
    const selected = await build({ revision: uncertain, annual: parallel, index: parallelIndex, branchId: "forward" });
    expect(selected.model.assumption).toContain("顺行"); expect(selected.model.conditions.join(" ")).toContain("另一分支仍然保留");
    expect(selected.evidence.years.flatMap(item => item.judgmentSegments).every(item => item.branchId === "forward")).toBe(true);
    const insufficient = clone(partial); insufficient.model.sourceBinding.includeHour = false;
    expect(() => describeMainRouteReadingScope(insufficient.model)).toThrow();
  });

  it("freezes the exact omitted annual relationship source without rewriting the live index or inventing unknown citations", async () => {
    const source = structuredClone(index), segment = annual.years[0]!.judgmentSegments[0]!, required = "relationship-timing-zq-luck-objects";
    source.sources = source.sources.filter(item => item.id !== required);
    source.conclusions.push({ stableId: `${revision.id}/source-closure-relationship`, label: "关系依据", domain: "relationship", text: "只有具体对象条件成立时才适用。",
      scope: { level: "year", year: 2026, branchId: segment.branchId, startInstant: segment.startInstant, endExclusiveInstant: segment.endExclusiveInstant },
      sourceSubjects: ["relationship-rule"], sourceVersions: [segment.judgment.version, segment.judgment.policyVersion], direction: "mixed", origin: "calculated", personalTextIds: [],
      evidence: { facts: [], support: [], limits: ["不确定现实事件"], unknowns: [], citations: [], ruleApplications: [{ ruleId: "relationship-timing", title: "具体对象", decision: "条件性适用",
        support: [], limitations: ["原条件"], sourceIds: [required], sourceSubjects: ["relationship-rule"] }] } });
    const before = structuredClone(source), report = await build({ index: source });
    expect(source).toEqual(before); expect(report.index.sourceSnapshot).toEqual(before.sourceSnapshot);
    const original = ANNUAL_RELATIONSHIP_TIMING_SOURCES.find(item => item.id === required)!;
    expect(report.evidence.supplementalSources).toEqual([{ catalogVersion: ANNUAL_RELATIONSHIP_TIMING_SOURCES_VERSION, source: original }]);
    expect(report.index.conclusions.find(item => item.stableId.endsWith("/source-closure-relationship"))).toEqual(source.conclusions.at(-1));
    expect(await decodeMainRouteReadingReport(await encodeMainRouteReadingReport(report))).toEqual(report);
    source.conclusions.at(-1)!.evidence.ruleApplications[0]!.sourceIds = ["unknown-unprovided-source"];
    await expect(build({ index: source })).rejects.toThrow("来源闭包不完整");
  });

  it("rejects wrong person, revision, changed display, unknown versions and conflicting source selection at save time", async () => {
    const model = mainRoute.buildMainRouteReading({ revision, annual, explanationIndex: index });
    const common = { revision, annual, index, model, caseName: "测试", reportId: crypto.randomUUID(), saveAttemptId: crypto.randomUUID(), createdAt };
    await expect(buildMainRouteReadingReport({ ...common, revision: uncertain })).rejects.toThrow();
    await expect(buildMainRouteReadingReport({ ...common, model: { ...model, headline: "伪造另一条主句" } })).rejects.toThrow();
    const old = structuredClone(annual); old.version = "hakimi.local-annual-outlook/99.0.0";
    await expect(buildMainRouteReadingReport({ ...common, annual: old })).rejects.toThrow();
  });

  it("rejects outer/inner hash damage and unknown reserved versions without falling back to old prose", async () => {
    const encoded = await encodeMainRouteReadingReport(await build());
    await expect(decodeMainRouteReadingReport(encoded.replace("保存时人物", "其他人物"))).rejects.toThrow();
    await expect(decodeMainRouteReadingReport(encoded.replace("main-route-v1", "main-route-v999"))).rejects.toThrow();
    await expect(decodeMainRouteReadingReport(`\ufeff${encoded}`)).rejects.toThrow();
    const payload = JSON.parse(encoded.slice(MAIN_ROUTE_READING_REPORT_MARKER.length + 1)); payload.parts.model.sha256 = "a".repeat(64);
    const { sha256: ignored, ...body } = payload; void ignored; payload.sha256 = await hash(JSON.stringify(body));
    await expect(decodeMainRouteReadingReport(`${MAIN_ROUTE_READING_REPORT_MARKER}\n${JSON.stringify(payload)}`)).rejects.toThrow();
    expect(await decodeMainRouteReadingReport("旧版普通报告原文")).toBeNull();
  });

  it("rejects rehashed cross-branch, duplicate IDs, shortened intervals and dropped stages", async () => {
    const original = await build({ range: "ten_years" });
    const mutations: ((report: MainRouteReadingReport) => void)[] = [
      report => { report.model.stages[0]!.branchId = "backward"; },
      report => { report.model.stages[1]!.id = report.model.stages[0]!.id; },
      report => { report.evidence.years[0]!.judgmentSegments[0]!.judgment.targetRef.revisionId = crypto.randomUUID(); },
      report => { report.model.stages[0]!.endExclusiveInstant = report.model.stages[0]!.startInstant; },
      report => { report.model.stages.splice(3); },
      report => { report.model.stages[0]!.headline = "与原年度判断相反"; },
      report => { report.model.stages[0]!.state = report.model.stages[0]!.state === "caution" ? "favorable" : "caution"; },
      report => { report.model.headline = "主句和阶段方向相反"; },
      report => { report.model.turningPoints[0]!.atInstant = report.model.stages[0]!.startInstant; },
      report => { report.model.turningPoints = []; report.evidence.turningPoints = []; report.model.nextTurningPoint = null; },
      report => { (report.model as { version: string }).version = "hakimi.main-route-reading/99.0.0"; }
    ];
    for (const mutate of mutations) { const changed = clone(original); mutate(changed); await rehash(changed); await expect(encodeMainRouteReadingReport(changed)).rejects.toThrow(); }
  });

  it("keeps the 8 MiB limit and refuses oversized input before compression can hide it", async () => {
    const report = clone(await build()); report.reading = "中".repeat(Math.ceil(8 * 1024 * 1024 / 3));
    await expect(encodeMainRouteReadingReport(report)).rejects.toBeInstanceOf(ReadingReportCapacityError);
    await expect(decodeMainRouteReadingReport(`${MAIN_ROUTE_READING_REPORT_MARKER}\n${"x".repeat(8 * 1024 * 1024)}`)).rejects.toThrow();
  });

  it("accepts exactly 8 MiB of UTF-8 and rejects the next byte with the same envelope contract", async () => {
    const report = clone(await build()); report.index.sourceSnapshot.context = { padding: "" };
    await rehash(report);
    const baseline = await encodeMainRouteReadingReport(report), headroom = 8 * 1024 * 1024 - bytes(baseline);
    const oldIndexBytes = JSON.parse(baseline.slice(MAIN_ROUTE_READING_REPORT_MARKER.length + 1)).parts.index.utf8Bytes as number;
    const remaining = headroom - (String(oldIndexBytes + headroom).length - String(oldIndexBytes).length);
    // A multibyte source literal exercises the byte limit without exceeding the
    // independent 3,000,000-character explanation-index wire limit.
    const padding = "界".repeat(Math.floor(remaining / 3)) + "x".repeat(remaining % 3);
    report.index.sourceSnapshot.context = { padding }; await rehash(report);
    const exact = await encodeMainRouteReadingReport(report);
    expect(bytes(exact)).toBe(8 * 1024 * 1024);
    expect((await decodeMainRouteReadingReport(exact))!.source).toEqual(report.source);
    report.index.sourceSnapshot.context = { padding: padding + "x" }; await rehash(report);
    await expect(encodeMainRouteReadingReport(report)).rejects.toBeInstanceOf(ReadingReportCapacityError);
  });
});
