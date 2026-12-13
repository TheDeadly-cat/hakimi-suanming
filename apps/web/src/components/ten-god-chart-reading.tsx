import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LunarUtil } from "lunar-typescript";
import type { RevisionRecord } from "@hakimi/contracts";
import type { NatalUsefulGuidance } from "../../../../packages/bazi-interpretation/src/natal-useful-guidance";
import { buildTenGodChartReading, TEN_GOD_CHART_UNAVAILABLE, type TenGodSpot } from "../lib/ten-god-chart-reading";
import { chartConnections, natalColumns, type ConnectionSpot } from "../lib/chart-connections";
import { readChartBranch } from "../lib/reading-transit-chart";
import { ReadingConnections } from "./reading-connections";
import "./reading-pillar-ink.css";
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
    try { return { ...buildTenGodChartReading(revision, guidance), columns: natalColumns(revision) }; } catch { return null; }
  }, [revision, guidance]);
  if (!chart) return <p role="status">{TEN_GOD_CHART_UNAVAILABLE}</p>;
  return <TenGodDetails key={`${revision.id}/${revision.manifest.resultHash}/${revision.input.timePrecision}/${initialPosition ?? ""}/${initialHidden ?? ""}`}
    chart={chart} initialPosition={initialPosition} initialHidden={initialHidden} onClose={onClose} />;
}

function stemPart(spot: TenGodSpot): ConnectionSpot["at"] {
  return spot.hiddenIndex === null ? "stem" : `hidden:${spot.hiddenIndex}`;
}

function TenGodDetails({ chart, initialPosition, initialHidden, onClose }: Pick<Props, "initialPosition" | "initialHidden" | "onClose"> &
  { chart: Chart & { columns: ReturnType<typeof natalColumns> } }) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [selected, setSelected] = useState<ConnectionSpot | null>(() => {
    const pillar = chart.pillars.find(p => p.position === initialPosition);
    const spot = initialHidden === undefined ? pillar?.visible : pillar?.hidden[initialHidden];
    return spot ? { id: spot.position, at: stemPart(spot) } : null;
  });
  const [activeIndex, setActiveIndex] = useState(0);
  const connections = useMemo(() => selected ? chartConnections(chart.columns, selected) : [], [chart.columns, selected]);
  const active = connections[activeIndex];
  const pillar = chart.pillars.find(p => p.position === selected?.id);
  const stem = pillar && [pillar.visible, ...pillar.hidden].find(spot => stemPart(spot) === selected?.at);
  const branch = selected?.at === "branch" && chart.columns.find(column => column.id === selected.id);
  const item = stem && chart.items.find(entry => entry.name === stem.name);
  const absent = chart.items.filter(entry => !entry.present);

  useLayoutEffect(() => {
    if (selected) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [selected]);

  const returnToSpot = () => {
    if (!selected) return;
    setSelected(null);
    document.getElementById(`${id}-${selected.id}-${selected.at}`)?.focus();
  };
  const spotButton = (pillar: Pillar, spot?: TenGodSpot) => {
    const at = spot ? stemPart(spot) : "branch";
    const char = spot?.stem ?? pillar.branch;
    const element = spot ? LunarUtil.WU_XING_GAN[char] : LunarUtil.WU_XING_ZHI[char];
    const location = !spot ? "地支" : spot.hiddenIndex === null ? "天干" : `${pillar.branch}中第${spot.hiddenIndex + 1}个藏干`;
    const pressed = selected?.id === pillar.position && selected.at === at;
    const reference = spot?.name === "日主" && stem && !pressed;
    const partner = active?.targets.some(target => target.id === pillar.position && target.at === at);
    return <button key={at} type="button" id={`${id}-${pillar.position}-${at}`} className="ten-god-spot"
      aria-label={`${pillar.label}${location}${char}，${spot?.name ?? "属" + element}`} aria-controls={`${id}-explanation`}
      aria-description={`${spot ? "属" + element + "。" : ""}${reference ? "用这个日主和选中的字对照。" : ""}${partner ? "与所选的字有关。" : ""}` || undefined}
      data-connection-target={partner || undefined} aria-expanded={pressed} onClick={() => {
        setActiveIndex(0);
        setSelected(pressed ? null : { id: pillar.position, at });
      }}>
      <b data-pillar-element={element}>{char}</b>
      {spot && <span className={reference ? "ten-god-reference" : undefined}>{spot.name}{reference && "·对照"}</span>}
    </button>;
  };
  return <section className="ten-god-chart-reading" aria-label="本命十神解读" onKeyDown={event => {
    if (event.key !== "Escape" || (!selected && !onClose)) return;
    event.preventDefault();
    event.stopPropagation();
    if (selected) returnToSpot();
    else onClose?.();
  }}>
    {chart.hourNote && <p>{chart.hourNote}</p>}
    <div className="ten-god-spread">
    {!selected && <div className="ten-god-intro">
      <p>{chart.introduction}</p>
      <p>点五行或十神看它和谁相连。点地支，可以看合冲等关系。</p>
    </div>}
    <table className="ten-god-chart" aria-label="命盘里的天干和藏干">
      <colgroup><col className="ten-god-row-label" />{chart.pillars.map(pillar => <col key={pillar.position} />)}</colgroup>
      <thead><tr><td />{chart.pillars.map(pillar => <th key={pillar.position} scope="col">{pillar.label}</th>)}</tr></thead>
      <tbody>
        <tr className="ten-god-stems"><th scope="row">天干</th>
          {chart.pillars.map(pillar => <td key={pillar.position}>{spotButton(pillar, pillar.visible)}</td>)}</tr>
        <tr className="ten-god-branches"><th scope="row">地支</th>
          {chart.pillars.map(pillar => <td key={pillar.position}>{spotButton(pillar)}</td>)}</tr>
        <tr className="ten-god-hidden"><th scope="row">藏干</th>
          {chart.pillars.map(pillar => <td key={pillar.position}>{pillar.hidden.map(spot => spotButton(pillar, spot))}</td>)}</tr>
      </tbody>
    </table>
    <div className="ten-god-selected" id={`${id}-explanation`} hidden={!selected}>
      {selected && <>
        <h4 ref={heading} tabIndex={-1}>{branch ? `${branch.label[0]}支${branch.branch} · ${LunarUtil.WU_XING_ZHI[branch.branch]}` : stem?.title}</h4>
        {branch && <p>{readChartBranch(branch)}</p>}
        {stem && <><p>{stem.location}</p><p>{stem.derivation}</p></>}
        <ReadingConnections key={`${selected.id}-${selected.at}`} connections={connections} activeIndex={activeIndex} onChange={setActiveIndex} />
        {stem?.topic && <p>{stem.topic}</p>}
        {stem && item && <details key={stem.key}>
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
    </div>
    {!selected && absent.length > 0 && <details className="ten-god-absent">
      <summary>{chart.hourNote ? "已知三柱里没出现的十神" : "本盘没出现的十神"}</summary>
      <dl>{absent.map(entry => <div key={entry.name}><dt>{entry.name}</dt><dd>{entry.explain}{entry.relation}</dd></div>)}</dl>
    </details>}
  </section>;
}
