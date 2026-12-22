import { incomeSceneGuide } from "./annual-practice-scenes";
import { expenseTiming } from "./annual-money-display";
import { LunarUtil } from "lunar-typescript";
import { matchesReadingOrigin } from "./local-reading-context";
import { tenGodDerivation } from "./annual-reading-basis";
import { validAnnualWords, type AnnualWords } from "./annual-word-evidence";
import type { LocalAnnualOutlook } from "./local-annual-outlook";
import type { ReadingConclusion, ReadingExplanationIndex } from "./reading-explanation-index";

export interface AnnualPersonalGuide {
  trait: string;
  change: string;
  basis: string[];
  limit: string;
}

type Source = ReadingExplanationIndex["sourceSnapshot"];
type Chart = NonNullable<Source["wordPillars"]>;
type Anchor = AnnualWords["anchors"][number];
type Guide = AnnualPersonalGuide | null;

const columns = { year: "年", month: "月", day: "日", hour: "时", annual: "流年" };
const role = (day: string, stem: string) => LunarUtil.SHI_SHEN[day + stem];

// A second input is useful only for the decade row. Never infer which side
// of a handover is in force from the calendar year or the nearest period.
function decade(source: Source, item: ReadingConclusion, annual: LocalAnnualOutlook, gz: string) {
  const { year, branchId, startInstant: start, endExclusiveInstant: end } = item.scope;
  if (annual.revisionId !== source.revisionId || annual.chartResultHash !== source.chartResultHash) return;
  const years = annual.years.filter(y => y.year === year);
  const row = years[0];
  if (!row || years.length !== 1 || row.yearGanZhi !== gz) return;
  const segments = row.judgmentSegments.filter(s => s.branchId === branchId && s.startInstant === start && s.endExclusiveInstant === end);
  const segment = segments[0];
  if (!segment || segments.length !== 1 || item.stableId !== `${source.revisionId}/year:${branchId}:${year}:${segment.id}:${item.domain}`) return;
  const { sourceBinding, backgroundRefs, interval } = segment.judgment;
  if (interval.startInstant !== start || interval.endExclusiveInstant !== end
    || sourceBinding.revisionId !== source.revisionId || sourceBinding.chartResultHash !== source.chartResultHash
    || sourceBinding.includeHour !== source.includeHour) return;
  const refs = backgroundRefs.filter(ref => ref.nodeType === "dayun");
  if (!refs.length) return null;
  const periods = row.dayunSegments.filter(p => p.direction === branchId && p.startInstant === start && p.endExclusiveInstant === end);
  const luck = periods[0], ref = refs[0]!;
  if (!luck || periods.length !== 1 || refs.length !== 1 || luck.nodeRef.nodeId !== ref.nodeId
    || ref.revisionId !== source.revisionId || ref.chartResultHash !== source.chartResultHash || ref.ruleProfileDigest !== source.ruleProfileDigest
    || luck.sourceStartInstant > luck.startInstant || luck.sourceEndExclusiveInstant < luck.endExclusiveInstant
    || LunarUtil.getJiaZiIndex(luck.ganZhi) < 0 || luck.stemTenGod !== role(source.wordPillars!.day[0]!, luck.ganZhi[0]!)) return;
  return luck;
}

function actorsFor(anchors: Anchor[]) {
  const roles = anchors.filter(a => a.position === "annual" && a.part !== "branch");
  return [...new Map(roles.map(a => [a.word, a])).values()];
}

function actorLine(day: string, gz: string, actor: Anchor) {
  const fact = tenGodDerivation(day, actor.char, actor.word)!;
  const position = actor.part === "stem" ? "流年天干" : `流年${gz[1]}中藏`;
  return `日主${day}，${position}${actor.char}。${fact.relation}，阴阳${fact.yinYang}，所以称${actor.word}。`;
}

