import { useId, useLayoutEffect, useMemo, useRef } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import { pillarReferenceFields, readPillarReferences, referenceSources } from "../lib/pillar-reference-reading";
import "./reading-pillar-references.css";

interface Props {
  revision: RevisionRecord;
  open: string | null;
  onChange: (value: string | null) => void;
}

export function ReadingPillarReferences({ revision, open, onChange }: Props) {
  const summary = useRef<HTMLElement>(null);
  const expanded = open === "references" || !!open?.startsWith("references/");
  return <details className="reading-pillar-references" open={expanded} onKeyDown={event => {
    if (event.key !== "Escape" || !expanded || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    onChange(null);
    summary.current?.focus();
  }}>
    <summary ref={summary} onClick={event => {
      event.preventDefault();
      onChange(expanded ? null : "references");
    }}>星运、自坐和空亡</summary>
    {expanded && <ReferenceTable revision={revision} open={open} onChange={onChange} />}
  </details>;
}

function ReferenceTable({ revision, open, onChange }: Props) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const pillars = useMemo(() => readPillarReferences(revision), [revision]);
  const [, position, kind] = open?.split("/") ?? [];
  const pillar = pillars.find(item => item.position === position);
  const field = pillarReferenceFields.find(item => item.kind === kind);
  const cell = pillar && field && pillar[field.kind];
  const close = () => {
    const original = document.getElementById(`${id}-${position}-${kind}`);
    onChange("references");
    original?.focus();
  };
  useLayoutEffect(() => { if (cell) heading.current?.focus(); }, [cell]);
  return <div onKeyDown={event => {
    if (event.key !== "Escape" || !cell) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }}>
    <table aria-label="四柱的星运、自坐和空亡">
      <thead><tr><td />{pillars.map(column => {
        const here = column.position === position;
        const useStem = cell?.value && (kind === "growth" ? column.position === "day" : here);
        const useBranch = cell?.value && here;
        const inDayVoid = kind === "voidness" && position === "day" && column.inDayVoid;
        return <th scope="col" key={column.position}>{column.label}<span className="reading-reference-pair">
          {column.ganZhi.length === 2 ? <>
            {useStem ? <mark>{column.ganZhi[0]}</mark> : column.ganZhi[0]}
            {useBranch ? <mark>{column.ganZhi[1]}</mark> : inDayVoid
              ? <span className="reading-reference-hit">{column.ganZhi[1]}</span> : column.ganZhi[1]}
          </> : column.ganZhi}
        </span>{inDayVoid && <small>落在日旬空</small>}</th>;
      })}</tr></thead>
      <tbody>{pillarReferenceFields.map(row => <tr key={row.kind}><th scope="row">{row.label}</th>{pillars.map(column => {
        const key = `references/${column.position}/${row.kind}`;
        const value = column[row.kind].value ?? "待核对";
        return <td key={column.position}><button id={`${id}-${column.position}-${row.kind}`} type="button"
          aria-label={`${column.label}${column.ganZhi}的${row.label}：${value}`} aria-controls={`${id}-reason`}
          aria-expanded={open === key} onClick={() => onChange(open === key ? "references" : key)}>{value}</button></td>;
      })}</tr>)}</tbody>
    </table>
    {pillars.length < 4 && <p>出生时辰不详，只列已知三柱。</p>}
    <div className="reading-reference-explanation" id={`${id}-reason`} hidden={!cell}>
      {cell && field && pillar && <>
        <h4 ref={heading} tabIndex={-1}>{pillar.label}{pillar.ganZhi}的{field.label}{cell.value ? ` · ${cell.value}` : ""}</h4>
        <p>{cell.explanation}</p>
        {cell.meaning && <p>{cell.meaning}</p>}
        {cell.comparison && <p>{cell.comparison}</p>}
        <button type="button" onClick={close}>回到这个词</button>
        <a href={referenceSources[field.kind].href} target="_blank" rel="noreferrer">{referenceSources[field.kind].label}</a>
      </>}
    </div>
  </div>;
}
