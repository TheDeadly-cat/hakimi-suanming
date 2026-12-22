import { beforeAll, expect, it } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type BirthInput } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { buildBaziComprehensiveReading } from "../../../../packages/bazi-interpretation/src/comprehensive-reading";
import { buildLocalAnnualOutlookRange } from "./local-annual-outlook";
import { buildAnnualDomainReading, ANNUAL_DOMAIN_READING_VERSION } from "./local-annual-domain-reading";
import { buildReadingAnnualEvents } from "./local-annual-event-record";
import { buildReadingAnnualLifeStories } from "./annual-life-story";
import { buildReadingSynthesis } from "./local-reading-synthesis";
import { buildBriefReadingReport } from "./brief-reading-report";
import { buildReadingExplanationIndex, type ReadingConclusion } from "./reading-explanation-index";
import { exampleBirthInput } from "./example-birth-input";
import { annualShift } from "./reading-annual-shift";
import type { ComparisonYear } from "./reading-year-comparison";
import { readAnnualLifeHeading } from "./reading-explanation-index";
import { annualPersonalGuide } from "./annual-personal-guide";

async function fixture(input: BirthInput, endYear = 2026) {
  // Reuse the revision ID deliberately. The result hash must still match.
  const chart = await calculateChart(input, WORKING_DEFAULT_RULE_PROFILE);
  const revision = storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: "11111111-1111-4111-8111-111111111111",
    caseId: "22222222-2222-4222-8222-222222222222", revisionNumber: 1, createdAt: "2026-12-01T00:00:00Z" });
  const assessment = buildBaziPreliminaryAssessment(revision), comprehensive = buildBaziComprehensiveReading(revision, assessment);
  const annual = await buildLocalAnnualOutlookRange(revision, assessment, 2026, endYear);
  const annualDomains = { version: ANNUAL_DOMAIN_READING_VERSION, revisionId: revision.id, chartResultHash: revision.manifest.resultHash,
    includeHour: assessment.sourceBinding.includeHour, startYear: 2026, endYear,
    years: annual.years.map(year => buildAnnualDomainReading({ revision, assessment, year })) };
  const annualEvents = buildReadingAnnualEvents({ revision, assessment, annual, annualDomains });
  const annualLifeStories = buildReadingAnnualLifeStories({ revision, assessment, annual, annualDomains, annualEvents });
  const synthesis = buildReadingSynthesis({ revision, assessment, comprehensive, annual });
  const report = buildBriefReadingReport(assessment, annual, { sourceRevision: revision, comprehensive, synthesis, annualDomains, annualEvents, annualLifeStories })!;
  const index = buildReadingExplanationIndex({ revision, assessment, report, synthesis, generatedAt: revision.createdAt });
  const rows = index.conclusions.filter(c => c.scope.level === "year");
  const read = (domain: ReadingConclusion["domain"], year = 2026, part = 0) =>
    annualPersonalGuide(index, rows.filter(c => c.domain === domain && c.scope.year === year)[part]!, annual)!;
  return { index, rows, annual, read };
}

let example: Awaited<ReturnType<typeof fixture>>;
beforeAll(async () => { example = await fixture(exampleBirthInput, 2035); });

it("distinguishes the same year across charts even without names, dates, pillar labels or role names", async () => {
  const other = await fixture({ ...exampleBirthInput, date: "1988-03-20", sex: "female" });
  const third = await fixture({ ...exampleBirthInput, date: "2002-02-20", sex: "female" });
  const charts = [example, other, third];
  const questions = charts.map(f => f.read("career").change.split("。")[1]);
  expect(questions).toEqual([expect.stringContaining("后续"), expect.stringContaining("一批"), expect.stringContaining("确认")]);
  expect(new Set(charts.map(f => f.read("wealth").change)).size).toBe(3);
  expect(other.read("career").basis.join("")).toContain("木生火");
  expect(example.read("career").basis.join("")).toContain("火克金");
  expect(example.read("relationship").basis.join("")).toContain("没有六合或六冲");
  expect(third.read("relationship").basis.join("")).toContain("未午合");
  expect(third.read("relationship").change).toContain("共同的打算");
  expect(annualPersonalGuide(example.index, example.rows[0]!, other.annual)).toBeNull();
  expect(annualPersonalGuide(example.index, other.rows[0]!, example.annual)).toBeNull();
});

it("keeps the natal traits stable and the annual examples distinct without promoting weak evidence", () => {
  const { index, rows, annual, read } = example;
  const years = annual.years.map(y => y.year);
  expect(rows).toHaveLength(33);
  for (const row of rows) {
    const guide = annualPersonalGuide(index, row, annual)!;
    expect(guide.trait).toBe(read(row.domain).trait);
    expect(guide.basis.length).toBeGreaterThan(1);
    expect(guide.limit.length).toBeGreaterThan(0);
  }
  const work = years.map(y => read("career", y).change.split("。")[1] ?? read("career", y).change);
  expect(new Set(work).size).toBeGreaterThanOrEqual(9);
  expect(read("career", 2034).change).toContain("寅申冲");
  expect(read("career", 2034).limit).toContain("不能单凭");
  expect(read("wealth").trait).toMatch(/年干乙为偏财.*月干甲为正财/u);
  expect(read("wealth").limit).toContain("收入增减仍说不准");
  expect(read("wealth", 2027).limit).toContain("藏在地支");
  expect(read("wealth", 2028).change).toContain("垫钱");
  expect(read("relationship", 2032).limit).toContain("庚冲甲是长期背景");
  expect(read("relationship", 2034).change).toContain("来往");
  expect(read("relationship", 2034).basis.join("")).toContain("没有六合或六冲");
});

