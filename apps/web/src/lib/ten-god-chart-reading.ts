import type { RevisionRecord } from "@hakimi/contracts";
import { LunarUtil } from "lunar-typescript";
import {
  buildTenGodOccurrenceReview, buildTenGodStrengthSensitivityReview, canonicalizeStrengthTenGod, getTenGodPositionEditorial,
  interpretBaziChart, strengthElementForStem, strengthElementLabel, TEN_GOD_NAMES,
  type TenGodName, type TenGodOccurrenceReviewItem, type TenGodStrengthSensitivityItem
} from "@hakimi/bazi-interpretation";
import type { NatalUsefulEntry, NatalUsefulGuidance } from "../../../../packages/bazi-interpretation/src/natal-useful-guidance";
import { tenGodDerivation } from "./annual-reading-basis";
import { tenGodRoleWords as roles } from "./ten-god-role-words";

function locationText(item: TenGodOccurrenceReviewItem): string {
  if (item.source === "visible_stem") return `写在天干上的${item.stem}，称为透干`;
  return `${item.ganZhi.slice(-1)}中藏${item.stem}（${item.source === "hidden_stem_main" ? "本气，排在首位" : `第${item.hiddenStemIndex! + 1}个藏干`}）`;
}

export const TEN_GOD_CHART_UNAVAILABLE = "这份资料的十神位置暂时无法核对。";

const everydayMeaning: Record<TenGodName, string> = {
  比肩: "比肩常拿同伴作比方，比如两个人各自拿主意，也可以一起把活儿干完。",
  劫财: "劫财常用来谈同伴之间的争取和分配，比如合伙做事，收益怎么分。",
  食神: "食神常用来谈一个人熟练的本领，比如会做菜，能把一道菜做得合人胃口。",
  伤官: "伤官常用来谈表达和改进，比如觉得老办法费劲，自己提出一个新做法。",
  正财: "正财常用来谈约定好的收入，比如按月领薪，或做完一件活按约结账。",
  偏财: "偏财常用来谈另外找来的生意，比如熟人介绍了一笔临时合作。",
  正官: "正官常用来谈日常职责，比如一项工作由谁负责、按什么要求交付。",
  七杀: "七杀常用来谈外来的要求，比如交期突然提前，手上的活得重新安排。",
  正印: "正印常用来谈学到的经验和得到的照应，比如第一次做事，有人手把手地教。",
  偏印: "偏印常用来谈独自摸索的学问，比如照常规做不通，又找到一种冷门的办法。"
};

type Position = TenGodOccurrenceReviewItem["position"];
type Pillars = RevisionRecord["facts"]["pillars"];

export interface TenGodSpot {
  key: string;
  position: Position;
  stem: string;
  hiddenIndex: number | null;
  name: TenGodName | "日主";
  title: string;
  location: string;
  derivation: string;
  topic: string;
}

function chartSpot(item: TenGodOccurrenceReviewItem, pillars: Pillars): TenGodSpot {
  const { position, stem, tenGod: name, hiddenStemIndex: hiddenIndex } = item;
  const pillar = pillars[position], day = pillars.day;
  const expectedName = LunarUtil.SHI_SHEN[day.stem + stem];
  const basis = tenGodDerivation(day.stem, stem, name);
  if (!expectedName || canonicalizeStrengthTenGod(expectedName) !== name || !basis) {
    throw new Error(TEN_GOD_CHART_UNAVAILABLE);
  }
  const ordinal = hiddenIndex === null ? "" : `第${hiddenIndex + 1}个藏干`;
  const title = hiddenIndex === null ? `${pillar.label[0]}干${stem} · ${name}` : `${pillar.label[0]}支${pillar.branch}里的${stem} · ${name}`;
  const location = hiddenIndex === null
    ? `${pillar.label}是${pillar.ganZhi}，上面写的“${stem}”就是${pillar.label[0]}干。`
    : `${pillar.label}是${pillar.ganZhi}，${pillar.branch}中藏${pillar.hiddenStems.join("、")}。这里读的是${ordinal}“${stem}”。`;
  return { key: item.contentId, position, stem, hiddenIndex, name, title, location,
    derivation: `日干${day.stem}属${basis.dayNature}，${stem}属${basis.stemNature}。${basis.relation}，阴阳${basis.yinYang}，所以${stem}对${day.stem}叫${name}。`,
    topic: everydayMeaning[name] };
}

