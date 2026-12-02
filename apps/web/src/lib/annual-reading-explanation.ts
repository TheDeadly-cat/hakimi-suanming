import type { RevisionRecord } from "@hakimi/contracts";
import type { NatalRelationshipFoundation } from "../../../../packages/bazi-interpretation/src/natal-relationship-foundation";
import type { AnnualBasisInput } from "./annual-reading-basis";
import type { AnnualEventTendency } from "./annual-event-tendencies";
import type { LocalReadingAgeStage } from "./local-reading-age-context";
import type { OutlookStemAction } from "./local-outlook-judgment";
import type { AnnualRelationshipTimingSignal } from "./annual-relationship-timing";
import { annualWordScopeKey, finishAnnualExplanation, natalWordPillars, type AnnualWordPart } from "./annual-word-evidence";
import { readNatalStarLookup } from "./natal-relationship-stars";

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

// Signal text names a natal occurrence or an annual actor. Bind only words
// named by that signal's source fields, including repeated hidden positions.
function relationshipSignalParts(signal: AnnualRelationshipTimingSignal, revision: RevisionRecord): AnnualWordPart[] {
  let tail = signal.text;
  const parts: AnnualWordPart[] = [];
  const splitAt = (phrase: string, term: Exclude<AnnualWordPart, string>) => {
    const i = tail.indexOf(phrase + term.word);
    if (i < 0) return;
    parts.push(tail.slice(0, i + phrase.length), term);
    tail = tail.slice(i + phrase.length + term.word.length);
  };
  if (signal.kind === "star_entry" && signal.stem && signal.tenGod) {
    splitAt("透" + signal.stem, { word: signal.tenGod, position: "annual", part: "stem", char: signal.stem });
  } else if (signal.kind === "star_stem_contact" || signal.kind === "hidden_to_visible") {
    for (const position of signal.natalPositions) {
      const pillar = revision.facts.pillars[position];
      const visible = signal.kind === "star_stem_contact";
      const char = visible ? pillar.stem : signal.stem;
      if (!char) continue;
      const word = visible ? pillar.stemTenGod : pillar.branchTenGods[pillar.hiddenStems.indexOf(char)];
      if (!word) continue;
      const mark = { word, position, part: visible ? "stem" as const : "hidden" as const, char };
      splitAt((visible ? "明透" : "藏") + char, mark);
      if (visible && word === "偏财") splitAt("该原字为", mark);
    }
  }
  return [...parts, tail];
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

function quietPartnerStar(input: AnnualBasisInput, foundation?: NatalRelationshipFoundation): string {
  const { timing } = input;
  const lens = timing.lenses.length === 1 ? timing.lenses[0] : undefined;
  const perspective = lens && foundation?.perspectives.find(p => p.id === lens.id);
  const visible = perspective?.occurrences.find(o => o.visibility === "visible" && perspective.primaryTenGods.includes(o.tenGod));
  if (visible && lens && !lens.signals.some(signal => signal.source === "year" && signal.kind === "star_stem_contact")) {
    return `这套读法还看代表伴侣的${branchLabels[visible.position][0]}干${visible.stem}。流年天干${timing.scope.yearGanZhi[0]}与${visible.stem}也没有合或冲。`;
  }
  return "只看这一年的伴侣星，也没有足够的线索说感情会变。";
}

function explainMoneyEvent(event: AnnualEventTendency, actors: OutlookStemAction[], input: AnnualBasisInput) {
  if (!actors.length) return undefined;
  const find = (...gods: string[]) => actors.find(item => gods.includes(item.tenGod));
  let actor: OutlookStemAction | undefined;
  let example: string;
  if (event.category === "money_inflow") {
    actor = actors.find(item => item.visibility === "visible") ?? actors[0];
    if (actor?.tenGod === "正财") example = "正财在这里说的是已经约定的报酬。比如上个月做完一件活，这个月对方验收了才付款。动的是结账的时间，原先谈好的价钱可以一点没变。";
    else if (actor?.tenGod === "偏财") example = "偏财在这里看额外的合作。比如有人找来帮一次忙，要等事情谈妥、说好怎么付钱，才算多了一笔收入。";
    else return undefined;
    if (event.counterEvidenceIds.length) example += "这段还有可能耽搁的地方，谈妥和拿到钱要分开看。";
  } else if (event.category === "money_loss") {
    // The same event can cite several actors. Pair the example with the actor
    // it actually describes, never the first item from another money event.
    if ((actor = find("比肩", "劫财"))) example = `${actor.tenGod}在这里看几个人怎么分担、怎么分钱。比如合做一件事，有人先垫了材料费。最后分账时得把这笔垫款算进去，才能看清自己究竟拿到多少。`;
    else if ((actor = find("正财", "偏财"))) example = "这笔账要看钱何时能用。比如一件事情已经谈妥，款还没收齐，手头却要先备下一笔费用。";
    else if ((actor = find("正印", "偏印"))) example = "印在这里看做事要用的工具、资料或帮手。比如还没收到报酬，得先花钱买工具。这时手头少了一笔，后来能不能赚回来，要等事情做完才知道。";
    else if ((actor = find("食神", "伤官"))) example = "这类字在这里看做出来的东西。比如做完还得再改一次，材料要再买。最后能留多少，得扣掉这笔开销才算得清。";
    else return undefined;
  } else return undefined;
  if (!actor) return undefined;
  const weak = event.level === "weak" || event.category === "money_inflow" && actor.visibility === "main_hidden";
  const scene = example.startsWith(actor.tenGod) ? [actorWord(actor), example.slice(actor.tenGod.length)] : [example];
  return [...describeActor(input.day.stem, input.timing.scope.yearGanZhi, actor), ...scene, weak ? "这只是较弱的线索，要有这样的实际安排才用得上。" : ""];
}

/** Write only from the sources of the sentences selected for this particular interval.
 * Store the result with its conclusion so reopening a report never reinterprets it. */
export function explainAnnualReading(input: AnnualBasisInput, revision: RevisionRecord, age: LocalReadingAgeStage, foundation?: NatalRelationshipFoundation) {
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
  const actor = actions.find((_, n) => references.some(ref => ref.kind === "action" && ref.id === `${axis?.id}:${n}`));
  const printed = [...new Set(sentences.map(sentence => sentence.text.replace(/[。；;]+$/u, "") + "。"))].join("");
  // Both traditional relationship lenses use this same natal day branch. Keep
  // their selected wording separate without assigning one lens's star to the other.
  const printedParts = domain === "relationship" ? printed.split("夫妻宫").flatMap((text, n) => n ? [palaceWord(day.branch), text] : [text]) : [printed];
  // Children and uncertain-age intervals keep the age-specific producer's own examples.
  if (age !== "adult") return actor ? finish([...describeActor(day.stem, yearGanZhi, actor), ...printedParts]) : undefined;
  if (domain === "relationship") {
    const binding = foundation?.sourceBinding;
    const sameChart = binding?.revisionId === revision.id && binding.chartResultHash === revision.manifest.resultHash && binding.includeHour === timing.sourceBinding.includeHour;
    const natal = natalPalaceParts(day, sameChart ? foundation : undefined);
    if (references.some(ref => ref.kind === "scope" && ref.id === `relationship:${segmentId}`) && !timing.triggered && !boundEvents.length) {
      const noAnnualPalace = timing.lenses.length > 0 && timing.lenses.every(lens => !lens.signals.some(signal => signal.source === "year" && signal.kind === "palace_contact"));
      return finish([...natal, ...natalStarParts(revision, timing.sourceBinding.includeHour), ...(noAnnualPalace ? annualPalaceParts(input) : []),
        quietPartnerStar(input, sameChart ? foundation : undefined)]);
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
        meaning.push(...annualPalaceParts(input), "这一段讲到的变化，得从代表伴侣的字来看。");
      }
      const separated = boundEvents.some(event => event.relationshipState === "separated");
      const friction = boundEvents.some(event => event.category === "separation" || event.counterEvidenceIds.length);
      let example = "比如原先偶尔说两句话的两个人，开始更常约着见面。往后怎么走，还得看双方的意思。";
      if (separated) example = "如果两个人已经分开，更贴近生活的理解是还需商量联系或交接的事。联系变多，也不能直接读成复合。";
      else if (signal.relationType === "branch_six_clash" || signal.relationType === "stem_clash") {
        example = "“冲”用在这里，讲的是两边原有的安排有碰到一起的可能。比如一个人想定下来的事，另一个人还想等等。这句话说到要商量，单凭这个字说不到分手。";
      } else if (signal.relationType === "branch_six_combination" || signal.relationType === "stem_five_combination") {
        example = "“合”把两边联系起来。比如两个人本来各有各的安排，今年有件事要一起商量。能不能谈到共同生活，还得看关系已经走到哪一步。";
      }
      if (friction && !separated && (signal.relationType === "branch_six_combination" || signal.relationType === "stem_five_combination")) {
        example += "盘里也留着意见不一的线索，联系多了，想法未必就一样。";
      }
      if (boundEvents.length && boundEvents.every(event => event.level === "weak")) example += "这一段的线索较轻。";
      return finish([...meaning, ...(signal.kind === "palace_contact" ? [] : relationshipSignalParts(signal, revision)), example]);
    }
    return boundEvents.length ? finish(printedParts) : undefined;
  }
  if (domain === "wealth" && boundEvents.length) {
    return finish(boundEvents.flatMap(event => explainMoneyEvent(event, actorsFor(event), input)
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
    if (background.length) background.push("。这些叫财星，年年都在。要说今年多了一笔钱，还得看今年多了什么。");
    const gods = actions.map(action => action.tenGod);
    const thisYear = gods.length && gods.every(god => god === "正官" || god === "七杀")
      ? `到了${yearGanZhi}年，盘里读到的是职责和要求。比如多接一份活，报酬还照旧，也说得通。` : `看${yearGanZhi}年时，要把可能进的钱和可能多花的钱分开查。`;
    return finish([...background, thisYear, "这段没有足够的线索说明进账会增加，或要多出一笔开销。"]);
  }
  if (actor) {
    const opening = describeActor(day.stem, yearGanZhi, actor);
    const role = roleMeanings[actor.tenGod];
    if (domain === "career" && actor.tenGod === "正官" && actor.effect === "obstructs" && !boundEvents.length
      && sentences.length === 1 && sentences[0]!.kind === "caution" && sentences[0]!.ruleIds?.includes("role-official")) {
      return finish([...opening, actorWord(actor), "放到工作里，讲的是谁负责、按什么要求交差。这段盘里，要求多了一层。举个例子，原来做完自己那部分就能交，现在还要替大家核对一遍，多花的工夫就在这里。"]);
    }
    return finish([...opening, ...(role ? ["这里用“", actorWord(actor), `”来谈${role}。`] : []), printed]);
  }
  if (boundEvents.length || references.some(ref => ref.kind === "task_relation" || ref.kind === "rescue")) return finish([printed]);
  return undefined;
}
