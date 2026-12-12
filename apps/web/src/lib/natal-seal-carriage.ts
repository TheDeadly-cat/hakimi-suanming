import type { PillarFact, RevisionRecord } from "@hakimi/contracts";
import type { NatalStarReading, NatalStarTrace } from "./natal-pillar-stars";

// 国印按十干查表。金舆按《三命通会》从各干的禄位顺数两支。
const positionsByStem: Readonly<Record<string, { seal: string; lu: string }>> = {
  甲: { seal: "戌", lu: "寅" }, 乙: { seal: "亥", lu: "卯" },
  丙: { seal: "丑", lu: "巳" }, 丁: { seal: "寅", lu: "午" },
  戊: { seal: "丑", lu: "巳" }, 己: { seal: "寅", lu: "午" },
  庚: { seal: "辰", lu: "申" }, 辛: { seal: "巳", lu: "酉" },
  壬: { seal: "未", lu: "亥" }, 癸: { seal: "申", lu: "子" }
};
const branches = "子丑寅卯辰巳午未申酉戌亥";
const stars = {
  guoyin: {
    name: "国印贵人",
    meaning: "“国印”原指官印。印章由谁保管，谁就有权盖印办事，古人借这个名字说掌印和受托。",
    source: { title: "查《四柱预测讲义》国印贵人表", url: "https://files.yijingyixue.com/documents/BZP001_cd50f01b5c.pdf#page=46" }
  },
  jinyu: {
    name: "金舆",
    meaning: "“舆”就是车。古书用贵人出门有人备车的情形，形容生活中得到的照应。",
    source: { title: "读《三命通会》卷三〈论金舆〉", url: "https://zh.wikisource.org/zh-hans/三命通會/卷三#论金舆" }
  }
} as const;

export { positionsByStem as sealCarriageByStem, stars as sealCarriageLegend };

export function readSealCarriageStars(revision: RevisionRecord, pillar: PillarFact): NatalStarReading[] {
  const readings: NatalStarReading[] = [];
  for (const id of ["guoyin", "jinyu"] as const) {
    const { name, meaning, source } = stars[id];
    const traces: NatalStarTrace[] = [];
    for (const fromPillar of ["year", "day"] as const) {
      const origin = revision.facts.pillars[fromPillar];
      const row = positionsByStem[origin.stem];
      if (!row) continue;
      const start = branches.indexOf(row.lu);
      const target = id === "guoyin" ? row.seal : branches[(start + 2) % 12]!;
      if (target !== pillar.branch) continue;
      const rule = id === "guoyin"
        ? `国印表上，“${origin.stem}”对应“${target}”。`
        : `“${origin.stem}”的禄位在${row.lu}。从${row.lu}往后数两位，先到${branches[(start + 1) % 12]}，再到${target}，这里就是金舆的位置。`;
      traces.push({
        basis: `从${origin.label}${origin.ganZhi}上面的“${origin.stem}”起查。${rule}${pillar.label}${pillar.ganZhi}下面正是“${target}”，所以${name}落在${pillar.label}。`,
        location: { fromPillar, fromField: "stem", atPillar: pillar.name },
        source
      });
    }
    if (traces.length) readings.push({ key: pillar.name + "-" + id, name, title: pillar.label + "的" + name, meaning, example: "", traces });
  }
  return readings;
}
