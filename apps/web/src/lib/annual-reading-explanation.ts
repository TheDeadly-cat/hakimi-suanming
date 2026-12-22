import type { RevisionRecord } from "@hakimi/contracts";
import type { NatalRelationshipFoundation } from "../../../../packages/bazi-interpretation/src/natal-relationship-foundation";
import type { AnnualBasisInput } from "./annual-reading-basis";
import type { AnnualEventTendency } from "./annual-event-tendencies";
import type { BriefAnnualDomainVerdict } from "./brief-annual-reading";
import type { LocalReadingAgeStage } from "./local-reading-age-context";
import type { OutlookStemAction } from "./local-outlook-judgment";
import type { AnnualRelationshipTimingSignal } from "./annual-relationship-timing";
import { annualWordScopeKey, finishAnnualExplanation, natalWordPillars, type AnnualWordPart } from "./annual-word-evidence";
import { readNatalStarLookup } from "./natal-relationship-stars";
import { expenseTiming, preparationExpense, sharedExpense } from "./annual-money-display";
import { changedWorkExample, incomeQuestion, inflowExample, practiceFor, workExample } from "./annual-practice-scenes";
import { relationshipScene } from "./annual-relationship-scene";
import type { ReadingContextWork } from "./local-reading-context";

type AnnualReadingInput = AnnualBasisInput & { verdict?: BriefAnnualDomainVerdict; work?: ReadingContextWork };

const roleMeanings: Record<string, string> = {
  "正官": "工作中约定好的职责和考核标准", "七杀": "急着要处理的难题和外来的要求",
  "正印": "学过的方法、有人指点或能拿来参考的材料", "偏印": "专门学的本事和解决难题的新办法",
  "食神": "靠熟悉的手艺把事情做好", "伤官": "表达想法、试着改进原有做法",
  "比肩": "自己拿主意，以及跟别人分工", "劫财": "几个人一起出力时怎么分担、怎么分配",
  "正财": "已经约定的报酬和款项", "偏财": "另外一笔合作或买卖里的报酬"
};

function actorWord(action: Pick<OutlookStemAction, "visibility" | "stem" | "tenGod">): AnnualWordPart {
  return { word: action.tenGod, position: "annual", part: action.visibility === "visible" ? "stem" : "hidden", char: action.stem };
}

function describeActor(day: string, year: string, action: OutlookStemAction): AnnualWordPart[] {
  const opening = action.visibility === "visible" ? `${year}年的天干是${action.stem}，对日主${day}来说叫`
    : `${year}年，地支${year[1]}里主要藏的是${action.stem}。用日主${day}来对照，这个${action.stem}叫`;
  return [opening, actorWord(action), "。"];
}

function palaceWord(branch: string): AnnualWordPart {
  return { word: "夫妻宫", position: "day", part: "branch", char: branch };
}

function partnerContact(signal: AnnualRelationshipTimingSignal, revision: RevisionRecord, alreadyNamed: boolean, sameStem: boolean): AnnualWordPart[] {
  const position = signal.natalPositions[0];
  if (!position || !signal.stem || signal.kind !== "star_stem_contact") return [];
  const { stem, stemTenGod } = revision.facts.pillars[position];
  const source = signal.source === "dayun" ? `${signal.ganZhi}大运` : `${signal.ganZhi}年`;
  const relation = signal.relationType === "stem_clash" ? "冲" : "合";
  const term = { position, part: "stem" as const, char: stem };
  const word = { ...term, word: signal.stem + relation + stem, ...(signal.source === "dayun" ? { dayun: signal.ganZhi } : {}) };
  if (alreadyNamed) return [`再看${source}，`, word, "。"];
  const location = branchLabels[position][0] + "干" + stem;
  return [`${location}是`, { ...term, word: stemTenGod },
    signal.relevance === "primary_star" ? "，这里用它看伴侣。" : "，这里用它看两个人各自的投入。",
    sameStem ? `同一个${signal.stem}遇到${stem}，就是` : `${source}的天干是${signal.stem}，`, word, "。"];
}

