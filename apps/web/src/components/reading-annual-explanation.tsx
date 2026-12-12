import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { readAnnualWordEvidence } from "../lib/annual-word-evidence";
import type { ReadingConclusion, ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { ReadingPillarEvidence } from "./reading-pillar-evidence";
import "./reading-annual-explanation.css";

interface Props {
  conclusion: ReadingConclusion;
  index?: ReadingExplanationIndex;
  periodLabel?: string;
  preceding?: ReadingConclusion;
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

export function ReadingAnnualExplanation({ conclusion, index, periodLabel, preceding }: Props) {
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
  const pieces: ReactNode[] = [];
  let offset = commonBirthLength(conclusion, preceding);
  for (const word of words) {
    if (word.end <= offset) continue;
    pieces.push(text.slice(offset, word.start), <button type="button" key={word.start}
      className="reading-evidence-word" aria-haspopup="dialog" onClick={event => {
        sourceButton.current = event.currentTarget;
        setSelection({ start: word.start, text });
      }}>{text.slice(word.start, word.end)}</button>);
    offset = word.end;
  }
  return <>
    <p className="reading-annual-explanation">{periodLabel && <small>{periodLabel}</small>}{pieces}{text.slice(offset)}</p>
    {active && <ReadingPillarEvidence evidence={active} onReturn={() => setSelection(null)} />}
  </>;
}
