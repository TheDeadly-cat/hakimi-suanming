import { beforeAll, describe, expect, it } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { buildBaziComprehensiveReading } from "../../../../packages/bazi-interpretation/src/comprehensive-reading";
import { exampleBirthInput } from "./example-birth-input";
import { buildLocalAnnualOutlook } from "./local-annual-outlook";
import { buildReadingTimeline } from "./local-reading-timeline";
import { buildReadingSynthesis } from "./local-reading-synthesis";
import { buildAnnualDomainReading, ANNUAL_DOMAIN_READING_VERSION } from "./local-annual-domain-reading";
import { buildReadingAnnualEvents } from "./local-annual-event-record";
import { buildReadingAnnualLifeStories } from "./annual-life-story";
import { prepareKeyMonthYear } from "./key-month-event-source";
import { buildBriefReadingReport } from "./brief-reading-report";
import { buildReadingExplanationIndex } from "./reading-explanation-index";
import { buildMainRouteReading } from "./main-route-reading";
import { buildMainRouteReadingReport, decodeMainRouteReadingReport, encodeMainRouteReadingReport } from "./main-route-reading-report";
import { calendarPassages, yearPassages } from "./reading-years-passages";
import { readPreviousYear } from "./reading-previous-year";
import { civilMonth } from "./reading-years-calendar";

async function fixture() {
  const chart = await calculateChart(exampleBirthInput, WORKING_DEFAULT_RULE_PROFILE);
  const revision = storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-11-01T00:00:00Z" });
  const assessment = buildBaziPreliminaryAssessment(revision), comprehensive = buildBaziComprehensiveReading(revision, assessment);
  const annual = await buildLocalAnnualOutlook(revision, assessment, 2026);
  const annualDomains = { version: ANNUAL_DOMAIN_READING_VERSION, revisionId: revision.id, chartResultHash: revision.manifest.resultHash,
    includeHour: assessment.sourceBinding.includeHour, startYear: annual.startYear, endYear: annual.endYear,
    years: annual.years.map(year => buildAnnualDomainReading({ revision, assessment, year })) };
  const annualEvents = buildReadingAnnualEvents({ revision, assessment, annual, annualDomains });
  const annualLifeStories = buildReadingAnnualLifeStories({ revision, assessment, annual, annualDomains, annualEvents });
  const timeline = buildReadingTimeline({ revision, annual });
  const synthesis = buildReadingSynthesis({ revision, assessment, comprehensive, annual, timeline });
  const keyMonthYears = [await prepareKeyMonthYear({ revision, assessment, annual, annualDomains, annualEvents, annualLifeStories }, 2028, [])];
  const report = buildBriefReadingReport(assessment, annual, { sourceRevision: revision, comprehensive, synthesis, timeline,
    annualDomains, annualEvents, annualLifeStories, keyMonthYears })!;
  const index = buildReadingExplanationIndex({ revision, assessment, report, synthesis, generatedAt: "2026-11-01T01:00:00Z" });
  const model = buildMainRouteReading({ revision, annual, explanationIndex: index, selectedYear: 2026, range: "three_years" });
  return { model, index, annual, revision, assessment, comprehensive };
}

let data: Awaited<ReturnType<typeof fixture>>;
beforeAll(async () => { data = await fixture(); });

