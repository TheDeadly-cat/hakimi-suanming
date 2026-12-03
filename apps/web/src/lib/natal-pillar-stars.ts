import type { PillarFact, RevisionRecord } from "@hakimi/contracts";
import { deriveShenshaResearchFacts, type ShenshaPillarPosition, type ShenshaRuleDefinition } from "../../../../packages/bazi-interpretation/src/shensha-research";
import { knownNatalPillars } from "./natal-chart-pillars";
import { buildNatalRelationshipStars, natalRelationshipSources, redCharmTarget } from "./natal-relationship-stars";
import { readDexiuStar } from "./natal-dexiu";
import { readSealCarriageStars } from "./natal-seal-carriage";
import { readYearMonthStars } from "./natal-year-month-stars";
import { readDayStars } from "./natal-day-stars";
import { readHourStars } from "./natal-hour-stars";
import { matchingVoidOrigins, natalVoidOrigins, readOwnVoid, referenceSources } from "./pillar-reference-reading";

type StarId = ShenshaRuleDefinition["id"] | "hongyan";

const meanings: Record<StarId, string> = {
  jiangxing: "“将星”借的是带头做事的意思。读到它，传统上会留意一群人需要拿主意的时候，谁来张罗、谁来担责。",
  huagai: "“华盖”常用来谈独处和专心钻研。一个人愿意安静做什么、对什么东西有自己的讲究，都可以从这个角度聊。",
  xianchi: "“桃花”也叫咸池，民间借它谈人缘和吸引力。可以想想跟谁见面容易聊开，分开后还想再约。",
  yima: "驿站是过去换马赶路的地方。“驿马”借这个名字讲走动、换环境，以及人怎样适应变化。",
  "tianyi-guiren": "“天乙贵人”常用来谈遇事有人指点。这里的“贵人”可以是教过你办法的人，也可以是愿意牵线、让你找到帮手的人。",
  hongyan: "“红艳”常用来谈一个人让别人留意到的地方，比如说话的样子、第一印象，或相处之后慢慢生出的好感。"
};

// These examples teach the traditional pillar topics without assigning an event to the person.
const scenes = {
  jiangxing: {
    year: "年柱常拿来谈早年的环境。比如小时候和伙伴一起玩，是谁约人、定时间，又是谁提醒大家把东西收好？",
    month: "月柱常拿来谈工作和分工。比如几个人接同一件活，谁把任务分开、谁最后核对，都比有没有头衔更能说明这里的“带头”。",
    day: "日柱常拿来谈两个人过日子。比如一起搬家，一人挑住处、一人算花费，谁做什么、怎样商量，是这里值得聊的地方。",
    hour: "时柱常拿来谈长期要做的事。比如一起办个读书会，是谁排下一次的时间，临时有变又是谁联络大家？"
  },
  huagai: {
    year: "放在年柱，可以从早年的兴趣聊起。小时候有没有一种东西，别人玩一会儿就走，你却愿意一个人慢慢琢磨？",
    month: "放在月柱，可以拿学习或做事的方式举例。比如练一门手艺时，独自试几遍和找人一起做，哪种更容易让你专心？",
    day: "放在日柱，可以聊亲近时也需要的个人空间。比如两个人都在家，一个人想安静画画，要怎么说才能让对方明白？",
    hour: "放在时柱，可以想想想长期保留的兴趣。比如工作忙完以后，仍愿意慢慢学的那门乐器或手艺。"
  },
  yima: {
    year: "年柱常拿来谈早年的环境。可以回想小时候换学校、去外地探亲一类经历，到了陌生地方是怎样熟悉起来的。",
    month: "月柱常拿来谈工作环境。比如有的活总在一个地方做，有的要跑现场、换搭档。这里谈的是怎样适应这些变化。",
    day: "日支也叫夫妻宫。放在这里，可以聊两个人怎样安排走动和相聚：比如一方常出门，见面的时间怎样商量？光看这一颗星，说不到一定异地或分开。",
    hour: "放在时柱，可以拿长远计划举例。比如为了学一门手艺，要不要定期去另一座城市上课，路上花的时间怎么安排？"
  },
  "tianyi-guiren": {
    year: "年柱常拿来谈早年的环境。比如刚到新学校，有位长辈或同学带你认路、介绍朋友，这就能说明这里说的帮助。",
    month: "月柱常拿来谈工作和学习。比如第一次接陌生的活，有人告诉你第一步怎么做，再让你自己试一遍。",
    day: "日柱常拿来谈亲近的人。比如碰上不熟悉的事，两个人能坐下来商量，或一起去找懂行的人问路。",
    hour: "时柱常拿来谈以后要做的事。比如准备长久经营一门小生意，遇到难题时，知道向谁请教也算一种帮助。"
  }
} satisfies Record<Exclude<StarId, "xianchi" | "hongyan">, Record<ShenshaPillarPosition, string>>;

