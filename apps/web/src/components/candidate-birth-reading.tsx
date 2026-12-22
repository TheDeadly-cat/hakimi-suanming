import type { BirthReadingProbe } from "../lib/birth-reading-probes";
import type { CandidateSetRecord } from "@hakimi/contracts";
import { AppLink } from "../lib/router";
import { candidatesInReportedWindow, formatReportedWindow, observationRecordParts, partialPaperChartMessage } from "../lib/reported-time-window";
import { safeVisibleText } from "../lib/visible-text";
import { CandidateMainRoutePanel } from "./candidate-main-route-panel";

const columns = ["year", "month", "day", "hour"] as const;
const showRange = (range: { startInclusive: string; endExclusive: string }) => range.startInclusive + "—" + range.endExclusive;
const labels = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };

export function CandidateBirthReading({ record, probes }: { record: CandidateSetRecord; probes?: BirthReadingProbe[] }) {
  const { input } = record.candidateSet;
  const observation = observationRecordParts(record)?.observation;
  const range = observation?.range;
  const paperChart = observation?.paperChart;
  const minute = observation?.minute;
  const constrained = Boolean(minute || paperChart);
  const candidates = probes ?? (constrained ? [] : candidatesInReportedWindow(record.candidateSet));
  const branch = candidates.length === 1 ? candidates[0]!.branch + "时" : "";
  const variants = candidates.flatMap(probe => probe.variants);
  const unresolved = candidates.filter(probe => !probe.variants.length);
  const different = columns.filter(key => new Set(variants.map(v => v.chart.facts.pillars[key].ganZhi)).size > 1);
  const same = columns.filter(key => !different.includes(key));
  const name = safeVisibleText(record.alias, "我的出生资料", 160);
  const trashed = record.deletedAt !== null;
  return <article className="candidate-birth-reading">
    <AppLink href="/reports">← 我的报告</AppLink>
    <h1>{name}</h1>
    <p className="candidate-birth-date">{input.calendarType === "lunar" ? "农历" : "公历"} {input.date}{input.lunarLeapMonth ? "（闰月）" : ""}{input.location.label && "　" + safeVisibleText(input.location.label, "", 80)}</p>
    <p>{minute ? "出生记录只到 " + minute.time + "，这一分钟内有交节，秒数待确认。" : range ? (paperChart ? "纸盘对应的时段为 " : "记得的出生时段为 ") + formatReportedWindow(range) + (branch ? "（" + branch + "）" : "") + "。" : "出生时间还不知道。"}</p>
    {paperChart && <p>纸盘上写的是<strong> {paperChart.pillars}</strong>。{paperChart.partial && partialPaperChartMessage}</p>}
    {trashed ? <p>这份资料在回收站。可以到档案里恢复。</p> :
      <p>资料已保存在当前浏览器。下次打开「我的报告」，直接搜「{name}」就能找到。</p>}
    {constrained && !candidates.length ? <p role="alert">未找到与原始资料一致的候选，已暂停解读。请核对日期、出生地和四柱。</p> :
    <div className="candidate-birth-comparison">
      <h2>出生时间不同，四柱哪里会变？</h2>
      {variants.length > 1 ? <p>已排出的 {variants.length} 张示例盘中，
        {same.length > 0 && <>{same.map(key => labels[key]).join("、")}相同{different.length ? "，" : "。"}</>}
        {different.length > 0 && <strong>{different.map(key => labels[key]).join("、")}不同。</strong>}
      </p> : <p>{variants.length ? "只有一张示例盘，无法对照其他时刻，也不能据此确定出生时间。" : "这些示例时刻都无法排盘，仍需核对出生时间。"}</p>}
      {variants.some(variant => variant.choice !== "unique") && <p>当天当地时钟回拨，同一钟点出现两次，分别列出较早时刻和较晚时刻。</p>}
      {unresolved.length > 0 && <p>{unresolved.map(probe => showRange(probe.civilTimeRange)).join("、")} 的示例时刻无法排盘，未参与对照。</p>}
      <details className="candidate-birth-possibilities" open={constrained || candidates.length > 1}>
        <summary>{range ? "查看这个时段的 " + candidates.length + " 个候选" : "看看不同时段排出的四柱"}</summary>
        <p>{paperChart && "只列与原纸盘四柱完全一致的时段。"}每段只取一个例时推算，时段含开始、不含结束。例时不会写入出生时间。</p>
        <table aria-label="候选时段四柱对照">
          <thead><tr><th scope="col">时段与例时</th>
            {columns.map(key => <th key={key} scope="col" data-different={different.includes(key)}>{labels[key]}
              {variants.length > 1 && <small>{different.includes(key) ? "不同" : "相同"}</small>}</th>)}
          </tr></thead>
          <tbody>{candidates.map(probe => probe.variants.length ? probe.variants.map(variant =>
            <tr key={variant.variantId}>
              <th scope="row">{probe.branch}时 · {probe.representativeTime}
                {variant.choice !== "unique" && <span>{variant.choice === "earlier" ? "较早时刻" : "较晚时刻"}</span>}
                <small>{showRange(probe.civilTimeRange)}</small>
              </th>
              {columns.map(key => <td key={key} data-different={different.includes(key)}>{variant.chart.facts.pillars[key].ganZhi}</td>)}
            </tr>) : <tr key={probe.candidateId}>
              <th scope="row">{probe.branch}时 · {probe.representativeTime}<small>{showRange(probe.civilTimeRange)}</small></th>
              <td colSpan={4}>无法排盘</td>
            </tr>)}</tbody>
        </table>
      </details>
    </div>}
    {!trashed && variants.length > 0 && <CandidateMainRoutePanel record={record} probes={candidates} reading />}
    <AppLink href={`/candidate-sets/${encodeURIComponent(record.id)}`}>查看专业排盘详情</AppLink>
  </article>;
}
