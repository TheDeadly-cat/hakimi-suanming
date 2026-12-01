import type { RevisionRecord } from "@hakimi/contracts";
import { BAZI_SHENSHA_RULE_REGISTRY, BAZI_SHENSHA_SOURCE_REFS } from "../../../../packages/bazi-interpretation/src/shensha-research";

const positions = ["year", "month", "day", "hour"] as const;
type Position = typeof positions[number];
type Pillars = RevisionRecord["facts"]["pillars"];

const peachRule = BAZI_SHENSHA_RULE_REGISTRY.find(rule => rule.id === "xianchi")!;
const peachByYearBranch: Readonly<Record<string, readonly string[]>> = peachRule.targetByBasis;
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

function findStar(
  pillars: Pillars, knownPositions: readonly Position[], name: "桃花" | "红艳",
  target: string | undefined, reading: Partial<Record<Position, string>>
) {
  const matches = knownPositions.filter(position => target && pillars[position].branch === target).map(position => ({
    position, label: `${pillars[position].label}带${name}（${pillars[position].ganZhi}）`, explanation: reading[position]
  }));
  const scope = knownPositions.length === 4 ? "四柱" : "已知的三柱";
  const noMatch = target
    ? `${scope}里都没有“${target}”，按这套查法没有见到${name}。`
    : `这份出生资料少了查${name}所需的字。`;
  return { matches, result: matches.length ? "" : noMatch };
}

export function buildNatalRelationshipStars(revision: RevisionRecord) {
  const pillars = revision.facts.pillars;
  const hourUnknown = revision.input.timePrecision === "unknown_hour" || revision.input.timePrecision === "date_only";
  const knownPositions = positions.filter(position => position !== "hour" || !hourUnknown);
  const peach = peachByYearBranch[pillars.year.branch]?.[0];
  const red = redCharmTarget(pillars.day.stem);
  const sections = [
    {
      title: "桃花",
      rule: peach ? `桃花也叫“咸池”，民间用来谈人缘和吸引力。这张盘的年柱是${pillars.year.ganZhi}，用第二个字“${pillars.year.branch}”查表，要找的是“${peach}”。` : "",
      ...findStar(pillars, knownPositions, "桃花", peach, peachReading)
    },
    {
      title: "红艳煞",
      rule: red ? `想查“红颜煞”可以看这里，书里写作“红艳煞”，民间用它来谈一个人吸引人的地方。这张盘的日柱是${pillars.day.ganZhi}，用第一个字“${pillars.day.stem}”查表，对应的是“${red}”。` : "",
      ...findStar(pillars, knownPositions, "红艳", red, redReading)
    }
  ];
  const knownPillars = knownPositions.map(position => `${pillars[position].label}${pillars[position].ganZhi}`).join("、");
  return {
    sections,
    chartNote: `这张出生盘是${knownPillars}。${hourUnknown ? "出生时刻不详，时柱留空。" : ""}这里只看出生时的组合。今年的感情怎么样，要另看当年的报告。`
  };
}

export function buildReadingRelationshipStarsMarkdown(revision: RevisionRecord): string {
  const { sections, chartNote } = buildNatalRelationshipStars(revision);
  const paragraphs = ["## 出生盘里的桃花和红艳", chartNote];
  for (const { title, rule, matches, result } of sections) {
    paragraphs.push(`### ${title}`);
    if (result) paragraphs.push(result);
    for (const match of matches) paragraphs.push(`**${match.label}**　${match.explanation ?? ""}`);
    if (rule) paragraphs.push(rule);
  }
  paragraphs.push("### 查法和出处", ...natalRelationshipMethod);
  for (const { label, url } of natalRelationshipSources) paragraphs.push(`${label}\n出处网址：${url}`);
  return paragraphs.join("\n\n");
}
