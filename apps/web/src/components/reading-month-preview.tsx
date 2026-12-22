import type { ReadingConclusion, ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { buildReadingMonthPreview } from "../lib/reading-month-preview";
import { monthGuidance } from "../lib/reading-month-guidance";
import "./reading-month-preview.css";

export function ReadingMonthPreview({ index, conclusion, full = false, showScope = true }: {
  index: ReadingExplanationIndex; conclusion: ReadingConclusion; full?: boolean; showScope?: boolean;
}) {
  const preview = buildReadingMonthPreview(index, conclusion);
  // Supplementary examples belong to this screen, never the frozen month literal.
  const opening = preview.projectionState === "producer_preview"
    ? monthGuidance(conclusion.domain, preview.domainLabel, preview.meaning).opening : undefined;
  if (full) return <>
    {opening && <p className="reading-month-preview-meaning"><strong>结合日常情况看</strong>　{opening}</p>}
    <p className="reading-explanation-original">{conclusion.text}</p>
    {preview.projectionState === "producer_preview" &&
      <p className="reading-month-preview-condition"><strong>阅读提示</strong>　{preview.condition}</p>}
  </>;
  return <div className="reading-month-preview" data-month-preview-state={preview.projectionState}>
    {showScope && <p className="reading-month-preview-scope">{preview.scopeLabel}</p>}
    <p className="reading-month-preview-domain">{showScope && <strong>{preview.domainLabel}</strong>}<span>{preview.projectionState === "producer_preview"
      ? opening ? "结合日常情况看" : "本月原文提要"
      : preview.projectionState === "personal_original" ? "个人原文" : "原文阅读"}</span></p>
    <p className="reading-month-preview-meaning">{opening ?? preview.meaning}</p>
    <p className="reading-month-preview-condition"><strong>阅读提示</strong>　{preview.condition}</p>
  </div>;
}
