import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import type { NatalUsefulGuidance } from "../../../../packages/bazi-interpretation/src/natal-useful-guidance";
import { buildTenGodChartReading, TEN_GOD_CHART_UNAVAILABLE, type TenGodSpot } from "../lib/ten-god-chart-reading";
import { hiddenStemLocation } from "../lib/hidden-stem-location";
import "./ten-god-chart-reading.css";

type Chart = ReturnType<typeof buildTenGodChartReading>;
type Pillar = Chart["pillars"][number];
type Props = {
  revision: RevisionRecord;
  guidance?: NatalUsefulGuidance | null;
  initialPosition?: Pillar["position"];
  initialHidden?: number;
  onClose?: () => void;
};

export function TenGodChartReading({ revision, guidance, initialPosition, initialHidden, onClose }: Props) {
  const chart = useMemo(() => {
    try { return buildTenGodChartReading(revision, guidance); } catch { return null; }
  }, [revision, guidance]);
  if (!chart) return <p role="status">{TEN_GOD_CHART_UNAVAILABLE}</p>;
  return <TenGodDetails key={`${revision.id}/${revision.manifest.resultHash}/${revision.input.timePrecision}/${initialPosition ?? ""}`}
    chart={chart} initialPosition={initialPosition} initialHidden={initialHidden} onClose={onClose} />;
}

function TenGodDetails({ chart, initialPosition, initialHidden, onClose }: Pick<Props, "initialPosition" | "initialHidden" | "onClose"> & { chart: Chart }) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(
    () => {
      const pillar = chart.pillars.find(p => p.position === initialPosition);
      return (initialHidden === undefined ? pillar?.visible.key : pillar?.hidden[initialHidden]?.key) ?? null;
    }
  );
  const selected = chart.pillars.flatMap(pillar => [pillar.visible, ...pillar.hidden]).find(spot => spot.key === selectedKey);
  const item = selected && chart.items.find(entry => entry.name === selected.name);
  const absent = chart.items.filter(entry => !entry.present);

  useLayoutEffect(() => {
    if (selectedKey) heading.current?.focus();
  }, [selectedKey]);

  const returnToSpot = () => {
    setSelectedKey(null);
    document.getElementById(`${id}-${selectedKey}`)?.focus();
  };
  const spotButton = (pillar: Pillar, spot: TenGodSpot) => {
    const location = spot.hiddenIndex === null ? "天干" : `${pillar.branch}中第${spot.hiddenIndex + 1}个藏干`;
    const reference = spot.name === "日主" && selected && selected.key !== spot.key;
    return <button key={spot.key} type="button" id={`${id}-${spot.key}`} className="ten-god-spot"
      aria-label={`${pillar.label}${location}${spot.stem}，${spot.name}`} aria-controls={`${id}-explanation`}
      aria-description={reference ? "用这个日主和选中的字对照" : undefined}
      aria-expanded={selectedKey === spot.key} onClick={() => setSelectedKey(current => current === spot.key ? null : spot.key)}>
      <b>{spot.stem}</b><span className={reference ? "ten-god-reference" : undefined}>{spot.name}{reference && "·对照"}</span>
    </button>;
  };
  return <section className="ten-god-chart-reading" aria-label="本命十神解读" onKeyDown={event => {
    if (event.key !== "Escape" || (!selected && !onClose)) return;
    event.preventDefault();
    event.stopPropagation();
    if (selected) returnToSpot();
    else onClose?.();
  }}>
    <p>{chart.introduction}点带下划线的字看解释。</p>
    {chart.hourNote && <p>{chart.hourNote}</p>}
    <table className="ten-god-chart" aria-label="命盘里的天干和藏干">
      <colgroup><col className="ten-god-row-label" />{chart.pillars.map(pillar => <col key={pillar.position} />)}</colgroup>
      <thead><tr><td />{chart.pillars.map(pillar => <th key={pillar.position} scope="col">{pillar.label}</th>)}</tr></thead>
      <tbody>
        <tr className="ten-god-stems"><th scope="row">天干</th>
          {chart.pillars.map(pillar => <td key={pillar.position}>{spotButton(pillar, pillar.visible)}</td>)}</tr>
        <tr className="ten-god-branches"><th scope="row">地支</th>
          {chart.pillars.map(pillar => <td key={pillar.position}>{pillar.branch}</td>)}</tr>
        <tr className="ten-god-hidden"><th scope="row">藏干</th>
          {chart.pillars.map(pillar => <td key={pillar.position}>{pillar.hidden.map(spot => spotButton(pillar, spot))}</td>)}</tr>
      </tbody>
    </table>
    <div className="ten-god-selected" id={`${id}-explanation`} hidden={!selected}>
      {selected && <>
        <h4 ref={heading} tabIndex={-1}>{selected.title}</h4>
        <p>{selected.location}{selected.hiddenIndex !== null && hiddenStemLocation(selected.stem, chart.pillars)}</p>
        <p>{selected.derivation}</p>
        {selected.topic && <p>{selected.topic}</p>}
        {item && <details key={selected.key}>
          <summary>看{item.name}的完整解读</summary>
          <p>{item.explain}</p><p>{item.relation}</p>
          {item.positions.map(position => <div className="ten-god-pillar-note" key={position.title}>
            <h5>{position.title}</h5><p>{position.locations}{position.focus && <>传统上会看{position.focus}。</>}</p>
            <p>{position.scene}</p>
          </div>)}
          {item.role && <p>{item.role}</p>}
          {item.balance && <p>{item.balance}</p>}
          {item.context && <p>{item.context}</p>}<p>{chart.strengthBasis}</p>
          {item.judgment && <p>{item.judgment}</p>}
          {item.conditions.length > 0 && <ul>{item.conditions.map(condition => <li key={condition}>{condition}</li>)}</ul>}
          {item.sources.map(ref => <p key={ref.id}>{ref.usage}。 <a href={ref.url} target="_blank" rel="noreferrer">{ref.title}</a></p>)}
        </details>}
        <button className="ten-god-return" type="button" onClick={returnToSpot}>回到这个字</button>
      </>}
    </div>
    {absent.length > 0 && <details className="ten-god-absent">
      <summary>{chart.hourNote ? "已知三柱里没出现的十神" : "本盘没出现的十神"}</summary>
      <dl>{absent.map(entry => <div key={entry.name}><dt>{entry.name}</dt><dd>{entry.explain}{entry.relation}</dd></div>)}</dl>
    </details>}
  </section>;
}
