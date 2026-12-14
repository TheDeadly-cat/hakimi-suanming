import type { RevisionRecord } from "@hakimi/contracts";
import { canonicalStringify } from "@hakimi/integrity";
import { bindLuckCycleRuleProfile, calculateLuckCycle, type LuckCycleResult } from "@hakimi/luck-core";

export interface LuckHandoverExplanation {
  title: string;
  lines: string[];
  comparison: string | null;
  startInstant: string;
  ganZhi: string;
}

const dayMs = 86_400_000;
const stamp = (wall: string) => wall.replace("T", " ").replace(/\.000$/u, "").replace(/( \d\d:\d\d):00$/u, "$1");

function elapsed(ms: number) {
  const days = Math.floor(ms / dayMs);
  const hours = Math.floor(ms / 3_600_000) % 24;
  const minutes = Math.floor(ms / 60_000) % 60;
  const seconds = ms % 60_000 / 1_000;
  return [days && days + "天", hours && hours + "小时", minutes && minutes + (seconds ? "分" : "分钟"), seconds && seconds + "秒"]
    .filter(Boolean).join("") || "0秒";
}

function yearsMonths(years: number, months: number) {
  return (years ? years + "年" : "") + (months ? months + "个月" : "");
}

// A counterfactual for the explanation only. Keep the calendar's year → month →
// decade order, including its month-end constraints. Never use this date for a chart.
function wholeDaysOnly(luck: LuckCycleResult, years: number, months: number, laterYears: number) {
  // Treat these as wall-clock components. UTC setters avoid the device's local DST.
  const wall = new Date(luck.birth.fixedPlusEightWallDateTime + "Z");
  function addMonths(n: number) {
    const target = wall.getUTCMonth() + n;
    const last = new Date(Date.UTC(wall.getUTCFullYear(), target + 1, 0)).getUTCDate();
    wall.setUTCMonth(target, Math.min(wall.getUTCDate(), last));
  }
  addMonths(years * 12);
  addMonths(months);
  addMonths(laterYears * 12);
  return wall;
}

function explainCycle(luck: LuckCycleResult, localBirth: string, startInstant: string, expectedGanZhi?: string): LuckHandoverExplanation | null {
  const step = luck.decades.find(item => item.startInstant === startInstant);
  if (!step || (expectedGanZhi !== undefined && step.ganZhi !== expectedGanZhi)) return null;
  const { direction, birth, rule, adjacentJie, anchorInterval, handover } = luck;
  const term = adjacentJie.selectedAnchor;
  const directionName = direction.value === "forward" ? "顺行" : "逆行";
  const polarity = direction.yearStemPolarity === "yin" ? "阴" : "阳";
  const reason = direction.sex === "unspecified"
    ? `没有填写性别，这里只演示按${directionName}怎么算`
    : `年柱是${birth.yearGanZhi}，年干${direction.yearStem}属${polarity}。按本盘的规则，${direction.sex === "male" ? "男" : "女"}命遇到${polarity}年就${directionName}`;
  const duration = anchorInterval.durationMilliseconds;
  const fixedBirth = stamp(birth.fixedPlusEightWallDateTime);
  const clock = stamp(localBirth) === fixedBirth
    ? `出生时刻是 ${fixedBirth}（北京时间）。`
    : `出生地的钟表时间是 ${stamp(localBirth)}，换成北京时间是 ${fixedBirth}。`;
  const lines = [
    clock + reason + "。",
    term.relation === "exact_boundary"
      ? `出生时正好交${term.name}，相隔时间为零，出生时就起运。`
      : `${direction.value === "forward" ? "从出生往后数到下一个节" : "从出生往前数到上一个节"}，也就是${term.name}（${stamp(term.fixedPlusEightWallDateTime)}），相隔${elapsed(duration)}。`
  ];
  const laterYears = (step.index - 1) * rule.decadeYears;
  const extra = duration % dayMs;
  const days = Math.floor(duration / dayMs);
  const years = Math.floor(days / 3), months = (days % 3) * 4;
  const wholeAge = yearsMonths(years, months);
  if (duration) {
    const c = luck.startAge.components;
    const rest = ((c.days * 24 + c.hours) * 60 + c.minutes) * 60_000 + c.seconds * 1_000 + c.milliseconds;
    const age = yearsMonths(c.years, c.months) + (rest ? elapsed(rest) : "");
    const whole = days ? `${days}天折成${wholeAge}。` : "";
    const detail = extra ? `${days ? "余下的" : "这"}${elapsed(extra)}也要算，每12分钟折一天。` : "";
    lines.push(`三天折一年，一天折四个月。${whole}${detail}${extra ? "从出生算起，过" + age + "就起运。" : ""}`);
  }
  const first = luck.decades[0]!;
  const previous = luck.decades[step.index - 2];
  lines.push(`第一步大运是${first.ganZhi}，从 ${stamp(handover.fixedPlusEightWallDateTime)} 开始。`
    + (previous ? `每十年换一次，${laterYears}年后从${previous.ganZhi}转入${step.ganZhi}大运。` : ""));
  let comparison: string | null = null;
  if (extra) {
    const example = wholeDaysOnly(luck, years, months, laterYears);
    const difference = Date.parse(step.startFixedPlusEightWallDateTime + "Z") - example.getTime();
    if (difference > 0) comparison = `如果只取整天，按${days ? days + "天" : "零天"}算，这一步会从 ${stamp(example.toISOString().slice(0, -1))} 开始。`
      + `把${elapsed(extra)}也算进去，交运就晚了${elapsed(difference)}。`;
  }
  return { title: `为什么在 ${stamp(step.startFixedPlusEightWallDateTime)} ${previous ? "换大运" : "起运"}？`,
    lines, comparison, startInstant: step.startInstant, ganZhi: step.ganZhi };
}

