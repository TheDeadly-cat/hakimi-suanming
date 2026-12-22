import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { Solar } from "lunar-typescript";
import { expect, it } from "vitest";
import { exampleBirthInput } from "./example-birth-input";
import { readDayStars } from "./natal-day-stars";
import { natalPillarStarsMarkdown, readNatalPillarStars } from "./natal-pillar-stars";

async function chartOn(date: string, time = "08:26") {
  const result = await calculateChart({ ...exampleBirthInput, date, time }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...result, id: crypto.randomUUID(), caseId: crypto.randomUUID(),
    schemaVersion: "1.0.0", revisionNumber: 1, createdAt: "2026-12-03T00:00:00Z" });
}

it("小林日柱的三个词分别从整日、日干和年柱纳音查到", async () => {
  const revision = await chartOn("1995-08-18");
  const stars = readDayStars(revision, revision.facts.pillars.day);
  expect(stars.map(s => s.name)).toEqual(["十恶大败", "福星贵人", "词馆"]);
  const [day, fortune, hall] = stars.map(star => star.traces[0]!);
  expect(day!.location).toEqual({ fromPillar: "day", fromField: "ganZhi", atPillar: "day", atField: "ganZhi" });
  expect(day!.basis).toMatch(/辛巳.*辛的禄位在酉.*甲戌旬.*申酉/u);
  expect(fortune!.location).toEqual({ fromPillar: "day", fromField: "stem", atPillar: "day" });
  expect(fortune!.basis).toMatch(/日柱辛巳.*辛要找巳/u);
  expect(hall!.location).toEqual({ fromPillar: "year", fromField: "ganZhi", fromNayin: "山头火", atPillar: "day", atField: "branch" });
  expect(hall!.basis).toMatch(/乙亥.*山头火.*临官位在巳.*辛巳.*正词馆.*乙巳/u);
  const saved = natalPillarStarsMarkdown(revision);
  for (const star of stars) {
    expect(saved).toContain(star.traces[0]!.basis);
    expect(saved).toContain(star.traces[0]!.source.url);
  }
});

it("核遍六十甲子，只在对应日柱标十恶大败，采用己丑这一版", async () => {
  const start = Solar.fromYmdHms(1990, 3, 1, 8, 26, 0);
  const found = [];
  for (let i = 0; i < 60; i++) {
    const revision = await chartOn(start.next(i).toYmd());
    const day = revision.facts.pillars.day;
    const hit = readDayStars(revision, day).find(star => star.name === "十恶大败");
    if (hit) {
      found.push(day.ganZhi);
      expect(hit.traces[0]!.basis).toContain("禄入空亡");
    }
  }
  expect(found.sort()).toEqual(["甲辰", "乙巳", "丙申", "丁亥", "戊戌", "己丑", "庚辰", "辛巳", "壬申", "癸亥"].sort());
  const revision = await chartOn("1992-04-26");
  expect(revision.facts.pillars.year.ganZhi).toBe("壬申");
  expect(readDayStars(revision, revision.facts.pillars.year)).toEqual([]);
});

it("按年纳音核五行的正词馆，整柱相合只显示一处", async () => {
  for (const [date, pair] of [
    ["1990-03-23", "丁亥"], ["1992-04-26", "壬申"], ["1994-03-20", "乙巳"],
    ["1996-03-27", "癸亥"], ["2002-03-23", "庚寅"]
  ] as const) {
    const revision = await chartOn(date);
    expect(revision.facts.pillars.day.ganZhi).toBe(pair);
    const halls = readDayStars(revision, revision.facts.pillars.day).filter(s => s.name.endsWith("词馆"));
    expect(halls.map(s => s.name)).toEqual(["正词馆"]);
    expect(halls[0]!.traces[0]!.location.atField).toBe("ganZhi");
  }
});

it("福星同柱双起点合列，纳音无法核对或时辰不详时不套用相应词馆", async () => {
  const dual = await chartOn("1992-04-26");
  const fortune = readDayStars(dual, dual.facts.pillars.month).filter(star => star.name === "福星贵人");
  expect(fortune).toHaveLength(1);
  expect(fortune[0]!.traces.map(t => t.location.fromPillar)).toEqual(["year", "day"]);
  const revision = await chartOn("1995-08-19", "10:26");
  expect(natalPillarStarsMarkdown(revision)).toContain("时柱的正词馆");
  for (const timePrecision of ["unknown_hour", "date_only"] as const) {
    const unknown = { ...revision, input: { ...revision.input, time: null, timePrecision } };
    expect(readNatalPillarStars(unknown).flatMap(p => p.stars.filter(s => s.name.endsWith("词馆")))).toEqual([]);
  }
  revision.facts.pillars.year.nayin = "炉中火";
  expect(readDayStars(revision, revision.facts.pillars.hour).some(s => s.name.endsWith("词馆"))).toBe(false);
});
