import type { PillarFact, RevisionRecord } from "@hakimi/contracts";
import type { NatalStarReading, NatalStarTrace } from "./natal-pillar-stars";

const branches = [..."子丑寅卯辰巳午未申酉戌亥"];
const taijiGroups = [
  { stems: "甲乙", targets: "子午" }, { stems: "丙丁", targets: "卯酉" },
  { stems: "戊己", targets: "辰戌丑未" }, { stems: "庚辛", targets: "寅亥" },
  { stems: "壬癸", targets: "巳申" }
];
const bladeByDayStem: Readonly<Record<string, string>> = {
  甲: "卯", 乙: "寅", 丙: "午", 丁: "巳", 戊: "午", 己: "巳", 庚: "酉", 辛: "申", 壬: "子", 癸: "亥"
};
const trines = [
  { members: "寅午戌", jie: "亥", wang: "巳" }, { members: "申子辰", jie: "巳", wang: "亥" },
  { members: "巳酉丑", jie: "寅", wang: "申" }, { members: "亥卯未", jie: "申", wang: "寅" }
];

const trineSource = { title: "读《三命通会》卷三〈论劫煞亡神〉", url: "https://www.shidianguji.com/book/SK1610/chapter/1kf5v6v49sx7p" };
const stars = {
  taiji: {
    name: "太极贵人", meaning: "古人用“太极”讲事物有始有终，也借这个名字谈好学、爱追问根由。",
    source: { title: "读《三命通会》卷三〈论太极贵〉", url: "https://www.shidianguji.com/book/SK1610/chapter/1ktkuwj016kui" }
  },
  yangren: {
    name: "羊刃", meaning: "“刃”原指刀锋。古人借它来形容一股很强的劲头。",
    source: { title: "查《易隐》卷首〈附刃星辨〉的十干刃位", url: "https://shuyuan.zhiming.life/read/易隐/7#:~:text=附刃星辨" }
  },
  jiesha: {
    name: "劫煞", meaning: "古书用“劫”表示从外面夺取，借它讲原有的事受到外力干扰。", source: trineSource
  },
  pima: {
    name: "披麻", meaning: "“披麻”这个名字来自旧时穿麻衣守丧的风俗。这里标出的是地支之间的间隔。",
    source: { title: "查《易隐》卷首年支表的卷舌、披麻两行", url: "https://shuyuan.zhiming.life/read/易隐/6#:~:text=卷舌,披麻" }
  },
  wangshen: {
    name: "亡神", meaning: "这里的“亡”取遗失的意思。《三命通会》用它讲从内部失落，与从外面夺去的“劫”相对。", source: trineSource
  }
};
type StarId = keyof typeof stars;

export { taijiGroups, bladeByDayStem, trines as starTrines, stars as yearMonthLegend };

export function readYearMonthStars(revision: RevisionRecord, pillar: PillarFact): NatalStarReading[] {
  const { year, day } = revision.facts.pillars;
  const traces: Record<StarId, NatalStarTrace[]> = { taiji: [], yangren: [], jiesha: [], pima: [], wangshen: [] };
  function add(id: StarId, fromPillar: "year" | "day", fromField: "stem" | "branch", rule: string) {
    const origin = revision.facts.pillars[fromPillar];
    const place = fromField === "stem" ? "上面" : "下面";
    traces[id].push({
      basis: `从${origin.label}${origin.ganZhi}${place}的“${origin[fromField]}”起查。${rule}${pillar.label}${pillar.ganZhi}下面正是“${pillar.branch}”，所以${stars[id].name}落在${pillar.label}。`,
      location: { fromPillar, fromField, atPillar: pillar.name }, source: stars[id].source
    });
  }
  for (const position of ["year", "day"] as const) {
    const origin = revision.facts.pillars[position];
    const taiji = taijiGroups.find(group => [...group.stems].includes(origin.stem));
    if (taiji && [...taiji.targets].includes(pillar.branch)) {
      add("taiji", position, "stem", `查太极贵人，${[...taiji.stems].join("、")}这一组看${[...taiji.targets].join("、")}，四柱里见到一个就算。`);
    }
    if (position === pillar.name) continue;
    const trine = trines.find(group => [...group.members].includes(origin.branch));
    if (trine?.jie === pillar.branch) {
      add("jiesha", position, "branch", `“${origin.branch}”属于${trine.members}这一组。查劫煞，从组末的${trine.members[2]}往后数一位，找到${trine.jie}。`);
    }
    if (trine?.wang === pillar.branch) {
      add("wangshen", position, "branch", `“${origin.branch}”属于${trine.members}这一组。查亡神，从组中间的${trine.members[1]}倒数一位，找到${trine.wang}。`);
    }
  }
  if (bladeByDayStem[day.stem] === pillar.branch) {
    const forward = "甲丙戊庚壬".includes(day.stem);
    const bladeIndex = branches.indexOf(pillar.branch);
    const path = [4, 3, 2, 1, 0].map(distance => branches[(bladeIndex + (forward ? -distance : distance) + 12) % 12]);
    add("yangren", "day", "stem", `按日干查羊刃，要找十二长生表里的第五位“帝旺”。${day.stem}是${forward ? "阳" : "阴"}干，从长生的${path[0]}起${forward ? "顺" : "逆"}数，依次是${path.join("、")}，第五位就是${pillar.branch}。`);
  }
  const yearIndex = branches.indexOf(year.branch);
  if (yearIndex >= 0 && pillar.name !== "year") {
    const steps = [1, 2, 3].map(step => branches[(yearIndex + 12 - step) % 12]);
    if (steps[2] === pillar.branch) {
      add("pima", "year", "branch", `查披麻，要从年支往回数三位。依次数${steps.join("、")}，第三位是${pillar.branch}。`);
    }
  }
  return (Object.keys(stars) as StarId[]).filter(id => traces[id].length).map(id => ({
    key: pillar.name + "-" + id, name: stars[id].name, title: pillar.label + "的" + stars[id].name,
    meaning: stars[id].meaning, example: "", traces: traces[id]
  }));
}
