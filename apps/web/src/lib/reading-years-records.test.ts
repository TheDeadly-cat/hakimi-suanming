import { describe, expect, it } from "vitest";
import { EVENT_RECORD_VERSION, type EventRecord, type ResearchNoteRecord } from "@hakimi/contracts";
import { syntheticIndexedReport, syntheticReviewBinding, syntheticReviewIndex, syntheticReviewNote } from "../test/reading-case-review-fixture";
import { buildReadingCaseReviewEntry, emptyReadingCaseReviewDraft, loadReadingCaseReviewTargets,
  readReadingCaseReviewThread } from "./reading-case-review";
import { buildReadingFeedbackReview, buildStructuredReadingFeedback, LOCAL_READING_REVIEW_TAG } from "./local-reading-feedback";
import { LOCAL_READING_FEEDBACK_TAG } from "./local-reading-record";
import { collectYearRecords, matchesYearRecordTopic } from "./reading-years-records";

const sourceBinding = { ...syntheticReviewBinding, ruleProfileDigest: "b".repeat(64), includeHour: false };
const model = { sourceBinding, selectedBranchId: "locked" as const };
const { caseId, revisionId } = sourceBinding;
const now = "2026-10-24T03:00:00.000Z";

function event(changes: Partial<EventRecord> = {}): EventRecord {
  return {
    schemaVersion: "1.0.0", recordVersion: EVENT_RECORD_VERSION, id: crypto.randomUUID(), caseId, revisionId,
    title: "复查", body: "换岗以后分工没变。", bodyFormat: "markdown", tags: [], sourceRefs: [],
    datePrecision: "day", startDate: "2024-11-17", endDate: null, timeContext: { kind: "calendar_date" },
    feedback: "contradicts", transitNodeRef: null, deletedAt: null, createdAt: now, updatedAt: now, ...changes
  };
}

async function pair() {
  const index = syntheticReviewIndex();
  index.conclusions[0]!.scope = { level: "month", year: 2027, branchId: "locked",
    startInstant: "2028-01-05T01:00:00.000Z", endExclusiveInstant: "2028-02-04T00:00:00.000Z" };
  index.conclusions[0]!.text = "保存当时的原句";
  index.conclusions[1]!.scope.branchId = "locked";
  const report = await syntheticIndexedReport(index);
  const [target, other] = await loadReadingCaseReviewTargets(report);
  const first = syntheticReviewNote(await buildReadingCaseReviewEntry(target!, await readReadingCaseReviewThread(target!, []), {
    ...emptyReadingCaseReviewDraft(), fact: { description: "事情没有照计划发生", occurredAt: "2028-01-12" },
    evaluation: { category: "contradicted_by_facts", notes: "延后了三周" }
  }, []));
  const thread = await readReadingCaseReviewThread(target!, [first]);
  const correction = syntheticReviewNote(await buildReadingCaseReviewEntry(target!, thread, {
    ...emptyReadingCaseReviewDraft(), correctionOf: thread.latest!.ref, correctionReason: "查过记录，记错了一周",
    fact: { description: "延后了两周", occurredAt: "2028 年 1 月" }
  }, [first]));
  const pending = syntheticReviewNote(await buildReadingCaseReviewEntry(other!, await readReadingCaseReviewThread(other!, []), {
    ...emptyReadingCaseReviewDraft(), evaluation: { category: "not_yet_due", notes: "" }
  }, []));
  return { report, first, correction, pending, target: target! };
}

function feedback(subjectId: string, occurredAt: string, changes: Partial<ResearchNoteRecord> = {}, subjectLabel = "原结论") {
  const assessment = { sourceBinding, version: "synthetic/1" } as unknown as Parameters<typeof buildStructuredReadingFeedback>[0];
  return syntheticReviewNote(buildStructuredReadingFeedback(assessment, {
    subjectId, subjectLabel, originalConclusion: "此前记录原文", occurredAt, actualSituation: "只交了一部分",
    rating: "partial", aspect: "第二批没交"
  }), { tags: [LOCAL_READING_FEEDBACK_TAG], ...changes });
}

const start = "2028-02-04T07:31:13.000Z";
const monthNode = Date.parse(start) + "." + "a".repeat(64);
const decadeNode = "1661808840000." + "b".repeat(64);
const directions = ["locked", "forward", "backward"] as const;

