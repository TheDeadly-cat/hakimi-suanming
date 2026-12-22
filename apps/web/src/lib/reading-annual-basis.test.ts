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
import { appendReadingExplanationIndex, buildReadingExplanationIndex, readAnnualLifeHeading, readReadingExplanationIndex, validateReadingExplanationIndex } from "./reading-explanation-index";
import { exampleBirthInput } from "./example-birth-input";
import { annualWordScopeKey, finishAnnualExplanation, natalWordPillars, readAnnualWordEvidence } from "./annual-word-evidence";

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
  const explanation = (domain: string) => conclusions.find(item => item.domain === domain)!.evidence.annualExplanation;
  expect(explanation("career")).toContain("谁负责、按什么要求交差");
  expect(explanation("career")).toMatch(/月干甲是正财.*交付|月干甲是正财.*交一份成品/u);
  expect(explanation("wealth")).toMatch(/年干乙是偏财.*月干甲是正财/u);
  expect(explanation("wealth")).toContain("多接一份活，报酬还照旧");
  expect(explanation("relationship")).toMatch(/出生盘里.*巳亥冲对应年支亥.*巳申合对应月支申/u);
  expect(explanation("relationship")).toMatch(/桃花要找“子”.*红艳煞要找“酉”.*四柱里都没见到/u);
  expect(explanation("relationship")).toMatch(/。\n到了2026年.*流年的午.*巳与午没有六合，也没有六冲/u);
  expect(explanation("relationship")).toContain("流年天干丙与甲也没有合或冲");
  const saved = readReadingExplanationIndex(appendReadingExplanationIndex("", index))!;
  for (const item of saved.conclusions) {
    const words = readAnnualWordEvidence(saved, item);
    for (const match of (item.evidence.annualExplanation ?? "").matchAll(/正官|七杀|正财|偏财|正印|偏印|比肩|劫财|食神|伤官|夫妻宫/gu)) {
      expect(words.some(word => word.start === match.index && word.word === match[0]), item.evidence.annualExplanation).toBe(true);
    }
  }
  const words = (domain: string, year: number) => {
    const conclusion = saved.conclusions.find(item => item.domain === domain && item.scope.year === year && item.scope.level === "year")!;
    return readAnnualWordEvidence(saved, conclusion);
  };
  for (const entry of words("career", 2026).filter(w => w.marks.some(m => m.position === "annual"))) {
    expect(entry.word).toBe("正官");
    expect(entry.marks).toEqual([{ position: "day", part: "stem", char: "辛" }, { position: "annual", part: "stem", char: "丙" }]);
    expect(entry.explanation).toContain("火克金，两字阴阳不同");
  }
  expect(words("career", 2026).map(w => [w.word, w.marks.at(-1)?.position])).toEqual([
    ["正官", "annual"], ["正官", "annual"], ["正财", "month"]
  ]);
  expect(words("career", 2027)[0]).toMatchObject({word:"七杀", marks:[{char:"辛"},{position:"annual",char:"丁"}]});
  expect(words("wealth", 2026).map(word => [word.word, word.marks.at(-1)])).toEqual([
    ["偏财", { position: "year", part: "stem", char: "乙" }], ["正财", { position: "month", part: "stem", char: "甲" }],
    ["伤官", { position: "hour", part: "stem", char: "壬" }]
  ]);
  const relationshipWords = words("relationship", 2026);
  const palaces = relationshipWords.filter(entry => entry.word === "夫妻宫");
  expect(palaces.map(word => word.word)).toEqual(["夫妻宫","夫妻宫"]);
  expect(palaces[0]!.marks).toEqual([{position:"day",part:"branch",char:"巳"}]);
  expect(palaces[1]!.start).toBeGreaterThan(palaces[0]!.end);
  const marksFor = (entries: typeof relationshipWords, word: string) => entries.filter(entry => entry.word === word)
    .map(entry => entry.marks.map(mark => [mark.position, mark.part, mark.char]));
  expect(marksFor(relationshipWords, "巳亥冲")).toEqual([[["day", "branch", "巳"], ["year", "branch", "亥"]]]);
  expect(marksFor(relationshipWords, "巳申合")).toEqual([[["day", "branch", "巳"], ["month", "branch", "申"]]]);
  expect(marksFor(relationshipWords, "巳与午")).toEqual([[["day", "branch", "巳"], ["annual", "branch", "午"]]]);
  expect(marksFor(relationshipWords, "桃花")).toEqual([[["year", "branch", "亥"]]]);
  expect(marksFor(relationshipWords, "红艳煞")).toEqual([[["day", "stem", "辛"]]]);
  const otherYear = words("relationship", 2028);
  expect(marksFor(otherYear, "巳申合")).toEqual([[["day", "branch", "巳"], ["month", "branch", "申"]], [["day", "branch", "巳"], ["annual", "branch", "申"]]]);
  // In 甲寅 the partner star appears, although 寅 and the day branch form neither of the two checked pairs.
  const partnerYear = words("relationship", 2034);
  expect(marksFor(partnerYear, "巳与寅")).toEqual([[["day", "branch", "巳"], ["annual", "branch", "寅"]]]);
  expect(marksFor(partnerYear, "正财")).toContainEqual([["day", "stem", "辛"], ["annual", "stem", "甲"]]);
  const alteredPair = structuredClone(saved);
  const relationship = alteredPair.conclusions.find(c => c.scope.year === 2026 && c.domain === "relationship")!;
  relationship.evidence.annualWords!.anchors.find(a => a.word === "巳亥冲")!.position = "month";
  expect(readAnnualWordEvidence(alteredPair, relationship)).toEqual([]);
  expect(readAnnualWordEvidence(saved, conclusions[0]!)).toEqual([]);
  // The same 甲 is visible in the month and hidden in the year. Never pick whichever 甲 is first on the chart.
  const money = structuredClone(conclusions.find(item => item.domain === "wealth")!);
  const snapshot = { ...saved.sourceSnapshot, includeHour: false, wordPillars: natalWordPillars(revision, false) };
  const reported = finishAnnualExplanation(["月干甲是", {word:"正财", position:"month", part:"stem", char:"甲"},
    "，年支亥中所藏的甲也是", {word:"正财", position:"year", part:"hidden", char:"甲"}, "。"],
  "丙午", annualWordScopeKey(snapshot, money.scope, money.domain));
  money.evidence.annualExplanation = reported.text;
  money.evidence.annualWords = reported.words;
  const noHour = { ...saved, conclusions: [money], sourceSnapshot: snapshot };
  const distinct = readAnnualWordEvidence(noHour, money);
  expect(distinct.map(entry => entry.marks.at(-1))).toEqual([
    { position: "month", part: "stem", char: "甲" }, { position: "year", part: "hidden", char: "甲" }
  ]);
  expect(distinct[0]!.pillars.map(pillar => pillar.position)).not.toContain("hour");
  money.evidence.annualWords!.anchors[0]!.position = "hour";
  expect(readAnnualWordEvidence(noHour, money)).toEqual([]);
  const moved = structuredClone(saved);
  const stale = moved.conclusions.find(item => item.evidence.annualWords)!;
  stale.scope.endExclusiveInstant = "2026-11-01T00:00:00Z";
  expect(readAnnualWordEvidence(moved, stale)).toEqual([]);
  expect(() => validateReadingExplanationIndex(moved)).toThrow(/柱位或区间/u);
  const handover = index.conclusions.filter(item => item.scope.year === 2028 && item.domain === "wealth");
  expect(handover).toHaveLength(2);
  for (const item of handover) {
    expect(item.evidence.annualExplanation).toContain("劫财");
    expect(item.evidence.annualExplanation).toContain("垫了材料费");
    // The preparation expense and the sharing of it come from different
    // actors. An expense example must never be ascribed to the wrong one.
    expect(item.evidence.annualExplanation).toContain("流年天干戊是正印，用来看前期准备的花费。劫财在这里看合伙时的收支怎么分");
    const costs = readAnnualWordEvidence(index, item);
    expect(marksFor(costs, "正印")).toEqual([[["day", "stem", "辛"], ["annual", "stem", "戊"]]]);
    expect(marksFor(costs, "劫财").every(pair => pair.at(-1)?.join("") === "annualhidden庚")).toBe(true);
  }
  const annualRows = (year: number, domain: string) => index.conclusions.filter(c => c.scope.level === "year" && c.scope.year === year && c.domain === domain);
  // Two similar headlines must still follow the roles named on the chart.
  // The same rule applies to live text, exported prose and stored evidence.
  const heading = (year: number, domain: string) => readAnnualLifeHeading(annualRows(year, domain)[0]!)!;
  const annualExplanation = (year: number, domain: string) => annualRows(year, domain)[0]!.evidence.annualExplanation!;
  expect(heading(2032, "career")).toContain("新办法");
  expect(heading(2033, "career")).toContain("接着做");
  expect(heading(2031, "career")).toContain("分工");
  expect(annualExplanation(2032, "career")).toContain("三张表");
  expect(annualExplanation(2033, "career")).toContain("第一批货");
  expect(marksFor(words("career", 2032), "伤官")[0]?.at(-1)).toEqual(["annual", "stem", "壬"]);
  expect(marksFor(words("career", 2033), "食神")[0]?.at(-1)).toEqual(["annual", "stem", "癸"]);
  for (const year of [2032, 2033]) {
    expect(report.plainReading!.outlook.bodyText).toContain(heading(year, "career"));
    expect(annualRows(year, "career")[0]!.text).not.toContain(heading(year, "career"));
    expect(heading(year, "relationship")).toBe(`${year}年仍要看长期的相处方式，不能把大运的影响当成本年转折。`);
    expect(annualExplanation(year, "relationship")).toContain("庚冲甲来自庚辰大运");
    expect(marksFor(words("relationship", year), "庚冲甲")[0]?.at(-1)).toEqual(["dayun", "stem", "庚"]);
  }
  expect(heading(2027, "wealth")).toContain("先付");
  expect(annualExplanation(2027, "wealth")).toContain("租金");
  expect(heading(2033, "wealth")).toContain("花得值");
  expect(annualExplanation(2033, "wealth")).toContain("帮手的钱");
  for (const year of [2027,2033]) {
    expect(marksFor(words("wealth", year), "偏印")[0]?.at(-1)).toEqual(["annual", "hidden", "己"]);
    expect(report.plainReading!.outlook.bodyText).toContain(heading(year, "wealth"));
  }
  // Weak evidence does not predict that nothing will happen. Keep each year's
  // different evidence and the original domain judgement under the heading.
  expect(heading(2026, "relationship")).toBe("今年感情是否有转折，线索还不够。");
  expect(heading(2026, "wealth")).toBe("做得更快，按件和按总价结算的结果可能不同。");
  expect(heading(2032, "wealth")).not.toBe(heading(2026, "wealth"));
  for (const year of [2026, 2032]) {
    expect(heading(year, "wealth")).toMatch(/。$/u);
    expect(annualExplanation(year, "wealth")).toMatch(/不能直接换算成报酬|不能单凭它们判断收入增减/u);
    expect(annualRows(year, "wealth")[0]!.text).toContain("计算未单列出新增进账或明显额外支出的强信号");
    expect(annualRows(year, "relationship")[0]!.direction).toBe("unknown");
  }
  expect(report.plainReading!.outlook.bodyText).toContain(heading(2032, "wealth"));
  expect(report.plainReading!.outlook.bodyText).toContain(heading(2032, "relationship"));
  expect(annualExplanation(2032, "wealth")).not.toContain("财星原来就在盘里");
  expect(marksFor(words("wealth", 2032), "伤官")[0]?.at(-1)).toEqual(["annual", "stem", "壬"]);
  expect(marksFor(words("wealth", 2032), "食神")[0]?.at(-1)).toEqual(["annual", "hidden", "癸"]);
  expect(annualExplanation(2030, "relationship").match(/庚戌年的天干是庚/gu)).toHaveLength(1);
  expect(marksFor(words("relationship", 2030), "庚合乙")[0]?.at(-1)).toEqual(["annual", "stem", "庚"]);
  expect(marksFor(words("relationship", 2030), "庚冲甲")[0]?.at(-1)).toEqual(["annual", "stem", "庚"]);
  expect(marksFor(words("relationship", 2035), "偏财")[0]?.at(-1)).toEqual(["annual", "stem", "乙"]);
  expect(marksFor(words("relationship", 2035), "正财")[0]?.at(-1)).toEqual(["month", "stem", "甲"]);
  expect(heading(2035, "relationship")).toBe("2035年仍要看长期的相处方式，不能把大运的影响当成本年转折。");
  const moneyLines = [2028, 2029, 2030, 2031].map(year => readAnnualLifeHeading(annualRows(year, "wealth")[0]!));
  expect(new Set(moneyLines).size).toBe(4);
  expect(moneyLines).toEqual([expect.stringContaining("垫付"), expect.stringContaining("分摊"), expect.stringContaining("预想的少"), expect.stringContaining("多做")]);
  expect(marksFor(words("wealth", 2029), "比肩")[0]?.at(-1)).toEqual(["annual", "hidden", "辛"]);
  expect(marksFor(words("wealth", 2030), "劫财")[0]?.at(-1)).toEqual(["annual", "stem", "庚"]);
  expect(marksFor(words("wealth", 2031), "比肩")[0]?.at(-1)).toEqual(["annual", "stem", "辛"]);
  const [before, after] = annualRows(2028, "relationship");
  expect(before!.evidence.annualExplanation).toContain("辛冲乙");
  expect(before!.evidence.annualExplanation).not.toContain("庚冲甲");
  expect(after!.evidence.annualExplanation).toContain("庚冲甲");
  expect(after!.evidence.annualExplanation).not.toContain("辛冲乙");
  const love = annualRows(2029, "relationship")[0]!;
  expect(readAnnualLifeHeading(love)).toMatch(/来往.*想法/u);
  expect(love.evidence.annualExplanation).toMatch(/己合甲.*庚辰大运.*庚冲甲/u);
  const yearContact = words("relationship", 2029);
  expect(marksFor(yearContact, "己合甲")).toEqual([[["month", "stem", "甲"], ["annual", "stem", "己"]]]);
  expect(marksFor(yearContact, "庚冲甲")).toEqual([[["month", "stem", "甲"], ["dayun", "stem", "庚"]]]);
  expect(yearContact.find(w => w.word === "庚冲甲")!.pillars.find(p => p.position === "dayun")?.ganZhi).toBe("庚辰");
  expect(marksFor(words("career", 2034), "寅申冲")).toEqual([[["month", "branch", "申"], ["annual", "branch", "寅"]]]);
  expect(annualExplanation(2034, "career")).toMatch(/寅申冲。月干甲是正财。.*分成几次验收/u);
  expect(marksFor(words("career", 2034), "正财")[0]?.at(-1)).toEqual(["month", "stem", "甲"]);
  expect(words("career", 2034)[0]!.explanation).not.toContain("夫妻宫");
  const changedLuck = structuredClone(saved);
  const changed = changedLuck.conclusions.find(item => item.stableId === love.stableId)!;
  changed.evidence.annualWords!.anchors.find(a => a.word === "庚冲甲")!.dayun = "庚午";
  expect(readAnnualWordEvidence(changedLuck, changed)).toEqual([]);
  expect(() => validateReadingExplanationIndex(changedLuck)).toThrow(/柱位或区间/u);
  expect(report.plainReading!.outlook.bodyText).toContain("寅申冲");
  expect(report.plainReading!.outlook.bodyText).toContain("庚冲甲");
  expect(report.plainReading!.outlook.bodyText).not.toContain("跟人合伙做事，可能自己垫得多");
  expect(saved.conclusions.map(item => item.evidence.annualExplanation)).toEqual(index.conclusions.map(item => item.evidence.annualExplanation));
  const older = structuredClone(index);
  for (const item of older.conclusions) { delete item.evidence.annualExplanation; delete item.evidence.annualWords; }
  delete older.sourceSnapshot.wordPillars;
  expect(readReadingExplanationIndex(appendReadingExplanationIndex("", older))!.conclusions.every(item => item.evidence.annualExplanation === undefined)).toBe(true);
  const edited = structuredClone(index);
  edited.conclusions.find(item => item.evidence.annualExplanation)!.origin = "personal";
  expect(() => validateReadingExplanationIndex(edited)).toThrow("年度讲解与结论范围不符");
});