const work: Record<string, [habit: string, focus: string]> = {
  正财: ["先约定成果和交期，再动手", "交付之后还要对照验收要求，做完和通过验收可能有时间差"], 偏财: ["给临时合作留点余地", "临时合作可能占用原定的时间，先确认能接下多少"],
  正官: ["先弄明白谁负责哪一步", "重点在职责边界，交付和后续维护可能是两项不同的责任"], 七杀: ["先处理最紧迫的难题", "急事容易挤占原定工期，先排清哪些期限能调整"],
  正印: ["先找一份通过验收的样稿", "指导或批准会影响进度，先确认哪一步需要别人点头"], 偏印: ["给不常见的难题另找办法", "遇到新要求，先小范围试用熟悉的方法，留意适用条件"],
  食神: ["把一件事练到每次都能做好", "重点是稳定交付，再接一批同样的活也要留出检查时间"], 伤官: ["试着改掉最费工的一步", "新做法能否采用，要看它是否满足原来的验收条件"],
  比肩: ["留一部分给自己独立完成", "与人分工时，先划清自己能独立决定的部分"], 劫财: ["先和搭档分好各自的任务", "共同负责的事要把收尾工作也分清，免得互相等着对方处理"]
};

// In these paths the ordinary meaning of a wealth role is explicitly
// superseded by the allocation of resources for the task at hand.
function allocationOnly(item: ReadingConclusion, actor: Anchor) {
  const special = ["wealth-moderates-resource", "wealth-protects-resource", "authority-resource-funding", "food-killing-cost"];
  const key = `${actor.char}${actor.word}/${actor.part === "stem" ? "visible" : "main_hidden"}/`;
  return item.evidence.ruleApplications.some(rule => special.includes(rule.ruleId) && rule.support.some(f => f.startsWith(key)));
}

function career(chart: Chart, gz: string, anchors: Anchor[], item: ReadingConclusion): Guide {
  const day = chart.day[0]!, stem = chart.month[0]!, god = role(day, stem);
  if (!god || !work[god]) return null;
  const trait = `月干${stem}是${god}。平时可以留意自己是否习惯${work[god][0]}。`;
  const clash = anchors.find(a => a.position === "annual" && a.part === "branch");
  if (clash) return { trait, change: `${gz}年遇到${clash.word}，可以对照工作安排有没有变动。`,
    basis: [`月柱${chart.month}用来看工作环境。流年的${gz[1]}与月支${chart.month[1]}相冲。`],
    limit: "交接方式或搭档变化也算调整，不能单凭这点断定会换工作。" };
  const actors = actorsFor(anchors);
  const first = actors[0], second = actors[1];
  if (!first || !work[first.word] || (second && !work[second.word])) return null;
  if (allocationOnly(item, first)) return { trait, change: `${gz}年看${first.word}。能否按时完成，要先看人手和工具是否到位。`,
    basis: actors.map(a => actorLine(day, gz, a)), limit: "这里看完成工作需要哪些支持，不能凭它断定业务会增加。" };
  const limit = item.evidence.facts.includes("同时保留较长期的压力背景，不能只读眼前有利作用。")
    ? "原有的压力还在。即使眼前有机会，也要看手头的事情能否腾开。"
    : second ? `还要看${second.word}。${work[second.word]![1]}。`
    : item.direction === "unknown" || item.direction === "neutral" ? "这里能看出要核对的事情，还判断不了进展是否顺利。"
    : first.word === "正官" ? "即使多担了责任，有多少事能自己拍板，还得看实际授权。"
    : first.word === "七杀" ? "安排紧不紧，还取决于期限和有没有人能分担。"
    : item.direction === "mixed" || item.evidence.facts.some(f => f.startsWith("同时有牵制"))
      ? "有能用上的条件，也有牵制，不能只凭这一处判断成败。"
      : "事情能不能做成，还要看对方的要求和手头能用的条件。";
  return { trait, change: `${gz}年看${first.word}。${work[first.word][1]}。`,
    basis: actors.map(a => actorLine(day, gz, a)), limit };
}

