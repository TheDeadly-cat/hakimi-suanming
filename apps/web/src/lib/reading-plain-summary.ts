import { annualReadingOpening, type ReadingConclusion, type ReadingExplanationIndex } from "./reading-explanation-index";
import { frozenPlainConditionText, supportsFrozenPlainConditions } from "./plain-reading-condition";
import { natalPortrait } from "./natal-portrait";

export const PLAIN_READING_CONTENT_VERSION = "hakimi.plain-summary/0.1.5" as const;

/** A display projection only. It never enters or upgrades a saved report contract. */
export interface PlainReadingSummary {
  sourceConclusionId: string;
  sourceRevisionId: string;
  sourceReportVersion: string;
  sourceVersions: string[];
  topic: ReadingConclusion["domain"];
  scope: ReadingConclusion["scope"];
  plainTitle: string;
  explanation: string;
  conditions: string[];
  limitations: string[];
  unknowns: string[];
  observationQuestion: string;
  nextAction: string;
  evidenceRefs: { conclusionId: string; sourceId: string }[];
  ruleRefs: string[];
  glossaryRefs: string[];
  contentVersion: typeof PLAIN_READING_CONTENT_VERSION;
  reviewState: "editorial_draft_not_expert_reviewed";
  projectionState: "mapped" | "original_required" | "personal_original";
}

