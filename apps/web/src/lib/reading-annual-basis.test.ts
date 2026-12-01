import { expect, it } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { buildBaziComprehensiveReading } from "../../../../packages/bazi-interpretation/src/comprehensive-reading";
import { buildLocalAnnualOutlookRange } from "./local-annual-outlook";
import { buildAnnualDomainReading, ANNUAL_DOMAIN_READING_VERSION } from "./local-annual-domain-reading";
import { buildReadingAnnualEvents } from "./local-annual-event-record";
import { buildReadingAnnualLifeStories } from "./annual-life-story";
import { buildReadingSynthesis } from "./local-reading-synthesis";
import { buildBriefReadingReport } from "./brief-reading-report";
import { buildReadingExplanationIndex } from "./reading-explanation-index";
import { exampleBirthInput } from "./example-birth-input";

it("traces the public example through its three annual conclusions", async () => {
  const chart = await calculateChart(exampleBirthInput, WORKING_DEFAULT_RULE_PROFILE);
  const revision = storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: "11111111-1111-4111-8111-111111111111",
    caseId: "22222222-2222-4222-8222-222222222222", revisionNumber: 1, createdAt: "2026-12-01T00:00:00Z" });
  const assessment = buildBaziPreliminaryAssessment(revision), comprehensive = buildBaziComprehensiveReading(revision, assessment);
  const annual = await buildLocalAnnualOutlookRange(revision, assessment, 2026, 2035);
  const annualDomains = { version: ANNUAL_DOMAIN_READING_VERSION, revisionId: revision.id, chartResultHash: revision.manifest.resultHash,
    includeHour: assessment.sourceBinding.includeHour, startYear: 2026, endYear: 2035,
    years: annual.years.map(year => buildAnnualDomainReading({ revision, assessment, year })) };
  const annualEvents = buildReadingAnnualEvents({ revision, assessment, annual, annualDomains });
  const annualLifeStories = buildReadingAnnualLifeStories({ revision, assessment, annual, annualDomains, annualEvents });
  const synthesis = buildReadingSynthesis({ revision, assessment, comprehensive, annual });
  const report = buildBriefReadingReport(assessment, annual, { sourceRevision: revision, comprehensive, synthesis, annualDomains, annualEvents, annualLifeStories })!;
  const index = buildReadingExplanationIndex({ revision, assessment, report, synthesis, generatedAt: revision.createdAt });
  const conclusions = index.conclusions.filter(item => item.scope.level === "year" && item.scope.year === 2026);
  const facts = (domain: string) => conclusions.find(item => item.domain === domain)!.evidence.facts.join("\n");
  expect(facts("career")).toContain("火克金，阴阳不同");
  expect(facts("career")).toContain("本段把它读作多了一层要求");
  expect(facts("career")).toContain("对该分支增加阻碍或负荷");
  expect(facts("career")).not.toContain("丁（七杀）");
  expect(facts("wealth")).toContain("天干丙是正官，地支本气丁是七杀");
  expect(facts("wealth")).toContain("分别查了进账和额外开销");
  expect(facts("wealth")).not.toContain("对该分支增加阻碍或负荷");
  expect(facts("relationship")).toContain("日柱是辛巳");
  expect(facts("relationship")).toContain("没有记到丙午年的午与巳有这两种关系");
  expect(facts("relationship")).toContain("较长时期的背景：同段辛巳大运");
  expect(facts("relationship")).not.toContain("对该分支增加阻碍或负荷");
});
