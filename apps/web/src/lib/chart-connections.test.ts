import { beforeAll, expect, it } from "vitest";
import { LunarUtil } from "lunar-typescript";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { exampleBirthInput } from "./example-birth-input";
import { readTransitChart, type TransitColumn } from "./reading-transit-chart";
import { chartConnections, natalColumns, type ConnectionSpot } from "./chart-connections";

let revision: RevisionRecord;
let birth: TransitColumn[];
let transit: TransitColumn[];
beforeAll(async () => {
  const chart = await calculateChart(exampleBirthInput, WORKING_DEFAULT_RULE_PROFILE);
  revision = storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-12T00:00:00Z" });
  birth = natalColumns(revision);
  const boundary = "2028-12-20T20:58:00.000Z";
  transit = readTransitChart({ revision, year: "戊申", month: "甲子", luck: [
    { ganZhi: "辛巳", startInstant: "2028-12-06T14:24:41.000Z", endExclusiveInstant: boundary },
    { ganZhi: "庚辰", startInstant: boundary, endExclusiveInstant: "2029-01-05T01:41:55.000Z" }
  ] });
});

it("小林的月干甲只认自己的根，水生木的方向不会跟着点击位置倒转", () => {
  expect(birth.map(c => c.pair)).toEqual(["乙亥", "甲申", "辛巳", "壬辰"]);
  const month = chartConnections(birth, { id: "month", at: "stem" });
  const root = month.find(link => link.title.includes("有根"));
  expect(root?.targets).toEqual([{ id: "year", at: "hidden:1" }, { id: "hour", at: "hidden:1" }]);
  expect(root?.text).toMatch(/年支亥藏甲木.*时支辰藏乙木.*月干甲木/);
  const read = month.find(link => link.title === "水生木 · 伤官生财");
  expect(read?.text).toContain("时干壬水（伤官）生月干甲木（正财）");
  expect(read?.targets).toEqual([{ id: "hour", at: "stem" }]);
  const hour = chartConnections(birth, { id: "hour", at: "stem" });
  expect(hour.some(link => link.targets.some(t => t.id === "month" && t.at === "stem") && link.title === read?.title)).toBe(true);
  expect(hour.some(link => link.text.includes("日干辛金（日主）生时干壬水（伤官）"))).toBe(true);
});

it("点击藏干只认对应索引，藏干不参与天干合冲，透出要同字", () => {
  const secondary = chartConnections(birth, { id: "year", at: "hidden:1" });
  const exposure = secondary.find(link => link.title.includes("透出"));
  expect(exposure?.text).toContain("月柱天干也写着“甲”");
  expect(exposure?.targets).toEqual([{ id: "month", at: "stem" }]);
  const primary = chartConnections(birth, { id: "year", at: "hidden:0" });
  expect(primary.find(link => link.title.includes("透出"))?.targets).toEqual([{ id: "hour", at: "stem" }]);
  const food = chartConnections(birth, { id: "hour", at: "hidden:2" });
  expect(food.some(link => link.title.includes("透出") || link.title.includes("相冲"))).toBe(false);
  expect(food.some(link => link.title === "水生木 · 食神生财" && link.text.includes("时支辰藏癸水（食神）"))).toBe(true);
  expect(chartConnections(birth, { id: "year", at: "hidden:2" })).toEqual([]);
});

it("不显示未成立的三合、别处的六害或代表时柱", () => {
  const day = chartConnections(birth, { id: "day", at: "branch" });
  expect(day.find(c => c.title.includes("六冲"))?.targets).toEqual([{ id: "year", at: "branch" }]);
  const both = day.find(c => c.title.includes("六合"));
  expect(both?.targets).toEqual([{ id: "month", at: "branch" }]);
  expect(both?.text).toMatch(/日柱的“巳”与月柱的“申”.*六合、六破.*“合”看.*“破”看/);
  expect(day.every(c => !/三合|三刑|六害|未见|缺少|没有|还差/.test(c.text + c.title))).toBe(true);
  for (const timePrecision of ["unknown_hour", "date_only"] as const) {
    const partial = natalColumns({ ...revision, input: { ...revision.input, time: null, timePrecision } });
    expect(partial.map(column => column.id)).toEqual(["year", "month", "day"]);
    expect(chartConnections(partial, { id: "hour", at: "stem" })).toEqual([]);
    expect(JSON.stringify(chartConnections(partial, { id: "month", at: "stem" }))).not.toMatch(/时干|时支|伤官生财/);
  }
});

