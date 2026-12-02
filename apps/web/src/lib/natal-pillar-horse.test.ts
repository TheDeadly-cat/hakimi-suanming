import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { expect, it } from "vitest";
import { exampleBirthInput } from "./example-birth-input";
import { natalPillarStarsMarkdown, readNatalPillarStars } from "./natal-pillar-stars";

async function chartOn(date: string, time = "08:26") {
  const result = await calculateChart({ ...exampleBirthInput, date, time }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...result, id: crypto.randomUUID(), caseId: crypto.randomUUID(),
    schemaVersion: "1.0.0", revisionNumber: 1, createdAt: "2026-12-03T00:00:00Z" });
}

function horses(chart: RevisionRecord) {
  return readNatalPillarStars(chart).flatMap(pillar => pillar.stars.filter(star => star.name === "驿马"));
}

it("records the reciprocal year and day lookups on the Xiaolin chart with the source of each", async () => {
  const chart = await chartOn("1995-08-18");
  const stars = horses(chart);
  expect(stars.map(star => star.key)).toEqual(["year-yima", "day-yima"]);
  const traces = stars.flatMap(star => star.traces);
  expect(traces.map(trace => trace.location)).toEqual([
    { fromPillar: "day", fromField: "branch", atPillar: "year" },
    { fromPillar: "year", fromField: "branch", atPillar: "day" }
  ]);
  expect(traces[0]!.basis).toMatch(/日柱辛巳.*按日支.*巳、酉、丑.*找“亥”.*年柱乙亥/u);
  expect(traces[0]!.source.url).toMatch(/\.pdf#page=133$/u);
  expect(traces[1]!.basis).toMatch(/年柱乙亥.*按年支.*亥、卯、未.*找“巳”.*日柱辛巳/u);
  expect(traces[1]!.source.title).toContain("《三命通会》");
  const chapter = natalPillarStarsMarkdown(chart);
  for (const trace of traces) expect(chapter).toContain(trace.basis + "\n\n" + trace.source.title + " " + trace.source.url);
});

it("keeps one monthly star with both independently cited starting points", async () => {
  const chart = await chartOn("1995-05-12");
  const stars = horses(chart);
  expect(stars.map(star => star.key)).toEqual(["month-yima"]);
  expect(stars[0]!.traces.map(trace => trace.location.fromPillar)).toEqual(["year", "day"]);
  const chapter = natalPillarStarsMarkdown(chart);
  expect(chapter.match(/月柱的驿马/gu)).toHaveLength(1);
  for (const trace of stars[0]!.traces) {
    expect(trace.basis).toContain("月柱辛巳");
    expect(chapter).toContain(trace.basis + "\n\n" + trace.source.title + " " + trace.source.url);
  }
});

it("finds a day-based star even when the year lookup has no matching pillar", async () => {
  const stars = horses(await chartOn("1995-08-22"));
  expect(stars.map(star => star.key)).toEqual(["year-yima"]);
  expect(stars[0]!.traces.map(trace => trace.location.fromPillar)).toEqual(["day"]);
});

it("never uses a placeholder hour as the target of either lookup", async () => {
  const chart = await chartOn("1995-08-16", "10:26");
  const stars = horses(chart);
  expect(stars.map(star => star.key)).toEqual(["hour-yima"]);
  expect(stars[0]!.traces).toHaveLength(2);
  for (const timePrecision of ["date_only", "unknown_hour"] as const) {
    const withoutHour = { ...chart, input: { ...chart.input, time: null, timePrecision } };
    expect(horses(withoutHour)).toEqual([]);
    expect(natalPillarStarsMarkdown(withoutHour)).not.toContain("时柱的驿马");
  }
});
