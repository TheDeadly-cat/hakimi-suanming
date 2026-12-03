import { LunarUtil } from "lunar-typescript";
import type { PillarFact, RevisionRecord } from "@hakimi/contracts";
import { knownNatalPillars } from "./natal-chart-pillars";

export type PillarReferenceKind = "growth" | "selfGrowth" | "voidness";
export const pillarReferenceFields = [
  { kind: "growth", label: "星运" }, { kind: "selfGrowth", label: "自坐" }, { kind: "voidness", label: "空亡" }
] as const satisfies readonly { kind: PillarReferenceKind; label: string }[];
export interface PillarReferenceCell {
  value: string | null;
  explanation: string;
  meaning: string;
  comparison?: string;
}

const growthSource = {
  label: "读《三命通会》卷二〈论天干阴阳生死〉",
  href: "https://zh.wikisource.org/zh-hans/三命通會/卷二#论天干阴阳生死"
};
export const referenceSources: Record<PillarReferenceKind, { label: string; href: string }> = {
  growth: growthSource,
  selfGrowth: growthSource,
  voidness: { label: "对照六旬干支与旬空表", href: "https://6tail.cn/calendar/lunar.xun.html" }
};

const positions = ["year", "month", "day", "hour"] as const;
type Position = typeof positions[number];
const labels = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" } as const;

function confirmedPillar(pillar: PillarFact, position: Position) {
  return pillar?.name === position && pillar.stem?.length === 1 && pillar.branch?.length === 1 && pillar.ganZhi === pillar.stem + pillar.branch
    && LunarUtil.getJiaZiIndex(pillar.ganZhi) >= 0;
}

function unavailable(explanation: string): PillarReferenceCell {
  return { value: null, explanation, meaning: "" };
}

const stageMeaning: Record<string, string> = {
  长生: "古人用“长生”比喻一轮生长刚刚开始，它是表里的第一位。",
  沐浴: "“沐浴”接在长生后面，名字取自初生后洗浴的情形。",
  冠带: "“冠带”排在沐浴之后，借人长大、穿戴衣冠来形容这个阶段。",
  临官: "“临官”排在冠带之后，古人借成年任事来形容这个阶段。",
  帝旺: "“帝旺”指这一轮走到最盛的位置，下一位是“衰”。",
  衰: "“衰”接在帝旺之后，意思是从最盛的位置开始回落。",
  病: "“病”是这张表里由盛转弱的阶段名。单看这个字，判断不了一个人的健康。",
  死: "“死”是传统上给第八个阶段起的名字，排在“病”和“墓”之间。单看这个字，判断不了人的生死或寿命。",
  墓: "“墓”在这里取收存的意思，古人用它形容一轮生长进入收藏的阶段。",
  绝: "“绝”是上一轮收尽的位置，接下来就是“胎”。单看这个字，判断不了事情的成败。",
  胎: "“胎”指下一轮开始孕育的位置。这里说的是天干在表中的阶段。",
  养: "“养”指新一轮生长前的蓄养，再往下一位就回到“长生”。"
};

function growthCell(pillar: PillarFact, position: Position, day: PillarFact, useDay: boolean): PillarReferenceCell {
  const label = labels[position];
  if (!confirmedPillar(pillar, position)) return unavailable(`${label}的干支暂时无法核对。`);
  if (useDay && !confirmedPillar(day, "day")) return unavailable("读星运要用日干，这份资料的日柱干支暂时无法核对。");
  const stem = useDay ? day.stem : pillar.stem;
  const stemIndex = LunarUtil.GAN.indexOf(stem) - 1, branchIndex = LunarUtil.ZHI.indexOf(pillar.branch) - 1;
  const forward = stemIndex % 2 === 0;
  const direction = forward ? 1 : -1;
  // CHANG_SHENG_OFFSET gives the stage at 子; the starting branch has stage index zero.
  const offset = LunarUtil.CHANG_SHENG_OFFSET[stem]!;
  const startIndex = (12 - direction * offset) % 12;
  const stageIndex = (offset + direction * branchIndex + 12) % 12;
  const value = LunarUtil.CHANG_SHENG[stageIndex]!;
  if (useDay && pillar.twelveGrowth !== value) return unavailable(`${label}保存的长生状态与日干${stem}、${label[0]}支${pillar.branch}核对不上。`);
  const start = LunarUtil.ZHI[startIndex + 1];
  const basis = useDay ? `星运用日柱${day.ganZhi}的日干${stem}` : `自坐用${label}${pillar.ganZhi}自己的天干${stem}`;
  const path = stageIndex === 0 ? `${pillar.branch}正好在起点，所以是长生。`
    : `${pillar.branch}排在第${stageIndex + 1}位，叫“${value}”。`;
  const explanation = `${basis}，对照${label}下面的${pillar.branch}。${stem}是${forward ? "阳" : "阴"}干，长生从${start}起，沿地支${forward ? "顺排" : "逆排"}。${path}`;
  return { value, explanation, meaning: stageMeaning[value]! };
}