it("同时出现的原局和岁运要分清，交运前后的字不可以互相配对", () => {
  const matches = chartConnections(transit, { id: "year", at: "hidden:1" });
  expect(matches.some(link => link.text.includes("月柱天干也写着“甲”"))).toBe(true);
  expect(matches.some(link => link.text.includes("流月") && link.targets.some(t => t.id === "monthly" && t.at === "stem"))).toBe(true);
  const month = chartConnections(transit, { id: "monthly", at: "branch" });
  expect(month.filter(link => link.text.includes("申子辰三合")).map(c => c.title)).toEqual([
    "三合 · 月柱、时柱", "三合 · 月柱、交运后", "三合 · 流年、时柱", "三合 · 流年、交运后"
  ]);
  const invalid = transit.filter(c => c.branch !== "辰");
  expect(chartConnections(invalid, { id: "monthly", at: "branch" }).some(link => link.title.includes("三合"))).toBe(false);
  const before = JSON.stringify(transit);
  for (const c of transit) {
    const parts: ConnectionSpot["at"][] = ["stem", "branch", ...c.hidden.map((_, i) => `hidden:${i}` as const)];
    for (const at of parts) {
      const relations = chartConnections(transit, { id: c.id, at });
      expect(new Set(relations.map(item => item.title)).size).toBe(relations.length);
      for (const link of relations) {
        expect(link.title + link.text).not.toMatch(/undefined|null|没有|未见|还差/);
        expect(link.targets.length).toBeGreaterThan(0);
        expect(link.targets).not.toContainEqual({ id: c.id, at });
        const periods = [c.id, ...link.targets.map(target => target.id)].filter(id => id.startsWith("luck:"));
        expect(new Set(periods).size).toBeLessThanOrEqual(1);
      }
    }
  }
  expect(JSON.stringify(transit)).toEqual(before);
});

it("找不到落点或无关联时返回空列表，不把同一位置配给自己", () => {
  const one = birth.filter(column => column.id === "day");
  expect(chartConnections(one, { id: "day", at: "branch" })).toEqual([]);
  expect(chartConnections(one, { id: "month", at: "stem" })).toEqual([]);
  expect(chartConnections([...one, ...one], { id: "day", at: "stem" })).toEqual([]);
  expect(chartConnections([{ ...one[0]!, hidden: ["甲"] }], { id: "day", at: "hidden:0" })).toEqual([]);
});

const column = (pair: string, id: string, label: string): TransitColumn => ({
  pair, id, label, stem: pair[0]!, branch: pair[1]!, luck: false, stars: [], hidden: LunarUtil.ZHI_HIDE_GAN[pair[1]!]!
});

it("两干同属木但地支无根时不编通根，寅卯少辰不列三会", () => {
  const stems = [column("甲子", "day", "日柱"), column("乙丑", "year", "年柱")];
  expect(chartConnections(stems, { id: "day", at: "stem" })).toEqual([]);
  const branches = [column("甲寅", "day", "日柱"), column("乙卯", "month", "月柱")];
  expect(chartConnections(branches, { id: "day", at: "branch" })).toEqual([]);
  const complete = [...branches, column("戊辰", "year", "年柱")];
  expect(chartConnections(complete, { id: "day", at: "branch" }).some(c => c.text.includes("寅卯辰三会"))).toBe(true);
});

it("交运前后的大运不能凑成一个三合，也不能互作根或透干", () => {
  const [before, after] = transit.filter(c => c.luck);
  const luck = [{ ...column("甲申", before!.id, "交运前"), luck: true },
    { ...column("戊辰", after!.id, "交运后"), luck: true }];
  const columns = [column("庚子", "day", "日柱"), ...luck];
  expect(chartConnections(columns, { id: "day", at: "branch" }).some(c => c.title.includes("三合"))).toBe(false);
  expect(chartConnections(columns, { id: after!.id, at: "stem" }).some(c => c.text.includes("交运前"))).toBe(false);
  expect(chartConnections(columns, { id: before!.id, at: "hidden:2" }).some(c => c.title.includes("透出"))).toBe(false);
});

it("六十甲子各自的地支按表面五行比较，日主按本人日干重算十神", () => {
  for (const pair of LunarUtil.JIA_ZI) {
    const day = column(pair, "day", "日柱");
    const phase = LunarUtil.WU_XING_ZHI[day.branch];
    const other = column(phase === "土" ? "乙亥" : "甲辰", "annual", "流年");
    const branches = chartConnections([day, other], { id: "day", at: "branch" });
    expect(branches.some(link => link.text.includes("日支" + day.branch + phase))).toBe(true);
    const stems = chartConnections([day, other], { id: "day", at: "stem" });
    expect(stems.flatMap(s => s.text).join("")).not.toMatch(/undefined|null/);
  }
});