function relationshipChanges(signals: AnnualRelationshipTimingSignal[], background: AnnualRelationshipTimingSignal[],
  revision: RevisionRecord, separated: boolean, scene?: string): AnnualWordPart[] {
  const parts: AnnualWordPart[] = [];
  const entry = signals.find(item => item.kind === "star_entry" && item.relevance === "primary_star");
  const appearance = signals.find(item => item.kind === "hidden_to_visible" && item.stem === entry?.stem);
  if (entry?.stem && entry.tenGod) {
    if (appearance) for (const position of appearance.natalPositions) {
      parts.push(`出生时${branchLabels[position]}藏着${entry.stem}，是`,
        { word: entry.tenGod, position, part: "hidden", char: entry.stem }, "。");
    }
    parts.push(`${entry.ganZhi}年的天干${entry.stem}，对日主${revision.facts.pillars.day.stem}来说叫`,
      { word: entry.tenGod, position: "annual", part: "stem", char: entry.stem }, "。这份读法用它看伴侣。");
  }
  const named = new Set<string>();
  let previousContact: AnnualRelationshipTimingSignal | undefined;
  for (const signal of [...signals, ...background]) {
    if (signal.kind === "star_stem_contact") {
      const position = signal.natalPositions[0];
      if (!position) continue;
      if (signal.source === "dayun" && signals.some(item => item.kind === "star_stem_contact" && item.stem === signal.stem
          && item.natalPositions.includes(position) && item.relationType === signal.relationType)) {
        parts.push(`${signal.ganZhi}大运里也有这一对字。`);
        continue;
      }
      const natalStem = revision.facts.pillars[position].stem;
      if (!named.has(position) && entry?.stem === natalStem) {
        parts.push(`出生盘的${branchLabels[position][0]}干也是${natalStem}。`);
        named.add(position);
      }
      const sameStem = previousContact?.source === signal.source && previousContact.ganZhi === signal.ganZhi;
      parts.push(...partnerContact(signal, revision, named.has(position), sameStem));
      previousContact = signal;
      named.add(position);
    } else if (signal.kind === "palace_contact" && signal.source === "dayun") {
      parts.push(`${signal.ganZhi}大运的${signal.ganZhi[1]}也要一起看，它和`, palaceWord(revision.facts.pillars.day.branch),
        `的${revision.facts.pillars.day.branch}相冲。`);
    }
  }
  if (scene) return [...parts, scene];
  const linked = signals.some(item => item.relationType === "branch_six_combination" || item.relationType === "stem_five_combination");
  const conflict = signals.some(item => item.relationType === "branch_six_clash" || item.relationType === "stem_clash") || background.length > 0;
  if (separated) parts.push("如果还有事情没交接完，可能需要再联系对方，光看这些字还谈不上复合。");
  else if (linked && conflict) {
    const palace = signals.some(signal => signal.kind === "palace_contact" && signal.relationType === "branch_six_combination");
    if (palace && background.some(signal => signal.relevance === "related_wealth")) {
      parts.push("两个人有了共同的打算，谁多花些时间、谁多出些钱，还要商量。");
    } else if (palace) parts.push("两个人可能都想把以后的事定下来，只是一个想早点定，另一个还想等等。");
    else if (signals.some(signal => signal.relationType === "branch_six_clash")) {
      parts.push("两个人有了共同打算，原本的作息或见面时间也可能需要重新安排。");
    } else if (signals.some(signal => signal.relationType === "stem_clash")) {
      parts.push("一起出钱出力的事多了，两个人对各自该承担多少，可能想得不一样。");
    } else parts.push("流年的“合”说的是来往增多，大运的“冲”提醒两个人原先的分歧还可能存在。比如都想多见面，却常常凑不到同一天休息。");
  } else if (linked) parts.push("这里的“合”，可以理解为两个人原本各自安排的事情，现在要一起商量了。");
  else if (entry && conflict) parts.push("即使彼此有好感，两个人想把关系推进到哪一步，也可能各有打算。");
  else if (conflict) parts.push("这里的“冲”常用来讲原先的安排需要调整，单看这一点判断不了两个人会不会分开。");
  else if (entry) parts.push("落到日常生活里，可能是跟某个人从偶尔聊几句，到常常见面。");
  return parts;
}

const branchLabels = { year: "年支", month: "月支", day: "日支", hour: "时支" };
const positionOrder = { year: 0, month: 1, day: 2, hour: 3 };

