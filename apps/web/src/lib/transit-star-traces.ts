import type { RevisionRecord } from "@hakimi/contracts";
import { BAZI_SHENSHA_RULE_REGISTRY, BAZI_SHENSHA_SOURCE_REFS } from "../../../../packages/bazi-interpretation/src/shensha-research";
import { dexiuMonthGroups, dexiuSource } from "./natal-dexiu";
import { fortuneBranches, fortuneLecture } from "./natal-day-stars";
import { bladeByMonth, monthBranchLegend, monthVirtues, netPartners } from "./natal-hour-stars";
import { natalRelationshipSources, redCharmTarget } from "./natal-relationship-stars";
import { sealCarriageByStem, sealCarriageLegend } from "./natal-seal-carriage";
import { bladeByDayStem, starTrines, taijiGroups, yearMonthLegend } from "./natal-year-month-stars";
import { natalVoidOrigins, referenceSources } from "./pillar-reference-reading";
import { periodPeachSource } from "./period-peach";

type Origin = "year" | "day" | "month";
type Part = "stem" | "branch" | "ganZhi";
interface Source { title: string; url: string }
interface Legend { name: string; meaning: string; source: Source }
export interface StarPosition {
  name: string; meaning: string;
  traces: { from: Origin; origin: Part; at: Part; basis: string; source: Source }[];
}
const topics = {
  jiangxing: "将星常用来谈谁带头拿主意。",
  huagai: "华盖常用来谈一个人独处、钻研的兴趣。",
  xianchi: "桃花也叫咸池，常用来谈人缘和吸引力。",
  yima: "驿马常用来谈走动和环境的改变。",
  "tianyi-guiren": "天乙贵人常用来谈遇到指点和帮助。"
};
const branches = "子丑寅卯辰巳午未申酉戌亥";

