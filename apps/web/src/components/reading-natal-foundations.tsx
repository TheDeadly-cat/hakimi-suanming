import { useMemo } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import type { NatalUsefulGuidance } from "../../../../packages/bazi-interpretation/src/natal-useful-guidance";
import { readNatalPillars } from "../lib/natal-chart-pillars";
import { natalRelationExample, natalRelationScope, readNatalRelations } from "../lib/natal-chart-relations";
import { ReadingClassicalTexts } from "./reading-classical-texts";

export function ReadingNatalPillars({ revision, guidance }: { revision: RevisionRecord; guidance?: NatalUsefulGuidance }) {
  const reading = readNatalPillars(revision, guidance);
  if (!reading) return <p>这份资料的四柱与五行暂时无法核对。</p>;
  const bound = reading.guidance;
  return <div className="reading-natal-foundations">
    <h4>先找日主</h4><p>{reading.day}</p><p>{reading.example}</p>
    {reading.scene && <p>{reading.scene}</p>}
    <h4>生日是怎么排出月柱的？</h4>
    {reading.monthFromBirthday && <><p>{reading.monthFromBirthday}</p><details><summary>看两次交节的具体时间</summary>
      <p>{revision.facts.calendar.previousJie}<br />{revision.facts.calendar.nextJie}</p></details></>}
    <p>{reading.month}</p>{reading.season && <p>{reading.season}</p>}
    <h4>每个字属什么五行？</h4><p>{reading.counts}</p>
    <dl>{reading.rows.map(row => <div key={row.label}>
      <dt>{row.label} · {row.ganZhi}</dt>
      <dd>{row.stem}，{row.branch}。{row.ganZhi[1]}中藏{row.hidden}。</dd>
    </div>)}</dl>
    {bound && <details><summary>看这张盘的取用、强弱和调候</summary>
      <h4>取用</h4>{reading.useful && <p>{reading.useful}</p>}<p>{bound.answer.summary}</p>
      <h4>日主强弱</h4><p>{bound.balanceText}</p>
      <h4>出生季节的影响（调候）</h4><p>{bound.seasonalText}</p>
    </details>}
    <ReadingClassicalTexts revision={revision} />
    <a className="reading-chart-example-link" href="https://www.hko.gov.hk/sc/gts/time/stemsandbranches.htm" target="_blank" rel="noreferrer">查天干、地支和六十甲子对照表（香港天文台）</a>
  </div>;
}

export function ReadingNatalRelations({ revision }: { revision: RevisionRecord }) {
  const rows = useMemo(() => readNatalRelations(revision), [revision]);
  if (!rows) return <p>暂时无法核对这份资料的干支关系。</p>;
  const complete = rows.filter(row => !row.missing);
  const partial = rows.filter(row => row.missing);
  const sources = [...new Set(rows.flatMap(row => row.sourceRefs))];
  const example = natalRelationExample(rows);
  return <div className="reading-natal-foundations">
    <h4>哪些字之间有关系？</h4>
    <p>{natalRelationScope}</p>
    {example && <p>{example}</p>}
    {complete.length ? <ul aria-label="已成的干支组合">{complete.map(row => <li key={row.key}>{row.locations}：{row.label}。</li>)}</ul>
      : <p>已知各柱里没有查到这套关系表列出的完整组合。</p>}
    {partial.length > 0 && <details><summary>还差一个字的组合</summary>
      <ul>{partial.map(row => <li key={row.key}>{row.locations}。按{row.label}对照，已知的字里还少“{row.missing}”。</li>)}</ul>
    </details>}
    {rows.length > 0 && <details><summary>按哪些表查的？</summary>
      <p>逐对核对天干、地支；三合、三会和三刑要核对三个字。自刑查同一个地支在不同柱里出现了几次。</p>
      <ul>{[...new Set(rows.map(row => row.label + "：" + row.table))].map(line => <li key={line}>{line}</li>)}</ul>
      {sources.map(href => <a className="reading-chart-example-link" key={href} href={href} target="_blank" rel="noreferrer">
        查{new URL(href).pathname.split("/").slice(1, 3).join(" / ")}对照表</a>)}
    </details>}
  </div>;
}
