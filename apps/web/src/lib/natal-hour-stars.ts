import type { PillarFact, RevisionRecord } from "@hakimi/contracts";
import type { NatalStarLocation, NatalStarReading, NatalStarTrace } from "./natal-pillar-stars";

const branches = [..."子丑寅卯辰巳午未申酉戌亥"];
const monthVirtues = [
  { months: "寅午戌", stem: "丙" }, { months: "申子辰", stem: "壬" },
  { months: "巳酉丑", stem: "庚" }, { months: "亥卯未", stem: "甲" }
];
const netPartners: Readonly<Record<string, string>> = { 戌: "亥", 亥: "戌", 辰: "巳", 巳: "辰" };
const bladeByMonth: Readonly<Record<string, string>> = {
  寅: "丑", 卯: "未", 辰: "寅", 巳: "申", 午: "卯", 未: "酉",
  申: "辰", 酉: "戌", 戌: "巳", 亥: "亥", 子: "午", 丑: "子"
};

const stars = {
  yuede: {
    name: "月德贵人",
    meaning: "“月德”里的“月”指出生的月份。古人借“德”说待人宽厚、遇事愿意帮人。",
    source: { title: "读《三命通会》卷三〈论天月德〉", url: "https://www.shidianguji.com/book/SK1610/chapter/1kf5v6v49rvad" }
  },
  luowang: {
    name: "天罗地网",
    meaning: "“罗”和“网”都有网的意思，古人用来比喻牵绊。这里按年支、日支配对，另有按年柱纳音查日支的古法。",
    source: { title: "对照《问真神煞大全》的两种查法", url: "https://www.iwzbz.com/artical/pcbook/v2/3_1_0_28.html" }
  },
  hongluan: {
    name: "红鸾",
    meaning: "民间常用“红鸾”谈姻缘和喜事。出生盘上能查到红鸾，单凭这一处还推不出哪年结婚。",
    source: { title: "查《问真神煞大全》红鸾表", url: "https://www.iwzbz.com/artical/pcbook/v2/3_1_0_35.html" }
  },
  yuanchen: {
    name: "元辰",
    meaning: "《三命通会》用“相背”解释元辰。两个人原本约好同行，后来各有安排，就能体会这个词的意思。",
    source: { title: "读《三命通会》卷三〈论元辰〉", url: "https://www.shidianguji.com/book/SK1610/chapter/1kutiho2qvf2r" }
  },
  xueren: {
    name: "血刃",
    meaning: "“血刃”是古人谈磕碰、受伤时用的名字。单凭出生月份和一个地支，判断不了一个人会不会受伤。",
    source: { title: "查《问真神煞大全》血刃月支表", url: "https://www.iwzbz.com/artical/pcbook/v2/3_1_0_25.html" }
  }
};
type StarId = keyof typeof stars;

export { monthVirtues, netPartners, bladeByMonth, stars as monthBranchLegend };

export function readHourStars(revision: RevisionRecord, pillar: PillarFact): NatalStarReading[] {
  const { year, month } = revision.facts.pillars;
  const { sex, timePrecision } = revision.input;
  if (pillar.name === "hour" && (timePrecision === "unknown_hour" || timePrecision === "date_only")) return [];

  const traces: Record<StarId, NatalStarTrace[]> = { yuede: [], luowang: [], hongluan: [], yuanchen: [], xueren: [] };
  function add(id: StarId, fromPillar: NatalStarLocation["fromPillar"], rule: string) {
    const origin = revision.facts.pillars[fromPillar];
    const fromField = id === "yuanchen" ? "ganZhi" : "branch";
    const atField = id === "yuede" ? "stem" : "branch";
    const start = fromField === "ganZhi" ? origin.ganZhi : `${origin.ganZhi}下面的“${origin.branch}”`;
    const place = atField === "stem" ? "上面" : "下面";
    traces[id].push({
      basis: `从${origin.label}${start}起查。${rule}${pillar.label}${pillar.ganZhi}${place}正是“${pillar[atField]}”，所以${stars[id].name}标在${pillar.label}。`,
      location: { fromPillar, fromField, atPillar: pillar.name, atField }, source: stars[id].source
    });
  }

  const group = monthVirtues.find(entry => [...entry.months].includes(month.branch));
  if (group && group.stem === pillar.stem) {
    add("yuede", "month", `${month.branch}月归在${group.months}这一组，查月德要在四柱上面的天干里找“${group.stem}”。`);
  }
  for (const position of ["year", "day"] as const) {
    const origin = revision.facts.pillars[position];
    if (position === pillar.name || netPartners[origin.branch] !== pillar.branch) continue;
    const pair = "戌亥".includes(origin.branch) ? "戌和亥配成“天罗”" : "辰和巳配成“地网”";
    add("luowang", position, `${pair}。已有${origin.branch}，就在其余三柱找${pillar.branch}。`);
  }

  const yearIndex = branches.indexOf(year.branch);
  if (yearIndex >= 0 && pillar.name !== "year") {
    // 子年从卯起，年支每前进一位，红鸾倒退一位。
    if (branches[(3 - yearIndex + 12) % 12] === pillar.branch) {
      add("hongluan", "year", `红鸾表从子年配卯开始，年支顺排，红鸾倒排。排到${year.branch}年，要在其余三柱找${pillar.branch}。`);
    }
    if (sex === "male" || sex === "female") {
      const yang = [..."甲丙戊庚壬"].includes(year.stem);
      const forward = yang === (sex === "male");
      const opposite = branches[(yearIndex + 6) % 12];
      const target = branches[(yearIndex + (forward ? 7 : 5)) % 12];
      if (target === pillar.branch) {
        add("yuanchen", "year", `年干${year.stem}属${yang ? "阳" : "阴"}，这张盘按${yang ? "阳" : "阴"}年${sex === "male" ? "男" : "女"}命查。与年支${year.branch}相冲的是${opposite}，从${opposite}${forward ? "顺" : "倒"}数一位到${target}。`);
      }
    }
  }
  if (bladeByMonth[month.branch] === pillar.branch) {
    add("xueren", "month", `血刃按出生月的地支查表。${month.branch}月对应“${pillar.branch}”，四柱里哪一柱的地支是${pillar.branch}，就看哪一柱。`);
  }
  return (Object.keys(stars) as StarId[]).filter(id => traces[id].length).map(id => ({
    key: pillar.name + "-" + id, name: stars[id].name, title: pillar.label + "的" + stars[id].name,
    meaning: stars[id].meaning, example: "", traces: traces[id]
  }));
}
