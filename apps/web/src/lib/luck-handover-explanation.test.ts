import { beforeAll, expect, it } from "vitest";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type BirthInput, type RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { exampleBirthInput } from "./example-birth-input";
import { explainLuckHandover } from "./luck-handover-explanation";

const boundary = "2028-12-20T20:58:00.000Z";
const start = "1998-12-20T20:58:00.000Z";
async function chart(changes: Partial<BirthInput> = {}) {
  const result = await calculateChart({ ...exampleBirthInput, ...changes }, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({ ...result, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-12-13T00:00:00Z" });
}
let xiaolin: RevisionRecord;
beforeAll(async () => { xiaolin = await chart(); });

it("traces the 2028 switch back to the previous Jie, without changing the selected period", () => {
  const original = JSON.stringify(xiaolin);
  const result = explainLuckHandover(xiaolin, boundary, "庚辰")!;
  expect(result.startInstant).toBe(boundary);
  expect(result.title).toContain("2028-12-21 04:58");
  const text = result.lines.join("");
  expect(text).toMatch(/1995-08-18 08:26.*乙亥.*乙属阴.*男命.*逆行/u);
  expect(text).toMatch(/立秋.*1995-08-08 07:51:44.*10天34分16秒/u);
  expect(text).toMatch(/三天折一年.*10天.*3年4个月.*34分16秒.*2天20小时32分/u);
  expect(text).toMatch(/癸未.*1998-12-21 04:58.*30年.*辛巳.*庚辰/u);
  expect(result.comparison).toMatch(/如果只取整天.*2028-12-18 08:26.*2天20小时32分/u);
  expect(JSON.stringify(xiaolin)).toBe(original);
  const first = explainLuckHandover(xiaolin, start, "癸未")!;
  expect(first.title).toContain("1998-12-21 04:58");
  expect(first.lines.join("")).not.toMatch(/辛巳|庚辰|30年后/u);
});

it("uses the next Jie when forward and keeps unspecified sex conditional", async () => {
  const next = "2002-08-29T21:34:00.000Z";
  const forward = await chart({ sex: "female" });
  const result = explainLuckHandover(forward, next, "乙酉")!;
  expect(result.lines.join("")).toMatch(/女命.*顺行.*白露.*1995-09-08 10:48:34/u);
  expect(explainLuckHandover(forward, boundary, "庚辰")).toBeNull();
  expect(explainLuckHandover(xiaolin, boundary, "庚辰", "backward")).toBeNull();
  const unknown = await chart({ sex: "unspecified" });
  expect(explainLuckHandover(unknown, next)).toBeNull();
  expect(explainLuckHandover(unknown, next, "乙酉", "backward")).toBeNull();
  expect(explainLuckHandover(unknown, next, "乙酉", "forward")!.lines.join("")).toContain("只演示按顺行");
  expect(explainLuckHandover(unknown, boundary, "庚辰", "backward")!.lines.join("")).toContain("只演示按逆行");
});

it("distinguishes the local clock from the fixed calendar frame", async () => {
  const tokyo = await chart({ time: "09:26", timeZone: "Asia/Tokyo", location: {
    label: "Tokyo", precision: "coordinates", latitude: 35.67, longitude: 139.65
  } });
  const result = explainLuckHandover(tokyo, boundary, "庚辰")!;
  expect(result.lines[0]).toMatch(/出生地.*09:26.*北京时间.*08:26/u);
  expect(result.title).toContain("2028-12-21 04:58");
});

it("does not turn an exact Jie or a whole number of days into a discrepancy", async () => {
  const onJie = await chart({ date: "1990-01-05", time: "22:33:14", timePrecision: "exact_second" });
  const boundaryResult = explainLuckHandover(onJie, "1990-01-05T14:33:14.000Z", "丙子")!;
  expect(boundaryResult.lines.join("")).toMatch(/正好交小寒.*出生时就起运/u);
  expect(boundaryResult.comparison).toBeNull();
  const whole = await chart({ time: "07:51:44", timePrecision: "exact_second" });
  const wholeResult = explainLuckHandover(whole, "1998-12-17T23:51:44.000Z", "癸未")!;
  expect(wholeResult.lines.join("")).toContain("3年4个月");
  expect(wholeResult.comparison).toBeNull();
});

it("retains the original month-end convention and handles an interval shorter than one day", async () => {
  const leap = await chart({ date: "2020-02-29", time: "12:00" });
  const leapResult = explainLuckHandover(leap, "2021-10-22T21:44:00.000Z", "己卯")!;
  expect(leapResult.comparison).toContain("2021-06-28 12:00");
  const near = await chart({ date: "1995-08-08", time: "07:52:44", timePrecision: "exact_second" });
  const nearResult = explainLuckHandover(near, "1995-08-08T01:52:44.000Z", "癸未")!;
  expect(nearResult.comparison).toMatch(/零天.*1995-08-08 07:52:44.*2小时/u);
});

it("declines incomplete times, unsupported rules, mismatched pillars and clipped year starts", () => {
  for (const patch of [
    (r: RevisionRecord) => { delete r.luckCycleRuleSnapshot; delete r.manifest.luckCycleRuleDigest; },
    (r: RevisionRecord) => { delete r.manifest.luckCycleRuleDigest; },
    (r: RevisionRecord) => { delete r.manifest.timeZoneDatabase; },
    (r: RevisionRecord) => { r.luckCycleRuleSnapshot!.ruleId = "other"; },
    (r: RevisionRecord) => { r.timeCalibration.utcInstant = null; },
    (r: RevisionRecord) => { r.input.timePrecision = "unknown_hour"; r.input.time = null; },
    (r: RevisionRecord) => { r.input.timePrecision = "hour_range"; },
    (r: RevisionRecord) => { r.input.time = "08:25"; },
    (r: RevisionRecord) => { r.facts.pillars.year.stem = "甲"; },
    (r: RevisionRecord) => { Object.assign(r.facts.pillars.month, { stem: "乙", branch: "酉", ganZhi: "乙酉" }); }
  ]) {
    const altered = structuredClone(xiaolin);
    patch(altered);
    expect(explainLuckHandover(altered, boundary, "庚辰")).toBeNull();
  }
  expect(explainLuckHandover(xiaolin, boundary, "辛巳")).toBeNull();
  expect(explainLuckHandover(xiaolin, "2028-12-06T14:24:41.000Z", "辛巳")).toBeNull();
  expect(explainLuckHandover(xiaolin, "2028-12-20T20:58:00.001Z", "庚辰")).toBeNull();
});