type RouteCopy = { label: string; meaning: string; career: string; wealth: string };
// Original editorial explanations selected ONLY by an already recorded producer
// choice, never by fuzzy prose matching, a different domain, or a new chart rule.
const routes: Record<string, RouteCopy> = {
  "resource-output": {
    label: "印格泄秀", meaning: "学到的东西，要有机会用出来。比如学会一个办法，能讲给别人听，也能自己动手做一遍。",
    career: "工作里，有没有机会用上学过的本事，比单看学了多少更有意义。",
    wealth: "这份解读看重的是靠本事做事。至于能挣到多少，还得看这门本事有没有人需要。"
  },
  "peer-output-wealth": {
    label: "禄劫用食伤生财", meaning: "做事时往往有自己的主意，也愿意动手，把想法做成别人用得上的东西。",
    career: "和别人一起做事，可以先商量好各自负责哪一部分。比如一个人先做个样子，另一个人试用，再一起改。",
    wealth: "东西做出来以后，还要看有没有人愿意买。如果是几个人一起做，最后拿到多少，也跟怎么分钱有关。"
  },
  "food-wealth": {
    label: "食神生财", meaning: "用熟悉的办法，把一件事一回回做好。做出来的东西有人需要，才有机会换来回报。",
    career: "一次做得好是个开头。往后遇到同样的活儿，还能不能保持这个水准，也很要紧。",
    wealth: "算一算一件东西能挣多少，要扣掉做它的钱，也要算上以后维修、照看的花费。"
  },
  "hurting-wealth": {
    label: "伤官取财", meaning: "遇到不顺手的地方，可能会想换个办法。改过以后有没有用，得让真正用它的人试一试。",
    career: "工作上值得留意的是改办法。比如发现一道手续很费时间，提出改法，再看看同事用起来是否方便。",
    wealth: "新点子有人夸是一回事，有人愿意为它付钱是另一回事。"
  },
  "wealth-food": {
    label: "财格用食伤生财", meaning: "先弄明白别人需要什么，再想怎么把东西做出来。有了目标，手头还得有合适的办法。",
    career: "接下任务时，可以先问清最后要交什么，再看眼下的人手和时间够不够。",
    wealth: "做之前要花多少、做完有没有人要，都影响最后拿到的钱。"
  },
  "official-resource": {
    label: "官印相生", meaning: "事情交到手上，先弄清楚要求。如果有学过的方法，或有人带一带，会更容易知道怎么做。",
    career: "接了一项新职责，还要看有没有人交接、原来学过的东西用不用得上。",
    wealth: "为完成一件事拿到的钱，可能得花在这件事上。能留下多少，要等该付的花费算清。"
  },
  "killings-resource": {
    label: "杀印相生", meaning: "碰上要求特别高的事，有人教、也有机会练，会比一下子全靠自己摸索容易些。",
    career: "难做的活儿，先跟熟手学一遍，再自己试。手上能做到哪一步，要在实际做时才知道。",
    wealth: "得到帮助，有时只是补上原本不够用的钱或人手。收入会不会变，还要另看。"
  },
  "official-wealth": {
    label: "财官相生", meaning: "手头多了人手或经费，也可能多几件要负责的事。两边要放在一起看。",
    career: "接手更大的项目时，除了能用多少人和钱，也要问清最后由谁交差、要做到什么样。",
    wealth: "手里经手的钱多了，可能是要付的费用也多了。自己能留下多少，得扣掉这些花费。"
  },
  "food-killings": {
    label: "食神制杀", meaning: "事情一多，以前用顺手的办法可能帮得上忙。要是这次用不了老办法，就得重新估量难处。",
    career: "赶进度时，可以先看看熟悉的做法这次还能不能用。时间太紧、工具不齐，都会影响结果。",
    wealth: "花出去的钱能不能帮上忙，要看它有没有解决眼前的难处，也要看后面还有哪些费用。"
  },
  "hurting-resource": {
    label: "伤官配印", meaning: "有了不同的想法，会需要把理由讲清楚。先查一查、试一试，再开口，会更有根据。",
    career: "提出新办法时，可以带上例子或试过的结果。别人是否采纳，还要看它能不能解决眼前的问题。",
    wealth: "花钱学东西、做试验，能帮忙弄清一个点子行不行。最后有没有收入，要等它真正用起来。"
  },
  "resource-preservation": {
    label: "印食配合", meaning: "有人帮忙、自己能动手，这两件事各有用处。哪些地方还要请教，哪些已经可以自己试，要分开看。",
    career: "学会的办法，可以先用在一件具体的工作上。碰到自己还不会的部分，再去请教。",
    wealth: "别人帮忙能省些力气。最后能挣多少，还得看做出的东西值多少钱。"
  },
  "resource-wealth": {
    label: "印旺用财", meaning: "有些事已经准备得够久了。把学过的东西拿来试一回，更容易看出哪些准备还需要留着。",
    career: "如果一直在找资料、做准备，可以从手头的一件小事开始试。真用起来，再补缺的东西。",
    wealth: "这里说的是怎样用好手头的东西。实际有没有收入，要看做成了什么、有没有人愿意付钱。"
  },
  "resource_first": {
    label: "伤官财重，以印护身制伤", meaning: "想多做一些事之前，先安顿好已有的事情，看看人手和精力够不够。",
    career: "想接更多活儿，先看原来的工作有没有人搭手。能把眼前的事做好，再考虑加多少。",
    wealth: "多一个机会，也可能要先多花一笔钱。手头能不能负担，值得先算一算。"
  },
  "wealth_first": {
    label: "伤官印重，以财调印", meaning: "如果准备得多、动手得少，可以先用手头已有的东西试一试。真正用得着的帮助仍要留着。",
    career: "草稿、想法已经有了，可以选一件先做出来。做的过程里，会看清哪部分还需要帮忙。",
    wealth: "能把准备好的东西用起来，是这份解读提到的一点。最后能拿到多少钱，还要看实际用处。"
  },
  "official_joint": {
    label: "官格财印分用", meaning: "答应要完成什么，和靠谁、靠什么把它做好，是两件事。手头有经费，也可能还需要有人指点。",
    career: "比如接下一件新工作，经费能买来工具，有经验的同事能教人怎么用。这两种帮助各有用处。",
    wealth: "一笔钱可能要用来完成已答应的事，也可能用来学本事、请人帮忙。两种用途都要算清。"
  },
  "rooted_peer_mixed_authority": {
    label: "禄劫背景，财生官兼带七杀", meaning: "手里多了能用的东西，事情可能更好开展，但同时也可能有好几种要求要顾到。",
    career: "有机会多做一些事时，也要留意有没有几个人同时在提不同的要求。两头都得顾，做起来会辛苦些。",
    wealth: "经手的钱多了，也可能多几笔要付的费用。扣掉这些，才知道自己能留下多少。"
  }
};

