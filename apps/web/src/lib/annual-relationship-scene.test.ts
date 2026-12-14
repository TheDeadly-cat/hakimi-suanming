import { describe, expect, it } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { buildNatalRelationshipFoundation } from "../../../../packages/bazi-interpretation/src/natal-relationship-foundation";
import { exampleBirthInput } from "./example-birth-input";
import { buildLocalAnnualOutlookRange } from "./local-annual-outlook";
import { buildAnnualDomainReading } from "./local-annual-domain-reading";
import { buildAnnualEventReading } from "./local-annual-event-reading";
import { buildAnnualLifeStory } from "./annual-life-story";
import { buildBriefAnnualReading } from "./brief-annual-reading";
import { createAnnualRelationshipTimingBuilder } from "./annual-relationship-timing";
import { createOutlookRescueVerifier } from "./local-outlook-judgment";
import { buildConcretePeriodProse } from "./concrete-period-prose";
import { relationshipScene } from "./annual-relationship-scene";
import type { AnnualBasisInput } from "./annual-reading-basis";
import type { ReadingContextRelationship } from "./local-reading-context";

async function fixture(date: string, time: string | null, yearNumber: number, sex: "male" | "female" | "unspecified" = "male") {
  const chart = await calculateChart({ ...exampleBirthInput, date, time: time ?? "08:26", sex }, WORKING_DEFAULT_RULE_PROFILE);
  const revision = storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-01T00:00:00Z" });
  // Keep a representative 辰 in facts so accidental use of its hidden 癸 would be visible.
  if (!time) revision.input = { ...revision.input, time: null, timePrecision: "unknown_hour" };
  const assessment = buildBaziPreliminaryAssessment(revision);
  const foundation = buildNatalRelationshipFoundation(revision, assessment);
  const year = (await buildLocalAnnualOutlookRange(revision, assessment, yearNumber, yearNumber)).years[0]!;
  const domains = buildAnnualDomainReading({ revision, assessment, year });
  const events = buildAnnualEventReading({ revision, assessment, year, domains });
  const source = { revision, assessment, year, domains, events };
  const report = buildBriefAnnualReading({ ...source, story: buildAnnualLifeStory(source) });
  const timingFor = createAnnualRelationshipTimingBuilder(revision, assessment);
  const rescueFor = createOutlookRescueVerifier(revision, assessment);
  return report.branches.flatMap(branch => branch.segments.map(row => {
    const part = year.judgmentSegments.find(s => s.id === row.id && s.branchId === branch.id)!;
    const timing = timingFor(year, part);
    const judgment = part.judgment;
    const rescues = rescueFor({ judgment, target: { nodeType: "year", ganZhi: year.yearGanZhi!, ref: year.transitNodeRef! },
      backgrounds: judgment.backgroundRefs.map(ref => ({ nodeType: "dayun", ref,
        ganZhi: year.dayunSegments.find(s => s.nodeRef.nodeId === ref.nodeId && s.direction === branch.id)!.ganZhi })) });
    const prose = buildConcretePeriodProse({ judgment, domain: "relationship", age: row.age,
      verdict: row.domains.find(d => d.domain === "relationship")!.verdict,
      lifeSignals: { events: row.eventTendencies, relationshipTiming: timing, rescueTrace: rescues, horizon: "year" } });
    const input: AnnualBasisInput = { judgment, timing, day: revision.facts.pillars.day, events: row.eventTendencies,
      rescues, domain: "relationship", sentences: prose.sentences ?? [] };
    return { revision, input, foundation, scene: relationshipScene(input, revision, foundation) };
  }));
}

describe("只把该人在这一段实际采用的关系翻成可观察的小事", () => {
  it("交运前后分别落到临时垫付和能否落实约定，不借相邻段的依据", async () => {
    const [before, after] = await fixture("1995-08-18", "08:26", 2028);
    expect(before?.scene).toContain("先垫");
    expect(after?.scene).toContain("定日期");
    expect(after?.scene).not.toContain("先垫");
    const { revision, input, foundation } = before!;
    expect(relationshipScene({ ...input, events: after!.input.events }, revision, foundation)).toBeUndefined();
    expect(relationshipScene({ ...input, judgment: after!.input.judgment }, revision, foundation)).toBeUndefined();
    expect(relationshipScene({ ...input, sentences: [] }, revision, foundation)).toBeUndefined();
    const wrong = structuredClone(foundation);
    wrong.sourceBinding.revisionId = crypto.randomUUID();
    expect(relationshipScene(input, revision, wrong)).toBeUndefined();
  });

  it("同日的两个时辰有无同一个藏干，给出的追问不同；不详时不用代表时柱", async () => {
    const [early, late, unknown] = await Promise.all(["08:26", "13:48", null].map(time => fixture("1995-08-25", time, 2026)));
    expect(early?.[0]?.scene).toContain("日支和时支都藏着癸");
    expect(late?.[0]?.scene).toContain("主动腾出");
    expect(unknown?.[0]?.scene ?? "").not.toContain("时支");
  });

  it("无当年触发时只举日常相处的例子，年支与日支牵连时才说家里的安排", async () => {
    const [lin] = await fixture("1995-08-18", "08:26", 2026);
    expect(lin?.scene).toContain("过节");
    expect(lin?.scene).not.toMatch(/今年|转折|发生|一定/);
    const [other] = await fixture("1995-07-19", "08:26", 2026);
    expect(other?.scene).toContain("日支亥里排在第一位的是壬");
    expect(other?.scene).not.toMatch(/家里|过节|今年|转折|一定/);
  });

  it("同日同年同大运，按这一段实际被冲的一个或两个天干分别取例", async () => {
    const one = (await fixture("1992-04-13", "06:20", 2026, "female"))[0]!;
    const two = (await fixture("1992-04-13", "19:33", 2026, "female"))[0]!;
    expect(one.scene).toContain("定日期");
    expect(two.scene).toContain("轮流做");
    expect(relationshipScene(two.input, two.revision, one.foundation)).toBeUndefined();
  });

  it("婚姻状态有实质区别，双视角不能混作一种", async () => {
    const { revision, input, foundation } = (await fixture("1995-08-18", "08:26", 2028))[0]!;
    function describeState(relationshipState: ReadingContextRelationship) {
      return relationshipScene({ ...input, events: input.events.map(e => ({ ...e, relationshipState })) }, revision, foundation);
    }
    expect(describeState("single")).toContain("改约");
    expect(describeState("separated")).toContain("交接");
    expect(describeState("married")).not.toMatch(/认识|复合|新恋情/);
    const [child] = await fixture("2019-12-22", "11:23", 2026, "female");
    expect(child?.scene).toBeUndefined();
    const both = await fixture("1995-08-18", "08:26", 2028, "unspecified");
    expect(both.every(item => !item.scene)).toBe(true);
  });
});
