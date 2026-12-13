import type { RevisionRecord, TransitNodeRef } from "@hakimi/contracts";
import type { NatalRelationshipFoundation } from "../../../../packages/bazi-interpretation/src/natal-relationship-foundation";
import type { AnnualBasisInput } from "./annual-reading-basis";
import type { AnnualRelationshipTimingSignal } from "./annual-relationship-timing";
import type { ReadingContextRelationship } from "./local-reading-context";

// A scene illustrates the selected reading. It is never an additional event or
// a vote for the likelihood of an event. Keep natal habits out of the yearly verdict.
const sameNode = (a: TransitNodeRef, b: TransitNodeRef) =>
  (Object.keys(a) as (keyof TransitNodeRef)[]).every(k => a[k] === b[k])
  && Object.keys(a).length === Object.keys(b).length;

function selectedEvidence(input: AnnualBasisInput, revision: RevisionRecord, foundation: NatalRelationshipFoundation) {
  const { day, timing, judgment } = input;
  const { scope, lenses } = timing;
  const { pillars } = revision.facts;
  const includeHour = revision.input.timePrecision !== "unknown_hour" && revision.input.timePrecision !== "date_only";
  const lens = lenses.length === 1 ? lenses[0] : undefined;
  const perspective = foundation.perspectives.length === 1 ? foundation.perspectives[0] : undefined;
  if (!lens || !perspective || lens.id !== perspective.id || revision.input.sex === "unspecified"
    || lens.id !== (revision.input.sex === "male" ? "wealth" : "authority")
    || [timing.sourceBinding, foundation.sourceBinding, judgment.sourceBinding].some(b =>
      b.revisionId !== revision.id || b.chartResultHash !== revision.manifest.resultHash || b.includeHour !== includeHour)
    || [timing.sourceBinding, foundation.sourceBinding].some(b => b.sex !== revision.input.sex)
    || timing.coverage !== (includeHour ? "selected_four_pillars" : "hour_excluded")
    || day.ganZhi !== pillars.day.ganZhi || day.branch !== pillars.day.branch || day.stem !== pillars.day.stem
    || foundation.dayPalace.ganZhi !== day.ganZhi || foundation.dayPalace.branch !== day.branch
    || foundation.dayPalace.mainStem !== pillars.day.hiddenStems[0]
    || foundation.dayPalace.mainTenGod !== pillars.day.branchTenGods[0]
    || !sameNode(scope.targetRef, judgment.targetRef) || scope.targetRef.nodeType !== "year"
    || scope.targetRef.revisionId !== revision.id || scope.targetRef.chartResultHash !== revision.manifest.resultHash
    || scope.startInstant !== judgment.interval.startInstant || scope.endExclusiveInstant !== judgment.interval.endExclusiveInstant
    || scope.backgroundRefs.length !== judgment.backgroundRefs.length
    || scope.backgroundRefs.some((ref, i) => !sameNode(ref, judgment.backgroundRefs[i]!))) return;

  const events = input.events.filter(event => event.domain === "relationship");
  const state = events[0]?.relationshipState;
  if (!state || events.some(e => e.relationshipState !== state || e.scope.year !== scope.year
    || e.scope.branchId !== scope.branchId || e.scope.segmentId !== scope.segmentId
    || e.scope.startInstant !== scope.startInstant || e.scope.endExclusiveInstant !== scope.endExclusiveInstant
    || !e.applicableIntervals.some(i => i.startInstant === scope.startInstant && i.endExclusiveInstant === scope.endExclusiveInstant))) return;
  const refs = input.sentences.flatMap(sentence => sentence.sources);
  const bound = events.filter(e => refs.some(r => r.kind === "event" && r.id === e.id));
  const used = (s: AnnualRelationshipTimingSignal, use: "counter" | "support") => bound.some(e =>
    e.evidence.some(row => row.kind === "relationship_signal" && row.use === use && row.origin === s.source
      && row.lensId === lens.id && row.signalId === s.id && row.original === s.text && row.nodeRef && sameNode(row.nodeRef, s.nodeRef)
      && (use === "counter" ? e.counterEvidenceIds : e.supportEvidenceIds).includes(row.id)));
  const active = lens.signals.filter(s => s.source === "year" && lens.triggerSignalIds.includes(s.id)
    && (refs.some(r => r.kind === "relationship_signal" && r.id === lens.id + ":" + s.id) || used(s, "support")));
  const background = lens.signals.filter(s => s.source === "dayun" && used(s, "counter"));
  if (timing.triggered !== Boolean(active.length)) return;
  if (!active.length && (bound.length || !refs.some(r => r.kind === "scope" && r.id === "relationship:" + scope.segmentId))) return;
  for (const signal of [...active, ...background]) {
    if (signal.source === "year" ? signal.ganZhi !== scope.yearGanZhi || !sameNode(signal.nodeRef, scope.targetRef)
      : !scope.backgroundRefs.some(ref => sameNode(ref, signal.nodeRef))) return;
    if (!includeHour && signal.natalPositions.includes("hour")) return;
    if (signal.kind === "star_stem_contact" && !perspective.occurrences.some(o => o.visibility === "visible"
      && o.ganZhi === pillars[o.position].ganZhi && o.stem === pillars[o.position].stem
      && signal.natalOccurrenceIds.includes(o.id) && signal.natalPositions.includes(o.position))) return;
  }
  return { state, active, background, perspective, includeHour };
}

