import type { CaseRecord, ResearchNoteRecord } from "@hakimi/contracts";
import { isReadingReportBundle } from "./local-reading-report-bundle";
import { listedScopedReadingTitle } from "./scoped-reading-record";
import { SCOPED_READING_REPORT_TAG } from "./scoped-reading-report";
import { mainRouteLibraryTitle, readMainRouteReadingRecordSummary } from "./main-route-reading-record";
import { MAIN_ROUTE_READING_REPORT_TAG } from "./main-route-reading-report";
import { safeVisibleText } from "./visible-text";

export function reportPersonLabel(record: ResearchNoteRecord, chart: CaseRecord, earlierBirth?: string | null) {
  if (record.anchor.kind === "revision" && record.anchor.revisionId !== chart.latestRevisionId
    && /^我的命盘 · \d{4}-\d{2}-\d{2}$/u.test(chart.alias)) {
    return earlierBirth || "更改出生资料前的命盘";
  }
  return safeVisibleText(chart.alias, "我的命盘", 80);
}

/** A list caption only. The reader always opens and verifies the actual snapshot. */
export function reportTitle(record: ResearchNoteRecord, chart: CaseRecord) {
  const summary = readMainRouteReadingRecordSummary(record);
  if (summary) return mainRouteLibraryTitle(summary.caseName, summary.scopeTitle);
  const name = reportPersonLabel(record, chart);
  if (record.tags.includes(MAIN_ROUTE_READING_REPORT_TAG)) return name + " · 多年解读";
  if (record.tags.includes(SCOPED_READING_REPORT_TAG)) return name + " · " + (listedScopedReadingTitle(record) ?? "专题解读");
  const refs = record.sourceRefs.filter(value => value.startsWith("hakimi.complete-reading-years/"));
  const years = refs.length === 1 ? /^hakimi\.complete-reading-years\/v1:(\d{4})-(\d{4})$/u.exec(refs[0]!) : null;
  if (years && Number(years[1]) <= Number(years[2])) {
    return `${name} · ${years[1] === years[2] ? years[1] : years[1] + "—" + years[2]}年完整报告`;
  }
  return name + (isReadingReportBundle(record.body) ? " · 完整报告" : " · 阅读报告");
}