function natalPalaceParts(day: AnnualBasisInput["day"], foundation?: NatalRelationshipFoundation): AnnualWordPart[] {
  const parts: AnnualWordPart[] = [`日柱${day.ganZhi}，下面的“${day.branch}”叫`, palaceWord(day.branch), "。"];
  const contacts = foundation?.interactions.flatMap(({ scope, fact }) => {
    if (scope !== "day_palace" || (fact.relationType !== "branch_six_clash" && fact.relationType !== "branch_six_combination")) return [];
    const other = fact.participants.find(p => p.component === "branch" && p.position !== "day");
    return other ? [{ other, word: day.branch + other.value + (fact.relationType === "branch_six_clash" ? "冲" : "合") }] : [];
  }) ?? [];
  // List the actual positions in chart order, even when two columns contain the same branch.
  contacts.sort((a, b) => positionOrder[a.other.position] - positionOrder[b.other.position]);
  for (const [i, { other, word }] of contacts.entries()) {
    parts.push(i ? "，" : "出生盘里，", { position: other.position, part: "branch", char: other.value, word },
      `对应${branchLabels[other.position]}${other.value}`);
  }
  if (contacts.length) parts.push("。");
  return parts;
}

function natalStarParts(revision: RevisionRecord, includeHour: boolean): AnnualWordPart[] {
  const pillars = natalWordPillars(revision, includeHour);
  const stars = (["桃花", "红艳煞"] as const).map(word => ({ word, ...readNatalStarLookup(word, pillars) }));
  const [peach, red] = stars;
  if (peach?.target && red?.target && !peach.matches.length && !red.matches.length) {
    return ["查本命", { word: peach.word, ...peach.origin }, `要找“${peach.target}”，查`, { word: red.word, ...red.origin },
      `要找“${red.target}”，${includeHour ? "四柱" : "已知三柱"}里都没见到。`];
  }
  const parts: AnnualWordPart[] = [];
  for (const { word, target, origin, matches } of stars) {
    if (!target) continue;
    parts.push(parts.length ? "，" : "", { word, ...origin }, matches.length
      ? `落在${matches.map(m => branchLabels[m.position] + m.char).join("、")}`
      : `要找的“${target}”${includeHour ? "在四柱里" : "在已知三柱里"}没出现`);
  }
  if (parts.length) parts.push("。这两项看的也是出生时的字。");
  return parts;
}

function annualPalaceParts(input: AnnualBasisInput, signal?: AnnualRelationshipTimingSignal): AnnualWordPart[] {
  const { day, timing } = input;
  const { year, yearGanZhi } = timing.scope;
  const branch = yearGanZhi[1]!;
  const relation = signal?.relationType === "branch_six_clash" ? "冲" : signal?.relationType === "branch_six_combination" ? "合" : null;
  const word = relation ? day.branch + branch + relation : day.branch + "与" + branch;
  return [`\n到了${year}年，`, palaceWord(day.branch), `要跟流年的${branch}对照。`,
    { word, position: "annual", part: "branch", char: branch },
    relation ? "，这次用到的是流年地支。" : "没有六合，也没有六冲。"];
}

function quietPartnerStar(input: AnnualBasisInput, foundation?: NatalRelationshipFoundation): AnnualWordPart[] {
  const { timing } = input;
  const lens = timing.lenses.length === 1 ? timing.lenses[0] : undefined;
  const perspective = lens && foundation?.perspectives.find(p => p.id === lens.id);
  const visible = perspective?.occurrences.find(o => o.visibility === "visible" && perspective.primaryTenGods.includes(o.tenGod));
  if (visible && lens && !lens.signals.some(signal => signal.source === "year" && signal.kind === "star_stem_contact")) {
    const location = branchLabels[visible.position][0] + "干" + visible.stem;
    const related = lens.signals.find(s => s.source === "year" && s.kind === "star_entry" && s.relevance === "related_wealth");
    if (related?.tenGod === "偏财" && related.stem && visible.tenGod === "正财") {
      return [`这一年天干${related.stem}是`, { word: related.tenGod, position: "annual", part: "stem", char: related.stem },
        `。看伴侣时，这里用的是${location}这颗`, { word: visible.tenGod, position: visible.position, part: "stem", char: visible.stem },
        "。即使有了生意上的新来往，也不能据此说感情会变。"];
    }
    const parts: AnnualWordPart[] = [`这里用${location}看伴侣。流年天干${timing.scope.yearGanZhi[0]}与${visible.stem}也没有合或冲。`];
    const longTerm = lens.signals.find(s => s.source === "dayun" && s.kind === "star_stem_contact"
      && s.relevance === "primary_star" && s.natalPositions.includes(visible.position));
    if (longTerm?.stem && (longTerm.relationType === "stem_clash" || longTerm.relationType === "stem_five_combination")) {
      const relation = longTerm.relationType === "stem_clash" ? "冲" : "合";
      parts.push({ word: longTerm.stem + relation + visible.stem, position: visible.position,
        part: "stem", char: visible.stem, dayun: longTerm.ganZhi },
        `来自${longTerm.ganZhi}大运，这一步运里年年都有。`);
    }
    return parts;
  }
  return [];
}