// Everyday examples follow the existing day-palace role themes, not the
// wording of a lucky/unlucky label or an arbitrary choice of synonymous text.
const habits: Record<string, string> = {
  比肩: "两个人都能独自安排好一天，哪件事需要先互相问一句，再各自做决定？",
  劫财: "约好一起办一件事，临时多了人参加，谁来问大家愿意多花多少时间、分摊多少费用？",
  食神: "一起吃顿饭、散个步，这些平常的小事里，哪一件最让人觉得被惦记？",
  伤官: "说出自己的不满时，对方能听出你希望下次具体怎么做吗？",
  正财: "约好每周留出一个晚上，忙起来还能留得住吗？",
  偏财: "有急事时愿意搭把手，平时又愿意把多少时间留给彼此？",
  正印: "对方说今天很累时，最想要的是有人听完，还是有人接手一件事？",
  偏印: "自己已经想好了更合适的办法，对方知道你为什么想换个做法吗？",
  正官: "两个人说好轮流做一件事，哪天轮到的人抽不开身，原来的约定怎么改？",
  七杀: "临时有两件事都得马上办，谁先顶上，谁能在忙过这阵后接手？"
};

function ordinaryLife(revision: RevisionRecord, foundation: NatalRelationshipFoundation, includeHour: boolean, state: ReadingContextRelationship) {
  const contacts = foundation.interactions.filter(i => i.scope === "day_palace" && i.fact.completeness === "binary"
    && i.fact.participants.some(p => p.position === "day") && i.fact.participants.every(p =>
      (includeHour || p.position !== "hour") && p.component === "branch" && revision.facts.pillars[p.position].branch === p.value));
  if (state === "separated") return;
  const joined = contacts.filter(c => c.fact.relationType === "branch_six_combination");
  const opposed = contacts.filter(c => c.fact.relationType === "branch_six_clash");
  if (!joined.length && !opposed.length) {
    // The role inside the day branch can still illustrate a habit. It does
    // not establish a new bond, conflict, partner or event in the chosen year.
    const { branch, mainStem, mainTenGod } = foundation.dayPalace;
    const cue = habits[mainTenGod];
    if (!cue || state === "single") return;
    return `只看平日的相处，日支${branch}里排在第一位的是${mainStem}。` + cue;
  }
  const familyClash = opposed.some(c => c.fact.participants.some(p => p.position === "year"));
  if (state === "single") return joined.length && familyClash
    ? "若有人约你，碰巧和家里原定的事撞了时间，能不能一起找个都方便的日子？"
    : "刚开始接触时，一次没约成，谁会主动再提一个具体的日子？";
  if (familyClash && joined.length) {
    return joined.some(c => c.fact.participants.some(p => p.position === "hour"))
      ? "假如两个人已经商量好假期怎么过，家里又想照老规矩团聚，谁会站出来把两边的时间重新排好？"
      : "就拿过节去哪家来说，即便平常很合拍，遇到两边家里各有安排时，能不能先问彼此的想法再答应？";
  }
  const habit = habits[foundation.dayPalace.mainTenGod];
  return habit ? "从平常相处看，" + habit : undefined;
}

