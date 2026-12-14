import { calculateTransitPillarsAtInstant } from "@hakimi/bazi-core";
import { UNKNOWN_HOUR_PROBE_DEFINITIONS, type RuleProfile } from "@hakimi/contracts";
import {
  loadBundledTimeZoneCalculationContext, MAX_REVERSIBLE_GREGORIAN_DATE,
  MIN_REVERSIBLE_GREGORIAN_DATE, RUNTIME_TZDB_VERSION,
  type BundledTimeZoneCalculationContext
} from "@hakimi/time-core";
import type { ReportedTimeWindow } from "./reported-time-window";

const stems = "甲乙丙丁戊己庚辛壬癸";
const branches = "子丑寅卯辰巳午未申酉戌亥";
const cycle = Array.from({ length: 60 }, (_, index) => stems.charAt(index % 10) + branches.charAt(index % 12));
const dayMs = 86_400_000;
const minDate = Date.parse(MIN_REVERSIBLE_GREGORIAN_DATE + "T00:00:00Z");
const maxDate = Date.parse(MAX_REVERSIBLE_GREGORIAN_DATE + "T00:00:00Z");

export type ReverseBirthCandidate = {
  date: string;
  branch: string;
  window: ReportedTimeWindow;
  partial: boolean;
  pillars: string;
};

export function parseFourPillars(text: string): string[] {
  const compact = text.trim().replace(/[\s，,、/／|｜]+/g, "");
  const pillars = compact.match(/.{2}/gu) ?? [];
  if (compact.length !== 8 || pillars.length !== 4) {
    throw new Error("请按年、月、日、时的顺序，各填两个字，一共八个字。");
  }
  const invalid = pillars.findIndex(pillar => !cycle.includes(pillar));
  if (invalid !== -1) throw new Error("请核对" + "年月日时".charAt(invalid) + "柱的「" + pillars[invalid] + "」，这两个字配不成一柱。");
  return pillars;
}

type Span = { start: number; last: number };

// The input has no minutes. Walk every valid civil second, keeping both
// offsets on a clock overlap and none inside a gap, including historical
// changes with offsets that are not whole minutes.
async function clockSpans(
  date: number, window: ReportedTimeWindow, timeZone: string,
  resolver: BundledTimeZoneCalculationContext["resolver"], signal?: AbortSignal
) {
  const start = date + Number(window.startInclusive.slice(0, 2)) * 3_600_000;
  const end = date + Number(window.endExclusive.slice(0, 2)) * 3_600_000;
  const spans: Span[] = [];
  const latest = new Map<number, Span>();
  let hasGap = false;
  for (let wall = start; wall < end; wall += 1000) {
    if ((wall - start) % 1_800_000 === 0) {
      await new Promise(resolve => setTimeout(resolve, 0));
      signal?.throwIfAborted();
    }
    const resolution = resolver.resolveLocalEpochMilliseconds(wall, timeZone);
    if (resolution.kind === "gap") hasGap = true;
    for (const candidate of resolution.candidates) {
      if (!candidate.matchesRequestedLocalTime) continue;
      const instant = candidate.epochMilliseconds;
      const previous = latest.get(candidate.offsetSeconds);
      if (previous && previous.last + 1000 === instant) {
        previous.last = instant;
      } else {
        const span = { start: instant, last: instant };
        spans.push(span);
        latest.set(candidate.offsetSeconds, span);
      }
    }
  }
  return { spans, hasGap };
}

export async function findBirthDatesByPillars(options: {
  text: string; fromYear: number; toYear: number; timeZone: string; profile: RuleProfile; signal?: AbortSignal;
}): Promise<ReverseBirthCandidate[]> {
  const { text, fromYear, toYear, timeZone, profile, signal } = options;
  const pillars = parseFourPillars(text);
  if (!Number.isInteger(fromYear) || !Number.isInteger(toYear) || fromYear < 1900 || toYear > 2100 || fromYear > toYear) {
    throw new Error("请选择 1900 至 2100 年之间的范围，起始年要早于或等于截止年。");
  }
  const { resolver } = await loadBundledTimeZoneCalculationContext(RUNTIME_TZDB_VERSION);
  if (!timeZone || !resolver.isTimeZoneName(timeZone)) throw new Error("请先在出生资料里选好出生地，再回来查找。");
  const matches: ReverseBirthCandidate[] = [];
  const targetYear = cycle.indexOf(pillars[0]!);
  const dayIndex = cycle.indexOf(pillars[2]!);
  const monthBranch = branches.indexOf(pillars[1]!.charAt(1));
  const hourProbes = UNKNOWN_HOUR_PROBE_DEFINITIONS.filter(probe => probe.branch === pillars[3]!.charAt(1));
  const reference = calculateTransitPillarsAtInstant("2000-01-01T04:00:00Z", "Asia/Shanghai", profile);
  const referenceDay = Date.UTC(2000, 0, 1);
  const referenceIndex = cycle.indexOf(reference.pillars.day.ganZhi);
  const firstDate = Math.max(minDate, Date.UTC(fromYear, 0, 1));
  const lastDate = Math.min(maxDate, Date.UTC(toYear, 11, 31));
  const firstDayIndex = (referenceIndex + (firstDate - referenceDay) / dayMs) % 60;
  const matchesAt = (instant: number) => {
    const actual = calculateTransitPillarsAtInstant(new Date(instant).toISOString(), timeZone, profile).pillars;
    return actual.year.ganZhi === pillars[0] && actual.month.ganZhi === pillars[1] &&
      actual.day.ganZhi === pillars[2] && actual.hour.ganZhi === pillars[3];
  };
  for (const probe of hourProbes) {
    // Local days repeat every 60 dates. When the day starts at 23:00, the
    // late 子 segment belongs to the following day's pillar.
    const afterChange = probe.candidateId === "zi-23" && profile.calendar.dayBoundary === "zi_start_23" ? 1 : 0;
    const offset = ((dayIndex - afterChange - firstDayIndex) % 60 + 60) % 60;
    for (let date = firstDate + offset * dayMs; date <= lastDate; date += 60 * dayMs) {
      const civil = new Date(date);
      const year = civil.getUTCFullYear();
      // 立春 falls in February. Each solar month overlaps two Gregorian
      // months, even when the instant is viewed in a different civil zone.
      if ((year - 4) % 60 !== targetYear && (year - 5) % 60 !== targetYear) continue;
      const month = civil.getUTCMonth() + 1;
      if (month !== (monthBranch + 11) % 12 + 1 && month !== monthBranch % 12 + 1) continue;
      const { spans, hasGap } = await clockSpans(date, probe.civilTimeRange, timeZone, resolver, signal);
      // A shichen is at most two hours: at most one solar month boundary
      // can split each continuous interval; the local day/hour are fixed.
      const ends = spans.flatMap(span => [matchesAt(span.start), matchesAt(span.last)]);
      if (ends.some(Boolean)) {
        matches.push({ date: civil.toISOString().slice(0, 10), branch: probe.branch,
          window: probe.civilTimeRange, partial: hasGap || !ends.every(Boolean), pillars: pillars.join(" ") });
      }
    }
  }
  return matches.sort((a, b) => a.date.localeCompare(b.date) || a.window.startInclusive.localeCompare(b.window.startInclusive));
}
