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

const work: Record<string, [habit: string, question: string]> = {
  正财: ["先约定成果和交期，再动手", "做完的部分，谁来验收"], 偏财: ["给临时合作留点余地", "临时有事找上门，手头能腾出空吗"],
  正官: ["先弄明白谁负责哪一步", "交完东西，后续也得由你负责吗"], 七杀: ["先处理最紧迫的难题", "临时接到急事，原来的期限能挪吗"],
  正印: ["先找一份通过验收的样稿", "哪一步要等人确认才能往下做"], 偏印: ["给不常见的难题另找办法", "拿手的办法遇到新要求，还能省下哪一步"],
  食神: ["把一件事练到每次都能做好", "再接一批同样的活，还能照样做好吗"], 伤官: ["试着改掉最费工的一步", "改过的做法，能通过原来的验收吗"],
  比肩: ["留一部分给自己独立完成", "和人分工，哪部分能自己拿主意"], 劫财: ["先和搭档分好各自的任务", "两人合做，谁来接手收尾的部分"]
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
  const trait = `月干${stem}是${god}。你习惯${work[god][0]}吗？`;
  const clash = anchors.find(a => a.position === "annual" && a.part === "branch");
  if (clash) return { trait, change: `${gz}年遇到${clash.word}，可以对照工作安排有没有变动。`,
    basis: [`月柱${chart.month}用来看工作环境。流年的${gz[1]}与月支${chart.month[1]}相冲。`],
    limit: "交接方式或搭档变化也算调整，不能单凭这点断定会换工作。" };
  const actors = actorsFor(anchors);
  const first = actors[0], second = actors[1];
  if (!first || !work[first.word] || (second && !work[second.word])) return null;
  if (allocationOnly(item, first)) return { trait, change: `${gz}年看${first.word}。接下任务时，人手和工具都能跟上吗？`,
    basis: actors.map(a => actorLine(day, gz, a)), limit: "这里看完成工作需要哪些支持，不能凭它断定业务会增加。" };
  const limit = item.evidence.facts.includes("同时保留较长期的压力背景，不能只读眼前有利作用。")
    ? "原有的压力还在。即使眼前有机会，也要看手头的事情能否腾开。"
    : second ? `还要看${second.word}。${work[second.word]![1]}？`
    : item.direction === "unknown" || item.direction === "neutral" ? "这里能看出要核对的事情，还判断不了进展是否顺利。"
    : first.word === "正官" ? "即使多担了责任，有多少事能自己拍板，还得看实际授权。"
    : first.word === "七杀" ? "安排紧不紧，还取决于期限和有没有人能分担。"
    : item.direction === "mixed" || item.evidence.facts.some(f => f.startsWith("同时有牵制"))
      ? "有能用上的条件，也有牵制，不能只凭这一处判断成败。"
      : "事情能不能做成，还要看对方的要求和手头能用的条件。";
  return { trait, change: `${gz}年看${first.word}。${work[first.word][1]}？`,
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
    const question = a === "正官" || a === "七杀" ? "如果多担一份责任，报酬也会跟着改吗"
      : a === "食神" || a === "伤官" ? "若能做得更快，报酬按件算还是按工时算"
      : a === "正印" || a === "偏印" ? "若用熟悉的方法省了时间，也省钱了吗"
      : a === "比肩" || a === "劫财" ? "若是一起做事，工钱是怎么分的" : "谈好的数和实际到账的数一样吗";
    return { trait, change: `${gz}年，${question}？`, basis: [`以${day}为日主，流年天干${stem}是${a}，${gz[1]}中本气${hidden}是${b}。`],
      limit: "本段没有足够的进账或开销线索，收入增减仍说不准。" };
  }
  const actors = actorsFor(anchors);
  const first = actors[0];
  if (!first) return null;
  if (allocationOnly(item, first)) return { trait, change: `${gz}年看${first.word}。手里的钱，要先留多少给工具和帮手？`,
    basis: actors.map(a => actorLine(day, gz, a)), limit: "这里的财只用来看资金安排，不能据此判断多赚或多花。" };
  if (!item.evidence.ruleApplications.some(r => r.ruleId === "independent-event-evidence")) return null;
  const peer = actors.find(a => a.word === "劫财" || a.word === "比肩");
  const payment = actors.find(a => a.word === "正财" || a.word === "偏财");
  const preparing = actors.some(a => a.word === "正印" || a.word === "偏印");
  const question = peer && preparing ? "准备东西时谁先垫钱，最后谁分担"
    : peer && payment ? "谈妥的款项，分账后自己能留多少"
    : peer ? peer.word === "比肩" ? "一起做事，多做的部分也另算钱吗" : "合伙的费用和报酬，各自分多少"
    : payment ? payment.word === "正财" ? "约定的报酬，什么时候才算结清" : "临时合作的价钱和成本都定了吗"
    : preparing ? "要先付哪些准备费用，报酬又何时能拿到" : "如果需要返工，多用的材料由谁承担";
  const limit = item.evidence.facts.some(f => f.startsWith("同时有牵制")) ? "同段还有牵制，实际收付要看对方能否按约办到。"
    : first.part === "hidden" && !peer ? "这条线索藏在地支里，只作参考。没有相应安排时可以略过。"
    : peer ? "按工时还是按约定比例分，要看实际约定。"
    : "实际收支还要逐笔核对，单凭这点算不出结余。";
  return { trait, change: `${gz}年看${first.word}。${question}？`, basis: actors.map(a => actorLine(day, gz, a)), limit };
}

