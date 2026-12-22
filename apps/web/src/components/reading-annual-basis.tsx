import { useState, type ReactNode } from "react";
import type { MainRouteDomainNote, MainRouteReading } from "../lib/main-route-reading";
import type { ReadingConclusion, ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { ReadingAnnualExplanation } from "./reading-annual-explanation";
import { PersonalGuide } from "./reading-personal-guide";
import { matchesReadingOrigin } from "../lib/local-reading-context";

type Domain = MainRouteDomainNote["domain"];
const labels = { career: "工作", wealth: "收入", relationship: "感情" };
type Sources = Pick<ReadingExplanationIndex, "sources">;
type AnnualModel = Pick<MainRouteReading, "primaryYear" | "selectedBranchId" | "sourceBinding" | "domainNotes" | "stages">;
const readableTime = (time: string) => new Date(Date.parse(time) + 8 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");

type Visibility = { open: boolean; change: (open: boolean) => void };
function BasisDisclosure({ label, children, original = false, visibility }: {
  label: string; children: ReactNode; original?: boolean; visibility?: Visibility;
}) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = visibility?.open ?? localOpen;
  return <details className={original ? "reading-basis-original" : "reading-annual-basis"} open={visibility?.open} onToggle={event => {
    const target = event.currentTarget;
    if (event.target === target && target.isConnected && target.open !== open) (visibility?.change ?? setLocalOpen)(target.open);
  }}>
    <summary>{label}</summary>{open && children}
  </details>;
}

function BasisText({ conclusion, index }: { conclusion: ReadingConclusion; index?: Sources }) {
  const evidence = conclusion.evidence;
  if (conclusion.origin === "personal") return <p>这是保存时采用的个人原文。</p>;
  const facts = evidence.facts.filter(line => !line.startsWith("该领域作用："));
  const rules = evidence.ruleApplications.filter(rule => rule.ruleId !== "age-scope" && rule.ruleId !== "context-scope");
  const distinctFacts = facts.filter(line => !rules.some(rule => rule.support.includes(line)));
  const sourceIds = new Set([...evidence.citations, ...rules.flatMap(rule => rule.sourceIds)]);
  const sources = index?.sources.filter(item => sourceIds.has(item.id)) ?? [];
  // Older reports can have rule evidence but no individual chart facts.
  const historical = !facts.some(line => line !== "同时保留较长期的压力背景，不能只读眼前有利作用。");
  const support = [...new Set(evidence.support)].filter(line => !facts.includes(line) && !rules.some(rule => rule.support.includes(line)));
  return <>
    {(distinctFacts.length ? distinctFacts : facts).map(line => <p key={line}>{line}</p>)}
    {historical && <p>{evidence.support.includes("no specific income event or applicable financial actor")
      ? "保存时没有找到可以单独解释进账或额外开销的线索。这份原文没有再列出逐字对照。"
      : evidence.support.includes("no annual trigger; monthly triggers remain independent")
        ? "保存时没有找到当年独立的婚恋转折线索。这份原文没有再列出逐字对照。"
        : rules.length ? "这份报告保留了当时采用的规则。" : "这份报告没有单独记下这句话用到了哪些字。"}</p>}
    {rules.some(rule => rule.ruleId !== "independent-event-evidence") && <p>用到的规则：{[...new Set(rules.filter(rule => rule.ruleId !== "independent-event-evidence").map(rule => rule.title))].join("、")}。</p>}
    <BasisDisclosure label="核对这段原文和出处" original>
      <p>{conclusion.text}</p>
      {rules.map((rule, i) => <section key={`${rule.ruleId}-${i}`}>
        <h4>{rule.title}</h4><p>{rule.decision}</p>
        {rule.support.length > 0 && <ul>{rule.support.map((line, n) => <li key={n}>{line}</li>)}</ul>}
      </section>)}
      {sources.length ? <section><h4>这套规则参考的出处</h4><ul>{sources.map(source => <li key={source.id}>
        {/^https?:\/\//u.test(source.url) ? <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a> : source.title}
        {source.locator && <> · {source.locator}</>}
      </li>)}</ul></section> : <p>这条解读来自本地排盘规则，记录中没有逐句引用的古籍。</p>}
      {support.length > 0 && <section><h4>原始依据记录</h4><ul>{support.map(line => <li key={line}>{line}</li>)}</ul></section>}
    </BasisDisclosure>
  </>;
}

export function ReadingAnnualBasis({ conclusion, index, label, children, saved }: { conclusion: ReadingConclusion; index?: ReadingExplanationIndex; label?: string; children?: ReactNode; saved?: boolean }) {
  if (conclusion.scope.level !== "year" || !Object.hasOwn(labels, conclusion.domain)) return null;
  return <>
    {conclusion.origin !== "personal" && conclusion.evidence.annualExplanation &&
      <ReadingAnnualExplanation key={conclusion.stableId} conclusion={conclusion} index={index} />}
    {children}
    <BasisDisclosure label={label ?? `看${labels[conclusion.domain as Domain]}依据`} key={`basis-${conclusion.stableId}`}>
      <BasisText conclusion={conclusion} index={index} />
    </BasisDisclosure>
    {saved && index && <PersonalGuide index={index} item={conclusion} saved />}
  </>;
}

export function annualDomainSegments(model: AnnualModel, domain: Domain, index?: ReadingExplanationIndex) {
  const { primaryYear: year, selectedBranchId: branchId, sourceBinding } = model;
  const source = index?.sourceSnapshot;
  const matches = source && source.revisionId === sourceBinding.revisionId && source.caseId === sourceBinding.caseId
    && source.chartResultHash === sourceBinding.chartResultHash && source.includeHour === sourceBinding.includeHour
    && source.ruleProfileDigest === sourceBinding.ruleProfileDigest;
  const periods = model.stages.filter(stage => stage.branchId === branchId).flatMap(stage => stage.yearLinks.filter(link => link.year === year));
  return periods.map(period => {
    const note = model.domainNotes.find(item => item.domain === domain && item.target.year === year && item.target.branchId === branchId
      && item.target.startInstant === period.startInstant && item.target.endExclusiveInstant === period.endExclusiveInstant);
    const conclusion = matches && note ? index.conclusions.find(item => item.stableId === note.conclusionId
      && matchesReadingOrigin(source, item) && item.domain === domain && item.text === note.text && item.scope.level === "year"
      && item.scope.year === year && item.scope.branchId === branchId && item.scope.startInstant === period.startInstant
      && item.scope.endExclusiveInstant === period.endExclusiveInstant) : undefined;
    return { period, conclusion };
  });
}

export function ReadingAnnualDomainBasis({ model, index, domain, label, topicLabel = labels[domain], afterPeriod, brief, saved, visibility }: {
  model: AnnualModel; index?: ReadingExplanationIndex; domain: Domain; label?: string;
  brief?: boolean; saved?: boolean; topicLabel?: string; visibility?: Visibility;
  afterPeriod?: (id: string, label: string) => ReactNode;
}) {
  const { primaryYear: year, selectedBranchId: branchId, sourceBinding } = model;
  const segments = annualDomainSegments(model, domain, index);
  const first = segments[0]?.conclusion;
  const shared = !!first && (saved || !!first.evidence.annualExplanation) && segments.length > 1 && segments.every(({ conclusion }) =>
    conclusion?.text === first.text && conclusion?.evidence.annualExplanation === first.evidence.annualExplanation);
  return <>
    {shared && <p>交运前后，这一项的判断相同。</p>}
    {(shared ? segments.slice(0, 1) : segments).map(({ period, conclusion }) => {
      if (!conclusion) return null;
      const periodLabel = !shared && segments.length > 1
        ? `${readableTime(period.startInstant)} 起，至 ${readableTime(period.endExclusiveInstant)} 前（北京时间）` : undefined;
      if (conclusion.evidence.annualExplanation) return <ReadingAnnualExplanation key={conclusion.stableId}
        conclusion={conclusion} index={index} part={brief ? "reading" : undefined} periodLabel={periodLabel} />;
      // Older excerpts can have a literal conclusion but no separate explanation.
      return (saved || (brief && conclusion.origin !== "personal" && !["工作", "收入", "感情"].includes(topicLabel)))
        && <p className="reading-annual-explanation" key={conclusion.stableId}>
        {periodLabel && <small>{periodLabel}</small>}{conclusion.text}
      </p>;
    })}
    <BasisDisclosure label={label ?? `看${topicLabel}依据`} visibility={visibility} key={`${sourceBinding.revisionId}/${year}/${branchId}/${domain}`}>
      {!segments.length && <p>这份报告没有记下这一年的分段依据。</p>}
      {segments.map(({ period, conclusion }) => <div key={period.startInstant}>
          {segments.length > 1 && <h4>{readableTime(period.startInstant)} 起，至 {readableTime(period.endExclusiveInstant)} 前（北京时间）</h4>}
          {brief && conclusion && domain === "relationship" && <ReadingAnnualExplanation conclusion={conclusion} index={index} part="checks" />}
          {conclusion ? <BasisText conclusion={conclusion} index={index} /> : <p>这份报告没有记下这段的{topicLabel}依据。</p>}
        </div>)}
    </BasisDisclosure>
    {saved && index && segments.map(({ period, conclusion }) => conclusion &&
      <PersonalGuide key={conclusion.stableId} item={conclusion} index={index} saved
        period={segments.length > 1 ? readableTime(period.startInstant) + " 起" : undefined} />)}
    {afterPeriod && segments.map(({ period, conclusion }) => conclusion && afterPeriod(conclusion.stableId,
      topicLabel + (segments.length > 1 ? " · " + readableTime(period.startInstant) + " 起" : "")))}
  </>;
}
