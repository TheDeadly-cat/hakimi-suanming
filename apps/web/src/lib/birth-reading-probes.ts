import { calculateChartForBundledSnapshot, calculateTransitPillarsAtInstant } from "@hakimi/bazi-core";
import { UNKNOWN_HOUR_PROBE_DEFINITIONS, type CalculatedChart, type UnknownHourCandidateResult, type UnknownHourProbeVariant } from "@hakimi/contracts";
import { loadBundledTimeZoneCalculationContext, resolveBirthCalendarInputWithResolver } from "@hakimi/time-core";
import { candidatesInReportedWindow, type Observation } from "./reported-time-window";
import { birthClockSections, clockSeconds, clockText, fourPillars } from "./reverse-birth-lookup";

export type BirthReadingProbe = {
  candidateId: string;
  probeIndex: number;
  branch: string;
  representativeTime: string;
  civilTimeRange: { startInclusive: string; endExclusive: string };
  variants: UnknownHourProbeVariant[];
};

export function crossedMinute(chart: CalculatedChart) {
  const { input, timeCalibration, ruleProfile } = chart;
  const selected = timeCalibration.timeZoneResolution?.selectedCandidate;
  if (input.timePrecision !== "exact_minute" || !input.time || !selected?.matchesInputWallTime) return null;
  const end = calculateTransitPillarsAtInstant(new Date(Date.parse(selected.instant) + 59000).toISOString(), input.timeZone, ruleProfile);
  if (fourPillars(chart.facts.pillars) === fourPillars(end.pillars)) return null;
  const range = UNKNOWN_HOUR_PROBE_DEFINITIONS.find(probe =>
    input.time! >= probe.civilTimeRange.startInclusive && input.time! < probe.civilTimeRange.endExclusive)?.civilTimeRange;
  if (!range) throw new Error("请核对这一分钟的出生资料。");
  return { range, minute: { time: input.time, choice: selected.choice } };
}

// Keep the original 13-probe result byte-for-byte intact, including exports.
// For a paper chart or a split minute only the verified local subintervals
// supply reading examples. This also applies to records saved before this UI.
export async function birthReadingProbes(set: UnknownHourCandidateResult, observation?: Observation): Promise<BirthReadingProbe[]> {
  const base = candidatesInReportedWindow(set);
  if (!observation?.paperChart && !observation?.minute) return base;
  const { minute, paperChart } = observation;
  if (base.length !== 1 || (paperChart && paperChart.dayBoundary !== set.ruleProfile.calendar.dayBoundary)) {
    throw new Error("原始时段或换日规则与当前资料不一致。");
  }
  const probe = base[0]!;
  const { resolver } = await loadBundledTimeZoneCalculationContext(set.tzdbVersion, set.timeZoneDatabase);
  const original = { ...set.input, sourceNote: observation.originalSourceNote };
  const date = resolveBirthCalendarInputWithResolver(original, resolver).effectiveGregorianInput.date;
  const { sections } = await birthClockSections(Date.parse(date + "T00:00:00Z"), observation.range, set.input.timeZone,
    set.ruleProfile, resolver, undefined, minute?.time);
  const matches = sections.filter(section => paperChart ? section.pillars === paperChart.pillars : section.choice === minute?.choice);
  if (!matches.length || (minute && new Set(matches.map(m => m.pillars)).size < 2)) {
    throw new Error("没有核对出与原始资料相符的时刻。请核对出生日期、时区和四柱。");
  }
  return Promise.all(matches.map(async section => {
    const { startInclusive, endExclusive, choice, pillars } = section;
    const start = clockSeconds(startInclusive), end = clockSeconds(endExclusive);
    const frozen = clockSeconds(probe.representativeTime);
    const existing = probe.variants.find(v => v.choice === choice && start <= frozen && frozen < end
      && fourPillars(v.chart.facts.pillars) === pillars);
    const baseProbe = { candidateId: probe.candidateId, probeIndex: probe.probeIndex, branch: probe.branch,
      civilTimeRange: { startInclusive, endExclusive } };
    if (existing) return { ...baseProbe, representativeTime: probe.representativeTime, variants: [existing] };
    const second = Math.floor((start + end - 1) / 2);
    const time = clockText(second);
    const chart = await calculateChartForBundledSnapshot({ ...original, timePrecision: "exact_second", time },
      set.ruleProfile, set.tzdbVersion, { expectedTimeZoneDatabase: set.timeZoneDatabase, rulePackBinding: set.rulePackBinding,
        dstResolutionOverride: choice === "unique" ? undefined : choice });
    const selected = chart.timeCalibration.timeZoneResolution?.selectedCandidate;
    if (!selected?.matchesInputWallTime || selected.choice !== choice || chart.manifest.ruleProfileDigest !== set.ruleProfileDigest
      || fourPillars(chart.facts.pillars) !== pillars) throw new Error("示例时刻无法与出生资料核对。");
    const variant: UnknownHourProbeVariant = {
      variantId: probe.candidateId + "-second-" + second + "@" + choice,
      sourceKind: "synthetic_unknown_hour_probe", choice, instant: selected.instant, utcOffset: selected.utcOffset,
      chart, chartResultHash: chart.manifest.resultHash
    };
    return { ...baseProbe, representativeTime: time, variants: [variant] };
  }));
}