function dayMasterSpot(day: Pillars["day"]): TenGodSpot {
  return { key: "day-master", position: "day", stem: day.stem, hiddenIndex: null, name: "日主",
    title: `日干${day.stem} · 日主`,
    location: `日柱是${day.ganZhi}，上面的“${day.stem}”就是日主，读这张盘时用它代表自己。`,
    derivation: `要知道别的字叫什么十神，就把它们的五行和阴阳跟${day.stem}比较。`,
    topic: "" };
}

function balanceReading(name: TenGodName, day: string, direction: TenGodStrengthSensitivityItem): string {
  const relation = direction.factorDirection === "support" ? `${name}给日主${day}添一份力量`
    : ["食神", "伤官"].includes(name) ? `${name}让日主的力量有处可用`
    : ["正官", "七杀"].includes(name) ? `${name}对日主形成约束` : `${name}需要日主花力气去掌管`;
  const effect = direction.effectiveBalanceDirection === "may_restore_balance" ? "比较几种衡量强弱的方法，这一作用都有助于平衡。"
    : direction.effectiveBalanceDirection === "may_amplify_imbalance" ? "比较几种衡量强弱的方法，再增加这股力量，都可能让本来偏重的一边更重。"
    : direction.stability === "direction_sensitive" ? "换一种方法衡量强弱，要不要再加强它，判断就会变。" : "单看日主强弱，还定不下要不要再加强它。";
  return `单从日主强弱看，${relation}。${effect}`;
}

function chartContext(entry: NatalUsefulEntry): string {
  const element = strengthElementLabel(strengthElementForStem(entry.stem));
  if (entry.presence === "hidden_only") return `${entry.stem}只藏在地支里。读这张盘时，可以把它当作背景。`;
  if (entry.presence === "exposed_rooted") return `${entry.stem}直接写在天干上，地支里也有属${element}的藏干，传统说法叫「有根」。`;
  return `${entry.stem}直接写在天干上，但在已知地支里找不到同属${element}的藏干。它能发挥多少作用，还要看其他字怎样配合。`;
}

type PairReading = { left: string[]; right: string[]; question: string };
const output = ["食神", "伤官"], wealth = ["正财", "偏财"], support = ["正印", "偏印"];
const outputAndWealth = { left: output, right: wealth, question: "用本领做出了东西，能给谁用，又能换来什么报酬？" };
const pairReadings: Partial<Record<string, PairReading>> = {
  "peer-output-wealth": outputAndWealth, "wealth-food": outputAndWealth, "food-wealth": outputAndWealth, "hurting-wealth": outputAndWealth,
  "food-killings": { left: ["食神"], right: ["七杀"], question: "事情催得急时，手里熟练的本领能不能派上用场？" },
  "official-resource": { left: ["正官"], right: support, question: "接下一项责任时，能从哪里学到把它做好的办法？" },
  "killings-resource": { left: ["七杀"], right: support, question: "要求突然变严时，哪些经验或帮助能让人应付得来？" },
  "official-wealth": { left: ["正官"], right: wealth, question: "接了要负责的事，手头的钱和人手能不能跟上？" },
  "hurting-resource": { left: ["伤官"], right: support, question: "想用新做法时，学过的办法能帮忙把哪些细节想清楚？" },
  "resource-output": { left: support, right: output, question: "学到的东西，怎样才能变成自己做得出来的事？" },
  "resource-wealth": { left: support, right: wealth, question: "是要把时间和钱用在学习准备上，还是该把已有的本领用起来？" },
  "resource-preservation": { left: support, right: ["食神"], question: "怎样既留出时间学东西，又能动手把东西做出来？" }
};

