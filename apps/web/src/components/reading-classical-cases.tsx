import type { RevisionRecord } from "@hakimi/contracts";
import { classicalChartCases, matchingClassicalCases } from "../lib/classical-chart-cases";
import "./reading-classical-cases.css";

type Match = ReturnType<typeof matchingClassicalCases>[number];

function Comparison({ match, revision }: { match: Match; revision: RevisionRecord }) {
  const { example, rows } = match;
  const sharedDay = match.same.some(row => row.position === "day");
  const other = match.same.find(row => row.position === "month") ?? match.same.find(row => row.position !== "day");
  const pillar = other ? revision.facts.pillars[other.position] : undefined;
  return <>
    <table>
      <caption className="sr-only">这张盘与{example.name}的四柱对照</caption>
      <thead><tr><th scope="col">柱位</th><th scope="col">这张盘</th><th scope="col">{example.name}</th><th scope="col">对照</th></tr></thead>
      <tbody>{rows.map(row =>
        <tr key={row.position} className={row.same ? "classical-cases__same" : undefined}>
          <th scope="row">{row.label}</th><td>{row.current ?? "时辰不详"}</td><td>{row.historical}</td>
          <td>{!row.current ? "未比较" : row.same ? "相同" : "不同"}</td>
        </tr>)}</tbody>
    </table>
    {sharedDay && pillar && <p>两张盘都以日柱的“{revision.facts.pillars.day.stem}”为日主。{pillar.label}的第一个字也都是“{pillar.stem}”，所以这个字在两张盘里都叫{pillar.stemTenGod}。</p>}
    <p className="classical-cases__source">出处　<a href={example.source.url} target="_blank" rel="noreferrer">{example.source.title}</a></p>
    {example.source.note && <p className="classical-cases__source">{example.source.note}</p>}
  </>;
}

function sharedPillars(match: Match) {
  return match.same.map(row => row.label + row.historical).join("、") + "相同";
}

export function ReadingClassicalCases({ revision }: { revision: RevisionRecord }) {
  const [first, ...others] = matchingClassicalCases(revision);
  if (!first) return <section className="classical-cases">
    <p>查了书里的 {classicalChartCases.length} 个例子，暂时没有找到两柱都对得上的。年柱和年柱比，月柱和月柱比，每柱两个字都一样才算。</p>
    {(revision.input.timePrecision === "unknown_hour" || revision.input.timePrecision === "date_only") && <p>出生时辰不详，只比较了年、月、日三柱。</p>}
  </section>;
  return <section className="classical-cases">
    <h4>{first.example.name}的命盘</h4>
    <p>{sharedPillars(first)}。</p>
    <Comparison match={first} revision={revision} />
    {others.map(match => <details key={match.example.name}>
      <summary>{match.example.name}：{sharedPillars(match)}</summary>
      <Comparison match={match} revision={revision} />
    </details>)}
    <p className="classical-cases__limit">这里比较的是书里记下的四柱。即使八个字都一样，也不能据此推断两个人会有相同的经历。</p>
  </section>;
}
