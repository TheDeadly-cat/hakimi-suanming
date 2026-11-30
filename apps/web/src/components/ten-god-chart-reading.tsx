import { useId, useMemo, useState } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import type { TenGodName } from "@hakimi/bazi-interpretation";
import type { NatalUsefulGuidance } from "../../../../packages/bazi-interpretation/src/natal-useful-guidance";
import { buildTenGodChartReading, TEN_GOD_CHART_UNAVAILABLE } from "../lib/ten-god-chart-reading";
import "./ten-god-chart-reading.css";

type Props = { revision: RevisionRecord; guidance?: NatalUsefulGuidance | null };
export function TenGodChartReading(props: Props) {
  return <TenGodDetails key={props.revision.id} {...props} />;
}

function TenGodDetails({ revision, guidance }: Props) {
  const detailsId = useId();
  const chart = useMemo(() => {
    try { return buildTenGodChartReading(revision, guidance); } catch { return null; }
  }, [revision, guidance]);
  const [choice, setChoice] = useState<TenGodName | null>(null);
  if (!chart) return <p role="status">{TEN_GOD_CHART_UNAVAILABLE}</p>;
  const selection = chart.items.find(item => item.name === (choice ?? chart.initial))!;

  return <section className="ten-god-chart-reading" aria-label="本命十神解读">
    <p>{chart.introduction}</p>
    {chart.hourNote && <p>{chart.hourNote}</p>}
    <div className="ten-god-choices" role="group" aria-label="选择十神">
      {chart.items.map(item => <button key={item.name} type="button" aria-pressed={item.name === selection.name} aria-controls={detailsId}
        onClick={() => setChoice(item.name)}>{item.name}{!item.present && <small>未见</small>}</button>)}
    </div>
    <div id={detailsId} className="ten-god-selected">
      <h4>{selection.name} · {selection.topic}</h4>
      <p>{selection.explain}</p>
      {!selection.present && <p>{selection.relation}</p>}
      {selection.positions.map(position => <div className="ten-god-pillar" key={position.title}>
        <h5>{position.title}</h5>
        <p>{position.scene}</p>
      </div>)}
      {selection.balance && <div className="ten-god-balance"><h5>在这张盘里怎么起作用</h5>
        {selection.role && <p>{selection.role}</p>}<p>{selection.balance}</p>
      </div>}
      {selection.present && <details key={selection.name}>
        <summary>看{selection.name}的判断依据</summary>
        {selection.positions.map(position => <p key={position.title}><strong>{position.title}</strong>　{position.locations}
          {position.focus && <>传统读法放在{position.focus}。</>}</p>)}
        <p>{selection.relation}</p>{selection.context && <p>{selection.context}</p>}<p>{chart.strengthBasis}</p>
        {selection.judgment && <p>{selection.judgment}</p>}
        {selection.conditions.length > 0 && <ul>{selection.conditions.map(condition => <li key={condition}>{condition}</li>)}</ul>}
        {selection.sources.map(ref => <p key={ref.id}>{ref.usage}。 <a href={ref.url} target="_blank" rel="noreferrer">{ref.title}</a></p>)}
      </details>}
    </div>
  </section>;
}