function relatedRole(entry: NatalUsefulEntry, guidance: NatalUsefulGuidance): string | null {
  const pair = pairReadings[guidance.primaryPathId];
  if (!pair || !entry.roles.some(role => role.kind === "path_key")) return null;
  const others = pair.left.includes(entry.tenGod) ? pair.right : pair.right.includes(entry.tenGod) ? pair.left : [];
  const partners = guidance.entries.filter(item => others.includes(item.tenGod) && item.presence !== "absent" && item.roles.some(role => role.kind === "path_key"));
  if (!partners.length) return null;
  const names = partners.map(item => item.stem + item.tenGod).join("、");
  const hidden = [entry, ...partners].filter(item => item.presence === "hidden_only").map(item => item.stem + item.tenGod);
  return `这张盘要把${entry.stem}${entry.tenGod}和${names}放在一起读。拿日常的事打个比方，${pair.question}${hidden.length ? `其中${hidden.join("、")}只藏在地支里，要把这层作用当作背景来看。` : ""}`;
}

export function buildTenGodChartReading(revision: RevisionRecord, guidance?: NatalUsefulGuidance | null) {
  const includeHour = revision.input.timePrecision !== "unknown_hour" && revision.input.timePrecision !== "date_only";
  const interpretation = interpretBaziChart(revision.facts, { includeHour });
  const occurrences = buildTenGodOccurrenceReview(revision.facts, interpretation);
  const pillars = occurrences.pillars.filter(row => row.availability === "available").map(row => {
    const { position, positionLabel: label, ganZhi } = row;
    const pillar = revision.facts.pillars[position];
    const storedHidden = pillar.hiddenStems, expectedHidden = LunarUtil.ZHI_HIDE_GAN[pillar.branch];
    if (ganZhi !== pillar.stem + pillar.branch || !expectedHidden
      || storedHidden.length !== expectedHidden.length || storedHidden.some((stem, i) => stem !== expectedHidden[i])) {
      throw new Error(TEN_GOD_CHART_UNAVAILABLE);
    }
    const spots = row.items.map(item => chartSpot(item, revision.facts.pillars));
    const visible = position === "day" ? dayMasterSpot(pillar) : spots.find(spot => spot.hiddenIndex === null);
    if (!visible) throw new Error(TEN_GOD_CHART_UNAVAILABLE);
    return { position, label, ganZhi, stem: pillar.stem, branch: pillar.branch, visible,
      hidden: spots.filter(spot => spot.hiddenIndex !== null) };
  });
  const sensitivity = buildTenGodStrengthSensitivityReview(interpretation);
  const all = occurrences.pillars.flatMap(pillar => pillar.items);
  const day = revision.facts.pillars.day.stem;
  const dayName = day + strengthElementLabel(strengthElementForStem(day));
  const binding = guidance?.sourceBinding;
  const bound = binding?.revisionId === revision.id && binding.chartResultHash === revision.manifest.resultHash && binding.includeHour === includeHour ? guidance : undefined;
  const scope = includeHour ? "四柱" : "已知的年、月、日三柱";
  const items = TEN_GOD_NAMES.map(name => {
    const matches = all.filter(item => item.tenGod === name);
    const first = matches[0];
    const positions = occurrences.pillars.filter(pillar => matches.some(item => item.position === pillar.position));
    const directions = sensitivity.items.find(item => item.tenGod === name);
    const entry = first && bound?.entries.find(item => item.stem === first.stem && item.tenGod === name && item.presence !== "absent");
    const onStem = [...new Set(matches.filter(item => item.source === "visible_stem").map(item => item.positionLabel))].join("、");
    const inBranch = [...new Set(matches.filter(item => item.source !== "visible_stem").map(item => item.positionLabel))].join("、");
    const explain = first
      ? `${first.stem}${strengthElementLabel(strengthElementForStem(first.stem))}是这张盘的${name}。${onStem ? `它写在${onStem}的天干上${inBranch ? `，也藏在${inBranch}的地支里` : ""}` : `它只藏在${inBranch}的地支里`}。`
      : `本盘${scope}的天干和藏干里没有见到${name}。${name === "比肩" ? "代表自己的日主不重复算作比肩。" : ""}`;
    return {
      name, topic: roles[name].topic, present: !!first, explain,
      relation: `要称作${name}，这个字须${roles[name].relation}。`,
      positions: positions.map(pillar => ({
        position: pillar.position,
        title: `${pillar.positionLabel} · ${pillar.ganZhi}`,
        locations: matches.filter(item => item.position === pillar.position).map(locationText).join("，") + "。",
        scene: roles[name].scenes[pillar.position],
        focus: getTenGodPositionEditorial(name, pillar.position)?.focus
      })),
      balance: first && directions ? balanceReading(name, dayName, directions) : null,
      role: entry && bound ? relatedRole(entry, bound) : null,
      context: entry ? chartContext(entry) : null,
      judgment: entry?.judgment,
      conditions: entry?.conditions ?? [],
      sources: interpretation.sourceRefs.filter(ref => ref.evidenceClass === "public_domain_classic" && matches.some(item => item.sourceRefIds.includes(ref.id)))
    };
  });
  const monthFocus = occurrences.pillars.find(pillar => pillar.position === "month")?.items.find(item => item.isPrimaryDisplayFocus);
  return {
    introduction: `日柱的“${day}”代表自己，叫日主。其他天干跟它比五行和阴阳，就能知道各自叫什么十神。地支里也藏着天干，列在“藏干”一行。`,
    hourNote: includeHour ? null : "出生时辰未确定，下面只列年柱、月柱和日柱。",
    strengthBasis: `按出生月份、天干和藏干估算，日主的基准强弱是「${interpretation.strength.label}」。要看一个字对整盘有没有帮助，还要合看其他字和出生季节。`,
    initial: monthFocus?.tenGod ?? items.find(item => item.present)?.name ?? TEN_GOD_NAMES[0], items, pillars
  };
}