function explainMoneyEvent(event: AnnualEventTendency, actors: OutlookStemAction[], input: AnnualReadingInput, practice: ReturnType<typeof practiceFor>) {
  if (!actors.length) return undefined;
  const find = (...gods: string[]) => actors.find(item => gods.includes(item.tenGod));
  let actor: OutlookStemAction | undefined;
  let example: string;
  let link: AnnualWordPart[] = [];
  if (event.category === "money_inflow") {
    actor = actors.find(item => item.visibility === "visible") ?? actors[0];
    const inflow = practice && actor && inflowExample(practice, actor);
    if (inflow) { example = inflow.scene; link = inflow.link; }
    else if (actor?.tenGod === "正财") example = "这里说的是约定好的报酬。比如上个月做完的活，这个月验收后才结账。钱到账了，原来谈好的价钱可以一点没变。";
    else if (actor?.tenGod === "偏财") example = "这里看的是额外的收入。比如熟人介绍了一笔临时生意，谈好报酬、把活做完，才有这笔钱。";
    else return undefined;
    if (event.counterEvidenceIds.length) example += "这段还有可能耽搁的地方，谈妥和拿到钱要分开看。";
  } else if (event.category === "money_loss") {
    // The same event can cite several actors. Pair the example with the actor
    // it actually describes, never the first item from another money event.
    const shared = sharedExpense(actors);
    if (shared) {
      const { actor: peer, preparing, detail } = shared;
      const parts = describeActor(input.day.stem, input.timing.scope.yearGanZhi, peer);
      if (preparing) parts.push(`流年天干${preparing.stem}是`, actorWord(preparing), "，用来看前期准备的花费。");
      if (preparing) parts.push(actorWord(peer), peer.tenGod === "劫财" ? "在这里看合伙时的收支怎么分。" : "在这里看一起做事的人怎样分担。");
      else parts.push(peer.tenGod === "劫财" ? "这里看合伙时的收支怎么分。" : "这里看一起做事的人怎样分担。");
      parts.push(detail);
      return parts;
    }
    if ((actor = find("正财", "偏财"))) example = expenseTiming(actor.tenGod, actor.visibility === "main_hidden").detail;
    else if ((actor = find("正印", "偏印"))) example = "这里的印，指的是做事用的工具、资料或帮手。" + preparationExpense(input.verdict).detail;
    else if ((actor = find("食神", "伤官"))) example = "这类字在这里看做出来的东西。比如做完还得再改一次，材料要再买。最后能留多少，得扣掉这笔开销才算得清。";
    else return undefined;
  } else return undefined;
  if (!actor) return undefined;
  const weak = event.level === "weak" || event.category === "money_inflow" && actor.visibility === "main_hidden";
  return [...describeActor(input.day.stem, input.timing.scope.yearGanZhi, actor), ...link, example, weak ? "如果没有这样的安排，这一项可以略过。" : ""];
}

/** Write only from the sources of the sentences selected for this particular interval.
 * Store the result with its conclusion so reopening a report never reinterprets it. */
