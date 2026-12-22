import type { BirthInput, CalculatedChart, RevisionRecord } from "@hakimi/contracts";
import { lookupHistoricalNatalChartExecutor } from "@hakimi/bazi-core";
import { replayRevisionNatalChart } from "@hakimi/chart-integrity";
import { normalizeBirthTimeForBundledSnapshot } from "@hakimi/time-core";
import { readNatalPillarStars } from "./natal-pillar-stars";
import { tenGodRoleWords } from "./ten-god-role-words";

export type HourDirection = -1 | 1;
export type RepeatedHourChoice = "earlier" | "later";
const positions = ["year", "month", "day", "hour"] as const;

export function hourTrialUnavailable(revision: RevisionRecord): string | null {
  const { time, timePrecision } = revision.input;
  if (!time || (timePrecision !== "exact_minute" && timePrecision !== "exact_second")) {
    return "出生资料里没有具体的钟点，没法确定前后两个时辰分别从几点算起。";
  }
  if (revision.timeCalibration.timeZoneResolution?.kind === "gap") {
    return "出生当天当地拨快了钟，原先填写的时间刚好被跳过。请先核实出生钟点，再来比较。";
  }
  return null;
}

export function originalCivilClock(revision: RevisionRecord) {
  const date = revision.timeCalibration.calendarResolution?.resolvedGregorianDate
    ?? revision.timeCalibration.originalCivilDateTime.slice(0, 10);
  return date + " " + revision.input.time;
}

function shiftedInput(revision: RevisionRecord, direction: HourDirection): BirthInput | null {
  // UTC here is only a calendar for rolling over the date. The historical time
  // zone resolver below checks whether this local clock reading actually existed.
  const stamp = originalCivilClock(revision).replace(" ", "T");
  const wall = new Date(Date.parse(stamp + "Z") + direction * 2 * 60 * 60 * 1000);
  if (!Number.isFinite(wall.getTime()) || wall.getUTCFullYear() < 1900 || wall.getUTCFullYear() > 2100) return null;
  const iso = wall.toISOString();
  return {
    ...revision.input, calendarType: "gregorian", lunarLeapMonth: false, date: iso.slice(0, 10),
    time: iso.slice(11, revision.input.timePrecision === "exact_second" ? 19 : 16)
  };
}

function tenGodTopic(name: string) {
  return Object.hasOwn(tenGodRoleWords, name) ? tenGodRoleWords[name as keyof typeof tenGodRoleWords].topic : null;
}

export function compareTrialPillars(revision: RevisionRecord, chart: CalculatedChart) {
  const a = revision.facts.pillars, b = chart.facts.pillars;
  const columns = positions.map(key => ({
    label: a[key].label, before: a[key].ganZhi, after: b[key].ganZhi,
    changed: a[key].ganZhi !== b[key].ganZhi
  }));
  const differences: string[] = [], retained: string[] = [];
  if (a.day.stem !== b.day.stem) {
    differences.push(`日主从${a.day.stem}变为${b.day.stem}。给其他字排十神时，参照的就是这个字，各柱的十神要重新看。`);
  } else {
    retained.push(`日主还是${a.day.stem}，给其他字排十神时，仍以${a.day.stem}为准。`);
  }
  if (a.day.branch !== b.day.branch) {
    differences.push(`夫妻宫是日柱的第二个字。原盘看“${a.day.branch}”，试排要看“${b.day.branch}”。`);
  } else {
    retained.push(`夫妻宫仍在日支“${a.day.branch}”，谈伴侣时先看的这个字相同。`);
  }
  if (a.hour.stemTenGod !== b.hour.stemTenGod) {
    const oldTopic = tenGodTopic(a.hour.stemTenGod), newTopic = tenGodTopic(b.hour.stemTenGod);
    differences.push(`时柱天干从${a.hour.stem}（${a.hour.stemTenGod}）变为${b.hour.stem}（${b.hour.stemTenGod}）。` +
      (oldTopic && newTopic ? `按十神的传统讲法，原来读的是“${oldTopic}”，现在这一处读作“${newTopic}”。` : ""));
  } else {
    retained.push(`时柱天干的十神仍是${b.hour.stemTenGod}。`);
  }
  // The star reader only inspects the active input and facts. This projection
  // is local to this comparison and never enters the case or report store.
  const oldStars = readNatalPillarStars(revision);
  const newStars = readNatalPillarStars({ ...revision, ...chart });
  for (const position of positions) {
    const previous = oldStars.find(row => row.name === position)?.stars.map(star => star.name) ?? [];
    const next = newStars.find(row => row.name === position)?.stars.map(star => star.name) ?? [];
    const added = next.filter(name => !previous.includes(name));
    const removed = previous.filter(name => !next.includes(name));
    const changes = [];
    if (added.length) changes.push("多了" + added.join("、"));
    if (removed.length) changes.push("少了" + removed.join("、"));
    if (changes.length) differences.push(a[position].label + changes.join("，") + "。");
  }
  return { columns, differences, retained };
}

export type HourTrialResult =
  | { kind: "unavailable"; message: string }
  | { kind: "gap"; clock: string }
  | { kind: "overlap"; clock: string; offsets: string[] }
  | { kind: "compared"; clock: string; repeated: string | null; comparison: ReturnType<typeof compareTrialPillars> };

export async function tryNeighbouringHour(revision: RevisionRecord, direction: HourDirection, choice?: RepeatedHourChoice): Promise<HourTrialResult> {
  const message = hourTrialUnavailable(revision);
  if (message) return { kind: "unavailable", message };
  const input = shiftedInput(revision, direction);
  if (!input) return { kind: "unavailable", message: "这个时辰跨出了可计算的年份（1900 至 2100 年）。" };
  const clock = input.date + " " + input.time;
  const database = revision.manifest.timeZoneDatabase;
  const executor = lookupHistoricalNatalChartExecutor(revision.manifest.engine);
  const unavailable = { kind: "unavailable", message: "暂时无法按这份报告原来的排盘规则重算。原盘仍可照常查看。" } as const;
  if (!database || !executor) return unavailable;
  try {
    const replay = await replayRevisionNatalChart(revision);
    if (replay.status !== "matched") return unavailable;
    const probe = await normalizeBirthTimeForBundledSnapshot(input, "reject", database.snapshotId, database);
    const resolution = probe.timeCalibration.timeZoneResolution;
    if (resolution.kind === "gap") return { kind: "gap", clock };
    const requiresChoice = resolution.kind === "overlap" && revision.ruleProfile.calendar.dstAmbiguity === "require_user";
    if (requiresChoice && !choice) return { kind: "overlap", clock, offsets: resolution.candidates.map(candidate => candidate.utcOffset) };
    const chart = await executor.calculateChart(input, revision.ruleProfile, database.snapshotId, {
      expectedTimeZoneDatabase: database,
      ...(revision.rulePackBinding ? { rulePackBinding: revision.rulePackBinding } : {}),
      ...(requiresChoice && choice ? { dstResolutionOverride: choice } : {})
    });
    const selected = chart.timeCalibration.timeZoneResolution?.selectedCandidate;
    const repeated = resolution.kind === "overlap" && selected
      ? `当地这天拨慢了钟，这里按第${selected.choice === "earlier" ? "一" : "二"}次出现的时刻（UTC${selected.utcOffset}）试排。` : null;
    return { kind: "compared", clock, repeated, comparison: compareTrialPillars(revision, chart) };
  } catch {
    return unavailable;
  }
}
