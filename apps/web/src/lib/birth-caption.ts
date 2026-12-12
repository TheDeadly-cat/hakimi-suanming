import type { RevisionRecord } from "@hakimi/contracts";

export function birthCaption({ input }: RevisionRecord): string {
  const calendar = input.calendarType === "lunar" ? `农历${input.lunarLeapMonth ? "闰月" : ""}` : "公历";
  const time = input.timePrecision === "unknown_hour" || input.time === null ? "时辰未确定" : input.time;
  return `${calendar} ${input.date} · ${time}`;
}
