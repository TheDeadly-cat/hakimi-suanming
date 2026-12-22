import type { ReactNode } from "react";
import type { LocalAnnualOutlook } from "../lib/local-annual-outlook";
import type { ReadingConclusion, ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { annualPersonalGuide, type AnnualPersonalGuide } from "../lib/annual-personal-guide";
import "./reading-personal-guide.css";

interface Props {
  index: ReadingExplanationIndex;
  item: ReadingConclusion;
  annual?: LocalAnnualOutlook | null;
  saved?: boolean;
  period?: string;
  fallback?: ReactNode;
}

export function PersonalGuide({ index, item, annual, saved, period, fallback }: Props) {
  // Never supplement a saved excerpt with today's chart or dates.
  const guide = annualPersonalGuide(index, item, saved ? undefined : annual);
  if (!guide) return fallback ?? null;
  const explanation = <GuideText guide={guide} year={item.scope.year} />;
  if (!saved) return explanation;
  return <details className="reading-guide-saved">
    <summary>用当前版本辅助理解{period && " · " + period}</summary>
    <p>以下说明根据报告中留存的依据整理，保存的原文和导出内容保持不变。</p>
    {explanation}
  </details>;
}

export function GuideText({ guide, year, open, onOpen, omitTrait, children }: {
  guide: AnnualPersonalGuide; year: number | null; open?: boolean; onOpen?: (open: boolean) => void; omitTrait?: boolean; children?: ReactNode;
}) {
  return <div className="reading-personal-guide">
    <dl>
      {!omitTrait && <div><dt>原局特点</dt><dd>{guide.trait}</dd></div>}
      <div><dt>{year} 年变化</dt><dd>{guide.change}</dd></div>
      <div><dt>还不能确定</dt><dd>{guide.limit}</dd></div>
    </dl>
    {children ?? <details open={open} onToggle={event => {
      if (onOpen && event.currentTarget.isConnected && event.currentTarget.open !== open) onOpen(event.currentTarget.open);
    }}>
      <summary>判断依据</summary>
      <ul>{guide.basis.map((line, n) => <li key={n}>{line}</li>)}</ul>
    </details>}
  </div>;
}
