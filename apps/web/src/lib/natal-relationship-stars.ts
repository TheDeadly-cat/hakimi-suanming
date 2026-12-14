import type { RevisionRecord } from "@hakimi/contracts";
import { BAZI_SHENSHA_RULE_REGISTRY, BAZI_SHENSHA_SOURCE_REFS } from "../../../../packages/bazi-interpretation/src/shensha-research";

const positions = ["year", "month", "day", "hour"] as const;
type Position = typeof positions[number];
type Star = "桃花" | "红艳煞";
type ChartWords = Record<Exclude<Position, "hour">, string> & { hour?: string };
const labels: Record<Position, string> = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
const meanings: Record<Star, string> = {
  桃花: "桃花也叫咸池，传统上用来谈人缘。",
  红艳煞: "红艳煞是古人谈人与人之间的吸引力时用的一个名字。"
};

const peachRule = BAZI_SHENSHA_RULE_REGISTRY.find(rule => rule.id === "xianchi")!;
const peachByBranch: Readonly<Record<string, readonly string[]>> = peachRule.targetByBasis;

export function peachLookup(branch: string) {
  const target = peachByBranch[branch]?.[0];
  if (!target) return null;
  const group = Object.keys(peachByBranch).filter(key => peachByBranch[key]?.[0] === target).join("");
  return { target, group };
}
// 《三命通会·总论诸神煞》 uses the same 午 target for 甲 and 乙.
const redByDayStem: Readonly<Record<string, string>> = {
  甲: "午", 乙: "午", 丙: "寅", 丁: "未", 戊: "子",
  己: "辰", 庚: "戌", 辛: "酉", 壬: "巳", 癸: "申"
};

export function redCharmTarget(dayStem: string) {
  return redByDayStem[dayStem];
}

const peachReading: Partial<Record<Position, string>> = {
  month: "月柱常用来看平时来往的圈子。读到这里，可以想想同事、同学或朋友聚会时，有没有谁和你特别聊得来。",
  day: "日柱的第二个字也叫夫妻宫。桃花落在这里，传统上会看两个人相处时的吸引力。比如见面时聊得投不投缘，分开后还想不想再约。",
  hour: "时柱常用来谈以后想做的事。比如你一直喜欢摄影，后来在拍照时认识了聊得来的人，就可以从这个角度理解时柱桃花。"
};

const redReading: Record<Position, string> = {
  year: "年柱常用来谈早年的环境。放在这里，可以从第一印象来理解红艳，比如老同学最先记住的是你的笑容，还是你说话的样子。",
  month: "月柱常用来看日常交往。放在这里，可以想想和一群人相处时，别人通常先留意到你哪一点，比如你的打扮或说话方式。",
  day: "红艳落在日柱，民间多从两个人之间的好感来读。比如你欣赏一个人时，是会主动说出来，还是更习惯用行动表示？",
  hour: "时柱常用来谈慢慢培养的兴趣。放在这里，可以想想一起做喜欢的事时，彼此欣赏的地方有没有更容易被看见。"
};

export const natalRelationshipSources = [
  { label: "桃花出处：《三命通会·论咸池》", url: BAZI_SHENSHA_SOURCE_REFS.find(source => source.id === peachRule.sourceRefIds[0])!.url + "#论咸池" },
  { label: "红艳出处：《三命通会·总论诸神煞》", url: "https://www.shidianguji.com/book/HY1521/chapter/1mgq6ib6dvbbe" },
  { label: "对照版本：《星学大成·红艳煞歌》", url: "https://www.shidianguji.com/book/SK1609/chapter/1m1qpu3vtdnar" }
];
export const natalRelationshipMethod = [
  "年、月、日、时各写两个字，各是一“柱”。桃花从年柱第二个字（年支）起查，红艳从日柱第一个字（日干）起查，再看要找的字出现在哪一柱的第二格。说“日柱带桃花”，指桃花在日柱找到，查表的起点仍是年支。",
  "红艳有不同查表版本，这里采用《三命通会》里甲、乙都查午的版本。落在哪一柱按表核对，上面的日常例子帮助理解这些民俗说法。"
];

