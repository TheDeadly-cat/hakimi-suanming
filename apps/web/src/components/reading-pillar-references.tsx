import { useId, useLayoutEffect, useMemo, useRef } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import type { NatalStarReading } from "../lib/natal-pillar-stars";
import { pillarReferenceFields, readPillarReferences, referenceSources } from "../lib/pillar-reference-reading";
import "./reading-pillar-references.css";

interface Props {
  id: string;
  revision: RevisionRecord;
  open: string | null;
  voidEntry: NatalStarReading | null;
  onReturn: () => void;
  onChange: (value: string | null) => void;
}

export function ReadingPillarReferences(props: Props) {
  const { id, open, onChange, voidEntry } = props;
  const summary = useRef<HTMLElement>(null);
  const expanded = open === "references" || !!open?.startsWith("references/");
  return <details id={id} className="reading-pillar-references" open={expanded} onKeyDown={event => {
    if (event.key !== "Escape" || !expanded || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    onChange(null);
    if (!voidEntry) summary.current?.focus();
  }}>
    <summary ref={summary} onClick={event => {
      event.preventDefault();
      onChange(expanded ? null : "references");
    }}>星运、自坐和空亡</summary>
    {expanded && <ReferenceTable {...props} />}
  </details>;
}

function ReferenceTable({ revision, open, onChange, voidEntry, onReturn }: Props) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const pillars = useMemo(() => readPillarReferences(revision), [revision]);
  const [, position, kind] = open?.split("/") ?? [];
  const pillar = pillars.find(item => item.position === position);
  const showVoidHit = !!voidEntry && position === voidEntry.voidPillar && kind === "voidHit";
  const field = pillarReferenceFields.find(item => item.kind === (showVoidHit ? "voidness" : kind));
  const cell = pillar && field && pillar[field.kind];
  const close = () => {
    if (voidEntry) { onReturn(); return; }
    const original = document.getElementById(`${id}-${position}-${kind}`);
    onChange("references");
    original?.focus();
  };
  useLayoutEffect(() => { if (cell) heading.current?.focus(); }, [cell, showVoidHit, voidEntry]);
  return <div onKeyDown={event => {
    if (event.key !== "Escape" || !cell) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }}>
    <table aria-label="四柱的星运、自坐和空亡">
      <thead><tr><td />{pillars.map(column => {
        const here = column.position === position;
        const fromVoid = showVoidHit && voidEntry.traces.some(trace => trace.location.fromPillar === column.position);
        const useStem = showVoidHit ? fromVoid : cell?.value && (kind === "growth" ? column.position === "day" : here);
        const useBranch = showVoidHit ? fromVoid || here : cell?.value && here;
        const inDayVoid = !showVoidHit && kind === "voidness" && position === "day" && column.inDayVoid;
        return <th scope="col" key={column.position}>{column.label}<span className="reading-reference-pair">
          {column.ganZhi.length === 2 ? <>
            {useStem ? <mark data-star-origin={fromVoid || undefined}>{column.ganZhi[0]}</mark> : column.ganZhi[0]}
            {useBranch ? <mark data-star-origin={fromVoid || undefined} data-star-match={(showVoidHit && here) || undefined}>{column.ganZhi[1]}</mark> : inDayVoid
              ? <span className="reading-reference-hit">{column.ganZhi[1]}</span> : column.ganZhi[1]}
          </> : column.ganZhi}
        </span>{fromVoid && <small>从这柱起查</small>}{showVoidHit && here && <small>落在{column.ganZhi[1]}</small>}
          {inDayVoid && <small>落在日旬空</small>}</th>;
      })}</tr></thead>
      <tbody>{pillarReferenceFields.map(row => <tr key={row.kind}><th scope="row">{row.label}</th>{pillars.map(column => {
        const key = `references/${column.position}/${row.kind}`;
        const value = column[row.kind].value ?? "待核对";
        return <td key={column.position}><button id={`${id}-${column.position}-${row.kind}`} type="button"
          aria-label={`${column.label}${column.ganZhi}的${row.label}：${value}`} aria-controls={`${id}-reason`}
          aria-expanded={open === key} data-void-origin={showVoidHit && row.kind === "voidness" && voidEntry.traces.some(trace => trace.location.fromPillar === column.position) || undefined}
          onClick={() => open === key ? close() : onChange(key)}>{value}</button></td>;
      })}</tr>)}</tbody>
    </table>
    {pillars.length < 4 && <p>出生时辰不详，只列已知三柱。</p>}
    <div className="reading-reference-explanation" id={`${id}-reason`} hidden={!cell} role="region" aria-labelledby={cell ? `${id}-heading` : undefined}>
      {cell && field && pillar && <>
        <h4 id={`${id}-heading`} ref={heading} tabIndex={-1}>{showVoidHit ? `${pillar.label}${pillar.ganZhi}为什么标空亡` : `${pillar.label}${pillar.ganZhi}的${field.label}${cell.value ? ` · ${cell.value}` : ""}`}</h4>
        {showVoidHit && voidEntry.traces.map(trace => <p key={trace.location.fromPillar}>{trace.basis}</p>)}
        <p>{cell.explanation}</p>
        {!showVoidHit && cell.meaning && <p>{cell.meaning}</p>}
        {!showVoidHit && cell.comparison && <p>{cell.comparison}</p>}
        <button type="button" onClick={close}>{voidEntry ? `回到${voidEntry.title}` : "回到这个词"}</button>
        <a href={referenceSources[field.kind].href} target="_blank" rel="noreferrer">{referenceSources[field.kind].label}</a>
      </>}
    </div>
  </div>;
}
