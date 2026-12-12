import type { AnnualRelationshipTiming } from "./annual-relationship-timing";
import type { KeyMonthEventEvidence, KeyMonthEventTendency } from "./key-month-event-tendencies";

export interface MonthRelationshipChart {
  month: string;
  monthGod: string;
  day: string;
  peach: boolean;
  year: AnnualRelationshipTiming;
}

type Lens = NonNullable<KeyMonthEventEvidence["lensId"]>;

// Only facts attached to the selected month's allowed sentences count here.
// For a separation candidate the supporting facts are clashes, not contacts.
function lensContacts(lens: Lens, events: readonly KeyMonthEventTendency[], evidence: readonly KeyMonthEventEvidence[]) {
  const joins = new Set<string>(), clashes = new Set<string>();
  for (const event of events) {
    if (!event.lensIds.includes(lens)) continue;
    const separating = event.category === "separation";
    for (const id of event.supportEvidenceIds) (separating ? clashes : joins).add(id);
    for (const id of event.counterEvidenceIds) (separating ? joins : clashes).add(id);
  }
  const facts = evidence.filter(fact => fact.origin === "month" && fact.lensId === lens);
  const has = (ids: Set<string>, kind: KeyMonthEventEvidence["kind"]) =>
    facts.some(fact => ids.has(fact.id) && fact.kind === kind);
  return {
    entry: has(joins, "star_entry"), starJoin: has(joins, "star_relation"),
    starClash: has(clashes, "star_relation"), palaceJoin: has(joins, "palace_relation"),
    palaceClash: has(clashes, "palace_relation")
  };
}

function describeContacts(contacts: ReturnType<typeof lensContacts>, state: KeyMonthEventTendency["relationshipState"]) {
  const { entry, starJoin, starClash, palaceJoin, palaceClash } = contacts;
  const close = entry || starJoin || palaceJoin;
  const friction = starClash || palaceClash;
  const knownPartner = state === "partnered" || state === "married";
  const couple = knownPartner ? "你们" : state === "single" ? "如果正和谁来往，你们" : "若已有伴侣，两个人";
  if (state === "separated" && friction) return {
    headline: "如果和对方还有事要办，原来的安排可能要改一改。",
    text: "比如什么时候交还东西、以后怎么联系，可能还得再谈一次。"
  };
  if (close && friction) {
    if (palaceClash) return {
      headline: entry && !knownPartner ? "这个月有机会认识聊得来的人，约见面却未必顺利。"
        : `${couple}可能更愿意谈以后的打算，具体安排却未必合拍。`,
      text: "比如两个人都想多见面，一个想趁周末出去走走，另一个却总抽不出空。"
    };
    return {
      headline: `${couple}也许有更多时间在一起，想法却未必一样。`,
      text: "比如已经约好见面，一个想谈谈以后的事，另一个还想慢慢来。"
    };
  }
  if (friction) {
    if (palaceClash && starClash) return {
      headline: `${couple}可能要重新商量平时怎么相处。`,
      text: "原来的安排不容易照旧，两个人对彼此的期待也可能有出入。"
    };
    return palaceClash ? {
      headline: `${couple}原来约好的事可能要改期。`,
      text: "比如原本每周都能见面，近来却要重新凑时间。"
    } : {
      headline: `${couple}在相处上可能有些不合拍。`,
      text: "比如一个人觉得有空再回消息就好，另一个却在等一句准话。"
    };
  }
  if (entry && !knownPartner) return {
    headline: state === "single" ? "这个月有机会认识聊得来的人。" : "如果单身，这个月有机会认识聊得来的人。",
    text: palaceJoin ? "要是已经经常聊天，接下来可能会约着见面。" : "如果正和谁来往，也可能比平时更愿意主动联系。"
  };
  if (palaceJoin && (entry || starJoin)) return {
    headline: `${couple}可能会把之前聊过的打算定下来。`,
    text: "比如一起去哪里、什么时候出发，开始有了具体的日子。"
  };
  if (starJoin) return {
    headline: `${couple}可能会谈起以后怎么相处。`,
    text: "比如各自有什么打算、哪些事想一起做，彼此会了解得更清楚。"
  };
  if (palaceJoin) return {
    headline: `${couple}可能会多些时间在一起。`,
    text: "比如一直凑不齐时间的两个人，这个月终于能约在同一天休息。"
  };
  return null;
}

/** Explain the month independently. A recurring peach branch, an annual
 * contact and an ongoing luck period never create a relationship event. */
export function monthRelationshipProse(chart: MonthRelationshipChart,
  events: readonly KeyMonthEventTendency[], evidence: readonly KeyMonthEventEvidence[]) {
  const { month, day, year, peach, monthGod } = chart;
  const state = events[0]?.relationshipState ?? "unspecified";
  const views = year.lenses.map(lens => ({
    name: lens.id === "wealth" ? "财星" : "官杀",
    words: describeContacts(lensContacts(lens.id, events, evidence), state)
  }));
  const first = views[0]?.words;
  if (views.some(view => view.words?.headline !== first?.headline)) {
    return {
      headline: "两种查法看出的侧重点不同。",
      text: views.map(view => `按${view.name}看，${view.words?.headline ?? "这个月感情上没什么特别的。"}`).join("")
    };
  }
  if (!first) {
    if (events.length) return null;
    const yearPalace = year.lenses.flatMap(lens => lens.signals.filter(signal => signal.source === "year"
      && signal.kind === "palace_contact" && lens.triggerSignalIds.includes(signal.id)))[0];
    const baseline = yearPalace
      ? `今年的“${yearPalace.ganZhi[1]}”和夫妻宫的“${day[1]}”相${yearPalace.relationType === "branch_six_combination" ? "合" : "冲"}，这是全年的情况。`
      : "";
    return {
      headline: peach ? "这个月查得到桃花，感情上却没看出特别的变化。" : "这个月感情上没什么特别的。",
      text: peach
        ? `月支“${month[1]}”年年都会在这个时候出现。再看上面的“${month[0]}”和夫妻宫，单凭这次桃花，还说不上会遇到新的人。`
        : `${baseline}到了${month}月，月干“${month[0]}”对日干“${day[0]}”来说是${monthGod}。单看这个月，没看出两个人的关系会有转折。`
    };
  }
  return first;
}