function relationship(chart: Chart, gz: string, anchors: Anchor[], item: ReadingConclusion, state: string): Guide {
  const natal = anchors.filter(a => a.position !== "annual" && a.part === "branch" && /[合冲]$/u.test(a.word));
  const contact = (verb: string) => natal.find(a => a.word.endsWith(verb))?.word;
  const link = contact("合"), clash = contact("冲");
  const palace = chart.day[1]!;
  const trait = link && clash ? `出生盘里有${link}和${clash}。两人想法合拍时，时间也能凑到一起吗？`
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
    const change = quiet ? "这一段没有足够的线索判断感情转折。"
      : state === "separated" ? "若有未处理完的事情，需要怎样约定联系的方式和界限？"
      : state === "single" ? conflict ? "刚认识时，双方对联系频率的期待是否一样？" : "如果认识了新朋友，双方都愿意再见面吗？"
      : conflict ? "原来的分工或作息，哪些地方需要两人重新商量？"
      : linked ? "两人商量好的安排，是否都能抽出时间落实？" : "两人最近在哪些事上花的时间更多？";
    const boundary = state === "separated" ? "有联系也不能推断会复合。"
      : state === "single" ? "相识的机会不代表一定会开始一段关系。"
        : "日常安排有变化，不能据此判断感情好坏。";
    return { trait: lens, change: `${gz}年，${change}`,
      basis, limit: (background ? `${background.dayun}大运的${background.word}是长期背景。` : "") + boundary };
  }
  const question = quiet ? "感情是否有转折，线索还不够。"
    : linked && conflict ? "两个人即使都愿意一起做一件事，安排得过来吗？"
    : linked && pair?.word.endsWith("合") ? "若有共同的打算，能一起把时间定下来吗？"
    : linked ? "如果来往更密切，哪些事开始一起拿主意了？"
    : conflict ? "原先约好的事，有没有需要重新商量的地方？"
    : entry ? "若和谁来往多了，彼此是否都愿意多花些时间？" : null;
  if (!question) return null;
  const limit = quiet && background ? `${background.dayun}大运的${background.word}是长期背景，不能算作这年新增的变化。`
    : quiet && natal.length ? "出生盘里的合冲年年都在，不能用它们断定这年有新变化。"
    : quiet ? "单看年度线索，不能排除短期内有新的相识或变化。"
    : background ? `${background.dayun}大运还有${background.word}，彼此的想法或投入未必一致。`
    : item.evidence.facts.some(f => f.startsWith("同时有牵制")) ? "这段也有牵制。能谈到一起，未必就能照着计划走。"
    : conflict ? "有分歧不能推断会分开，还要看双方怎样调整。"
    : "来往和关系确定是两回事，还要看双方的意愿。";
  return { trait, change: `${gz}年，${question}`, basis, limit };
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
