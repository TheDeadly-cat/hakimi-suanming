import type { YearRecord } from "./reading-years-records";

// The record's own civil date, the year of the quoted reading and the date on
// which the user entered the note can all differ. Never infer one from another.
export function inRecordYear(record: YearRecord, year: number) {
  return record.year !== null && record.year <= year && (record.endYear ?? record.year) >= year;
}

export function inRecordMonth(record: YearRecord, year: number, month: number) {
  if (record.year === null || !inRecordYear(record, year) || !record.month) return false;
  if (record.kind !== "event") {
    return Number(record.date.slice(0, 4)) === year && record.month === month;
  }
  const key = year * 12 + month;
  return record.endYear && record.endMonth ? key >= record.year * 12 + record.month && key <= record.endYear * 12 + record.endMonth
    : record.year === year && record.month === month;
}

export function civilMonth(year: number, month: number) {
  // The source text dates all reading periods in Beijing time. The occurrence
  // date remains as recorded, without interpreting a date as a point in time.
  return { start: Date.UTC(year, month - 1, 1, -8), end: Date.UTC(year, month, 1, -8) };
}

export function overlapsMonth(period: { start: string; end: string }, year: number, month: number) {
  const window = civilMonth(year, month);
  return Date.parse(period.start) < window.end && Date.parse(period.end) > window.start;
}

export function monthHasChange(instant: string, year: number, month: number) {
  const window = civilMonth(year, month);
  const at = Date.parse(instant);
  return window.start <= at && at < window.end;
}
