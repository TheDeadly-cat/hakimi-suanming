import { calculateTransitPillarsAtInstant, ENGINE, lookupHistoricalNatalChartExecutor } from "@hakimi/bazi-core";
import type { BirthInput, PillarFact, RevisionRecord } from "@hakimi/contracts";
import { normalizeBirthTimeForBundledSnapshot } from "@hakimi/time-core";
import { LunarUtil } from "lunar-typescript";
import { findBirthCityCentre } from "./birth-city-centres";

type SolarChart = Pick<RevisionRecord, "input" | "timeCalibration" | "facts" | "ruleProfile" | "manifest">;
const positions = ["year", "month", "day", "hour"] as const;

function projectClocks(chart: SolarChart, input: BirthInput, calibration: SolarChart["timeCalibration"]) {
  const solar = calibration.solarTime;
  const selected = calibration.timeZoneResolution?.selectedCandidate;
  if (!solar || !selected || calibration.solarTimeApplied || solar.longitude !== input.location.longitude ||
    solar.latitude !== input.location.latitude || calibration.timeZone !== input.timeZone ||
    selected.instant !== chart.timeCalibration.utcInstant || selected.resolvedWallTime !== chart.timeCalibration.activeWallTime ||
    selected.choice !== solar.selectedVariantChoice || selected.choice !== chart.timeCalibration.timeZoneResolution?.selectedCandidate?.choice) return null;
  const variant = solar.variants.find(item => item.candidateChoice === selected.choice && item.sourceInstant === selected.instant &&
    item.sourceWallTime === selected.resolvedWallTime && item.apparentSolarDateTime === calibration.solarTimePreview);
  if (!variant) return null;
  // The year and month use the original instant. For day and hour the engine
  // takes the supplied wall clock; UTC here preserves its digits across DST.
  const project = (timestamp: string) => calculateTransitPillarsAtInstant(timestamp, "UTC", chart.ruleProfile).pillars;
  const instant = project(selected.instant);
  const clock = project(variant.sourceWallTime + "Z");
  const civil = { year: instant.year, month: instant.month, day: clock.day, hour: clock.hour };
  if (positions.some(key => civil[key].ganZhi !== chart.facts.pillars[key].ganZhi)) return null;
  const apparentClock = project(variant.apparentSolarDateTime + "Z");
  const makeCell = (pillar: PillarFact, dayStem: string) => ({
    label: pillar.label, ganZhi: pillar.ganZhi, stem: pillar.stem, branch: pillar.branch,
    stemTenGod: pillar.name === "day" ? "日主" : LunarUtil.SHI_SHEN[dayStem + pillar.stem]!
  });
  const columns = (day: PillarFact, hour: PillarFact) => ({
    year: makeCell(instant.year, day.stem), month: makeCell(instant.month, day.stem),
    day: makeCell(day, day.stem), hour: makeCell(hour, day.stem)
  });
  return { civil: columns(clock.day, clock.hour), apparent: columns(apparentClock.day, apparentClock.hour), variant };
}

export async function compareApparentSolarPillars(chart: SolarChart) {
  const { input, manifest, timeCalibration } = chart;
  if (!["exact_minute", "exact_second"].includes(input.timePrecision) ||
    lookupHistoricalNatalChartExecutor(manifest.engine)?.engine.version !== ENGINE.version) return null;
  try {
    if (input.location.longitude !== null || input.location.latitude !== null) {
      const comparison = projectClocks(chart, input, timeCalibration);
      return comparison && { ...comparison, cityEstimate: false };
    }
    const centre = findBirthCityCentre(input.location.label, input.timeZone);
    const selected = timeCalibration.timeZoneResolution?.selectedCandidate;
    if (!centre || !selected || !manifest.timeZoneDatabase) return null;
    const probe = { ...input, location: { ...input.location, ...centre } };
    const policy = selected.choice === "unique" ? "reject" : selected.choice;
    const result = await normalizeBirthTimeForBundledSnapshot(
      probe, policy, manifest.timeZoneDatabase.snapshotId, manifest.timeZoneDatabase);
    const comparison = projectClocks(chart, probe, result.timeCalibration);
    return comparison && { ...comparison, cityEstimate: true };
  } catch {
    return null;
  }
}