it("shows the exact counter-factor on each side of a handover, never the neighbouring luck", () => {
  const { read, annual, rows, index } = example;
  const before = read("relationship", 2028), after = read("relationship", 2028, 1);
  expect(before.trait).toMatch(/巳申合.*巳亥冲/u);
  expect(before.limit).toContain("辛巳大运还有辛冲乙");
  expect(after.limit).toContain("庚辰大运还有庚冲甲");
  expect(after.basis.join("")).toContain("流年申与日支巳");
  const item = rows.find(c => c.scope.year === 2028 && c.domain === "relationship")!;
  const missing = structuredClone(annual);
  missing.years.find(y => y.year === 2028)!.dayunSegments.shift();
  expect(annualPersonalGuide(index, item, missing)).toBeNull();
  expect(annualPersonalGuide(index, item)).toEqual({ ...before, basis: before.basis.slice(1) });
});

it("keeps forward and backward backgrounds apart and does not select a partner lens", async () => {
  const dual = await fixture({ ...exampleBirthInput, sex: "unspecified" });
  const guides = dual.rows.filter(c => c.domain === "career").map(c =>
    [c.scope.branchId, annualPersonalGuide(dual.index, c, dual.annual)?.basis[0]]);
  expect(Object.fromEntries(guides)).toEqual({ forward: expect.stringContaining("丁亥大运"), backward: expect.stringContaining("辛巳大运") });
  expect(dual.read("relationship")).toBeNull();
});

it("preserves the original evidence and leaves non-adult, unsupported or edited passages alone", async () => {
  const child = await fixture({ ...exampleBirthInput, date: "2010-02-05" });
  for (const item of child.rows) expect(annualPersonalGuide(child.index, item, child.annual)).toBeNull();
  const { index, rows } = example;
  const row = rows.find(c => c.domain === "career")!;
  const original = JSON.stringify(row);
  const copy = structuredClone({ ...index, conclusions: [row] });
  const saved = copy.conclusions[0]!;
  expect(annualPersonalGuide(copy, saved)).toEqual(annualPersonalGuide(index, row));
  expect(JSON.stringify(saved)).toBe(original);
  saved.origin = "personal";
  expect(annualPersonalGuide(copy, saved)).toBeNull();
  saved.origin = "calculated";
  saved.evidence.annualWords!.anchors[0]!.char = "甲";
  expect(annualPersonalGuide(copy, saved)).toBeNull();
  saved.evidence = structuredClone(row.evidence);
  saved.scope.endExclusiveInstant = "2026-04-01T00:00:00Z";
  expect(annualPersonalGuide(copy, saved)).toBeNull();
  saved.scope = structuredClone(row.scope);
  copy.sourceSnapshot.includeHour = false;
  delete copy.sourceSnapshot.wordPillars!.hour;
  expect(annualPersonalGuide(copy, saved)).toBeNull();
});

it("treats the resource allocation exception as a question about costs, never an income event", async () => {
  const special = await fixture({ ...exampleBirthInput, date: "1994-01-17", sex: "female" }, 2027);
  expect(special.read("career").change).toContain("人手和工具");
  expect(special.read("wealth").change).toContain("正财");
  expect(special.read("wealth", 2027).change).toContain("偏财");
  for (const year of [2026, 2027]) {
    const money = special.read("wealth", year);
    expect(money.limit).toContain("只用来看资金安排");
    expect(money.change).not.toMatch(/到账|结清|分账|临时合作/u);
  }
});

it("keeps cost sharing, pay and relationship boundaries tied to the actual annual passage", async () => {
  const person = await fixture({ ...exampleBirthInput, date: "2002-02-20", time: "16:40", sex: "female" }, 2035);
  const income = person.read("wealth", 2033);
  expect(income.change).toContain("分摊");
  expect(income.change).not.toMatch(/另算钱|多做|计薪/u);
  expect(person.read("wealth", 2029).change).toContain("分成");
  expect(person.read("relationship").limit).not.toContain("关系确定");
  const summaries = person.rows.map(row => annualPersonalGuide(person.index, row, person.annual));
  expect(summaries.every(g => g && g.change.endsWith("。"))).toBe(true);
  const years: ComparisonYear[] = [2031, 2032, 2033].map(year => {
    const item = person.rows.find(r => r.domain === "relationship" && r.scope.year === year)!;
    return { year, ganZhi: item.evidence.annualWords!.yearGanZhi, segments: [{
      start: item.scope.startInstant!, end: item.scope.endExclusiveInstant!, luck: null,
      passages: { relationship: { item, heading: readAnnualLifeHeading(item)! } }
    }] };
  });
  expect(annualShift(years, 2032, "relationship")).toContain("和上年一样");
  expect(annualShift(years, 2033, "relationship")).toContain("调整相处安排");
  expect(annualShift(years.slice(1), 2032, "relationship")).toBeUndefined();
  years[0]!.segments[0]!.end = "2030-12-31";
  expect(annualShift(years, 2032, "relationship")).toBeUndefined();
});

it("separates four spending examples without turning a spending clue into late payment", async () => {
  const person = await fixture({ ...exampleBirthInput, date: "1974-11-09", time: "19:32", sex: "male" }, 2030);
  const titles = person.rows.filter(r => r.domain === "wealth" && r.scope.year! >= 2027).map(readAnnualLifeHeading);
  expect(titles).toEqual([expect.stringContaining("分期"), expect.stringContaining("额外合作"),
    expect.stringContaining("约定的报酬"), expect.stringContaining("报销")]);
  expect(titles.join("")).not.toMatch(/晚到|延迟/u);
});