describe("同一命盘多年走势里的原句、经历和后记", () => {
  it("保留并行后记的两条原句回链，独立提示核对，不把它们当作空记录", async () => {
    const {report, first, correction} = await pair();
    const peer = syntheticReviewNote(first.body);
    const {items,warnings} = await collectYearRecords(model, [report, first, peer, correction], []);
    expect(warnings.join("")).toContain("并行");
    expect(new Set(items.map(i => i.id))).toEqual(new Set([first.id,peer.id,correction.id]));
    for (const item of items) expect(item.href).toContain("review=" + item.id);
  });
  it("按保存的解读年放置跨年节令月，按追加关系保留不符、更正与未到期评价", async () => {
    const { report, first, correction, target, pending } = await pair();
    const input = [correction, pending, report, first];
    const before = JSON.stringify(input);
    const { items, warnings } = await collectYearRecords(model, input, []);
    expect(JSON.stringify(input)).toBe(before);
    expect(warnings).toEqual([]);
    expect(items.map(r => r.id)).toEqual([first.id, correction.id, pending.id]);
    expect(items[0]).toMatchObject({ kind: "postscript", year: 2027, month: 1, date: "2028-01-12", createdAt: now,
      domain: "career", text: "事情没有照计划发生", original: "保存当时的原句", detail: "延后了三周",
      evaluation: "与已记录事实不符", reportId: report.id, conclusionId: target.conclusion.stableId,
      startInstant: target.conclusion.scope.startInstant, endExclusiveInstant: target.conclusion.scope.endExclusiveInstant,
      href: "/reports?case=" + caseId + "&report=" + report.id + "&review=" + first.id });
    expect(items[1]).toMatchObject({ correction: "查过记录，记错了一周", month: 1, text: "延后了两周" });
    expect(items[2]).toMatchObject({ date: "", text: "", evaluation: "尚未到验证时间" });
  });

  it("换分支、人员和修订不串用；命盘、原报告、复盘链无法核对时提示而不捏造空记录", async () => {
    const { report, first, correction, pending } = await pair();
    expect(await collectYearRecords({ ...model, selectedBranchId: "backward" }, [report, first], [])).toEqual({ items: [], warnings: [] });
    for (const source of [{ caseId: crypto.randomUUID() }, { revisionId: crypto.randomUUID() }]) {
      expect((await collectYearRecords({ ...model, sourceBinding: { ...sourceBinding, ...source } }, [report, first], [])).items).toEqual([]);
    }
    for (const source of [{ includeHour: true }, { chartResultHash: "c".repeat(64) }, { ruleProfileDigest: "a".repeat(64) }]) {
      const result = await collectYearRecords({ ...model, sourceBinding: { ...sourceBinding, ...source } }, [report, first], []);
      expect(result.items).toEqual([]);
      expect(result.warnings).not.toHaveLength(0);
    }
    for (const records of [[first], [report, correction], [{ ...report, lifecycle: "archived" as const }, first],
      [report, { ...first, editVersion: 2 }], [report, { ...first, body: first.body + "改写" }],
      [report, { ...first, lifecycle: "archived" as const }, correction], [report, first, first],
      [{ ...report, body: "原报告已变化" }, first]]) {
      const result = await collectYearRecords(model, records, []);
      expect(result.items).toEqual([]);
      expect(result.warnings).not.toHaveLength(0);
    }
    const partial = await collectYearRecords(model, [report, pending, correction], []);
    expect(partial.items.map(r => r.id)).toEqual([pending.id]);
    expect(partial.warnings).not.toHaveLength(0);
  });

  it("独立经历使用真实公历日期、起止年份、原始反馈；不将未标日期当作写入年份", async () => {
    const earlier = event(), span = event({ revisionId: null, datePrecision: "month", startDate: "2023-11", endDate: "2024-02" });
    const unknown = event({ datePrecision: "unknown", startDate: null });
    const { items, warnings } = await collectYearRecords(model, [], [earlier, span, unknown, event({ deletedAt: now }),
      event({ caseId: crypto.randomUUID() }), event({ revisionId: crypto.randomUUID() })]);
    expect(warnings).toEqual([]);
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ year: 2024, month: 11, date: "2024-11-17", evaluation: "反例", createdAt: now });
    expect(items[0]!.href).toEqual("/cases/" + caseId + "/revisions/" + revisionId + "?view=research&event=" + earlier.id);
    expect(items[1]).toMatchObject({ year: 2023, month: 11, endYear: 2024, date: "2023-11 至 2024-02" });
    expect(items[1]!.href).toBeUndefined();
    expect(items[2]).toMatchObject({ year: null, date: "" });
    expect(items[2]!.month).toBeUndefined();
    const bad = await collectYearRecords(model, [], [event({ startDate: "2023-02-29" })]);
    expect(bad.items).toEqual([]);
    expect(bad.warnings).not.toHaveLength(0);
  });

  it("旧反馈以原主题的年份和分支为准，不把发生日期当作判断年份，不猜模糊月份", async () => {
    const annual = feedback("annual-2023", "2024-02-29");
    const match = feedback("annual-domain-2028-locked:2028-02-04T01:00:00.000Z-wealth", "2028-02-31");
    const other = feedback("annual-domain-2028-forward:2028-02-04T01:00:00.000Z-wealth", "");
    const unknown = feedback("natal-overview", "2025 年初");
    const { items, warnings } = await collectYearRecords(model, [annual, match, other, unknown, feedback("annual-2026", "", { lifecycle: "archived" })], []);
    expect(warnings).toEqual([]);
    expect(items.map(r => r.id)).toEqual([annual.id, match.id, unknown.id]);
    expect(items[0]).toMatchObject({ kind: "feedback", year: 2023, month: 2, date: "2024-02-29", original: "此前记录原文",
      evaluation: "部分符合", text: "只交了一部分", detail: "第二批没交" });
    expect(items[1]).toMatchObject({ year: 2028, domain: "wealth" });
    expect(items[1]!.month).toBeUndefined();
    expect(items[2]!.year).toBeNull();
  });

  it.each(directions)("旧生活总评、年月衔接、阶段年度和整件事项只出现在原分支 %s，年度情境不分顺逆", async (branch) => {
    const life = feedback(`annual-life-story-2028-${branch}-${branch}:${start}`, "");
    const month = feedback(`annual-month-story-2028-${monthNode}-${branch}:${monthNode}:${decadeNode}:${start}-wealth`, "");
    const stage = feedback(`life-stage-year-${branch}:${decadeNode}:2028`, "");
    const combined = feedback(`annual-event-composed-2032-${branch}:2032-02-04T06:48:59.000Z-settlement-closeout`, "2028-06-16");
    const scenario = feedback("event-2028-annual-event:2028:career:stem-正印:peer-output-wealth-mixed-rescue-conditional", "");
    const input = [life, month, stage, combined, scenario];
    const before = JSON.stringify(input);
    for (const selectedBranchId of directions) {
      const { items, warnings } = await collectYearRecords({ ...model, selectedBranchId }, input, []);
      expect(warnings).toEqual([]);
      if (selectedBranchId !== branch) {
        expect(items.map(item => item.id)).toEqual([scenario.id]);
        continue;
      }
      expect(items.map(item => [item.id, item.year, item.domain])).toEqual([
        [life.id, 2028, undefined], [month.id, 2028, "wealth"], [stage.id, 2028, undefined],
        [combined.id, 2032, undefined], [scenario.id, 2028, "career"]
      ]);
      expect(items[3]!.domains).toEqual(["career", "wealth"]);
      expect(items.filter(i => matchesYearRecordTopic(i, "career")).map(i => i.id)).toEqual([life.id, stage.id, combined.id, scenario.id]);
      expect(items.filter(i => matchesYearRecordTopic(i, "wealth")).map(i => i.id)).toEqual([life.id, month.id, stage.id, combined.id]);
      expect(items.filter(i => matchesYearRecordTopic(i, "relationship")).map(i => i.id)).toEqual([life.id, stage.id]);
    }
    expect(JSON.stringify(input)).toBe(before);
  });

  it("应事专题取事项编号中的领域，变动只在全部显示，未标专题的经历照常保留", async () => {
    const choices = ["career-work-change", "wealth-new-collaboration", "relationship-shared-arrangements"]
      .map(item => feedback(`annual-event-2028-locked:${start}-${item}`, ""));
    const change = feedback("event-2028-annual-event:2028:change:dayun-handover:official-resource-mixed", "");
    const context = feedback(`contextual-annual-2028-locked:${start}-relationship`, "");
    const { items, warnings } = await collectYearRecords(model, [...choices, change, context], [event()]);
    expect(warnings).toEqual([]);
    expect(items.map(i => i.domain)).toEqual(["career", "wealth", "relationship", "change", "relationship", undefined]);
    expect(items.filter(i => matchesYearRecordTopic(i, "all"))).toEqual(items);
    for (const topic of ["career", "wealth", "relationship"] as const) {
      expect(items.filter(i => matchesYearRecordTopic(i, topic))).toEqual(items.filter(i => i.kind === "event" || i.domain === topic));
    }
  });

  it("跨年流月沿用节令年，支持负时间戳、尚未起运和倒序传入的多次复核", async () => {
    const jan = "1966-01-05T20:00:00.000Z", node = Date.parse(jan) + "." + "f".repeat(64);
    const period = `${node}-backward:${node}:year-only:${jan}-career`;
    const root = feedback(`annual-month-story-1965-${period}`, "1966-01-06");
    const review = async (previous: ResearchNoteRecord | null, occurredAt: string) =>
      syntheticReviewNote(await buildReadingFeedbackReview(root, previous, { ...sourceBinding, assessmentVersion: "synthetic/1", readingVersions: [] },
        { state: "revised", occurredAt, notes: "查过日历", revisedConclusion: "次年完成" }),
      { tags: [LOCAL_READING_FEEDBACK_TAG, LOCAL_READING_REVIEW_TAG] });
    const first = await review(null, "1966-01-17"), last = await review(first, "1966-02-18");
    const detailed = feedback(`monthly-domain-${period}`, "", {}, "1965年 · 工作");
    const plain = feedback(`month-${node}`, "", {}, "1965年 · 节令月");
    const notes = [last, root, first, detailed, plain];
    const backward = { ...model, selectedBranchId: "backward" as const };
    const { items, warnings } = await collectYearRecords(backward, notes, []);
    expect(warnings).toEqual([]);
    expect(items.map(i => [i.id, i.year, i.month, i.domain])).toEqual([
      [root.id, 1965, 1, "career"], [first.id, 1965, 1, "career"], [last.id, 1965, 2, "career"],
      [detailed.id, 1965, undefined, "career"], [plain.id, 1965, undefined, undefined]
    ]);
    expect((await collectYearRecords(model, notes, [])).items.map(i => i.id)).toEqual([plain.id]);
    const broken = await collectYearRecords(backward, [root, last], []);
    expect(broken.items.map(i => i.id)).toEqual([root.id]);
    expect(broken.warnings).not.toHaveLength(0);
  });

  it("拒绝互相矛盾、截断或伪造的年主题，未知主题不从标题和发生日期猜测年份", async () => {
    const bad = [
      `annual-life-story-2028-forward-locked:${start}`,
      `annual-month-story-2028-${monthNode}-locked:${decadeNode}:year-only:${start}-career`,
      `life-stage-year-locked:${decadeNode}:2028:2029`,
      "event-2028-annual-event:2029:career:stem-正印:peer-output-wealth-mixed",
      `annual-event-composed-2028-locked:${start}-unknown`,
      "annual-event-2028-locked:2028-02-31T00:00:00.000Z-career-study"
    ].map(id => feedback(id, "2028-01", {}, "2028年 · 工作"));
    const unknown = feedback("annual-overview", "2028-01", {}, "2028年 · 总评");
    const { items, warnings } = await collectYearRecords(model, [...bad, unknown], []);
    expect(warnings).not.toHaveLength(0);
    expect(items.map(i => [i.id, i.year])).toEqual([[unknown.id, null]]);
  });

  it("绑定岁运的经历按实际修订和顺逆筛选，早于 1970 年的节点也能回原事件", async () => {
    const forward = { ...model, selectedBranchId: "forward" as const };
    const startInstant = "1965-02-04T00:00:00.000Z";
    const ref = {
      namespace: "hakimi-transit-node" as const, schemaVersion: "1.0.0" as const, revisionId, nodeType: "year" as const,
      chartResultHash: sourceBinding.chartResultHash, ruleProfileDigest: sourceBinding.ruleProfileDigest,
      timelineVersion: "hakimi-transit:1.0.0", algorithmId: "synthetic", nodeId: Date.parse(startInstant) + "." + "0".repeat(64),
      startInstant, luckCycleRuleDigest: "c".repeat(64), manualDirection: "forward" as const
    };
    const active = event({ startDate: "1965-04-10", transitNodeRef: ref });
    const other = event({ transitNodeRef: { ...ref, manualDirection: "backward" } });
    const stale = event({ transitNodeRef: { ...ref, chartResultHash: "f".repeat(64) } });
    const filtered = await collectYearRecords(forward, [], [active, other]);
    expect(filtered.warnings).toEqual([]);
    expect(filtered.items.map(i => i.year)).toEqual([1965]);
    expect(filtered.items[0]!.href).toContain("event=" + active.id);
    const mismatch = await collectYearRecords(forward, [], [stale]);
    expect(mismatch.items).toEqual([]);
    expect(mismatch.warnings).not.toHaveLength(0);
  });

  it("保留有效旧反馈后的新增经历，原反馈被替换时不把复核附到另一条原句", async () => {
    const root = feedback("annual-2026", "2026-07");
    const body = await buildReadingFeedbackReview(root, null, { ...sourceBinding, assessmentVersion: "synthetic/1", readingVersions: [] },
      { state: "revised", occurredAt: "2026-09", notes: "后来收到了", revisedConclusion: "延期两个月" });
    const review = syntheticReviewNote(body, { tags: [LOCAL_READING_FEEDBACK_TAG, LOCAL_READING_REVIEW_TAG] });
    const result = await collectYearRecords(model, [review, root], []);
    expect(result.warnings).toEqual([]);
    expect(result.items.map(i => i.text)).toEqual(["只交了一部分", "后来收到了"]);
    expect(result.items[1]).toMatchObject({ month: 9, year: 2026, detail: "延期两个月" });
    const replaced = await collectYearRecords(model, [review, feedback("annual-2025", "", { id: root.id })], []);
    expect(replaced.warnings).not.toHaveLength(0);
    expect(replaced.items.map(i => i.id)).toEqual([root.id]);
  });
});
