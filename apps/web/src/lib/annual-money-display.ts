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

/** A peer in the branch is a secondary consideration. The stem, when it
 * indicates preparation costs, explains which expenses might be shared. */
export function sharedExpense(actors: readonly OutlookStemAction[]) {
  const peers = actors.filter(actor => actor.tenGod === "比肩" || actor.tenGod === "劫财");
  const actor = peers.find(item => item.visibility === "visible") ?? peers[0];
  if (!actor) return undefined;
  const preparing = actors.find(item => item.visibility === "visible" && (item.tenGod === "正印" || item.tenGod === "偏印"));
  if (actor.visibility === "main_hidden") {
    if (actor.tenGod === "劫财") return {
      actor, preparing, heading: preparing ? "合伙做事，前期的费用可能得先由一方垫付。" : "如果有共同开销，可能要先替别人垫一部分。",
      detail: "比如一起做事，你先垫了材料费，结账时还要把这笔钱算回来。"
    };
    return {
      actor, preparing, heading: preparing ? "如果要添置东西，和别人合用的那一份可能也要分摊。" : "有些费用可能需要和别人分摊。",
      detail: "比如两个人共用一套工具，哪怕买的时候只有一人付款，最后也要看各自出了多少。"
    };
  }
  if (actor.tenGod === "劫财") return {
    actor, heading: "一起挣的钱，分到自己手里的可能比预想的少。",
    detail: "一笔合作款即使如数到账，扣掉合伙人的那份，剩下的才是自己的收入。"
  };
  return {
    actor, heading: "和人一起做事，自己多做的那部分，未必能多拿一份报酬。",
    detail: "比如两个人原先约好平分，后来你多接了几件事，分账却还按原来的约定。"
  };
}

function spendingSentence(event: MoneyEvent, actors: readonly OutlookStemAction[], supportOnly: boolean, mentionedDelay: boolean): string {
  const has = (...names: string[]) => actors.some(actor => names.includes(actor.tenGod));
  const shared = sharedExpense(actors);
  if (shared) return shared.heading;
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
