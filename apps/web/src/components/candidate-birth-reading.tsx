import type { CandidateSetRecord } from "@hakimi/contracts";
import { AppLink } from "../lib/router";
import { candidatesInReportedWindow, formatReportedWindow, observationRecordParts, partialPaperChartMessage } from "../lib/reported-time-window";
import { safeVisibleText } from "../lib/visible-text";

export function CandidateBirthReading({ record }: { record: CandidateSetRecord }) {
  const { input } = record.candidateSet;
  const observation = observationRecordParts(record)?.observation;
  const range = observation?.range;
  const paperChart = observation?.paperChart;
  const candidates = candidatesInReportedWindow(record.candidateSet);
  const branch = candidates.length === 1 ? candidates[0]!.branch + "时" : "";
  const name = safeVisibleText(record.alias, "我的出生资料", 160);
  const trashed = record.deletedAt !== null;
  return <article className="candidate-birth-reading">
    <AppLink href="/reports?view=birth-times">← 出生时段资料</AppLink>
    <h1>{name}</h1>
    <p className="candidate-birth-date">{input.calendarType === "lunar" ? "农历" : "公历"} {input.date}{input.lunarLeapMonth ? "（闰月）" : ""}{input.location.label && "　" + safeVisibleText(input.location.label, "", 80)}</p>
    <p>{range ? (paperChart ? "纸盘对应的时段为 " : "记得的出生时段为 ") + formatReportedWindow(range) + (branch ? "（" + branch + "）" : "") + "。" : "出生时间还不知道。"}</p>
    {paperChart && <p>纸盘上写的是<strong> {paperChart.pillars}</strong>。{paperChart.partial && partialPaperChartMessage}</p>}
    {trashed ? <p>这份资料在回收站。可以到档案里恢复。</p> :
      <p>已保存在这台电脑上。下次打开「我的报告」，点「出生时段资料」，就能按「{name}」找到。</p>}
    <details className="candidate-birth-possibilities">
      <summary>{range ? "查看这个时段的 " + candidates.length + " 个候选" : "看看不同时段排出的四柱"}</summary>
      <p>下面每个时段各取一个时刻来排盘。家里若只记得时段，具体出生时间仍然留空。</p>
      {candidates.map(probe => <section key={probe.candidateId}>
        <h2>{probe.branch}时 <small>{probe.civilTimeRange.startInclusive}—{probe.civilTimeRange.endExclusive}</small></h2>
        {!probe.variants.length && <p>在当地钟表上，这个时段的示例时刻无法排盘。</p>}
        {probe.variants.map(variant => {
          const pillars = (["year", "month", "day", "hour"] as const).map(key => variant.chart.facts.pillars[key]);
          return <div key={variant.choice}>
          <p>{variant.choice === "earlier" ? "较早时刻 · " : variant.choice === "later" ? "较晚时刻 · " : ""}以 {probe.representativeTime} 为例</p>
          <dl>{pillars.map(pillar => <div key={pillar.name}><dt>{pillar.label}</dt><dd>{pillar.ganZhi}</dd></div>)}</dl>
          {paperChart?.partial && pillars.map(pillar => pillar.ganZhi).join(" ") !== paperChart.pillars &&
            <p>这个示例时刻排出的四柱和纸盘不同。纸盘能对上的，是时段里的其他时刻。</p>}
        </div>; })}
      </section>)}
    </details>
    <AppLink href={`/candidate-sets/${encodeURIComponent(record.id)}`}>查看专业排盘详情</AppLink>
  </article>;
}
