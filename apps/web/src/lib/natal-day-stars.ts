import type { PillarFact, RevisionRecord } from "@hakimi/contracts";
import { LunarUtil } from "lunar-typescript";
import type { NatalStarReading, NatalStarTrace } from "./natal-pillar-stars";
import { readPillarNayin } from "./pillar-nayin";
import { natalVoidOrigins } from "./pillar-reference-reading";

const lecture = "https://files.yijingyixue.com/documents/BZP001_cd50f01b5c.pdf";
const tenDays = new Set(["甲辰", "乙巳", "壬申", "丙申", "丁亥", "庚辰", "戊戌", "癸亥", "辛巳", "己丑"]);
const fortuneBranches: Readonly<Record<string, string>> = {
  甲: "寅子", 乙: "卯丑", 丙: "寅子", 丁: "亥", 戊: "申",
  己: "未", 庚: "午", 辛: "巳", 壬: "辰", 癸: "卯丑"
};

// A matching branch gives 词馆. The full pair narrows it to 正词馆.
const fullHallPair: Readonly<Record<string, string>> = {
  金: "壬申", 木: "庚寅", 水: "癸亥", 土: "丁亥", 火: "乙巳"
};

export { fortuneBranches, lecture as fortuneLecture };

export function readDayStars(revision: RevisionRecord, pillar: PillarFact): NatalStarReading[] {
  const stars: NatalStarReading[] = [];
  if (pillar.name === "day" && pillar.ganZhi === pillar.stem + pillar.branch && tenDays.has(pillar.ganZhi)) {
    const span = natalVoidOrigins(revision).find(origin => origin.position === "day");
    const lu = LunarUtil.LU[pillar.stem];
    const why = span && lu && span.pair.includes(lu)
      ? `${pillar.stem}的禄位在${lu}，${pillar.ganZhi}属${span.xun}旬，空${span.pair}。${lu}正好在这两个字里，古人叫“禄入空亡”。` : "";
    stars.push({
      key: "day-shiedabai", name: "十恶大败", title: "日柱的十恶大败",
      meaning: "这是古书给十个日子起的名字。单凭这个日名，判断不了一个人的品行，也推不出会破财。",
      example: "",
      traces: [{
        basis: `把日柱上面的“${pillar.stem}”和下面的“${pillar.branch}”合起来读。${pillar.ganZhi}在十恶大败的十个日柱里，所以标在日柱。${why}`,
        location: { fromPillar: "day", fromField: "ganZhi", atPillar: "day", atField: "ganZhi" },
        source: { title: "查《四柱预测讲义》的十个日柱和禄位", url: lecture + "#page=51" }
      }]
    });
  }

  const fortune: NatalStarTrace[] = [];
  for (const position of ["year", "day"] as const) {
    const origin = revision.facts.pillars[position];
    const targets = [...(fortuneBranches[origin.stem] ?? "")];
    if (!targets.includes(pillar.branch)) continue;
    fortune.push({
      basis: `从${origin.label}${origin.ganZhi}上面的“${origin.stem}”起查。按福星贵人表，${origin.stem}要找${targets.join("或")}。${pillar.label}${pillar.ganZhi}下面正是“${pillar.branch}”，所以福星贵人落在${pillar.label}。`,
      location: { fromPillar: position, fromField: "stem", atPillar: pillar.name },
      source: { title: "查《四柱预测讲义》福星贵人表", url: lecture + "#page=45" }
    });
  }
  if (fortune.length) stars.push({
    key: pillar.name + "-fuxing", name: "福星贵人", title: pillar.label + "的福星贵人",
    meaning: "古人讲福星，常举衣食有着落、日子过得安稳这样的例子。", example: "", traces: fortune
  });

  if (pillar.name === "year") return stars;
  const year = revision.facts.pillars.year;
  const nayin = readPillarNayin(year.ganZhi, year.nayin);
  if (!nayin) return stars;
  const element = nayin.name.slice(-1);
  const pair = fullHallPair[element];
  if (!pair || pillar.branch !== pair[1]) return stars;
  const exact = pillar.ganZhi === pair;
  const name = exact ? "正词馆" : "词馆";
  const detail = exact
    ? `再看上面的“${pillar.stem}”，整柱恰好是${pair}，所以叫正词馆。`
    : `这一柱是${pillar.ganZhi}，所以标词馆。要称为正词馆，上下两个字还得合成${pair}。`;
  stars.push({
    key: pillar.name + "-ciguan", name, title: pillar.label + "的" + name,
    meaning: "古人借翰林院里读书、写文章的情形，来讲一个人对学问的钻研和文字功夫。", example: "",
    traces: [{
      basis: `年柱${year.ganZhi}的纳音叫“${nayin.name}”。取末尾的“${element}”来查，${element}的临官位在${pillar.branch}。在月、日、时三柱里，${pillar.label}${pillar.ganZhi}下面有“${pillar.branch}”。${detail}`,
      location: { fromPillar: "year", fromField: "ganZhi", fromNayin: nayin.name, atPillar: pillar.name, atField: exact ? "ganZhi" : "branch" },
      source: { title: "读《三命通会》卷三〈论学堂词馆〉", url: "https://www.shidianguji.com/book/SK1610/chapter/1ktkuwj016xhm" }
    }]
  });
  return stars;
}