// Only the event selected by the income producer can introduce an expense
// or receipt. In the no-event case the year roles explain the limit itself.
function wealth(chart: Chart, gz: string, anchors: Anchor[], item: ReadingConclusion): Guide {
  const day = chart.day[0]!;
  const visible = (["year", "month", "hour"] as const).flatMap((pos) => {
    const stem = chart[pos]?.[0], god = stem && role(day, stem);
    return god === "正财" || god === "偏财" ? [{ god, label: columns[pos] + "干" + stem + "为" + god }] : [];
  });
  const direct = visible.find(v => v.god === "正财"), extra = visible.find(v => v.god === "偏财");
  const trait = direct && extra ? `${extra.label}，${direct.label}。临时合作和约定报酬要分开算。`
    : direct ? `${direct.label}，可以先从约定好的报酬看起。`
    : extra ? `${extra.label}，可以单看临时合作带来的那份钱。`
    : `日主${day}，年、月、时的天干都没见正财或偏财。单看这里说不准收入来源。`;
  if (item.evidence.support.includes("no specific income event or applicable financial actor")) {
    const stem = gz[0]!, hidden = LunarUtil.ZHI_HIDE_GAN[gz[1]!]![0]!;
    const a = role(day, stem), b = role(day, hidden);
    if (!item.evidence.facts.some(f => f.includes(`天干${stem}是${a}，地支本气${hidden}是${b}`))) return null;
    const hour = anchors.find(m => m.position === "hour" && m.part === "stem");
    const scene = incomeSceneGuide(item.evidence.annualExplanation ?? "");
    const distinction = scene ?? (hour?.word === "伤官" ? "改进做法能省工夫。按件结算和按总价结算，省下的时间价值不同。"
      : hour?.word === "七杀" && (a === "正官" || a === "七杀") ? "临时赶工后仍可能要等验收，结算日期与报酬金额要分开看。"
      : a === "正官" || a === "七杀" ? "职责有变化时，先确认计薪条件有没有一起调整。"
      : a === "食神" || a === "伤官" ? "做得快慢影响工时，能否多得报酬取决于计价方式。"
      : a === "正印" || a === "偏印" ? "准备工作也要计入成本。时间、材料和可以重复使用的工具应分开算。"
      : a === "比肩" || a === "劫财" ? "共同做事时，分担费用和分配报酬是两项不同的约定。"
      : "即使有约定的款项，也缺少能单独说明本年收付的证据。");
    return { trait, change: `${gz}年，${distinction}`, basis: [`以${day}为日主，流年天干${stem}是${a}，${gz[1]}中本气${hidden}是${b}。`, ...(hour ? [`本例另用原局时干${hour.char}（${hour.word}）说明做事的方式。`] : [])],
      limit: "本段没有足够的进账或开销线索，收入增减仍说不准。" };
  }
  const actors = actorsFor(anchors);
  const first = actors[0];
  if (!first) return null;
  if (allocationOnly(item, first)) return { trait, change: `${gz}年看${first.word}。这里看任务的预算，包括工具和人手的费用。`,
    basis: actors.map(a => actorLine(day, gz, a)), limit: "这里的财只用来看资金安排，不能据此判断多赚或多花。" };
  if (!item.evidence.ruleApplications.some(r => r.ruleId === "independent-event-evidence")) return null;
  const peer = actors.find(a => a.word === "劫财" || a.word === "比肩");
  const payment = actors.find(a => a.word === "正财" || a.word === "偏财");
  const preparing = actors.some(a => a.word === "正印" || a.word === "偏印");
  const hiddenPeer = peer?.part === "hidden";
  const shared = peer && (hiddenPeer
    ? peer.word === "比肩" ? "共用物品时，先付款的人未必承担全部费用，重点是最后各自分摊多少。"
      : "共同开销可能需要一方先垫钱，结算时记得把垫款单列。"
    : peer.word === "比肩" ? "共同做事时，即使工作量增加，原来约定的分成比例也未必随之改变。"
      : "合作款到账后，还要扣除合伙人的份额，才能看自己的收入。");
  const spending = payment && expenseTiming(payment.word, payment.part === "hidden");
  const expense = spending && item.evidence.annualExplanation?.includes(spending.detail);
  const focus = shared ?? (expense ? spending!.heading
    : payment ? payment.word === "正财" ? "这里看约定款项的结算时间，到账和净收入增加要分开看。" : "额外合作的报酬，要等条件谈妥并履行后才能计入收入。"
    : preparing ? "先把准备阶段的工具、材料和人手成本算清楚。" : "若有返工，新增的材料费会影响最后的结余。");
  const limit = hiddenPeer ? "分摊比例要看双方的约定，不能从这条线索判断工资会不会增加。"
    : item.evidence.facts.some(f => f.startsWith("同时有牵制")) ? "同段还有牵制，实际收付要看对方能否按约办到。"
    : first.part === "hidden" ? "这条线索藏在地支里，只作参考。没有相应安排时可以略过。"
    : peer ? "按工时还是按约定比例分，要看实际约定。"
    : expense ? "只能提示开支，不能断定回款会延误。" : "实际收支还要逐笔核对，单凭这点算不出结余。";
  return { trait, change: `${gz}年看${first.word}。${focus}`, basis: actors.map(a => actorLine(day, gz, a)), limit };
}

