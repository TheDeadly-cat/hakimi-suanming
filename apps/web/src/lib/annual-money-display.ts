import type { AnnualEventTendency } from "./annual-event-tendencies";
import type { BriefReadingYearDomain } from "./brief-reading-report";
import type { OutlookStemAction } from "./local-outlook-judgment";

type MoneyEvent = Pick<AnnualEventTendency, "level" | "counterEvidenceIds">;

function incomeSentence(event: MoneyEvent, actor?: OutlookStemAction): string {
  const direct = actor?.tenGod === "正财";
  const extra = actor?.tenGod === "偏财";
  if (event.level === "weak" || actor?.visibility === "main_hidden") {
    if (direct) return "如果有一笔早就谈好的报酬，可以留意对方什么时候付款。";
    if (extra) return "如果已经接了额外的活，可以留意这笔钱怎么分。";
    return "如果已经谈过钱，可以留意有没有付款的消息。";
  }
  if (direct) return event.counterEvidenceIds.length
    ? "之前做的活有机会结账，拿到钱可能还得等一等。"
    : "之前谈好的报酬，这段时间有机会到账。";
  if (extra) return event.counterEvidenceIds.length
    ? "有机会接点额外的活，能拿到多少钱还得看怎么谈。"
    : "有机会接点额外的活，多挣一笔。";
  return "有一笔钱可能在这段时间谈妥。";
}

function spendingSentence(event: MoneyEvent, actors: readonly OutlookStemAction[], supportOnly: boolean, mentionedDelay: boolean): string {
  const has = (...names: string[]) => actors.some(actor => names.includes(actor.tenGod));
  if (has("比肩", "劫财")) return "跟人合伙做事，可能自己垫得多，最后分得少。";
  if (has("正财", "偏财")) return supportOnly
    ? "多接一件事，可能就得多备一笔钱。"
    : mentionedDelay ? "再碰上临时开销，手头就会紧些。" : "原本该收的钱可能晚到，要是又碰上临时开销，手头会紧些。";
  if (has("正印", "偏印")) return "买工具、找人帮忙，可能要先花一笔钱。";
  if (has("食神", "伤官")) return "有些活可能得返工，再花一笔材料费。";
  if (event.level === "weak") return "先前没收尾的事，可能还要再花点钱。";
  return "这段时间可能有计划外的开销。";
}

export function annualMoneyHeading({ inflow, incomeActor, loss, lossActors, supportOnly, allocationActor }: {
  inflow?: MoneyEvent; incomeActor?: OutlookStemAction; loss?: MoneyEvent;
  lossActors: readonly OutlookStemAction[]; supportOnly: boolean; allocationActor?: OutlookStemAction;
}): string {
  const income = inflow ? incomeSentence(inflow, incomeActor) : "";
  const mentionedDelay = incomeActor?.tenGod === "正财" && incomeActor.visibility === "visible" && inflow?.level !== "weak" && Boolean(inflow?.counterEvidenceIds.length);
  const spending = loss ? spendingSentence(loss, lossActors, supportOnly, mentionedDelay) : "";
  if (income || spending) return income + spending;
  if (supportOnly && allocationActor) {
    if (allocationActor.effect === "assists") return "花在工具或帮手上的钱，这段时间更能派上用场。";
    if (allocationActor.effect === "obstructs" || allocationActor.effect === "mixed") return "手头的钱可能要顾好几件事，得想想先用在哪儿。";
    return "这段主要看手里的钱怎么安排。";
  }
  return "这段没看出收入或开销有什么特别的变化。";
}

// Live wording belongs to this generated domain. Historical reports retain their own text.
type AnnualScope = { year: number | null; branchId: string | null; startInstant: string | null; endExclusiveInstant: string | null };
const binding = (domain: BriefReadingYearDomain, scope: AnnualScope) => JSON.stringify([
  scope.year, scope.branchId, scope.startInstant, scope.endExclusiveInstant, domain.origin, domain.headline, domain.text, domain.sourceSubjects,
]);
const moneyHeadings = new WeakMap<BriefReadingYearDomain, { heading: string; binding: string }>();
export function attachAnnualMoneyHeading(domain: BriefReadingYearDomain, scope: AnnualScope, heading: string): void {
  moneyHeadings.set(domain, { heading, binding: binding(domain, scope) });
}
export function readAnnualMoneyHeading(domain: BriefReadingYearDomain, scope: AnnualScope): string | undefined {
  const entry = moneyHeadings.get(domain);
  return entry && domain.domain === "wealth" && entry.binding === binding(domain, scope) ? entry.heading : undefined;
}
