import type { RevisionRecord } from "@hakimi/contracts";
import { caseRepository } from "@hakimi/storage";

export function birthCaption({ input }: RevisionRecord): string {
  const calendar = input.calendarType === "lunar" ? `农历${input.lunarLeapMonth ? "闰月" : ""}` : "公历";
  const time = input.timePrecision === "hour_range" ? "只记得时段"
    : input.timePrecision === "unknown_hour" || input.timePrecision === "date_only" || input.time === null ? "时辰未确定" : input.time;
  return `${calendar} ${input.date} · ${time}`;
}

// Always read the revision named by the caller. An earlier report must never
// inherit a corrected date or clock time from the latest revision.
export async function readBirthCaption(caseId: string, revisionId: string): Promise<string | null> {
  try {
    const revision = await caseRepository.getRevision(revisionId);
    return revision?.caseId === caseId && revision.id === revisionId ? birthCaption(revision) : null;
  } catch {
    return null;
  }
}