function relationship(chart: Chart, gz: string, anchors: Anchor[], item: ReadingConclusion, state: string): Guide {
  const natal = anchors.filter(a => a.position !== "annual" && a.part === "branch" && /[合冲]$/u.test(a.word));
  const contact = (verb: string) => natal.find(a => a.word.endsWith(verb))?.word;
  const link = contact("合"), clash = contact("冲");
  const palace = chart.day[1]!;
  const trait = link && clash ? `出生盘里有${link}和${clash}。想法合拍时，也要看两人的时间能否凑到一起。`
    : link ? `出生盘里有${link}，可以对照两人平时怎样一起拿主意。`
    : clash ? `出生盘里有${clash}，可以对照彼此的作息怎样磨合。`
    : `日柱${chart.day}，日支${palace}是夫妻宫。这里看相处习惯，不能据此认定已有伴侣。`;
  const pair = anchors.find(a => a.position === "annual" && a.part === "branch");
  const stemContacts = anchors.filter(a => a.part === "stem" && /^[甲乙丙丁戊己庚辛壬癸][合冲]/u.test(a.word));
  const annual = stemContacts.filter(a => !a.dayun);
  const background = stemContacts.find(a => a.dayun);
  const entry = anchors.find(a => a.position === "annual" && a.part === "stem");
  const quiet = item.evidence.support.includes("no annual trigger; monthly triggers remain independent");
  const basis: string[] = [];
  if (pair) basis.push(pair.word.includes("与") ? `流年${gz[1]}与日支${palace}没有六合或六冲。`
    : `这次的${pair.word}取流年${gz[1]}与日支${palace}。`);
  for (const a of annual) basis.push(`流年天干与${columns[a.position]}干相遇，${a.word}。`);
  if (entry) basis.push(actorLine(chart.day[0]!, gz, entry));
  if (!basis.length) return null;
  const linked = pair?.word.endsWith("合") || annual.some(a => a.word[1] === "合");
  const conflict = pair?.word.endsWith("冲") || annual.some(a => a.word[1] === "冲");
  if (quiet && (linked || conflict)) return null;
  if (state !== "unspecified") {
    const natalFact = [link, clash].filter(Boolean).join("和");
    const lens = `日支${palace}是夫妻宫。${natalFact ? "原局有" + natalFact + "，可以对照平时的相处节奏。" : "这里用来对照平时怎样与人相处。"}`;
    const change = quiet ? "没有看到足以判断感情转折的当年线索。"
      : state === "separated" ? "若有未处理的事情，先约定联络方式和各自的界限。"
      : state === "single" ? conflict ? "刚认识时，两人期待的联系频率可能不同。" : "来往是否更密切，可以从双方会不会主动约下次见面看出来。"
      : conflict ? "原来的分工或作息可能需要两人重新商量。"
      : linked ? "共同的安排能否落实，要看两人能否都留出时间。" : "可以留意两人最近在哪些事上花的时间更多。";
    const boundary = state === "separated" ? "有联系也不能推断会复合。"
      : state === "single" ? "相识的机会不代表一定会开始一段关系。"
        : "日常安排有变化，不能据此判断感情好坏。";
    return { trait: lens, change: `${gz}年，${change}`,
      basis, limit: (background ? `${background.dayun}大运的${background.word}是长期背景。` : "") + boundary };
  }
  const focus = quiet ? "没有新增的转折依据，原有相处特点仍可作参考。"
    : linked && conflict ? "两人即使目标相同，落实计划时也可能因时间或分工需要磨合。"
    : linked && pair?.word.endsWith("合") ? "如果有伴，共同的打算可能从各自设想变成一起商量。"
    : linked ? "若彼此来往增多，可以留意哪些事开始一起拿主意。"
    : conflict ? "原先约好的事可能要重新商量，重点是双方能否调整。"
    : entry ? "若与人来往增多，双方是否都主动投入时间更值得留意。" : null;
  if (!focus) return null;
  const limit = quiet && background ? `${background.dayun}大运的${background.word}是长期背景，不能算作这年新增的变化。`
    : quiet && natal.length ? "出生盘里的合冲年年都在，不能用它们断定这年有新变化。"
    : quiet ? "单看年度线索，不能排除短期内有新的相识或变化。"
    : background ? `${background.dayun}大运还有${background.word}，彼此的想法或投入未必一致。`
    : item.evidence.facts.some(f => f.startsWith("同时有牵制")) ? "这段也有牵制。能谈到一起，未必就能照着计划走。"
    : conflict ? "有分歧不能推断会分开，还要看双方怎样调整。"
    : linked ? "愿意一起商量，不能说明双方已经确定了日期或分工。"
    : "来往变多，也还要看双方对这段关系的意愿。";
  return { trait, change: `${gz}年，${focus}`, basis, limit };
}

