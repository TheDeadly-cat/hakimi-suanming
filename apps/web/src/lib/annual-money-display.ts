import type { AnnualEventTendency } from "./annual-event-tendencies";
import type { BriefReadingYearDomain } from "./brief-reading-report";
import type { BriefAnnualDomainVerdict } from "./brief-annual-reading";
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

// The same hidden resource can describe a cost paid in advance or a useful
// purchase that still reduces the amount left. Use the actual domain verdict
// alongside the expense evidence, not an unrelated work or income event.
export function preparationExpense(verdict?: BriefAnnualDomainVerdict) {
  if (verdict?.focus === "spending" && verdict.direction === "mixed") return {
    heading: "有些钱花得值，算下来却未必能多挣。",
    detail: "比如请人帮忙，活儿做得快了，算自己能留下多少，还得扣掉付给帮手的钱。"
  };
  if (verdict?.focus === "support_use" && verdict.direction === "pressured") return {
    heading: "报酬还没拿到，可能得先付一笔费用。",
    detail: "比如接下的活要用专门的设备，租金得先付，报酬却要等做完才能拿。"
  };
  return {
    heading: "买工具、找人帮忙，可能要先花一笔钱。",
    detail: "比如添置了一套工具，要做多少活才能把这笔钱挣回来，还得算一算。"
  };
}

/** Keep the same source, visibility and event direction in both the example and its heading.
 * A spending clue alone never says a debtor will pay late. */
export function expenseTiming(god: string, hidden: boolean) {
  if (god === "正财") return hidden
    ? { heading: "若有分期收款，留意每一期要先付的费用。", detail: "例如分两次结算，第一笔只够付材料费，就要把第二笔到账前的开销另列出来。" }
    : { heading: "约定的报酬要扣除自己承担的费用，才能看出结余。", detail: "例如合同只约定了总价，交付的运输费由谁付，会改变这笔钱最后能留下多少。" };
  return hidden
    ? { heading: "若临时参与合作，先分清哪些开支可以报销。", detail: "例如临时替人跑一趟，车费能否报销，要看原来的约定。没有这类合作就不用套用。" }
    : { heading: "额外合作可能要先备一笔启动费用。", detail: "例如临时接一笔订单，得先租设备。把租金和押金分开算，只有租金是最终的开支。" };
}

function spendingSentence(event: MoneyEvent, actors: readonly OutlookStemAction[], supportOnly: boolean,
  mentionedDelay: boolean, verdict?: BriefAnnualDomainVerdict): string {
  const has = (...names: string[]) => actors.some(actor => names.includes(actor.tenGod));
  const shared = sharedExpense(actors);
  if (shared) return shared.heading;
  const payment = actors.find(a => a.tenGod === "正财" || a.tenGod === "偏财");
  if (payment) return supportOnly ? "多接一件事，可能就得多备一笔钱。"
    : mentionedDelay ? "再碰上临时开销，手头就会紧些。" : expenseTiming(payment.tenGod, payment.visibility === "main_hidden").heading;
  if (has("正印", "偏印")) return preparationExpense(verdict).heading;
  if (has("食神", "伤官")) return "有些活可能得返工，再花一笔材料费。";
  if (event.level === "weak") return "先前没收尾的事，可能还要再花点钱。";
  return "这段时间可能有计划外的开销。";
}

export const insufficientMoney = "这段时间会不会多赚或多花，线索还不够。";

export function annualMoneyHeading({ inflow, incomeActor, loss, lossActors, supportOnly, allocationActor, verdict }: {
  inflow?: MoneyEvent; incomeActor?: OutlookStemAction; loss?: MoneyEvent;
  lossActors: readonly OutlookStemAction[]; supportOnly: boolean; allocationActor?: OutlookStemAction; verdict?: BriefAnnualDomainVerdict;
}): string {
  const income = inflow ? incomeSentence(inflow, incomeActor) : "";
  const mentionedDelay = incomeActor?.tenGod === "正财" && incomeActor.visibility === "visible" && inflow?.level !== "weak" && Boolean(inflow?.counterEvidenceIds.length);
  const spending = loss ? spendingSentence(loss, lossActors, supportOnly, mentionedDelay, verdict) : "";
  if (income || spending) return income + spending;
  if (supportOnly && allocationActor) {
    if (allocationActor.effect === "assists") return "花在工具或帮手上的钱，这段时间更能派上用场。";
    if (allocationActor.effect === "obstructs" || allocationActor.effect === "mixed") return "手头的钱可能要顾好几件事，得想想先用在哪儿。";
    return "这段主要看手里的钱怎么安排。";
  }
  return insufficientMoney;
}

// Live wording belongs to this generated domain. Historical reports retain their own text.
type AnnualScope = { year: number | null; branchId: string | null; startInstant: string | null; endExclusiveInstant: string | null };
const binding = (domain: BriefReadingYearDomain, scope: AnnualScope) => JSON.stringify([
  scope.year, scope.branchId, scope.startInstant, scope.endExclusiveInstant, domain.origin, domain.headline, domain.text, domain.sourceSubjects,
  domain.verdict.focus, domain.verdict.direction,
]);
const moneyHeadings = new WeakMap<BriefReadingYearDomain, { heading: string; binding: string }>();
export function attachAnnualMoneyHeading(domain: BriefReadingYearDomain, scope: AnnualScope, heading: string): void {
  moneyHeadings.set(domain, { heading, binding: binding(domain, scope) });
}
export function readAnnualMoneyHeading(domain: BriefReadingYearDomain, scope: AnnualScope): string | undefined {
  const entry = moneyHeadings.get(domain);
  return entry && domain.domain === "wealth" && entry.binding === binding(domain, scope) ? entry.heading : undefined;
}