function confirmedVoid(pillar: PillarFact, position: Position) {
  if (!confirmedPillar(pillar, position)) return null;
  const xun = LunarUtil.getXun(pillar.ganZhi);
  const pair = LunarUtil.getXunKong(pillar.ganZhi);
  if (!xun || !pair || pillar.xun !== xun || pillar.voidBranches !== pair) return null;
  return { xun, pair, last: LunarUtil.JIA_ZI[LunarUtil.getJiaZiIndex(xun) + 9]! };
}

export function natalVoidOrigins(revision: RevisionRecord) {
  return (["year", "day"] as const).flatMap(position => {
    const pillar = revision.facts.pillars[position];
    const span = confirmedVoid(pillar, position);
    return span ? [{ position, ganZhi: pillar.ganZhi, ...span }] : [];
  });
}

export function matchingVoidOrigins(origins: ReturnType<typeof natalVoidOrigins>, pillar: PillarFact) {
  if (!confirmedPillar(pillar, pillar.name)) return [];
  return origins.filter(origin => origin.position !== pillar.name && origin.pair.includes(pillar.branch));
}

export function readOwnVoid(pillar: PillarFact, position: Position): PillarReferenceCell {
  const own = confirmedVoid(pillar, position);
  const label = labels[position];
  if (!own) return unavailable(`${label}的干支、旬和空亡暂时无法一起核对。`);
  const pair = [...own.pair].join("、");
  const explanation = `${label}${pillar.ganZhi}属${own.xun}旬。从${own.xun}排到${own.last}，十个天干都配完了，十二个地支里还剩${pair}。这就是这一柱的旬空。`;
  return { value: own.pair, explanation, meaning: "" };
}

export function readPillarReferences(revision: RevisionRecord) {
  const day = revision.facts.pillars.day;
  const origins = natalVoidOrigins(revision);
  const dayVoid = origins.find(origin => origin.position === "day");
  const known = knownNatalPillars(revision);
  const validated = known.filter((candidate, i) => confirmedPillar(candidate, positions[i]!));
  const dayVoidHits = dayVoid ? validated.filter(candidate => dayVoid.pair.includes(candidate.branch))
    .map(candidate => labels[candidate.name][0] + "支" + candidate.branch) : [];
  return known.map((pillar, i) => {
    const position = positions[i]!, label = labels[position];
    const voidness = readOwnVoid(pillar, position);
    if (voidness.value) {
      let meaning = "要看这一柱是否落入日柱的空亡，还需要核实日柱的旬空。";
      if (dayVoid) {
        const base = `按日柱${day.ganZhi}查，${dayVoid.xun}旬空${dayVoid.pair}。`;
        if (position === "day") {
          meaning = base + (dayVoidHits.length ? `对照这张盘，${dayVoidHits.join("、")}落在这两个字里。`
            : validated.length === known.length ? `这份资料已知的${known.length === 3 ? "三" : "四"}柱中，都没见到这两个地支。` : "其余柱的地支资料还需核对。");
        } else {
          meaning = base + `${label[0]}支是${pillar.branch}，${dayVoid.pair.includes(pillar.branch) ? "落在日柱的旬空里" : "不在这两个字里"}。`;
        }
      }
      const yearHit = matchingVoidOrigins(origins, pillar).find(origin => origin.position === "year");
      if (yearHit) voidness.comparison = `按年柱${yearHit.ganZhi}查，${yearHit.xun}旬空${yearHit.pair}，${label[0]}支${pillar.branch}落在年柱的旬空里。`;
      voidness.meaning = meaning;
    }
    const growth = growthCell(pillar, position, day, true), selfGrowth = growthCell(pillar, position, day, false);
    if (growth.value && selfGrowth.value) {
      if (day.stem === pillar.stem) {
        growth.comparison = selfGrowth.comparison = `这一柱的天干和日干都是${day.stem}，所以星运和自坐同为“${growth.value}”。`;
      } else {
        const branch = `同一个${label[0]}支${pillar.branch}`;
        growth.comparison = `${branch}，换用${label[0]}干${pillar.stem}查自坐，读作“${selfGrowth.value}”。`;
        selfGrowth.comparison = `${branch}，换用日干${day.stem}查星运，读作“${growth.value}”。`;
      }
    }
    const valid = confirmedPillar(pillar, position);
    return { position, label, ganZhi: valid ? pillar.ganZhi : "待核对", growth, selfGrowth, voidness,
      inDayVoid: valid && dayVoid ? dayVoid.pair.includes(pillar.branch) : null };
  });
}

export function pillarReferencesMarkdown(revision: RevisionRecord) {
  const pillars = readPillarReferences(revision);
  const paragraphs = ["## 星运、自坐和空亡"];
  if (pillars.length < 4) paragraphs.push("出生时辰不详，只列已知三柱。");
  for (const pillar of pillars) {
    paragraphs.push(`### ${pillar.label} · ${pillar.ganZhi}`);
    for (const { kind, label } of pillarReferenceFields) {
      const cell = pillar[kind];
      paragraphs.push(`**${label} · ${cell.value ?? "待核对"}**　${cell.explanation}${cell.meaning}${cell.comparison ?? ""}`);
    }
  }
  for (const source of [referenceSources.growth, referenceSources.voidness]) paragraphs.push(`${source.label}\n出处网址：${source.href}`);
  return paragraphs.join("\n\n");
}