const relationshipMeanings: Record<string, string> = {
  比肩: "相处时，两个人都需要有拿主意的空间。哪些事各自决定，哪些一起商量，可以说开。",
  劫财: "两个人一起花钱、一起办事时，哪些算自己的，哪些算共同的，值得先讲清楚。",
  食神: "平常说话舒不舒服，一方开口时另一方有没有回应，是这里看重的地方。",
  伤官: "两个人有不同意见时，能不能把自己的想法和对彼此的期待说清楚，值得留意。",
  正财: "说好的事能不能做到、以后的生活怎么安排，比一次表态更值得留意。",
  偏财: "临时见面和长久的打算是两回事。要看双方有没有为以后做过具体安排。",
  正印: "相处时会在意彼此能不能体谅、照顾对方。亲近的时候，也要给对方留一点自己作主的空间。",
  偏印: "除了谈不谈得来，也要看看彼此能不能理解对方的生活习惯，愿不愿意给对方留些独处的时间。",
  正官: "答应的事由谁来做、做到什么程度，两个人说清楚，相处起来会踏实些。",
  七杀: "当一方的要求让另一方吃不消时，能不能说出来、对方愿不愿意听，是这里看重的事。"
};
const domainTitle: Record<ReadingConclusion["domain"], string> = {
  natal: "平时做事的习惯", career: "工作里的表现", wealth: "收入和开销",
  relationship: "感情里的相处", timing: "这段时间的变化"
};
const domainLimit: Record<ReadingConclusion["domain"], string> = {
  natal: "传统结构分类不表示身体、智力、财富或人生等级，也不证明某件事会发生。",
  career: "这不证明职业、能力高低、就业或升职已经确定。",
  wealth: "这不表示收入金额、投资收益或财产水平已经确定。",
  relationship: "这不证明已经恋爱、必然结婚、分手或复合，也不能代替双方的真实情况。",
  timing: "只解释本条所记时间范围，不据此确定事件日期。"
};
const questions: Record<ReadingConclusion["domain"], string> = {
  natal: "哪些条件与你已知的情况相符，哪些不符或还不知道？",
  career: "你实际经历中的要求、支持与完成过程，有哪些相符或不同？",
  wealth: "你记录的实际投入、支出和回报，与这条描述有什么不同？",
  relationship: "你实际的相处与责任安排，有哪些相符、不同或尚未发生？",
  timing: "这段时间是否有可核对的记录？没有或不符也可以如实记录。"
};
const unique = (items: readonly string[]) => [...new Set(items.filter(Boolean))];
const backgroundPaths = new Set(["peer-background", "wealth-background", "output-background", "official-background", "seven_killings-background", "resource-background"]);

// Deliberate compatibility pins, not imports of the producers' moving current
// constants. A producer change requires review of these editorial templates.
// Verified against natal-reading-rule-application.ts, concrete-natal-prose.ts,
// natal-life-story.ts and natal-adopted-conclusion.ts respectively.
const supportedProducers = {
  provenance: "hakimi.natal-reading-rule-applications/0.1.0",
  concrete: "hakimi.concrete-natal-prose/0.2.0",
  life: "hakimi.natal-life-story/0.3.0",
  adopted: "hakimi.natal-adopted-conclusion/0.2.1"
} as const;

function hasBoundVersions(index: ReadingExplanationIndex, conclusion: ReadingConclusion, versions: readonly string[]) {
  return versions.every(version => conclusion.sourceVersions.includes(version) && index.sourceSnapshot.sourceVersions.includes(version));
}

