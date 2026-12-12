import { useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { AnnualWordEvidence } from "../lib/annual-word-evidence";
import "./reading-pillar-evidence.css";

const columns = [
  { position: "year", label: "年柱" }, { position: "month", label: "月柱" },
  { position: "day", label: "日柱" }, { position: "hour", label: "时柱" },
  { position: "dayun", label: "大运" }, { position: "annual", label: "流年" },
  { position: "monthly", label: "流月" }
] as const;

type Position = (typeof columns)[number]["position"];
type CellPart = AnnualWordEvidence["marks"][number]["part"];

export interface PillarEvidence extends Pick<AnnualWordEvidence, "word" | "year" | "explanation"> {
  pillars: { position: Position; ganZhi: string }[];
  marks: { position: Position; part: CellPart; char: string }[];
}
interface Props {
  evidence: PillarEvidence;
  onReturn: () => void;
  id?: string;
}

export function ReadingPillarEvidence({ evidence, onReturn, id }: Props) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    headingRef.current?.focus({ preventScroll: true });
    return () => { if (dialog.open) dialog.close(); };
  }, []);

  const chart = new Map(evidence.pillars.map(pillar => [pillar.position, pillar.ganZhi]));
  const star = evidence.word === "桃花" || evidence.word === "红艳煞";
  const showLuck = !star && chart.has("dayun");
  const showMonth = !star && chart.has("monthly");
  const shownColumns = columns.filter(({ position }) => position === "dayun" ? showLuck
    : position === "monthly" ? showMonth : !star || position !== "annual");
  function character(position: Position, part: CellPart, char: string) {
    const used = evidence.marks.some(mark => mark.position === position && mark.part === part && mark.char === char);
    if (!used) return char;
    return <span key={char}><mark data-pillar={position} data-part={part}>{char}</mark><span className="sr-only">（本句所用）</span></span>;
  }

  return createPortal(<dialog id={id} ref={dialogRef} className="reading-pillar-evidence" aria-labelledby={headingId}
    onKeyDown={event => { if (event.key === "Escape") event.stopPropagation(); }}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onReturn(); }}>
    <h2 id={headingId} ref={headingRef} tabIndex={-1}>{star ? `这张出生盘怎么查${evidence.word}` : `${evidence.word}在盘上的位置`}</h2>
    <p className="reading-pillar-evidence__explanation">{evidence.explanation}</p>
    <table className={star ? undefined : "reading-pillar-evidence__with-year"}>
      <caption className="sr-only">{star ? "查神煞用的出生四柱" : `出生四柱${showLuck ? "、大运" : ""}和${evidence.year}年流年${showMonth ? "、流月" : ""}`}</caption>
      <colgroup span={1} /><colgroup span={4} />{showLuck && <colgroup span={1} />}{!star && <colgroup span={1} />}{showMonth && <colgroup span={1} />}
      <thead><tr><th rowSpan={2} scope="col"><span className="sr-only">位置</span></th>
        <th scope="colgroup" colSpan={4}>出生四柱</th>{showLuck && <th scope="colgroup">这一步</th>}{!star && <th scope="colgroup">{evidence.year}年</th>}{showMonth && <th scope="colgroup">这个月</th>}</tr>
        <tr>{shownColumns.map(column => <th key={column.position} scope="col">{column.label}</th>)}</tr>
      </thead>
      <tbody>{(["stem", "branch"] as const).map((part, index) => <tr key={part}>
        <th scope="row">{part === "stem" ? "天干" : "地支"}</th>
        {shownColumns.map(({ position }) => <td key={position}>{character(position, part, chart.get(position)?.[index] ?? "—")}</td>)}
      </tr>)}
        {evidence.marks.some(mark => mark.part === "hidden") && <tr>
          <th scope="row">句中藏干</th>
          {shownColumns.map(({ position }) => <td key={position}>{evidence.marks
            .filter(mark => mark.position === position && mark.part === "hidden" && chart.has(position))
            .map(mark => character(position, "hidden", mark.char))}</td>)}
        </tr>}
      </tbody>
    </table>
    {!chart.has("hour") && <p className="reading-pillar-evidence__note">出生时刻不详，时柱留空。</p>}
    <button className="reading-pillar-evidence__return" type="button" onClick={onReturn}>回到原句</button>
  </dialog>, document.body);
}