export function explainAnnualReading(input: AnnualReadingInput, revision: RevisionRecord, age: LocalReadingAgeStage, foundation?: NatalRelationshipFoundation) {
  const { timing, domain, sentences, judgment, day } = input;
  if (!sentences.length || timing.sourceBinding.revisionId !== revision.id || timing.sourceBinding.chartResultHash !== revision.manifest.resultHash) return undefined;
  if (age === "before_birth") return undefined;
  const { yearGanZhi, segmentId } = timing.scope;
  const finish = (parts: AnnualWordPart[]) => finishAnnualExplanation(parts, yearGanZhi, annualWordScopeKey(timing.sourceBinding, timing.scope, domain));
  const references = sentences.flatMap(sentence => sentence.sources);
  const axis = judgment.axes.find(item => item.axis === "pattern");
  const actions = axis?.stemActions?.items ?? [];
  const boundEvents = input.events.filter(event => event.domain === domain && event.scope.segmentId === segmentId
    && event.scope.year === timing.scope.year && event.scope.branchId === timing.scope.branchId
    && event.scope.startInstant === timing.scope.startInstant && event.scope.endExclusiveInstant === timing.scope.endExclusiveInstant
    && references.some(ref => ref.kind === "event" && ref.id === event.id));
  const actorsFor = (event: AnnualEventTendency) => actions.filter((_, n) => event.evidence.some(e =>
    event.supportEvidenceIds.includes(e.id) && e.kind === "actor" && e.axisId === axis?.id && e.actionIndex === n));
  // The opportunity named first may be a hidden stem. Preserve the order
  // of the selected sentences instead of assuming the visible stem led.
  const namedActors = [...new Set(references.flatMap(ref => ref.kind === "action"
    ? actions.filter((_, n) => ref.id === `${axis?.id}:${n}`) : []))];
  const actor = namedActors[0];
  const printed = [...new Set(sentences.map(sentence => sentence.text.replace(/[。；;]+$/u, "") + "。"))].join("");
  // Both traditional relationship lenses use this same natal day branch. Keep
  // their selected wording separate without assigning one lens's star to the other.
  const printedParts = domain === "relationship" ? printed.split("夫妻宫").flatMap((text, n) => n ? [palaceWord(day.branch), text] : [text]) : [printed];
  // Children and uncertain-age intervals keep the age-specific producer's own examples.
  const personalScene = domain !== "relationship" && input.events.some(event => event.domain === domain
    && ["student", "retired", "caregiving", "seeking_work"].includes(event.workState));
  if (age !== "adult" || personalScene) return actor ? finish([...describeActor(day.stem, yearGanZhi, actor), ...printedParts]) : undefined;
  if (domain === "relationship") {
    const binding = foundation?.sourceBinding;
    const sameChart = binding?.revisionId === revision.id && binding.chartResultHash === revision.manifest.resultHash && binding.includeHour === timing.sourceBinding.includeHour;
    const natal = natalPalaceParts(day, sameChart ? foundation : undefined);
    const scene = relationshipScene(input, revision, foundation);
    if (references.some(ref => ref.kind === "scope" && ref.id === `relationship:${segmentId}`) && !timing.triggered && !boundEvents.length) {
      const noAnnualPalace = timing.lenses.length > 0 && timing.lenses.every(lens => !lens.signals.some(signal => signal.source === "year" && signal.kind === "palace_contact"));
      return finish([...natal, ...natalStarParts(revision, timing.sourceBinding.includeHour), ...(noAnnualPalace ? annualPalaceParts(input) : []),
        ...quietPartnerStar(input, sameChart ? foundation : undefined),
        ...(noAnnualPalace ? [`流年${yearGanZhi}，年支“${yearGanZhi[1]}”与日支“${day.branch}”没有形成六合或六冲。`] : []),
        ...(scene ? [scene] : [])]);
    }
    const activeSignals = timing.lenses.flatMap(lens => lens.signals.filter(signal => signal.source === "year" && lens.triggerSignalIds.includes(signal.id)
      && (references.some(ref => ref.kind === "relationship_signal" && ref.id === `${lens.id}:${signal.id}`)
        || boundEvents.some(event => event.evidence.some(e => event.supportEvidenceIds.includes(e.id) && e.lensId === lens.id && e.signalId === signal.id)))));
    const signal = activeSignals[0];
    if (signal) {
      if (timing.lenses.length !== 1) return finish(printedParts);
      const palace = activeSignals.find(item => item.kind === "palace_contact");
      const meaning: AnnualWordPart[] = [...natal, ...natalStarParts(revision, timing.sourceBinding.includeHour)];
      if (palace) meaning.push(...annualPalaceParts(input, palace));
      else if (timing.lenses[0]?.signals.every(s => s.source !== "year" || s.kind !== "palace_contact")) {
        meaning.push(...annualPalaceParts(input));
      }
      const background = timing.lenses[0]!.signals.filter(item => item.source === "dayun"
        && (item.relationType === "stem_clash" || item.relationType === "branch_six_clash")
        && boundEvents.some(event => event.evidence.some(e => e.origin === "dayun" && e.lensId === timing.lenses[0]!.id
          && e.signalId === item.id && e.original === item.text && event.counterEvidenceIds.includes(e.id))));
      const separated = boundEvents.some(event => event.relationshipState === "separated");
      return finish([...meaning, ...relationshipChanges(activeSignals, background, revision, separated, scene)]);
    }
    return boundEvents.length ? finish(printedParts) : undefined;
  }
  const practice = practiceFor(input, revision, input.work);
  if (domain === "wealth" && boundEvents.length) {
    return finish(boundEvents.flatMap(event => explainMoneyEvent(event, actorsFor(event), input, practice)
      ?? sentences.filter(sentence => sentence.sources.some(ref => ref.kind === "event" && ref.id === event.id)).map(sentence => sentence.text)));
  }
  if (domain === "wealth" && !boundEvents.length && references.some(ref => ref.kind === "scope" && ref.id === "income-events")) {
    const natal = Object.values(revision.facts.pillars).filter(pillar => (timing.sourceBinding.includeHour || pillar.name !== "hour")
      && (pillar.stemTenGod === "正财" || pillar.stemTenGod === "偏财"));
    const background: AnnualWordPart[] = [];
    natal.forEach((pillar, n) => {
      background.push(`${n ? "，" : "出生盘里，"}${pillar.label[0]}干${pillar.stem}是`,
        { word: pillar.stemTenGod, position: pillar.name, part: "stem", char: pillar.stem });
    });
    if (background.length) background.push("。");
    const question = practice && incomeQuestion(practice, actions);
    const gods = actions.map(action => action.tenGod);
    const visible = actions.find(action => action.visibility === "visible");
    const hidden = actions.find(action => action.visibility === "main_hidden");
    if (visible && hidden && gods.every(god => god === "食神" || god === "伤官")) {
      const explanation = finish([`${yearGanZhi}年，天干${visible.stem}是`, actorWord(visible),
        `，地支${yearGanZhi[1]}里藏的${hidden.stem}是`, actorWord(hidden),
        "。这两个字说的是做事的本领，不能单凭它们判断收入增减。",
        ...(question?.basis ?? []), question?.example ?? "比如想到了省时的做法，同样一件活能提早交差，报酬仍按原价算。"]);
      return { ...explanation, moneyQuestion: question?.heading };
    }
    if (question?.boundary) {
      // An annual role with no money event may frame a question, but must
      // not become a new positive signal in year-to-year money comparisons.
      const explanation = finish([...background, ...question.basis, question.example, question.boundary]);
      return { ...explanation, moneyQuestion: question.heading };
    }
    const thisYear = gods.length && gods.every(god => god === "正官" || god === "七杀")
      ? `${yearGanZhi}年主要看工作上的职责。比如多接一份活，报酬还照旧。`
      : `${yearGanZhi}年的线索还不足以判断会多一笔收入，或是添一笔开销。`;
    const subject = visible?.tenGod;
    const focus = subject === "正财" ? "约定款项是否到期，还要核实付款条件。"
      : subject === "偏财" ? "额外合作是否有收入，还要看有没有谈定报酬。"
      : subject === "比肩" || subject === "劫财" ? "共同做事时，费用分摊与报酬分配要分别核对。"
      : subject === "正官" || subject === "七杀" ? "职责和报酬可能按不同条件调整。"
      : subject === "食神" || subject === "伤官" ? "效率变化能否带来收入，要看按时间还是按成果计费。"
      : "添置与学习的投入，不能直接换算成收入。";
    return { ...finish([...background, thisYear]), moneyQuestion: visible ? focus : undefined };
  }
  if (domain === "career" && boundEvents.length) {
    const parts: AnnualWordPart[] = [];
    for (const event of boundEvents) {
      const month = revision.facts.pillars.month;
      const clash = event.category === "job_change" && event.evidence.some(e => event.supportEvidenceIds.includes(e.id)
        && e.kind === "pillar_relation" && e.origin === "year" && e.relationFactId?.startsWith("month:")
        && e.original.includes(`本年${yearGanZhi}与本命月柱${month.ganZhi}构成地支六冲`));
      if (clash) {
        const branch = yearGanZhi[1]!;
        parts.push(`出生时的月柱是${month.ganZhi}，用它看平常的工作环境。${yearGanZhi}年的${branch}和月支${month.branch}相冲，叫`,
          { word: branch + month.branch + "冲", position: "annual", part: "branch", char: branch }, "。");
        if (practice) parts.push(...changedWorkExample(practice));
        else parts.push(event.workState === "self_employed" ? "比如换了合作方，原先约好的做法也得跟着调整。"
          : "比如团队重新分工，哪怕还在原来的单位，手头负责的事也可能换了。");
      } else {
        const source = actorsFor(event)[0];
        if (!source || !roleMeanings[source.tenGod]) {
          parts.push(...sentences.filter(s => s.sources.some(ref => ref.kind === "event" && ref.id === event.id)).map(s => s.text));
          continue;
        }
        const example = practice && workExample(practice, source);
        parts.push(...describeActor(day.stem, yearGanZhi, source));
        if (example) parts.push(...example.basis, example.scene,
          event.category === "promotion" ? "接下更多责任，职务未必跟着变。" : "");
        else parts.push("看工作时，", actorWord(source), `代表${roleMeanings[source.tenGod]}。`,
          event.category === "promotion" ? "比如原来只管自己手头的事，后来还要带着同事一起做。接下更多责任，职务未必跟着变。"
            : "负责的事或交差的要求变了，原来的做法也就要跟着改。");
      }
    }
    if (parts.length) return finish(parts);
  }
  if (actor) {
    const opening = describeActor(day.stem, yearGanZhi, actor);
    const role = roleMeanings[actor.tenGod];
    const example = practice && workExample(practice, actor);
    if (domain === "career" && actor.tenGod === "正官" && actor.effect === "obstructs" && !boundEvents.length
      && sentences.length === 1 && sentences[0]!.kind === "caution" && sentences[0]!.ruleIds?.includes("role-official")) {
      return finish([...opening, "说到工作，", actorWord(actor), "看的是谁负责、按什么要求交差。",
        ...(example ? [...example.basis, example.scene] : ["举个例子，以前只要做好自己那部分，现在可能还要替大家核对一遍。"])]);
    }
    if (domain === "career" && role && namedActors.every(item => roleMeanings[item.tenGod])) {
      const parts: AnnualWordPart[] = [];
      for (const item of namedActors) {
        if (parts.length) parts.push(item.visibility === "visible" ? `再看天干${item.stem}，它是` : `地支${yearGanZhi[1]}里还藏着${item.stem}，它是`);
        else parts.push(...describeActor(day.stem, yearGanZhi, item).slice(0, 1));
        parts.push(actorWord(item), `，这里看的是${roleMeanings[item.tenGod]}。`);
      }
      if (example && !(actor.effect === "assists" && ["伤官", "食神"].includes(actor.tenGod))) parts.push(...example.basis, example.scene);
      else if (actor.tenGod === "七杀" && actor.effect === "obstructs") parts.push("比如临时接手一件急事，原来的事情却一件也没少。");
      else if (actor.tenGod === "正印" && actor.effect === "obstructs") parts.push("比如方案已经交了，还得等负责人点头才能动手。");
      else if (actor.tenGod === "偏印" && actor.effect === "obstructs") parts.push("比如平时能省一道工序，对方这回却要求一步都不能少。");
      else if (actor.visibility === "visible" && actor.effect === "assists" && actor.tenGod === "伤官") {
        parts.push("比如你把三张表合成一张，省了重复填写的工夫。大家愿不愿意改用它，还要看该记的东西有没有漏。");
      } else if (actor.visibility === "visible" && actor.effect === "assists" && actor.tenGod === "食神") {
        parts.push("比如第一批货按时交了，质量也好。对方再有同样的需求，就知道可以找谁了。");
      }
      return finish(parts);
    }
    return finish([...opening, ...(role ? ["这里用“", actorWord(actor), `”来谈${role}。`] : []), printed]);
  }
  if (boundEvents.length || references.some(ref => ref.kind === "task_relation" || ref.kind === "rescue")) return finish([printed]);
  return undefined;
}