function compatibleSelection(index: ReadingExplanationIndex, conclusion: ReadingConclusion,
  selector: string, ruleId: string, producerVersion: string): string | undefined {
  if (!hasBoundVersions(index, conclusion, [supportedProducers.provenance, producerVersion])) return undefined;
  const candidates = conclusion.evidence.ruleApplications.filter(rule => rule.provenance?.selector === selector);
  if (candidates.length !== 1) return undefined;
  const rule = candidates[0]!;
  return rule.ruleId === ruleId && rule.provenance?.version === supportedProducers.provenance
    && rule.provenance.producerVersion === producerVersion ? rule.provenance.selection : undefined;
}

function compatibleAdoptedRule(index: ReadingExplanationIndex, conclusion: ReadingConclusion, key: string) {
  // Current adopted conclusions carry their version in the report/statement
  // source lists. Their single rule has no separate provenance envelope.
  if (conclusion.domain !== "natal" || !hasBoundVersions(index, conclusion, [supportedProducers.adopted])
    || conclusion.evidence.ruleApplications.length !== 1) return undefined;
  const rule = conclusion.evidence.ruleApplications[0]!;
  if (rule.provenance) return undefined;
  if (key === "natal:pattern") return rule;
  return key === `natal:use:${rule.ruleId}` && rule.title === conclusion.label && rule.decision === conclusion.text ? rule : undefined;
}