/** A reading aid only. Never overwrite the producer's verdict, personal
 * wording, report text or snapshot. Other age and life contexts retain
 * their own examples, including periods spanning the 18th birthday. */
export function annualPersonalGuide(index: ReadingExplanationIndex, item: ReadingConclusion, annual?: LocalAnnualOutlook | null): Guide {
  const source = index.sourceSnapshot, chart = source.wordPillars;
  const { year, branchId, startInstant, endExclusiveInstant } = item.scope;
  if (!chart?.hour || !source.includeHour || item.scope.level !== "year" || year === null || !branchId || !startInstant || !endExclusiveInstant
    || !matchesReadingOrigin(source, item) || item.personalTextIds.length || !item.evidence.annualExplanation || !index.conclusions.includes(item)
    || !item.stableId.startsWith(`${source.revisionId}/year:${branchId}:${year}:`) || !item.stableId.endsWith(":" + item.domain)
    || ![source, item].every(s => s.sourceVersions.includes("hakimi.plain-ten-year-reading/0.4.1"))
    || !validAnnualWords(source, item)) return null;
  const rules = item.evidence.ruleApplications;
  const age = rules.find(r => r.ruleId === "age-scope")?.support[0];
  const context = rules.find(r => r.ruleId === "context-scope")?.support[0];
  if (age !== `adult; adult:${startInstant}/${endExclusiveInstant}` || !context) return null;
  const [workState, relationshipState] = context.split("/");
  if (!relationshipState || !["unspecified", "single", "married", "partnered", "separated"].includes(relationshipState)
    || item.domain !== "relationship" && !["unspecified", "employed", "self_employed"].includes(workState!)) return null;
  const gz = LunarUtil.JIA_ZI[((year - 4) % 60 + 60) % 60]!;
  const anchors = item.evidence.annualWords?.anchors ?? [];
  const luck = annual ? decade(source, item, annual, gz) : null;
  if (annual && (luck === undefined || anchors.some(a => a.dayun && a.dayun !== luck?.ganZhi))) return null;
  const guide = item.domain === "career" ? career(chart, gz, anchors, item)
    : item.domain === "wealth" ? wealth(chart, gz, anchors, item)
    : item.domain === "relationship" && source.input.sex !== "unspecified" ? relationship(chart, gz, anchors, item, relationshipState) : null;
  if (guide && luck) {
    const stem = luck.ganZhi[0]!;
    const contrast = stem === gz[0] ? `流年也见${stem}，这个字在大运里已经有了。`
      : stem === chart.day[0] ? `运干与日主同为${stem}，本年另看流年天干${gz[0]}。`
      : `${stem}是这几年的背景，${gz[0]}是本年的天干。`;
    guide.basis.unshift(`${luck.ganZhi}大运，${stem}为${luck.stemTenGod}。${contrast}`);
  }
  return guide;
}
