import type { RevisionRecord } from "@hakimi/contracts";
import { PRELIMINARY_SEASONAL_CATALOG, PRELIMINARY_SEASONAL_SOURCES } from "../../../../packages/bazi-interpretation/src/preliminary-seasonal-catalog";
import { knownNatalPillars } from "../lib/natal-chart-pillars";

function inThisChart(stem: string, revision: RevisionRecord) {
  const positions = knownNatalPillars(revision).flatMap(pillar => [
    ...(pillar.stem === stem ? [pillar.label + "上写着“" + stem + "”"] : []),
    ...(pillar.hiddenStems.includes(stem) ? [pillar.label + "的“" + pillar.branch + "”里藏着它"] : [])
  ]);
  return positions.length ? positions.join("，") + "。" : "已知各柱的天干、藏干里都没有这个字。";
}

export function ReadingClassicalSeasonal({ revision }: { revision: RevisionRecord }) {
  const { day, month } = revision.facts.pillars;
  const rule = PRELIMINARY_SEASONAL_CATALOG.find(row => row.dayStem === day.stem && row.monthBranch === month.branch);
  const source = rule && PRELIMINARY_SEASONAL_SOURCES.find(item => item.id === rule.sourceIds[0]);
  if (!rule || !source?.provenance || !source.excerpt.trim()) return <p>这张盘是{day.stem}日、{month.branch}月，暂时没有可核对的原书条目。</p>;
  const { scope, section, paragraphs, facsimile: scan, excerptTransform, licenseUrl } = source.provenance;
  const locator = scan ? `影印本第${scan.pdfPageOneBased}页` : `第${paragraphs.map(p => p.ordinalInSection).join("、")}段`;
  return <>
    <p>日柱{day.ganZhi}取第一个字“{day.stem}”，月柱{month.ganZhi}取第二个字“{month.branch}”。按{day.stem}日、{month.branch}月，翻到{scan ? "《穷通宝鉴评注》影印本" : "《穷通宝鉴》"}的〈{section}〉。</p>
    <figure className="classical-texts__excerpt">
      <figcaption>{scan ? "原书大字节选" : "原书节选"}</figcaption>
      <blockquote cite={source.url}>{source.excerpt}</blockquote>
    </figure>
    <p><strong>本盘解读　</strong>这里按节气定月。{day.stem === "辛" && month.branch === "申"
      ? "辛金生在申月，先看壬水。传统五行里金生水，生出水的一方也会耗掉一些力气。"
      : rule.preferredStems.length ? `书里先看${rule.preferredStems.join("、")}，再看这些字在盘上的位置。` : `书里分几种情况来讲。单凭${month.branch}月，定不下一个优先看的字。`}</p>
    {scope === "phase" && <p>这段还要分月内不同节气或早晚来读，光看月支还选不定用哪一句。</p>}
    {scope === "season" && <p>原书在这里合讲一个季节，{month.branch}月是其中一个月。</p>}
    {scope === "month_group" && <p>原书在这里把相邻月份放在一起讲。</p>}
    {rule.preferredStems.map(stem => <p key={stem}><strong>{stem}　</strong>{inThisChart(stem, revision)}</p>)}
    <details className="classical-texts__conditions">
      <summary>这段话在什么条件下适用？</summary>
      {rule.cautions[0] && <p>{rule.cautions[0]}</p>}
      {rule.conditionalStems.length > 0 && <ul>{rule.conditionalStems.map(entry =>
        <li key={entry.stem}><strong>{entry.stem}　</strong>{entry.condition}</li>)}</ul>}
    </details>
    <a className="reading-chart-example-link" href={source.url} target="_blank" rel="noreferrer">读〈{section}〉{locator}（{scan ? "国家图书馆藏本" : "维基文库"}）</a>
    <small className="classical-texts__credit">
      {scan ? `书内第${scan.printedPage}页，节选已补标点。` : `维基文库贡献者转录${excerptTransform === "terminal-punctuation-only" ? "，节选已调整句末标点" : ""}。 `}
      <a href={licenseUrl} target="_blank" rel="noreferrer">{scan ? "影印件来源与许可" : "CC BY-SA 4.0"}</a>
    </small>
  </>;
}
