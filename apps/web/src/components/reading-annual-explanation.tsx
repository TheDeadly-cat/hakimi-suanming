import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { readAnnualWordEvidence, type AnnualWordEvidence } from "../lib/annual-word-evidence";
import type { ReadingConclusion, ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { ReadingPillarEvidence } from "./reading-pillar-evidence";
import "./reading-annual-explanation.css";

interface Props {
  conclusion: ReadingConclusion;
  index?: ReadingExplanationIndex;
  periodLabel?: string;
  preceding?: ReadingConclusion;
  part?: "reading" | "checks";
}

// Only split sentences from the known live template. Keep literal offsets for
// the original buttons, including two identical words anchored to different pillars.
function checkRanges(text: string, words: AnnualWordEvidence[]) {
  const ranges: [number, number][] = [];
  const stars = words.filter(w => (w.word === "桃花" || w.word === "红艳煞") && w.marks.length === 1);
  if (stars.length === 2) {
    const start = text.lastIndexOf("查本命", stars[0]!.start);
    const end = text.indexOf("。", stars[1]!.end);
    if (start >= 0 && end > start && text.slice(start, end).endsWith("里都没见到")) ranges.push([start, end + 1]);
  } else if (stars.length === 1) {
    const { start, end } = stars[0]!;
    const stop = text.indexOf("没出现", end);
    if (text.startsWith("要找的", end) && stop > end && stop < text.indexOf("。", end)) {
      const before = text[start - 1] === "，";
      ranges.push([before ? start - 1 : start, stop + 3 + (before ? 0 : 1)]);
      const extra = "这两项看的也是出生时的字。";
      const note = text.indexOf(extra, stop);
      if (note >= 0) ranges.push([note, note + extra.length]);
    }
  }
  const pair = words.find(w => w.word[1] === "与" && w.marks.some(m => m.position === "annual"));
  if (pair) {
    const start = text.lastIndexOf("\n到了", pair.start);
    const end = "没有六合，也没有六冲。";
    if (start >= 0 && text.startsWith(end, pair.end)) ranges.push([start, pair.end + end.length]);
  }
  const check = text.match(/这里用[年月日时]干.看伴侣。流年天干.与.也没有合或冲。/u);
  if (check?.index !== undefined) ranges.push([check.index, check.index + check[0].length]);
  return ranges;
}

// Only a repeated birth-chart paragraph may be skipped. Keep the original
// evidence offsets so a year-specific word still opens that year's pillars.
function commonBirthLength(item: ReadingConclusion, prior?: ReadingConclusion) {
  if (!prior || item.domain !== "relationship" || prior.domain !== item.domain
    || item.origin !== "calculated" || prior.origin !== item.origin
    || item.scope.level !== "year" || prior.scope.level !== "year" || prior.scope.branchId !== item.scope.branchId) return 0;
  const prefix = (c: ReadingConclusion) => {
    const text = c.evidence.annualExplanation ?? "";
    const end = text.indexOf(`\n到了${c.scope.year}年，`);
    if (end < 1) return;
    const natal = c.evidence.annualWords?.anchors.filter(a => a.start < end);
    if (!natal?.some(a => a.word === "夫妻宫") || natal.some(a => a.position === "annual" || a.start + a.word.length > end)) return;
    return { text: text.slice(0, end), anchors: JSON.stringify(natal) };
  };
  const a = prefix(item), b = prefix(prior);
  return a && a.text === b?.text && a.anchors === b.anchors ? a.text.length + 1 : 0;
}

export function ReadingAnnualExplanation({ conclusion, index, periodLabel, preceding, part }: Props) {
  const text = conclusion.evidence.annualExplanation;
  const words = useMemo(() => index ? readAnnualWordEvidence(index, conclusion) : [], [index, conclusion]);
  const [selection, setSelection] = useState<{ start: number; text: string } | null>(null);
  const sourceButton = useRef<HTMLButtonElement | null>(null);
  const active = selection && selection.text === text ? words.find(word => word.start === selection.start) : undefined;

  useLayoutEffect(() => {
    if (active || !sourceButton.current) return;
    const button = sourceButton.current;
    sourceButton.current = null;
    setSelection(null);
    if (button.isConnected) {
      button.focus({ preventScroll: true });
      const bounds = button.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > window.innerHeight) button.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [active]);

  if (!text) return null;
  const checks = part && words.length && conclusion.domain === "relationship" && conclusion.origin === "calculated"
    ? checkRanges(text, words) : [];
  if (part === "checks" && !checks.length) return null;
  // An unchanged natal pattern is already available under the evidence
  // disclosure. For consecutive quiet years keep only the current comparison.
  if (part === "reading" && checks.length && index && conclusion.scope.year && conclusion.domain === "relationship"
    && conclusion.evidence.support.includes("no annual trigger; monthly triggers remain independent")) {
    const previous = index.conclusions.find(row => row.domain === conclusion.domain && row.scope.level === "year"
      && row.scope.branchId === conclusion.scope.branchId && row.scope.year === conclusion.scope.year! - 1
      && row.scope.endExclusiveInstant === conclusion.scope.startInstant
      && row.evidence.support.includes("no annual trigger; monthly triggers remain independent"));
    const pair = words.find(w => w.word[1] === "与" && w.marks.some(mark => mark.position === "annual"));
    const ganZhi = conclusion.evidence.annualWords?.yearGanZhi;
    if (pair && ganZhi && commonBirthLength(conclusion, previous)) return <p className="reading-annual-explanation">
      {periodLabel && <small>{periodLabel}</small>}流年{ganZhi}，年支“{ganZhi[1]}”与日支“{pair.word[0]}”没有形成六合或六冲。相同的出生盘特点可在下方依据里核对。
    </p>;
  }
  const pieces: ReactNode[] = [];
  const passage = (start: number, end: number) => {
    if (end <= start) return;
    let offset = start;
    for (const word of words) {
      if (word.start < start || word.end > end) continue;
      pieces.push(text.slice(offset, word.start), <button type="button" key={word.start}
        className="reading-evidence-word" aria-haspopup="dialog" onClick={event => {
          sourceButton.current = event.currentTarget;
          setSelection({ start: word.start, text });
        }}>{text.slice(word.start, word.end)}</button>);
      offset = word.end;
    }
    pieces.push(text.slice(offset, end));
  };
  if (part === "checks") passage(0, text.length);
  else {
    let offset = commonBirthLength(conclusion, preceding);
    for (const [start, end] of checks) {
      passage(offset, start);
      offset = end;
    }
    passage(offset, text.length);
  }
  return <>
    <p className={part === "checks" ? "reading-annual-check" : "reading-annual-explanation"}>{periodLabel && <small>{periodLabel}</small>}{pieces}</p>
    {active && <ReadingPillarEvidence evidence={active} onReturn={() => setSelection(null)} />}
  </>;
}