/** Live reader only, after the revision has passed the ordinary integrity checks.
 * Dayun nodes have the original start but not the Jie or its remainder. Use only
 * that revision's saved rule to recover these facts and require an exact match. */
export function explainLuckHandover(revision: RevisionRecord, startInstant: string, expectedGanZhi?: string,
  branchId: string = "locked"): LuckHandoverExplanation | null {
  try {
    const { input, timeCalibration: clock, luckCycleRuleSnapshot: rule, manifest, facts } = revision;
    const { year, month } = facts.pillars;
    const selected = clock.timeZoneResolution?.selectedCandidate;
    if (!rule || !manifest.luckCycleRuleDigest || !manifest.timeZoneDatabase || !clock.utcInstant || !selected || clock.solarTimeApplied
      || !input.time || !["exact_minute", "exact_second"].includes(input.timePrecision)
      || clock.normalizationStatus !== "instant_resolved" || clock.timeZone !== input.timeZone
      || selected.instant !== clock.utcInstant || selected.resolvedWallTime !== clock.activeWallTime || selected.utcOffset !== clock.utcOffset
      || clock.calendarResolution?.inputDate !== input.date || clock.calendarResolution.inputCalendarType !== input.calendarType
      || clock.originalCivilDateTime !== clock.calendarResolution.resolvedGregorianDate + "T" + (input.time.length === 5 ? input.time + ":00" : input.time)
      || year.ganZhi !== year.stem + year.branch || month.ganZhi !== month.stem + month.branch
      || canonicalStringify(rule) !== canonicalStringify(bindLuckCycleRuleProfile(revision.ruleProfile))) return null;
    const manual = branchId === "forward" || branchId === "backward" ? branchId : undefined;
    if (input.sex === "unspecified" ? !manual : branchId !== "locked") return null;
    const luck = calculateLuckCycle({ schemaVersion: "1.0.0", birthInstant: clock.utcInstant, sex: input.sex,
      ...(manual ? { manualDirection: manual } : {}), expectedYearGanZhi: year.ganZhi, expectedMonthGanZhi: month.ganZhi }, rule);
    return explainCycle(luck, clock.activeWallTime, startInstant, expectedGanZhi);
  } catch {
    return null;
  }
}
