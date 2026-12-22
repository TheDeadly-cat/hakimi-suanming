import { describe, expect, it } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { exampleBirthInput } from "./example-birth-input";
import { buildLocalAnnualOutlookRange } from "./local-annual-outlook";
import { createAnnualRelationshipTimingBuilder } from "./annual-relationship-timing";
import { createOutlookRescueVerifier } from "./local-outlook-judgment";
import type { AnnualBasisInput } from "./annual-reading-basis";
import { incomeQuestion, inflowExample, practiceFor, workExample } from "./annual-practice-scenes";

async function fixture(date: string, time: string, yearNumber = 2026) {
  const chart = await calculateChart({ ...exampleBirthInput, date, time }, WORKING_DEFAULT_RULE_PROFILE);
  const revision = storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0",
    id: crypto.randomUUID(), caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-01T00:00:00Z" });
  const assessment = buildBaziPreliminaryAssessment(revision);
  const year = (await buildLocalAnnualOutlookRange(revision, assessment, yearNumber, yearNumber)).years[0]!;
  const timingFor = createAnnualRelationshipTimingBuilder(revision, assessment);
  const rescueFor = createOutlookRescueVerifier(revision, assessment);
  return year.judgmentSegments.map(segment => {
    const judgment = segment.judgment, timing = timingFor(year, segment);
    const rescues = rescueFor({ judgment, target: { nodeType: "year", ganZhi: year.yearGanZhi!, ref: year.transitNodeRef! },
      backgrounds: judgment.backgroundRefs.map(ref => ({ nodeType: "dayun", ref,
        ganZhi: year.dayunSegments.find(s => s.nodeRef.nodeId === ref.nodeId && s.direction === segment.branchId)!.ganZhi })) });
    const input: AnnualBasisInput = { day: revision.facts.pillars.day, judgment, timing, rescues, events: [], domain: "career", sentences: [] };
    const actions = judgment.axes.find(a => a.axis === "pattern")!.stemActions!.items;
    const actor = actions.find(a => a.visibility === "visible")!;
    const practice = practiceFor(input, revision)!;
    return { input, revision, practice, actions, actor };
  });
}

describe("从当前年段的事回看这个人的做法", () => {
  it("同一天的两种时辰会落到不同的收支问题，换编号没有影响", async () => {
    const [am, pm, copy] = await Promise.all(["08:26", "16:26", "08:26"].map(async t => (await fixture("1995-08-18", t))[0]!));
    const question = (f: typeof am) => incomeQuestion(f.practice, f.actions);
    expect(question(am)?.heading).toContain("做得更快");
    expect(question(pm)?.heading).toContain("多管一道手续");
    expect(question(am)).toEqual(question(copy));
    expect(workExample(pm.practice, pm.actor)?.basis.join("")).toContain("在时干也能找到");
    expect(workExample(pm.practice, pm.actor)?.scene).toContain("由你点头");
    expect(workExample(pm.practice, pm.actor)?.scene).not.toBe(workExample(am.practice, am.actor)?.scene);
    expect(question(am)?.boundary).toContain("不能直接换算成报酬");
    expect(question(pm)?.example).toContain("等整批验收");
    expect(question(pm)?.boundary).toBe("结账的时间变了，金额未必变。");
    expect(question(am)?.basis).toContainEqual({ word: "伤官", position: "hour", part: "stem", char: "壬" });
  });

  it("同日干同流年有不同的月干，不能只换十神名字", async () => {
    const rows = await Promise.all(["1995-08-25", "1995-07-26", "2000-03-11"].map(async date => (await fixture(date, "08:26"))[0]!));
    expect(rows.map(o => o.actor.tenGod)).toEqual(["偏印", "偏印", "偏印"]);
    const scenes = rows.map(o => workExample(o.practice, o.actor)!.scene);
    expect(new Set(scenes).size).toBe(3);
    const cautions = rows.map(o => incomeQuestion(o.practice, o.actions)?.boundary);
    expect(cautions.every(Boolean)).toBe(true);
    expect(new Set(cautions).size).toBe(3);
    for (const line of scenes) expect(line).not.toMatch(/一定|必将|你已经|肯定|undefined|今年会/u);
  });

  it("已填的工作背景会影响例子，不能把工资套给自营者", async () => {
    const [row] = await fixture("1995-08-18", "08:26");
    const { input, revision, actor, actions } = row!;
    const job = practiceFor(input, revision, "employed")!;
    const own = practiceFor(input, revision, "self_employed")!;
    expect(workExample(job, actor)?.scene).toContain("主管");
    expect(workExample(own, actor)?.scene).toContain("客户");
    expect(incomeQuestion(job, actions)?.heading).toContain("计薪");
    expect(incomeQuestion(own, actions)?.heading).toContain("报价");
    const regular = { ...actor, tenGod: "正财" };
    expect(inflowExample(job, regular)?.scene).toContain("绩效");
    expect(inflowExample(own, regular)?.scene).toContain("尾款");
    expect(inflowExample(own, regular)?.scene).not.toContain("工资");
    for (const work of ["caregiving", "student", "seeking_work", "retired"] as const) {
      expect(practiceFor(input, revision, work)).toBeUndefined();
    }
  });

  it("交运两段不互借，出生时辰不详不取代表时辰，失配的年度动作不作解读", async () => {
    const [a, b] = await fixture("1995-08-18", "08:26", 2028);
    expect(a!.practice).toBeDefined();
    const { input, revision } = a!;
    expect(practiceFor({ ...input, judgment: b!.input.judgment }, revision)).toBeUndefined();
    expect(practiceFor(input, { ...revision, id: crypto.randomUUID() })).toBeUndefined();
    expect(practiceFor(input, { ...revision, input: { ...revision.input, time: null, timePrecision: "unknown_hour" } })).toBeUndefined();
    const wrong = structuredClone(input);
    wrong.judgment.axes.find(o => o.axis === "pattern")!.stemActions!.items[0]!.stem = "甲";
    expect(practiceFor(wrong, revision)).toBeUndefined();
  });
});