describe("逐年对照使用原有的分支、时段和结论", () => {
  it("公历一月取上一年的节令段，二月按立春精确接续，年度归属和选区不变", async () => {
    const { model, index, revision, assessment, comprehensive } = data;
    const source = { revision, assessment, comprehensive, context: null, records: [], referenceYear: 2026 };
    const rows = yearPassages(model, index);
    const { prior } = await readPreviousYear(source, 2028, "locked");
    const jan = calendarPassages(rows[2]!, prior, 1, "career");
    expect(jan.months.map(m => m.year)).toEqual([2027, 2027]);
    expect(jan.months.every(m => m.domain === "career" && m.id.includes("/month:locked:2027:"))).toBe(true);
    expect(jan.segments.map(s => s.year)).toEqual([2027]);
    expect(jan.segments[0]!.topics.career!.text).toBe(rows[1]!.segments.at(-1)!.topics.career!.text);
    const feb = calendarPassages(rows[2]!, prior, 2, "career");
    expect(feb.months.map(m => m.year)).toEqual([2027, 2028]);
    expect(feb.segments.map(s => s.year)).toEqual([2027, 2028]);
    const boundary = "2028-02-04T07:31:13.000Z";
    expect(feb.months[0]!.end).toBe(boundary);
    expect(feb.months[1]!.start).toBe(boundary);
    expect(feb.segments[0]!.end).toBe(boundary);
    expect(feb.segments[1]!.start).toBe(boundary);
    for (let month = 1; month <= 12; month++) {
      const window = civilMonth(2028, month);
      for (const topic of ["career", "wealth", "relationship"] as const) {
        const periods = calendarPassages(rows[2]!, prior, month, topic).months;
        expect(periods.length).toBeGreaterThanOrEqual(2);
        expect(Date.parse(periods[0]!.start)).toBeLessThanOrEqual(window.start);
        expect(Date.parse(periods.at(-1)!.end)).toBeGreaterThanOrEqual(window.end);
        expect(periods.every((item, n) => item.domain === topic && (!n || item.start === periods[n - 1]!.end))).toBe(true);
      }
    }
    const first = await readPreviousYear(source, 2026, "locked");
    expect(calendarPassages(rows[0]!, first.prior, 1, "wealth").months.map(m => m.year)).toEqual([2025, 2025]);
    expect(first.boundaryTurn?.at).toBe(rows[0]!.segments[0]!.start);
    expect(model.range).toMatchObject({startYear: 2026, endYear: 2028});
    expect(rows[0]!.months).toEqual([]);
    expect(calendarPassages(rows[0]!, prior, 1, "all").months).toEqual([]);
  }, 30_000);

  it("按公历标记跨年转折，不把其他月份的转折带进来", () => {
    const rows = yearPassages(data.model, data.index);
    const jan = { at: "2027-12-31T16:00:00.000Z", label: "年初交运" };
    const prior = { ...rows[1]!, turns: [{ at: "2027-12-31T15:59:59.000Z", label: "上月" }, jan] };
    expect(calendarPassages(rows[2]!, prior, 1, "all").turns).toEqual([jan]);
    expect(calendarPassages(rows[2]!, prior, 2, "all").turns).not.toContainEqual(jan);
  });
  it("小林的交运前后分别显示原句，流月不借给其他年份", () => {
    const { index, model } = data;
    const rows = yearPassages(model, index);
    expect(rows.map(r => r.year)).toEqual([2026, 2027, 2028]);
    const last = rows[2]!;
    const turn = model.turningPoints.find(t => t.kind === "handover" && t.year === 2028)!;
    expect(last.turns).toContainEqual({ at: turn.atInstant, label: turn.headline });
    expect(last.segments).toHaveLength(2);
    expect(last.segments[0]!.end).toBe(turn.atInstant);
    expect(last.segments[1]!.start).toBe(turn.atInstant);
    for (const segment of last.segments) {
      const topic = segment.topics.relationship!;
      const original = index.conclusions.find(c => c.stableId === topic.id)!;
      expect(original.scope).toMatchObject({ year: 2028, startInstant: segment.start, endExclusiveInstant: segment.end });
      expect(topic.text).toBe(original.text);
    }
    expect(rows[0]!.months).toEqual([]);
    expect(rows[1]!.months).toEqual([]);
    expect(last.months.length).toBeGreaterThan(0);
    expect(last.months.every(m => m.end <= turn.atInstant || m.start >= turn.atInstant)).toBe(true);
    for (const month of last.months) expect(month.text).toBe(index.conclusions.find(c => c.stableId === month.id)!.text);
  });

  it("十年中缺了中间一年仍留空，前后时段不拼成转折", () => {
    const { index, annual, revision } = data;
    const model = buildMainRouteReading({ revision, annual: { ...annual, years: annual.years.filter(y => y.year !== 2027) },
      explanationIndex: index, selectedYear: 2026, range: "ten_years" });
    const rows = yearPassages(model, index);
    expect(rows.map(r => r.year)).toEqual(Array.from({ length: 10 }, (_, i) => 2026 + i));
    expect(rows[1]).toMatchObject({ segments: [], turns: [], months: [] });
    expect(rows[1]!.gaps).toEqual([expect.stringContaining("2027")]);
    expect(rows[2]!.turns.map(t => t.at)).toEqual(["2028-12-20T20:58:00.000Z"]);
  });

  it("保存重开后只读快照，缺少月份不拿当前索引补齐", async () => {
    const { revision, annual, model, index } = data;
    const saved = await buildMainRouteReadingReport({ revision, annual, model, index, caseName: "虚构同屏对照",
      reportId: crypto.randomUUID(), saveAttemptId: crypto.randomUUID(), createdAt: "2026-11-02T01:00:00Z" });
    const wire = await encodeMainRouteReadingReport(saved);
    const reopened = (await decodeMainRouteReadingReport(wire))!;
    const rows = yearPassages(reopened.model, reopened.index);
    expect(rows).toHaveLength(3);
    expect(rows.flatMap(r => r.months)).toEqual([]);
    expect(calendarPassages(rows[0]!, undefined, 1, "all").segments).toEqual([]);
    const january = calendarPassages(rows[1]!, rows[0]!, 1, "career");
    expect(january.segments.map(s => s.year)).toEqual([2026]);
    expect(january.months).toEqual([]);
    expect(calendarPassages(rows[1]!, rows[0]!, 2, "all").segments.map(s => s.year)).toEqual([2026, 2027]);
    const first = rows[0]!.segments[0]!.topics.career!;
    const original = reopened.index.conclusions.find(c => c.stableId === first.id)!;
    expect(first).toEqual({ id: original.stableId, heading: original.text, text: original.text });
    expect(await encodeMainRouteReadingReport(reopened)).toBe(wire);
  });

  it("资料、规则、时柱或原文不符时不投影，未选分支和未就绪时不替选", () => {
    const { model, index } = data;
    for (const key of ["caseId", "revisionId", "chartResultHash", "ruleProfileDigest", "includeHour"] as const) {
      const sourceSnapshot = { ...index.sourceSnapshot, [key]: key === "includeHour" ? !index.sourceSnapshot.includeHour : "wrong" };
      expect(yearPassages(model, { ...index, sourceSnapshot })).toEqual([]);
    }
    const changed = structuredClone(index);
    changed.conclusions.find(c => c.stableId === model.domainNotes[0]!.conclusionId)!.text += "该句已改";
    expect(yearPassages(model, changed)).toEqual([]);
    expect(yearPassages(model, { ...index, sourceSnapshot: { ...index.sourceSnapshot, sourceVersions: ["unrelated/1"] } })).toEqual([]);
    expect(yearPassages({ ...model, stages: [...model.stages, model.stages[0]!] }, index)).toEqual([]);
    expect(yearPassages({ ...model, selectedBranchId: "forward", branches: [{ id: "forward", label: "若按顺行" }] }, index)).toEqual([]);
    expect(yearPassages({ ...model, selectedBranchId: null, status: "choose_branch" }, index)).toEqual([]);
    expect(yearPassages({ ...model, status: "unavailable" }, index)).toEqual([]);
    expect(yearPassages({ ...model, range: { ...model.range, mode: "year" } }, index)).toEqual([]);
  });

  it("不把个人采用、越过交运边界或另一方向的月份当作该段原判断", () => {
    const { model, index } = data;
    const source = index.conclusions.find(c => c.scope.level === "month")!;
    const noMonths = index.conclusions.filter(c => c.scope.level !== "month");
    const turns = model.turningPoints.filter(t => t.kind === "handover");
    const crossing = { ...source, scope: { ...source.scope, startInstant: turns[0]!.before.startInstant, endExclusiveInstant: turns[0]!.after.endExclusiveInstant } };
    for (const extra of [crossing, { ...source, origin: "personal" as const },
      { ...source, scope: { ...source.scope, branchId: "forward" } }]) {
      expect(yearPassages(model, { ...index, conclusions: [...noMonths, extra] }).flatMap(r => r.months)).toEqual([]);
    }
  });
});
