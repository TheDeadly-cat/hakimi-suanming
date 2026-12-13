import { expect, it } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { buildBaziComprehensiveReading } from "../../../../packages/bazi-interpretation/src/comprehensive-reading";
import { buildLocalLifeOutlook } from "./local-detailed-outlook";
import { buildReadingSynthesis } from "./local-reading-synthesis";
import { buildBriefReadingReport } from "./brief-reading-report";
import { buildReadingExplanationIndex, validateReadingExplanationIndex } from "./reading-explanation-index";
import { buildPlainReadingSummary, readingGlossaryEntriesInText } from "./reading-plain-summary";
import { exampleBirthInput } from "./example-birth-input";
import { natalPortrait } from "./natal-portrait";

async function fixture(date: string, time: string, unknown = false, sex: "female" | "male" = "male") {
  const chart = await calculateChart({ ...exampleBirthInput, date, time, sex }, WORKING_DEFAULT_RULE_PROFILE);
  const revision = storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-10-29T00:00:00Z" });
  if (unknown) { revision.input.time = null; revision.input.timePrecision = "unknown_hour"; }
  const assessment = buildBaziPreliminaryAssessment(revision), comprehensive = buildBaziComprehensiveReading(revision, assessment);
  const life = unknown ? null : await buildLocalLifeOutlook(revision, assessment, 2026);
  const synthesis = buildReadingSynthesis({ revision, assessment, comprehensive, life });
  const report = buildBriefReadingReport(assessment, null, { sourceRevision: revision, comprehensive, life, synthesis })!;
  const index = buildReadingExplanationIndex({ revision, assessment, report, synthesis, generatedAt: "2026-10-29T01:00:00Z" });
  const pattern = index.conclusions.find(c => c.stableId.endsWith("/natal:pattern"))!;
  const work = index.conclusions.find(c => c.stableId.endsWith("/natal:career"))!;
  return { index, pattern, work, portrait: natalPortrait(index), read: () => buildPlainReadingSummary(index, pattern),
    readWork: () => buildPlainReadingSummary(index, work) };
}

it("同一天换时辰，读到的做法、实际例子和核对问题一起换，同一盘换编号不换话", async () => {
  const a = await fixture("1995-08-18", "08:26"), b = await fixture("1995-08-18", "16:26");
  const repeated = await fixture("1995-08-18", "08:26");
  expect(a.portrait).toEqual(repeated.portrait);
  expect(a.portrait?.lead).toContain("老办法");
  expect(b.portrait?.lead).toContain("负责");
  expect(a.read().explanation).toMatch(/日干辛.*时干壬是伤官/u);
  expect(b.read().explanation).toMatch(/日干是辛.*时干丙是正官/u);
  expect(b.read().observationQuestion).not.toEqual(a.read().observationQuestion);
  expect(a.readWork().explanation).toContain("清单");
  expect(b.readWork().explanation).toContain("活动");
  const money = a.index.conclusions.find(c => c.stableId.endsWith("/natal:wealth"))!;
  expect(buildPlainReadingSummary(a.index, money).explanation).toContain("清单");
  expect(b.portrait?.spending).toContain("预付款");
  expect(readingGlossaryEntriesInText(a.read().explanation).map(entry => entry.term))
    .toEqual(expect.arrayContaining(["日干", "月干", "时干", "伤官", "正财"]));
  expect(readingGlossaryEntriesInText("财克印").map(entry => entry.term)).toEqual(["财克印"]);
});

it("同为官印相生，固定规矩和急事、赶交付、试错、照着学有各自的盘面依据", async () => {
  const group = [await fixture("1995-08-25", "08:26"), await fixture("1995-07-26", "10:25"),
    await fixture("1992-04-13", "06:20", false, "female"), await fixture("2000-03-11", "09:51", false, "female")];
  for (const { pattern } of group) expect(pattern.evidence.ruleApplications[0]?.ruleId).toBe("official-resource");
  expect(new Set(group.map(f => f.portrait?.lead)).size).toBe(4);
  expect(new Set(group.map(f => f.readWork().explanation)).size).toBe(4);
  expect(group[0]!.read().explanation).toMatch(/正官.*七杀/u);
  expect(group[1]!.read().explanation).toMatch(/正财.*正印.*财克印/u);
  expect(group[2]!.read().explanation).toMatch(/正财.*偏印.*财克印/u);
  expect(group[3]!.read().explanation).not.toContain("财克印");
});

it("时辰未定不借示例时柱，幼年不借成人工作经验，月令背景不给确定性格", async () => {
  const a = await fixture("1995-08-18", "08:26", true), b = await fixture("1995-08-18", "16:26", true);
  expect(a.portrait).toBeTruthy();
  expect(a.portrait).toEqual(b.portrait);
  expect(a.read().explanation).toContain("暂时说不准");
  expect(JSON.stringify(a.portrait)).not.toMatch(/时柱|时干|时支|工资|课后|家长/u);
  const child = await fixture("2021-07-12", "08:26");
  expect(child.readWork().plainTitle).toBe("玩耍和尝试");
  expect(child.readWork().explanation).toContain("积木");
  expect(JSON.stringify(child.portrait)).not.toMatch(/客户|经营|工资|交付|职位|婚恋/u);
});

it("旧索引、错绑命盘、改过来源或本人采用的文字不借用这次的新叙述", async () => {
  const { index, portrait, pattern, work, read } = await fixture("1995-08-18", "08:26");
  expect(portrait).toBeTruthy();
  const before = JSON.stringify(index);
  expect(natalPortrait(validateReadingExplanationIndex(index))).toBeNull();
  expect(read().explanation).toBe(portrait!.habit);
  expect(JSON.stringify(index)).toBe(before);
  const id = index.sourceSnapshot.caseId;
  index.sourceSnapshot.caseId = crypto.randomUUID();
  expect(natalPortrait(index)).toBeNull();
  index.sourceSnapshot.caseId = id;
  pattern.origin = "personal";
  expect(natalPortrait(index)).toBeNull();
  expect(read().projectionState).toBe("personal_original");
  pattern.origin = "calculated";
  work.evidence.ruleApplications.find(rule => rule.provenance?.selector === "buildConcreteNatalProse.route")!.provenance!.selection = "career/official-wealth";
  expect(natalPortrait(index)).toBeNull();
});
