import type { PillarFact } from "@hakimi/contracts";
import type { NatalStarReading } from "./natal-pillar-stars";

const monthGroups = [
  { months: "寅午戌", de: "丙丁", xiu: "戊癸" },
  { months: "申子辰", de: "壬癸戊己", xiu: "丙辛甲己" },
  { months: "巳酉丑", de: "庚辛", xiu: "乙庚" },
  { months: "亥卯未", de: "甲乙", xiu: "丁壬" }
];

const source = { title: "读《三命通会》卷三〈论德秀〉", url: "https://www.shidianguji.com/book/SK1610/chapter/1kf5v6v49skkl" };

export { monthGroups as dexiuMonthGroups, source as dexiuSource };

export function readDexiuStar(month: PillarFact, pillar: PillarFact): NatalStarReading | undefined {
  const group = monthGroups.find(entry => [...entry.months].includes(month.branch));
  if (!group) return;
  const de = [...group.de].includes(pillar.stem);
  const xiu = [...group.xiu].includes(pillar.stem);
  if (!de && !xiu) return;

  const lists: string[] = [];
  if (de) lists.push(`“德”看${[...group.de].join("、")}`);
  if (xiu) lists.push(`“秀”看${[...group.xiu].join("、")}`);
  const role = de && xiu ? "既是“德”也是“秀”" : de ? "是这里的“德”" : "是这里的“秀”";
  const basis = `从月柱${month.ganZhi}下面的“${month.branch}”起查。${month.branch}月归在${group.months}这一组，${lists.join("，")}。${pillar.label}${pillar.ganZhi}上面的“${pillar.stem}”${role}，所以这一柱标了德秀贵人。`;
  return {
    key: pillar.name + "-dexiu", name: "德秀贵人", title: pillar.label + "的德秀贵人",
    meaning: "古人借“德”谈品行，借“秀”谈才学。查这两个字时，看各柱上面写出的天干。",
    example: "",
    traces: [{ basis, location: { fromPillar: "month", fromField: "branch", atPillar: pillar.name, atField: "stem" }, source }]
  };
}
