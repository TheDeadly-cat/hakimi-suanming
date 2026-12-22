import type { LocalAnnualOutlook } from "../lib/local-annual-outlook";
import type { ReadingConclusion, ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { readAnnualLifeHeading } from "../lib/reading-explanation-index";
import { annualPersonalGuide, type AnnualPersonalGuide } from "../lib/annual-personal-guide";
import { comparisonTime } from "../lib/reading-year-comparison";
import type { annualDomainSegments } from "./reading-annual-basis";
import { GuideText } from "./reading-personal-guide";

// Life contexts have their own examples. Never use an adult income or
// relationship interpretation when the stored scope describes a child.
function contextGuide(item: ReadingConclusion, label: string): AnnualPersonalGuide | null {
  const heading = readAnnualLifeHeading(item);
  if (!heading || item.personalTextIds.length || item.origin === "personal") return null;
  const basis = item.evidence.facts.filter(f => !f.startsWith("该领域作用："));
  const school = /学习|活动|用品|家人|同伴|探索|照料/u.test(label);
  const purpose = item.domain === "relationship" ? "把约定说清楚，比猜测对方的想法更有用。"
    : item.domain === "wealth" ? "先分清哪些可以沿用，哪些确实需要添置。"
    : "把原定的安排与后来新增的要求分开看。";
  return {
    trait: school ? `从${label}出发。${purpose}` : `本段结合${label}来读。${purpose}`,
    change: heading,
    basis: basis.length ? basis : [item.evidence.annualExplanation ?? item.text],
    limit: !basis.length ? "这里给出的是日常参考，缺少可以单独判断本年变化的依据。"
      : item.domain === "wealth" ? "需要投入时间或用品，并不等于实际支出一定增加。"
      : item.domain === "career" ? "实际结果还要看时间、准备和能得到的帮助。"
      : "相处方式的变化，不能直接用来判断关系好坏。"
  };
}

export function TopicGuide({ segments, index, annual, label, open, onOpen }: {
  segments: ReturnType<typeof annualDomainSegments>; index: ReadingExplanationIndex;
  annual?: LocalAnnualOutlook | null; label: string; open: boolean; onOpen: (value: boolean) => void;
}) {
  const rows = segments.map(({ period, conclusion }) => {
    const guide = conclusion && (annualPersonalGuide(index, conclusion, annual)
      ?? (["工作","收入","感情"].includes(label) ? null : contextGuide(conclusion, label)));
    return { start: period.startInstant, guide, at: comparisonTime(period.startInstant), year: conclusion?.scope.year };
  });
  if (!rows.length) return <p>这一年缺少分段依据。</p>;
  const first = rows[0]!;
  const common = rows.length > 1 && first.guide && rows.every(({ guide }) =>
    guide && first.guide && guide.trait === first.guide.trait && guide.change === first.guide.change && guide.limit === first.guide.limit);
  if (common && first.guide) return <div>
    <strong>交运前后要点相同</strong>
    <GuideText guide={first.guide} year={first.year ?? null}>
      <details open={open} onToggle={event => {
        if (event.currentTarget.isConnected && event.currentTarget.open !== open) onOpen(event.currentTarget.open);
      }}>
        <summary>判断依据 · 交运前后分段核对</summary>
        {rows.map(({ start, at, guide }) => <section key={start}>
          <strong>{at} 起（北京时间）</strong>
          <ul>{guide!.basis.map((line, n) => <li key={n}>{line}</li>)}</ul>
        </section>)}
      </details>
    </GuideText>
  </div>;
  return <>{rows.map(({ start, year, at, guide }, i) => <div key={start}>
    {rows.length > 1 && <strong>{at} 起（北京时间）</strong>}
    {guide ? <GuideText guide={guide} year={year ?? null} open={open} onOpen={onOpen}
      omitTrait={i > 0 && guide.trait === first.guide?.trait} />
      : <p>这一时段没有单独的{label}说明，请展开正文的「看{label}依据」核对原句。</p>}
  </div>)}</>;
}
