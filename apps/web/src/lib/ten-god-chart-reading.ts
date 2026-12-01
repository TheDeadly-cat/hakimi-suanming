import type { RevisionRecord } from "@hakimi/contracts";
import {
  buildTenGodOccurrenceReview, buildTenGodStrengthSensitivityReview, getTenGodPositionEditorial,
  interpretBaziChart, strengthElementForStem, strengthElementLabel, TEN_GOD_NAMES,
  type TenGodName, type TenGodOccurrenceReviewItem, type TenGodStrengthSensitivityItem
} from "@hakimi/bazi-interpretation";
import type { NatalUsefulEntry, NatalUsefulGuidance } from "../../../../packages/bazi-interpretation/src/natal-useful-guidance";
import { tenGodRoleWords as roles } from "./ten-god-role-words";

function locationText(item: TenGodOccurrenceReviewItem): string {
  if (item.source === "visible_stem") return `写在天干上的${item.stem}，称为透干`;
  return `${item.ganZhi.slice(-1)}中藏${item.stem}（${item.source === "hidden_stem_main" ? "本气，排在首位" : `第${item.hiddenStemIndex! + 1}个藏干`}）`;
}

export const TEN_GOD_CHART_UNAVAILABLE = "这份资料的十神位置暂时无法核对。";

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
    introduction: `这张盘用${dayName}代表自己，八字里叫「日主」。其他字跟日主的关系有十种，合称「十神」。`,
    hourNote: includeHour ? null : "出生时辰未确定，下面只列年柱、月柱和日柱。",
    strengthBasis: `按出生月份、天干和藏干估算，日主的基准强弱是「${interpretation.strength.label}」。要看一个字对整盘有没有帮助，还要合看其他字和出生季节。`,
    initial: monthFocus?.tenGod ?? items.find(item => item.present)?.name ?? TEN_GOD_NAMES[0], items
  };
}

export function formatTenGodChartReadingMarkdown(revision: RevisionRecord, guidance?: NatalUsefulGuidance | null): string {
  const heading = "## 本盘的十神";
  let chart: ReturnType<typeof buildTenGodChartReading>;
  try { chart = buildTenGodChartReading(revision, guidance); } catch { return `${heading}\n\n${TEN_GOD_CHART_UNAVAILABLE}`; }
  const paragraphs = [heading, chart.introduction, chart.hourNote, chart.strengthBasis];
  for (const item of chart.items) {
    paragraphs.push(`### ${item.name} · ${item.topic}`, item.explain);
    for (const position of item.positions) paragraphs.push(`**${position.title}**　${position.scene} ${position.locations}`);
    paragraphs.push(item.role, item.balance, item.context, item.relation);
    if (item.judgment) paragraphs.push(item.judgment, ...item.conditions.map(condition => `- ${condition}`));
  }
  return paragraphs.filter(Boolean).join("\n\n");
}