export function relationshipScene(input: AnnualBasisInput, revision: RevisionRecord, foundation?: NatalRelationshipFoundation): string | undefined {
  if (!foundation || input.domain !== "relationship") return;
  const evidence = selectedEvidence(input, revision, foundation);
  if (!evidence) return;
  const { state, active, background, perspective, includeHour } = evidence;
  if (!active.length) return ordinaryLife(revision, foundation, includeHour, state);
  const shared = active.some(s => s.relationType === "branch_six_combination");
  const change = active.some(s => s.relationType === "branch_six_clash");
  const entry = active.find(s => s.kind === "star_entry" && s.relevance === "primary_star");
  const contacts = active.filter(s => s.kind === "star_stem_contact");
  const friction = [...contacts, ...background].filter(s => s.relationType === "stem_clash" || s.relationType === "branch_six_clash");
  const extra = friction.some(s => s.relevance === "related_wealth");
  if (state === "separated") return change || friction.length
    ? "如果还有东西要取回，约好交接以后，是按约办完，还是得为了时间和地点再联系几次？"
    : "若又有联系，谈的是把旧事办完，还是双方都愿意另外约一次见面？";
  if (state === "single") return change || friction.length
    ? "如果刚认识的人临时改约，可以留意对方是主动另约时间，还是就此把话题搁下。"
    : entry ? "如果遇到聊得来的人，散场后谁会再约一次，两个人能不能把下一次见面定下来？"
      : "若有人频繁联系，看看从随口说「改天见」到真的定下哪天见，双方各往前走了哪一步。";
  if (shared && extra) return "比如两个人说好一起出门，临时多一笔开销，谁愿意先垫、回来以后怎么分，彼此想的一样吗？";
  if (shared && friction.length) {
    const locations = new Set(friction.flatMap(s => s.natalPositions));
    if (locations.has("month") && locations.has("hour")) return "拿家务分工打个比方，这周能轮流做的事，等两个人都忙起来，原先的约定还能不能照办？";
    if (state === "married") return "要是商量一起休几天假，谁负责把日子定下来，谁还要和家里核对时间？";
    return "若聊到以后一起生活，听到一句「好啊」，是双方都愿意定日期了，还是有人先答应下来、想等一等？";
  }
  if (change && entry) return "如果彼此有好感，碰到第一次改约，双方会不会一起想办法把见面时间补回来？";
  if (change) {
    const { mainStem, mainTenGod } = foundation.dayPalace;
    if (mainTenGod === "正财") {
      const echo = includeHour && perspective.occurrences.some(o => o.position === "hour" && o.visibility !== "visible"
        && o.stem === mainStem && revision.facts.pillars.hour.hiddenStems.includes(mainStem));
      return echo ? `日支和时支都藏着${mainStem}。假如固定见面的日子得改了，这次怎么补，下个月还能不能按原来的节奏继续？`
        : "比如原本每周都留给彼此的那个晚上临时有事，谁会主动腾出另一个晚上来？";
    }
    return habits[mainTenGod];
  }
  if (contacts.some(s => s.relationType === "stem_five_combination")) {
    if (friction.length) return "若约好一起办件事，聊起来都赞成，真要敲定日期时，两个人能腾出的时间合得上吗？";
    if (contacts.every(s => s.relevance === "related_wealth")) return "如果一起出门，一方先订票、另一方安排住处，事后两人怎么核对开销？";
    return "约好一起做的事，过了最初的热乎劲，两个人还会各自记着、按时去做吗？";
  }
  if (friction.length) return extra ? "临时多帮别人一个忙，原本留给两个人的钱或时间，还够不够用？"
    : "如果一件说好的事反复改期，真正卡住的是时间，还是彼此对这件事的轻重看法不同？";
  if (entry && active.some(s => s.kind === "hidden_to_visible" && s.stem === entry.stem))
    return "比如过去只是顺手照应对方，这回会不会把「我愿意常常这样做」说出口？";
  if (entry && state !== "married" && state !== "partnered") return "若彼此有好感，除了偶尔聊几句，谁会主动提起下一次见面？";
  return shared || entry ? habits[foundation.dayPalace.mainTenGod] : undefined;
}