export interface NatalStarLocation {
  fromPillar: "year" | "month" | "day";
  fromField: "stem" | "branch" | "ganZhi";
  fromNayin?: string;
  atPillar: ShenshaPillarPosition;
  atField?: "stem" | "branch" | "ganZhi";
}

export interface NatalStarTrace {
  basis: string;
  location: NatalStarLocation;
  source: { title: string; url: string };
}

export interface NatalStarReading {
  key: string;
  name: string;
  title: string;
  meaning: string;
  example: string;
  traces: NatalStarTrace[];
  voidPillar?: ShenshaPillarPosition;
}

export const natalStarsChapter = "四柱里的神煞";
// Keep the order consistent across the chart, saved text and downloaded image.
const displayOrder = [
  "十恶大败", "天乙贵人", "月德贵人", "国印贵人", "太极贵人", "福星贵人", "德秀贵人",
  "金舆", "空亡", "羊刃", "劫煞", "披麻", "亡神", "驿马", "词馆", "天罗地网", "红鸾",
  "元辰", "血刃", "将星", "华盖", "桃花", "红艳"
];
function starOrder(star: NatalStarReading) {
  return displayOrder.indexOf(star.name === "正词馆" ? "词馆" : star.name);
}

export function natalStarsScope(revision: RevisionRecord) {
  if (revision.input.sex === "unspecified") {
    return `本盘查 ${displayOrder.length - 1} 种神煞。元辰的查法要用到性别，这份资料没有填写，暂时略过。`;
  }
  return `本盘查 ${displayOrder.length} 种神煞。`;
}

const horseSources = {
  year: { title: "读《三命通会》卷三〈论驿马〉", url: "https://www.shidianguji.com/book/HY1521/chapter/1mgq6ib6dn8ju" },
  day: { title: "读袁树珊《新命理探原》第九一页〈驿马〉", url: "https://upload.wikimedia.org/wikipedia/commons/4/4a/NCL-000002203_%E6%96%B0%E5%91%BD%E7%90%86%E6%8E%A2%E5%8E%9F.pdf#page=133" }
};

function horseTraces(pillar: PillarFact, revision: RevisionRecord, targets: ShenshaRuleDefinition["targetByBasis"]) {
  const traces: NatalStarTrace[] = [];
  for (const position of ["year", "day"] as const) {
    const origin = revision.facts.pillars[position];
    if (position === pillar.name || !targets[origin.branch]?.includes(pillar.branch)) continue;
    const group = Object.keys(targets).filter(branch => targets[branch]?.includes(pillar.branch)).join("、");
    const basisName = position === "year" ? "年支" : "日支";
    traces.push({
      basis: `看${origin.label}${origin.ganZhi}下面的“${origin.branch}”。按${basisName}查驿马，${group}这一组要找“${pillar.branch}”。${pillar.label}${pillar.ganZhi}下面正是“${pillar.branch}”，所以驿马落在${pillar.label}。`,
      location: { fromPillar: position, fromField: "branch", atPillar: pillar.name },
      source: horseSources[position]
    });
  }
  return traces;
}