export interface ReadingGlossaryEntry { id: string; term: string; explanation: string }
export const READING_GLOSSARY: readonly ReadingGlossaryEntry[] = [
  ...(["年", "月", "日", "时"] as const).flatMap((name, i) => [
    { id: ["year", "month", "day", "hour"][i] + "-stem", term: name + "干",
      explanation: `${name}柱上面的天干，对应出生${["年份", "月份", "那天", "时辰"][i]}。${name === "日" ? "日干也叫日主，是查十神的起点。" : "把它和日干比较，就能看它在这张盘里对应哪个十神。"}` },
    { id: ["year", "month", "day", "hour"][i] + "-branch", term: name + "支",
      explanation: `${name}柱下面的地支。地支里另有藏干，读某个十神时，要分清它在上面直接写出，还是藏在地支里。` }
  ]),
  { id: "main-hidden", term: "本气", explanation: "地支里藏着的天干中，排在第一位的那个字。这里用它和日干比较，查对应的十神。" },
  { id: "wealth-controls-resource", term: "财克印", explanation: "这张盘把财和印放在一起看。财常借来讲实际需求，印常借来讲学习或帮助。比如急着交东西时，留给自己准备和请教的时间就少了。" },
  { id: "day-master", term: "日主", explanation: "出生日天干的名称，用作传统关系分类的参照点。它不是人格评分。" },
  { id: "ten-gods", term: "十神", explanation: "其他干支与日主之间关系的传统名称，如印、财、官。名称不等于现实中已经有相应的人或事。" },
  { id: "peer", term: "比肩", explanation: "十神中与日主同类的一种关系名称。解读可能讨论自主与共同参与，但不能据此认定某个具体人物或个人能力。" },
  { id: "rob-wealth", term: "劫财", explanation: "十神中与日主同类的一种关系名称，和比肩有阴阳配对的区别。它不是财星，也不表示现实中必然被夺走财物。" },
  { id: "direct-wealth", term: "正财", explanation: "十神中的一种财星关系名称，常用于讨论投入、承接与现实安排。名称不代表固定工资、稳定收益或已经拥有财产。" },
  { id: "indirect-wealth", term: "偏财", explanation: "十神中的另一种财星关系名称，与正财有阴阳配对的区别。不能据它认定横财、投机收益或关系人数。" },
  { id: "direct-resource", term: "正印", explanation: "十神中的一种支持关系名称，解读常关联学习、照顾与理解。是否存在现实帮助，仍要核对具体情况。" },
  { id: "indirect-resource", term: "偏印", explanation: "十神中的另一种支持关系名称，与正印有阴阳配对的区别。名称不证明性格、学历、疾病或某个人的身份。" },
  { id: "direct-official", term: "正官", explanation: "十神中一类约束关系的名称，解读可能讨论规则、责任和承诺。它不等于现实官职，也不能单独确定职业或婚姻。" },
  { id: "seven-killings", term: "七杀", explanation: "十神中另一类约束关系的名称，常与集中要求、承受范围一起解释。名称不表示伤害、灾祸或具体危险必然发生。" },
  { id: "food-god", term: "食神", explanation: "十神中一类由日主生出的关系名称，解读可能讨论表达与产出。名称本身不能证明才能、身体状况或实际成果。" },
  { id: "hurting-official", term: "伤官", explanation: "十神中另一类由日主生出的关系名称，与食神有阴阳配对的区别。不能按字面认定会冒犯他人、损害官职或必然发生冲突。" },
  { id: "month-command", term: "月令", explanation: "出生月份按所用节气规则确定的季节与角色背景，是传统分析的一项依据。它不等于公历自然月，也不能单独决定整份命盘的结论。" },
  { id: "strength", term: "旺衰", explanation: "所采用规则对支持与消耗因素的相对分类。它不表示身体好坏、能力高低或命好不好。" },
  { id: "weak", term: "偏弱", explanation: "当前传统扶抑规则中的相对分类，不是身体弱或能力差。具体为何采用它，要查看本盘的实际依据。" },
  { id: "strong", term: "偏强", explanation: "当前传统扶抑规则中的相对分类，不是身体强或能力高。支持较多也不等于现实结果更好。" },
  { id: "pattern", term: "格局", explanation: "按所选传统规则组织命盘作用关系的方式。名称概括一条解释路径，不是人生等级。" },
  { id: "useful", term: "用神", explanation: "在当前规则与条件下优先考虑的作用或配合。它不等于现实中某种物品、颜色或做法一定有用。" },
  { id: "preferences", term: "喜忌", explanation: "特定规则下对作用配合的取舍。它有前提，不是现实生活里绝对的好坏清单。" },
  { id: "resource", term: "印", explanation: "十神关系的一类名称。解读中常关联支持、学习等主题；是否有现实支持仍须核对实际情况。" },
  { id: "output", term: "食伤", explanation: "食神与伤官的合称，是十神关系分类。表达、产出的解释需要本盘规则和现实条件支持。" },
  { id: "wealth", term: "财", explanation: "十神关系分类的名称，不能把出现财星或财多直接换算成钱多、收入或收益。" },
  { id: "authority", term: "官杀", explanation: "正官与七杀的合称，是传统关系分类。它不能单独证明官职、压力事件或职业结果。" },
  { id: "balance", term: "扶抑", explanation: "当前传统规则对支持与消耗作用作取舍的方法。它不取代格局、季节等各自的条件。" },
  { id: "seasonal", term: "调候", explanation: "传统解释中对季节背景与配合作用的考虑，不是天气预报或健康诊断。" },
  { id: "decade", term: "大运", explanation: "依据出生资料和所选规则划出的较长阶段。顺逆与起止受资料影响，不代表阶段内每件事相同。" },
  { id: "year", term: "流年", explanation: "报告采用的年度范围。具体起止按本报告规则显示，不应自行当作公历一月一日至年底。" },
  { id: "month", term: "节令月", explanation: "按节气分段的月份，起止通常不等于公历自然月。阅读时以本条日期范围为准。" },
  { id: "branch", term: "顺逆", explanation: "大运排列的不同方向。资料不足时会保留多条路径，选择查看不代表确认某条真实。" },
  { id: "hour", term: "时柱", explanation: "依出生时刻和所选时间规则计算的一柱。时刻未知时不能补猜，依赖它的解释也须保留未定。" },
  { id: "source", term: "依据", explanation: "这条解释实际采用的资料、计算事实与规则出处。可追溯不等于现实预测已经被证明。" }
];

