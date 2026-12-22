import { UNKNOWN_HOUR_PROBE_DEFINITIONS, type UnknownHourCandidateResult, type BirthInput, type CandidateSetRecord } from "@hakimi/contracts";

import { z } from "zod";
import { sha256Hex } from "@hakimi/integrity";

const hourBoundary = z.enum(["00:00","01:00","03:00","05:00","07:00","09:00","11:00","13:00","15:00","17:00","19:00","21:00","23:00","24:00"]);
const windowSchema = z.strictObject({ startInclusive: hourBoundary, endExclusive: hourBoundary })
  .refine(range => range.startInclusive < range.endExclusive);
export type ReportedTimeWindow = z.infer<typeof windowSchema>;

export const commonTimeWindows: { label: string; window: ReportedTimeWindow }[] = [
  { label: "凌晨", window: { startInclusive: "00:00", endExclusive: "05:00" } },
  { label: "清晨", window: { startInclusive: "05:00", endExclusive: "09:00" } },
  { label: "上午到中午", window: { startInclusive: "09:00", endExclusive: "13:00" } },
  { label: "下午", window: { startInclusive: "13:00", endExclusive: "17:00" } },
  { label: "傍晚到晚上", window: { startInclusive: "17:00", endExclusive: "21:00" } },
  { label: "夜间", window: { startInclusive: "21:00", endExclusive: "24:00" } }
];

export const timeWindowChoices = [
  ...commonTimeWindows,
  ...UNKNOWN_HOUR_PROBE_DEFINITIONS.map(probe => ({
    label: probe.branch + "时",
    window: probe.civilTimeRange
  }))
];

export function formatReportedWindow(window: ReportedTimeWindow) {
  return window.startInclusive + "—" + window.endExclusive;
}

const anchorPrefix = "hakimi:birth-time-observation:";
const notesPrefix = "hakimi:birth-time-record:";
const paperChartSchema = z.strictObject({
  pillars: z.string().regex(/^(?:[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥] ){3}[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/),
  partial: z.boolean(), dayBoundary: z.enum(["midnight", "zi_start_23"])
});
export type PaperChartSource = z.infer<typeof paperChartSchema>;
export const partialPaperChartMessage = "这天交节或调钟，只有这个时段的一部分能排出纸盘上的四柱。原盘没有记下具体几点。";
const observationSchema = z.strictObject({
  format: z.literal("hakimi.birth-time-observation/1"),
  observationId: z.uuid(), personAtEntry: z.string().min(1).max(80),
  precision: z.literal("hour_range"), time: z.null(), range: windowSchema,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), timeZone: z.string().min(1).max(128),
  inputDigest: z.string().regex(/^[0-9a-f]{64}$/), originalSourceNote: z.string().max(500),
  paperChart: paperChartSchema.optional(),
  minute: z.strictObject({
    time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    choice: z.enum(["unique", "earlier", "later"])
  }).optional()
}).refine(item => !item.minute || (!item.paperChart && item.minute.time >= item.range.startInclusive && item.minute.time < item.range.endExclusive));
export type Observation = z.infer<typeof observationSchema>;
const headerSchema = z.strictObject({
  format: z.literal("hakimi.birth-time-record/1"), recordId: z.uuid(), observation: observationSchema,
  resultHash: z.string().regex(/^[0-9a-f]{64}$/), snapshotDigest: z.string().regex(/^[0-9a-f]{64}$/)
});

export async function createTimeObservation(input: BirthInput, personAtEntry: string, range: ReportedTimeWindow, paperChart?: PaperChartSource, minute?: Observation["minute"]) {
  const observation = observationSchema.parse({
    format: "hakimi.birth-time-observation/1", observationId: crypto.randomUUID(), personAtEntry,
    precision: "hour_range", time: null, range, date: input.date, timeZone: input.timeZone,
    inputDigest: await sha256Hex(input), originalSourceNote: input.sourceNote, ...(paperChart ? { paperChart } : {}), ...(minute ? { minute } : {})
  });
  const marker = anchorPrefix + "1:" + await sha256Hex(observation) + ":" + formatReportedWindow(range);
  return { observation, input: { ...input, sourceNote: marker } };
}

export function reportedWindowFromInput(input: BirthInput): ReportedTimeWindow | undefined {
  if (!input.sourceNote?.startsWith(anchorPrefix)) return undefined;
  const match = /^1:[a-f0-9]{64}:(\d\d:\d\d)—(\d\d:\d\d)$/.exec(input.sourceNote.slice(anchorPrefix.length));
  const parsed = match && windowSchema.safeParse({ startInclusive: match[1], endExclusive: match[2] });
  if (!parsed?.success || input.time !== null || input.timePrecision !== "unknown_hour") throw new Error("出生时段标记不完整，无法核对资料。");
  return parsed.data;
}

export function candidatesInReportedWindow(set: UnknownHourCandidateResult) {
  const range = reportedWindowFromInput(set.input);
  return range ? set.candidates.filter(candidate =>
    candidate.civilTimeRange.startInclusive >= range.startInclusive &&
    candidate.civilTimeRange.endExclusive <= range.endExclusive
  ) : set.candidates;
}

export function bindObservationNotes(record: CandidateSetRecord, observation: Observation, memo: string) {
  const header = headerSchema.parse({ format: "hakimi.birth-time-record/1", recordId: record.id,
    observation, resultHash: record.candidateSet.resultHash, snapshotDigest: record.snapshotDigest });
  return notesPrefix + JSON.stringify(header) + "\n" + memo;
}

export function observationRecordParts(record: CandidateSetRecord) {
  const range = reportedWindowFromInput(record.candidateSet.input);
  if (!range && !record.notes.startsWith(notesPrefix)) return null;
  const split = record.notes.indexOf("\n");
  const invalid = () => new Error("出生时段原始记录与这份候选资料不一致，已停止读取。");
  if (!range || !record.notes.startsWith(notesPrefix) || split < 0 || split > 7000) throw invalid();
  const raw = record.notes.slice(notesPrefix.length, split);
  let header: z.infer<typeof headerSchema>;
  try { header = headerSchema.parse(JSON.parse(raw)); } catch { throw invalid(); }
  const { observation } = header;
  if (header.recordId !== record.id || header.resultHash !== record.candidateSet.resultHash ||
      header.snapshotDigest !== record.snapshotDigest || observation.date !== record.candidateSet.input.date ||
      observation.timeZone !== record.candidateSet.input.timeZone || formatReportedWindow(observation.range) !== formatReportedWindow(range)) throw invalid();
  return { observation, memo: record.notes.slice(split + 1), header: record.notes.slice(0, split + 1) };
}

export async function verifyTimeObservation(record: CandidateSetRecord) {
  const parts = observationRecordParts(record);
  if (!parts) return null;
  const { observation } = parts;
  const input = { ...record.candidateSet.input, sourceNote: observation.originalSourceNote };
  const [observationDigest, inputDigest] = await Promise.all([sha256Hex(observation), sha256Hex(input)]);
  if (record.candidateSet.input.sourceNote !== anchorPrefix + "1:" + observationDigest + ":" + formatReportedWindow(observation.range)
      || observation.inputDigest !== inputDigest) throw new Error("出生时段的原始填写已改变，无法核对这份资料。");
  return parts;
}
