import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { readAnnualWordEvidence } from "../lib/annual-word-evidence";
import type { ReadingConclusion, ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { ReadingPillarEvidence } from "./reading-pillar-evidence";
import "./reading-annual-explanation.css";

interface Props {
  conclusion: ReadingConclusion;
  index?: ReadingExplanationIndex;
  periodLabel?: string;
}

export function ReadingAnnualExplanation({ conclusion, index, periodLabel }: Props) {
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
  let offset = 0;
  for (const word of words) {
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
