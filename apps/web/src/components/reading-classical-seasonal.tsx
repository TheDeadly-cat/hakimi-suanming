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
  if (!rule || !source?.provenance) return <p>这张盘是{day.stem}日、{month.branch}月，暂时没有可核对的原书条目。</p>;
  const { scope, section, paragraphs } = source.provenance;
  const scan = source.provenance.facsimile;
  const locator = scan ? `影印本第${scan.pdfPageOneBased}页` : `第${paragraphs.map(p => p.ordinalInSection).join("、")}段`;
  return <>
    <p>日柱{day.ganZhi}取第一个字“{day.stem}”，月柱{month.ganZhi}取第二个字“{month.branch}”。按{day.stem}日、{month.branch}月，翻到《穷通宝鉴》的〈{section}〉。</p>
    {scope === "phase" && <p>这段还要分月内不同节气或早晚来读，光看月支还选不定用哪一句。</p>}
    {scope === "season" && <p>原书在这里合讲一个季节，{month.branch}月是其中一个月。</p>}
    {scope === "month_group" && <p>原书在这里把相邻月份放在一起讲。</p>}
    {day.stem === "辛" && month.branch === "申" && <p>书里讲，辛金生在申月，要看壬水能不能让金气有所消耗。传统五行里金生水，生出水的一方也会耗掉一些力气。</p>}
    {rule.preferredStems.length ? <>
      <p>书里先看{rule.preferredStems.join("、")}。可以在这张盘上找找这些字写在哪里。</p>
      {rule.preferredStems.map(stem => <p key={stem}><strong>{stem}　</strong>{inThisChart(stem, revision)}</p>)}
    </> : <p>书里把几种情况分开讲。单凭{month.branch}月，定不下一个优先看的字。</p>}
    {rule.conditionalStems.length > 0 && <details><summary>这段还提到了哪些字？</summary>
      <ul>{rule.conditionalStems.map(entry => <li key={entry.stem}><strong>{entry.stem}　</strong>{entry.condition}</li>)}</ul></details>}
    <a className="reading-chart-example-link" href={source.url} target="_blank" rel="noreferrer">读〈{section}〉{locator}（{source.provenance.facsimile ? "国家图书馆藏本" : "维基文库"}）</a>
  </>;
}