export function readNatalPillarStars(revision: RevisionRecord) {
  const known = knownNatalPillars(revision);
  const voidOrigins = natalVoidOrigins(revision);
  const research = deriveShenshaResearchFacts(revision.facts, { includeHour: known.length === 4 });
  const [peach, red] = buildNatalRelationshipStars(revision).sections;
  return known.map(pillar => {
    const stars: NatalStarReading[] = [];
    for (const rule of research.rules) {
      if (rule.id === "yima") {
        const traces = horseTraces(pillar, revision, rule.targetByBasis);
        if (traces.length) stars.push({
          key: pillar.name + "-yima", name: rule.name, title: pillar.label + "的驿马",
          meaning: meanings.yima, example: scenes.yima[pillar.name], traces
        });
        continue;
      }
      const hit = research.hits.find(item => item.ruleId === rule.id && item.positions.includes(pillar.name));
      if (!hit) continue;
      const name = hit.ruleId === "xianchi" ? "桃花" : hit.name;
      const source = research.sourceRefs.find(ref => hit.sourceRefIds.includes(ref.id))!;
      const chapter = hit.sourceLocator.split("：")[0]!;
      const example = hit.ruleId === "xianchi"
        ? peach?.matches.find(item => item.position === pillar.name)?.explanation
        : scenes[hit.ruleId][pillar.name];
      stars.push({
        key: pillar.name + "-" + hit.ruleId, name, title: pillar.label + "的" + name,
        meaning: meanings[hit.ruleId], example: example ?? "",
        traces: [{
          basis: `看年柱${revision.facts.pillars.year.ganZhi}，从${hit.basisLabel}“${hit.basisValue}”起查，对应${hit.targetBranches.map(s => "“" + s + "”").join("或")}。${pillar.label}是${pillar.ganZhi}，第二个字正是“${pillar.branch}”，所以${name}标在${pillar.label}。`,
          location: { fromPillar: "year", fromField: hit.basis === "year_branch" ? "branch" : "stem", atPillar: pillar.name },
          source: { title: source.title + "〈" + chapter + "〉", url: source.url + "#" + chapter }
        }]
      });
    }
    const redHit = red?.matches.find(item => item.position === pillar.name);
    if (redHit) {
      const day = revision.facts.pillars.day;
      stars.push({
        key: pillar.name + "-hongyan", name: "红艳", title: pillar.label + "的红艳",
        meaning: meanings.hongyan, example: redHit.explanation ?? "",
        traces: [{
          basis: `看日柱${day.ganZhi}，从日干“${day.stem}”起查，对应“${redCharmTarget(day.stem)}”。${pillar.label}是${pillar.ganZhi}，第二个字正是“${pillar.branch}”，所以红艳标在${pillar.label}。`,
          location: { fromPillar: "day", fromField: "stem", atPillar: pillar.name },
          source: { title: "《三命通会》〈总论诸神煞〉", url: natalRelationshipSources[1]!.url }
        }]
      });
    }
    stars.push(...readSealCarriageStars(revision, pillar));
    const dexiu = readDexiuStar(revision.facts.pillars.month, pillar);
    if (dexiu) stars.push(dexiu);
    const voidHits = matchingVoidOrigins(voidOrigins, pillar);
    if (voidHits.length) {
      const table = referenceSources.voidness;
      stars.push({
        key: pillar.name + "-kongwang", name: "空亡", title: pillar.label + "的空亡", voidPillar: pillar.name,
        meaning: readOwnVoid(pillar, pillar.name).explanation, example: "",
        traces: voidHits.map(origin => ({
          basis: `从${revision.facts.pillars[origin.position].label}${origin.ganZhi}两个字一起查，${origin.xun}旬空${origin.pair}。${pillar.label}${pillar.ganZhi}下面的“${pillar.branch}”是其中一个。`,
          location: { fromPillar: origin.position, fromField: "ganZhi", atPillar: pillar.name },
          source: { title: table.label, url: table.href }
        }))
      });
    }
    stars.push(...readYearMonthStars(revision, pillar));
    stars.push(...readDayStars(revision, pillar), ...readHourStars(revision, pillar));
    stars.sort((a, b) => starOrder(a) - starOrder(b));
    return { name: pillar.name, label: pillar.label, ganZhi: pillar.ganZhi, stem: pillar.stem, branch: pillar.branch, stars };
  });
}

export function natalPillarStarsMarkdown(revision: RevisionRecord) {
  const paragraphs = ["## " + natalStarsChapter, natalStarsScope(revision)];
  for (const pillar of readNatalPillarStars(revision)) {
    paragraphs.push("### " + pillar.label + " · " + pillar.ganZhi);
    if (!pillar.stars.length) paragraphs.push("这柱未见所列神煞。");
    for (const star of pillar.stars) {
      paragraphs.push(star.title);
      for (const trace of star.traces) paragraphs.push(trace.basis, trace.source.title + " " + trace.source.url);
      paragraphs.push(star.meaning, star.example);
    }
  }
  if (knownNatalPillars(revision).length === 3) paragraphs.push("出生时刻不详，时柱没有参与查找。");
  return paragraphs.filter(Boolean).join("\n\n");
}
