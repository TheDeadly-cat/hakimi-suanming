import { UNKNOWN_HOUR_PROBE_DEFINITIONS, type ReportedTimeWindow, type UnknownHourCandidateResult } from "@hakimi/contracts";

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

export function candidatesInReportedWindow(set: UnknownHourCandidateResult) {
  const range = set.input.reportedTimeWindow;
  return range ? set.candidates.filter(candidate =>
    candidate.civilTimeRange.startInclusive >= range.startInclusive &&
    candidate.civilTimeRange.endExclusive <= range.endExclusive
  ) : set.candidates;
}