// Look up targets FROM the real natal pillars; no time pillar ever takes the
// place of a birth pillar. Day-only names and the natal-only 词馆 scan stay out.
export function transitStarTraces(revision: RevisionRecord, label: string, pair: string): StarPosition[] {
  const { year, day, month } = revision.facts.pillars;
  const stem = pair[0]!, branch = pair[1]!;
  const entries = new Map<string, StarPosition>();
  const add = (legend: Legend, from: Origin, origin: Part, rule: string, at: "branch" | "stem" = "branch") => {
    const pillar = revision.facts.pillars[from];
    const where = origin === "stem" ? "上面的" : origin === "branch" ? "下面的" : "";
    const start = origin === "ganZhi" ? pillar.label + pillar.ganZhi : `${pillar.label}${pillar.ganZhi}${where}“${pillar[origin]}”`;
    const end = at === "branch" ? `地支“${branch}”` : `天干“${stem}”`;
    const entry: StarPosition = entries.get(legend.name) ?? { name: legend.name, meaning: legend.meaning, traces: [] };
    entry.traces.push({ from, origin, at, source: legend.source,
      basis: `从出生盘的${start}起查。${rule}${label}${pair}的${end}正好对上了。` });
    entries.set(legend.name, entry);
  };
  for (const rule of BAZI_SHENSHA_RULE_REGISTRY) {
    const table: Readonly<Record<string, readonly string[]>> = rule.targetByBasis;
    const source = BAZI_SHENSHA_SOURCE_REFS.find(s => s.id === rule.sourceRefIds[0])!;
    const field = rule.basis === "year_stem" ? "stem" : "branch";
    for (const from of ["year", "day"] as const) {
      if (from === "day" && rule.id !== "xianchi" && rule.id !== "yima") continue;
      const value = revision.facts.pillars[from][field];
      const targets = table[value];
      if (!targets?.includes(branch)) continue;
      const group = Object.keys(table).filter(key => table[key]?.includes(branch)).join("、");
      const ref = from === "year" ? { title: source.title + "〈" + rule.sourceLocator.split("：")[0] + "〉", url: source.url + "#" + rule.sourceLocator.split("：")[0] }
        : rule.id === "xianchi" ? { title: periodPeachSource.label, url: periodPeachSource.url }
        : { title: "《新命理探原》〈驿马〉", url: "https://upload.wikimedia.org/wikipedia/commons/4/4a/NCL-000002203_%E6%96%B0%E5%91%BD%E7%90%86%E6%8E%A2%E5%8E%9F.pdf#page=133" };
      const name = rule.id === "xianchi" ? "桃花" : rule.name;
      add({ name, meaning: topics[rule.id], source: ref }, from, field,
        `查${name}，${group}这一组要找${targets.join("或")}。`);
    }
  }
  if (redCharmTarget(day.stem) === branch) {
    const red = natalRelationshipSources[1]!;
    add({ name: "红艳", meaning: "红艳常用来谈第一印象和吸引力。", source: { title: red.label, url: red.url } },
      "day", "stem", `查红艳，日干${day.stem}要找${branch}。`);
  }
  for (const from of ["year", "day"] as const) {
    const p = revision.facts.pillars[from];
    const row = sealCarriageByStem[p.stem];
    if (row?.seal === branch) add(sealCarriageLegend.guoyin, from, "stem", `国印表上，${p.stem}对应${branch}。`);
    if (row && branches[(branches.indexOf(row.lu) + 2) % 12] === branch) {
      add(sealCarriageLegend.jinyu, from, "stem", `${p.stem}的禄位在${row.lu}，再往后数两位是${branch}，就是金舆的位置。`);
    }
    const taiji = taijiGroups.find(g => g.stems.includes(p.stem));
    if (taiji?.targets.includes(branch)) add(yearMonthLegend.taiji, from, "stem", `查太极贵人，${taiji.stems}这一组看${[...taiji.targets].join("、")}。`);
    const fortune = fortuneBranches[p.stem];
    if (fortune?.includes(branch)) add({ name: "福星贵人", meaning: "福星贵人常用来谈日常衣食和生活中的照应。",
      source: { title: "《四柱预测讲义》福星贵人表", url: fortuneLecture + "#page=45" } }, from, "stem", `查福星贵人，${p.stem}要找${[...fortune].join("或")}。`);
    const group = starTrines.find(g => g.members.includes(p.branch));
    if (group?.jie === branch) add(yearMonthLegend.jiesha, from, "branch", `查劫煞，${group.members}这一组要找${branch}。`);
    if (group?.wang === branch) add(yearMonthLegend.wangshen, from, "branch", `查亡神，${group.members}这一组要找${branch}。`);
    if (netPartners[p.branch] === branch) add(monthBranchLegend.luowang, from, "branch",
      `按地支配对，${"戌亥".includes(branch) ? "戌亥为天罗" : "辰巳为地网"}。见${p.branch}就找${branch}。`);
  }
  const de = dexiuMonthGroups.find(g => g.months.includes(month.branch));
  if (de && (de.de.includes(stem) || de.xiu.includes(stem))) {
    const match = [de.de.includes(stem) && `“德”看${de.de}`, de.xiu.includes(stem) && `“秀”看${de.xiu}`].filter(Boolean).join("，");
    add({ name: "德秀贵人", meaning: "德秀常用来谈品行和才学，这里只查写在上面的天干。", source: dexiuSource },
      "month", "branch", `${month.branch}月归在${de.months}这一组，${match}。`, "stem");
  }
  const virtue = monthVirtues.find(g => g.months.includes(month.branch));
  if (virtue?.stem === stem) add(monthBranchLegend.yuede, "month", "branch", `查月德贵人，${virtue.months}这一组要找${stem}。`, "stem");
  if (bladeByMonth[month.branch] === branch) add(monthBranchLegend.xueren, "month", "branch", `血刃表里，${month.branch}月对应${branch}。`);
  if (bladeByDayStem[day.stem] === branch) add(yearMonthLegend.yangren, "day", "stem", `按十二长生的帝旺位查羊刃，${day.stem}对应${branch}。`);
  for (const voidness of natalVoidOrigins(revision)) {
    if (voidness.pair.includes(branch)) add({ name: "空亡", meaning: "十天排成一旬，十二地支里有两个没轮上，叫旬空。",
      source: { title: referenceSources.voidness.label, url: referenceSources.voidness.href } },
      voidness.position, "ganZhi", `${voidness.ganZhi}在${voidness.xun}旬，这一旬空${voidness.pair}。`);
  }
  const i = branches.indexOf(year.branch);
  if (i >= 0 && branches[(i + 9) % 12] === branch) add(yearMonthLegend.pima, "year", "branch", `从${year.branch}倒数三位到${branch}，这就是披麻的位置。`);
  if (i >= 0 && branches[(15 - i) % 12] === branch) add(monthBranchLegend.hongluan, "year", "branch", `红鸾从子年配卯开始，年支顺排，红鸾倒排。${year.branch}年要找${branch}。`);
  const sex = revision.input.sex;
  if (i >= 0 && (sex === "male" || sex === "female")) {
    const yang = "甲丙戊庚壬".includes(year.stem);
    const forward = yang === (sex === "male");
    if (branches[(i + (forward ? 7 : 5)) % 12] === branch) add(monthBranchLegend.yuanchen, "year", "ganZhi",
      `按${yang ? "阳" : "阴"}年${sex === "male" ? "男" : "女"}命查元辰。与${year.branch}相冲的是${branches[(i + 6) % 12]}，从这里${forward ? "顺" : "倒"}数一位到${branch}。`);
  }
  return [...entries.values()];
}