export function formatTenGodChartReadingMarkdown(revision: RevisionRecord, guidance?: NatalUsefulGuidance | null): string {
  const heading = "## 本盘的十神";
  let chart: ReturnType<typeof buildTenGodChartReading>;
  try { chart = buildTenGodChartReading(revision, guidance); } catch { return `${heading}\n\n${TEN_GOD_CHART_UNAVAILABLE}`; }
  const day = chart.pillars.find(pillar => pillar.position === "day")!.visible;
  const paragraphs = [heading, day.location, day.derivation, "地支里藏的天干叫藏干，也用同样的方法看十神。", chart.hourNote, chart.strengthBasis];
  const spots = chart.pillars.flatMap(pillar => [pillar.visible, ...pillar.hidden]);
  for (const item of chart.items) {
    paragraphs.push(`### ${item.name} · ${item.topic}`, item.explain);
    const matches = spots.filter(spot => spot.name === item.name);
    if (matches.length) paragraphs.push(matches[0]!.derivation, matches[0]!.topic);
    for (const position of item.positions) {
      const locations = matches.filter(spot => spot.position === position.position).map(spot => spot.location);
      paragraphs.push(`**${position.title}**　${locations.join("")} ${position.scene}`);
    }
    paragraphs.push(item.role, item.balance, item.context, item.relation);
    if (item.judgment) paragraphs.push(item.judgment, ...item.conditions.map(condition => `- ${condition}`));
  }
  return paragraphs.filter(Boolean).join("\n\n");
}