export function readNatalStarLookup(word: Star, pillars: ChartWords) {
  const peach = word === "桃花";
  const origin = peach
    ? { position: "year", part: "branch", char: pillars.year[1]! } as const
    : { position: "day", part: "stem", char: pillars.day[0]! } as const;
  const target = peach ? peachByBranch[origin.char]?.[0] : redCharmTarget(origin.char);
  const checked = positions.flatMap(position => {
    const char = pillars[position]?.[1];
    return char ? [{ position, char }] : [];
  });
  const matches = checked.filter(pillar => pillar.char === target);
  const scope = checked.length === 4 ? "四柱" : "已知的三柱";
  const rule = target ? `${labels[origin.position]}是${pillars[origin.position]}，用${peach ? "第二" : "第一"}个字“${origin.char}”查${word}，要找的是“${target}”。` : "";
  const result = !target ? `这份出生资料少了查${word}所需的字。` : matches.length
    ? `${matches.map(hit => labels[hit.position]).join("、")}下面有“${target}”，所以标上${word}。`
    : `${scope}里都没有“${target}”，按这套查法没有见到${word}。`;
  const checkedLine = checked.map(({ position, char }) => labels[position][0] + "支" + char).join("、");
  const explanation = `${meanings[word]}${rule}逐柱对照，是${checkedLine}。${result}${pillars.hour === undefined ? "出生时刻不详，时柱还不能查。" : ""}`;
  return { origin, target, checked, matches, rule, result, explanation };
}

export function buildNatalRelationshipStars(revision: RevisionRecord) {
  const pillars = revision.facts.pillars;
  const hourUnknown = revision.input.timePrecision === "unknown_hour" || revision.input.timePrecision === "date_only";
  const knownPositions = positions.filter(position => position !== "hour" || !hourUnknown);
  const chart = { year: pillars.year.ganZhi, month: pillars.month.ganZhi, day: pillars.day.ganZhi,
    ...(hourUnknown ? {} : { hour: pillars.hour.ganZhi }) };
  const sections = (["桃花", "红艳煞"] as const).map(title => {
    const lookup = readNatalStarLookup(title, chart);
    const peach = title === "桃花";
    const matches = lookup.matches.map(({ position }) => ({
      position, label: `${labels[position]}带${peach ? "桃花" : "红艳"}（${chart[position]}）`,
      explanation: (peach ? peachReading : redReading)[position]
    }));
    return { title, rule: meanings[title] + lookup.rule, matches, result: matches.length ? "" : lookup.result };
  });
  const knownPillars = knownPositions.map(position => `${pillars[position].label}${pillars[position].ganZhi}`).join("、");
  const palace = `日柱${chart.day}，下面的“${pillars.day.branch}”就是夫妻宫。传统上看两个人怎样相处，会看这个位置。`;
  return {
    sections, palace,
    branches: knownPositions.map(position => ({ position, label: labels[position], char: pillars[position].branch,
      stars: sections.filter(star => star.matches.some(match => match.position === position)).map(star => star.title) })),
    chartNote: `这张出生盘是${knownPillars}。${hourUnknown ? "出生时刻不详，时柱留空。" : ""}这里只看出生时的组合。今年的感情怎么样，要另看当年的报告。`
  };
}

export function buildReadingRelationshipStarsMarkdown(revision: RevisionRecord): string {
  const { sections, chartNote, palace } = buildNatalRelationshipStars(revision);
  const paragraphs = ["## 出生盘里的桃花和红艳", chartNote, palace];
  for (const { title, rule, matches, result } of sections) {
    paragraphs.push(`### ${title}`);
    if (rule) paragraphs.push(rule);
    if (result) paragraphs.push(result);
    for (const match of matches) paragraphs.push(`**${match.label}**　${match.explanation ?? ""}`);
  }
  paragraphs.push("### 查法和出处", ...natalRelationshipMethod);
  for (const { label, url } of natalRelationshipSources) paragraphs.push(`${label}\n出处网址：${url}`);
  return paragraphs.join("\n\n");
}