const glossaryByTerm = new Map(READING_GLOSSARY.map(entry => [entry.term, entry]));
const glossaryTermPattern = new RegExp([...READING_GLOSSARY].sort((a, b) => b.term.length - a.term.length).map(entry => entry.term).join("|"), "gu");
/** Match whole supported terms first: 劫财 must never add a separate 财 entry. */
export function readingGlossaryEntriesInText(text: string): ReadingGlossaryEntry[] {
  return unique(text.match(glossaryTermPattern) ?? []).map(term => glossaryByTerm.get(term)!);
}

export function buildPlainReadingSummary(index: ReadingExplanationIndex, conclusion: ReadingConclusion): PlainReadingSummary {
  if (!index.conclusions.includes(conclusion) || !conclusion.stableId.startsWith(`${index.sourceSnapshot.revisionId}/`)) {
    throw new Error("白话摘要必须绑定当前索引中的原结论。");
  }
  const key = conclusion.stableId.slice(index.sourceSnapshot.revisionId.length + 1);
  let explanation = "这条还没有白话解读，可以打开原文看。";
  let projectionState: PlainReadingSummary["projectionState"] = "original_required";
  let plainTitle = domainTitle[conclusion.domain];
  const rules = conclusion.evidence.ruleApplications;
  const portrait = conclusion.scope.level === "natal" && conclusion.origin !== "personal" ? natalPortrait(index) : null;
  let observationQuestion = questions[conclusion.domain];
  const canExplainConditions = supportsFrozenPlainConditions(conclusion.sourceVersions)
    && supportsFrozenPlainConditions(index.sourceSnapshot.sourceVersions);
  if (conclusion.origin === "personal") {
    explanation = "这里用的是你保存的个人文字，打开就能读到当时的原话。";
    plainTitle = "你保存的个人理解";
    projectionState = "personal_original";
  } else if (conclusion.scope.level === "natal") {
    const routeSelection = compatibleSelection(index, conclusion, "buildConcreteNatalProse.route", "buildConcreteNatalProse.route", supportedProducers.concrete);
    const route = routeSelection?.startsWith(`${conclusion.domain}/`) ? routes[routeSelection.slice(conclusion.domain.length + 1)] : undefined;
    const relationship = compatibleSelection(index, conclusion, "buildConcreteNatalProse.relationship", "buildConcreteNatalProse.relationship", supportedProducers.concrete);
    const lifeSelection = compatibleSelection(index, conclusion, "buildNatalLifeStory.workWealthParagraphs", "natal-life-domain-projection", supportedProducers.life)?.split("/");
    const adoptedRule = compatibleAdoptedRule(index, conclusion, key);
    if (route && (conclusion.domain === "career" || conclusion.domain === "wealth")) {
      explanation = (conclusion.domain === "career" ? portrait?.career : portrait?.spending) ?? route[conclusion.domain];
      projectionState = "mapped";
    } else if (conclusion.domain === "relationship" && relationship && relationshipMeanings[relationship.split("/")[0]!]) {
      explanation = relationshipMeanings[relationship.split("/")[0]!]!;
      if (relationship.split("/")[1] === "separated") explanation += "资料里写的是已经分开。还有联系，可能只是有事情要办，单凭这一点看不出会不会复合。";
      projectionState = "mapped";
    } else if (key === "natal:pattern") {
      const rule = adoptedRule && routes[adoptedRule.ruleId]?.label === adoptedRule.title ? adoptedRule : undefined;
      const background = adoptedRule && backgroundPaths.has(adoptedRule.ruleId) ? adoptedRule : undefined;
      if (rule) { explanation = portrait?.habit ?? routes[rule.ruleId]!.meaning; projectionState = "mapped"; }
      else if (background) {
        explanation = portrait?.habit ?? "按这份出生资料，暂时说不准平时更习惯哪种做事方式。";
        plainTitle = "做事习惯还说不准"; projectionState = "mapped";
      }
      if (projectionState === "mapped" && portrait) observationQuestion = portrait.question;
    } else if (lifeSelection?.[0] === conclusion.domain && portrait?.title
        && (conclusion.domain === "career" || conclusion.domain === "wealth" && portrait.spending)) {
      plainTitle = conclusion.domain === "career" ? portrait.title : portrait.spendingTitle!;
      explanation = conclusion.domain === "career" ? portrait.career : portrait.spending!;
      projectionState = "mapped";
    } else if ((conclusion.domain === "career" || conclusion.domain === "wealth") && lifeSelection?.[0] === conclusion.domain
      && backgroundPaths.has(lifeSelection[1] ?? "")) {
      explanation = conclusion.domain === "career"
        ? portrait?.career ?? "单看已有的解读，还说不准哪种工作更适合。"
        : "单看已有的解读，还说不准靠什么挣钱、最后能挣多少。";
      plainTitle = conclusion.domain === "career" ? "工作" : "收入";
      projectionState = "mapped";
    } else if (key.startsWith("natal:use:")) {
      plainTitle = "做事时先顾哪一头";
      if (adoptedRule?.ruleId === "support-first") {
        explanation = "先看自己有没有人帮忙、精力够不够，再考虑接更多事、花更多钱。";
        projectionState = "mapped";
      } else if (adoptedRule?.ruleId === "primary-limit") {
        explanation = "这份解读还说不准哪一项最要紧，原文里写了原因。";
        projectionState = "mapped";
      } else if (adoptedRule?.ruleId === "primary") {
        explanation = `原文把“${conclusion.label}”放在前面。它能起什么作用，还要看下面列出的条件。`;
        projectionState = "mapped";
      } else if (adoptedRule?.ruleId === "seasonal") {
        explanation = "这一条只说出生季节在解读里起什么作用，要和前面的判断一起看。";
        projectionState = "mapped";
      }
    }
  }
  if (conclusion.scope.level === "year" && ["career", "wealth", "relationship"].includes(conclusion.domain)) {
    const opening = annualReadingOpening(conclusion);
    explanation = opening.text;
    plainTitle = conclusion.label;
    if (conclusion.origin !== "personal") projectionState = opening.usesOriginal ? "original_required" : "mapped";
  }
  if (projectionState === "original_required") plainTitle = conclusion.label;
  const boundary = domainLimit[conclusion.domain];
  const visibleText = `${conclusion.label} ${explanation} ${conclusion.text}`;
  return {
    sourceConclusionId: conclusion.stableId, sourceRevisionId: index.sourceSnapshot.revisionId,
    sourceReportVersion: index.sourceSnapshot.reportVersion, sourceVersions: [...conclusion.sourceVersions],
    topic: conclusion.domain, scope: { ...conclusion.scope }, plainTitle, explanation,
    conditions: conclusion.origin === "personal" ? [] : unique(rules.flatMap(rule => rule.limitations.map(raw =>
      canExplainConditions ? frozenPlainConditionText(rule.ruleId, raw) : raw))),
    limitations: unique([boundary, ...conclusion.evidence.limits]), unknowns: [...conclusion.evidence.unknowns],
    observationQuestion, nextAction: projectionState === "original_required" ? "查看原文及条件" : "读完整结论与条件",
    evidenceRefs: conclusion.origin === "personal" ? [] : index.citationBindings.filter(binding => binding.conclusionId === conclusion.stableId
      && conclusion.evidence.citations.includes(binding.sourceId)).map(({ conclusionId, sourceId }) => ({ conclusionId, sourceId })),
    ruleRefs: conclusion.origin === "personal" ? [] : rules.map(rule => rule.ruleId),
    glossaryRefs: readingGlossaryEntriesInText(visibleText).map(item => item.id),
    contentVersion: PLAIN_READING_CONTENT_VERSION, reviewState: "editorial_draft_not_expert_reviewed", projectionState
  };
}
