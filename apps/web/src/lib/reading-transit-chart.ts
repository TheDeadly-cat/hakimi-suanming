import type { RevisionRecord } from "@hakimi/contracts";
import { I18n, LunarUtil } from "lunar-typescript";
import { canonicalizeStrengthTenGod } from "../../../../packages/bazi-interpretation/src/strength-policy";
import { tenGodDerivation } from "./annual-reading-basis";
import { readNatalPillarStars } from "./natal-pillar-stars";
import { tenGodRoleWords } from "./ten-god-role-words";
import { transitStarTraces, type StarPosition } from "./transit-star-traces";
import { readPillarNayin } from "./pillar-nayin";

export interface TransitChartInput {
  revision: RevisionRecord;
  year: string;
  month?: string;
  /** Non-overlapping luck intervals, already restricted to the displayed period. */
  luck: readonly { ganZhi: string; startInstant: string; endExclusiveInstant: string }[];
}
type Part = "stem" | "branch";
export interface TransitColumn {
  id: string; label: string; pair: string; luck: boolean;
  stem: string; branch: string; stars: StarPosition[]; hidden: string[];
  startInstant?: string; endExclusiveInstant?: string;
}

export function readTransitChart({ revision, year, month, luck }: TransitChartInput): TransitColumn[] {
  const natal = readNatalPillarStars(revision);
  const sorted = [...luck].sort((a, b) => Date.parse(a.startInstant) - Date.parse(b.startInstant));
  if (sorted.some((part,i) => !(Date.parse(part.startInstant) < Date.parse(part.endExclusiveInstant))
    || (i && Date.parse(sorted[i-1]!.endExclusiveInstant) > Date.parse(part.startInstant)))) return [];
  const transits = [
    ...sorted.map((part,i) => ({ ...part, id: "luck:" + part.startInstant, label: sorted.length === 1 ? "大运" : i === 0 ? "交运前" : "交运后", luck: true })),
    { id: "annual", label: "流年", ganZhi: year, luck: false },
    ...(month === undefined ? [] : [{ id: "monthly", label: "流月", ganZhi: month, luck: false }])
  ];
  if ([...natal, ...transits].some(p => !LunarUtil.JIA_ZI.includes(p.ganZhi))) return [];
  return [
    ...natal.map(p => ({
      id: p.name, label: p.label, pair: p.ganZhi, luck: false, stem: p.stem, branch: p.branch,
      hidden: [...revision.facts.pillars[p.name].hiddenStems],
      stars: p.stars.map(star => ({ name: star.name, meaning: star.meaning, traces: star.traces.map(t => ({
        from: t.location.fromPillar, origin: t.location.fromField, at: t.location.atField ?? "branch" as const, basis: t.basis, source: t.source
      })) }))
    })),
    ...transits.map(p => ({ ...p, pair: p.ganZhi, stem: p.ganZhi[0]!, branch: p.ganZhi[1]!,
      hidden: [...(LunarUtil.ZHI_HIDE_GAN[p.ganZhi[1]!] ?? [])],
      stars: transitStarTraces(revision, p.luck ? p.label === "大运" ? "大运" : p.label + "的大运" : p.label, p.ganZhi)
    }))
  ];
}

export function readChartStem(day: string, stem: string, self = false) {
  const name = canonicalizeStrengthTenGod(LunarUtil.SHI_SHEN[day + stem] ?? "");
  const comparison = tenGodDerivation(day, stem, name);
  const words = Object.hasOwn(tenGodRoleWords, name) ? tenGodRoleWords[name as keyof typeof tenGodRoleWords] : null;
  if (!comparison || !words) return null;
  return self
    ? { name: "日主", text: `出生日上面的“${day}”叫日主，属${comparison.dayNature}。看十神时，其他天干都跟这个字比较。` }
    : { name, text: `日主${day}属${comparison.dayNature}，这个${stem}属${comparison.stemNature}。${comparison.relation}，阴阳${comparison.yinYang}，所以叫${name}。传统上常借${name}来谈${words.topic}。` };
}

export function readChartBranch(column: TransitColumn) {
  const { branch, hidden } = column;
  const nature = (LunarUtil.ZHI.indexOf(branch) % 2 === 1 ? "阳" : "阴") + LunarUtil.WU_XING_ZHI[branch];
  const extra = column.id === "day" ? "日柱下方也叫夫妻宫。" : column.id === "month" ? "出生月份的地支也叫月令。" : "";
  return `${column.label}${column.pair}下面的“${branch}”属${nature}。${extra}` + (hidden.length
    ? `${branch}中藏${hidden.join("、")}，排在第一位的${hidden[0]}叫本气。点藏干可以看它和日主的关系。` : "");
}

export function readChartNayin(pair: string) {
  return readPillarNayin(pair, LunarUtil.NAYIN[pair] ?? "");
}

export function readChartStage(day: string, column: TransitColumn, kind: "星运" | "自坐" | "旬空") {
  if (kind === "旬空") {
    const value = LunarUtil.getXunKong(column.pair);
    return { value, text: `${column.label}${column.pair}属于${LunarUtil.getXun(column.pair)}旬，这一旬没轮到${value}。这里查这柱自己的旬空。神煞里的空亡则从出生年柱、日柱起查，看这一柱的地支是否落空。` };
  }
  const stem = kind === "星运" ? day : column.stem;
  const direction = LunarUtil.GAN.indexOf(stem) % 2 === 1 ? 1 : -1;
  const offset = LunarUtil.CHANG_SHENG_OFFSET[stem]!;
  const start = LunarUtil.ZHI[1 + (12 - direction * offset) % 12];
  const n = (offset + direction * (LunarUtil.ZHI.indexOf(column.branch) - 1) + 12) % 12;
  const value = LunarUtil.CHANG_SHENG[n]!;
  const from = kind === "星运" ? "日干" : column.label + "自己的天干";
  return { value, text: `${kind}从${from}${stem}起查，长生在${start}。沿地支${direction === 1 ? "顺" : "逆"}排，${column.label}的${column.branch}排在第${n + 1}位，叫“${value}”。这是十二长生的阶段名。` };
}

// Keep the public partner constants and the complete-set policy aligned with
// relations-core. Incomplete triads are not presented as accomplished facts.
const pairs = [
  { name: "六害", sets: ["子未", "丑午", "寅巳", "卯辰", "申亥", "酉戌"] },
  { name: "六破", sets: ["子酉", "丑辰", "寅亥", "卯午", "巳申", "未戌"] },
  { name: "相刑", sets: ["子卯"] }
];
const triples = [
  { name: "三合", sets: ["申子辰", "亥卯未", "寅午戌", "巳酉丑"] },
  { name: "三会", sets: ["亥子丑", "寅卯辰", "巳午未", "申酉戌"] },
  { name: "三刑", sets: ["寅巳申", "丑未戌"] }
];
export interface TransitRelation { label: string; participants: string[]; text: string }
const partner = (raw?: string) => raw?.replace(/^\{([^}]+)\}$/u, (_, token: string) => I18n.getMessage(token));
const location = (c: TransitColumn, part: Part) => c.label + "的“" + c[part] + "”";
export function transitRelations(columns: TransitColumn[], selected: TransitColumn, part: Part): TransitRelation[] {
  const result: TransitRelation[] = [];
  const value = selected[part];
  // A change of luck interrupts the month. No combination can contain both
  // the outgoing and incoming luck pillar, even if the table displays both.
  const others = columns.filter(c => c.id !== selected.id && !(selected.luck && c.luck));
  const index = (part === "stem" ? LunarUtil.GAN : LunarUtil.ZHI).indexOf(value) - 1;
  const join = partner((part === "stem" ? LunarUtil.HE_GAN_5 : LunarUtil.HE_ZHI_6)[index]);
  const clash = partner((part === "stem" ? LunarUtil.CHONG_GAN_4 : LunarUtil.CHONG)[index]);
  for (const other of others) {
    const names: string[] = [];
    if (other[part] === join) names.push(part === "stem" ? "天干五合" : "六合");
    if (other[part] === clash) names.push(part === "stem" ? "天干相冲" : "六冲");
    if (part === "branch") {
      for (const { name, sets } of pairs) if (sets.some(s => s === value + other.branch || s === other.branch + value)) names.push(name);
      if (value === other.branch && "辰午酉亥".includes(value)) names.push("自刑");
    }
    if (names.length) {
      const label = names.join("、");
      result.push({ label, participants: [selected.id, other.id],
        text: `${location(selected,part)}与${location(other,part)}对应${label}。` +
          (names.includes("六破") && names.includes("六合") ? "合和破各有一张对照表，部分查法只记合。" : "") });
    }
  }
  if (part === "branch") for (const { name, sets } of triples) {
    const group = sets.find(s => s.includes(value));
    if (!group) continue;
    const rest = [...group].filter(branch => branch !== value);
    for (const a of others.filter(c => c.branch === rest[0])) for (const b of others.filter(c => c.branch === rest[1])) {
      if (a.luck && b.luck) continue;
      result.push({ label: name, participants: [selected.id, a.id, b.id],
        text: `${[selected, a, b].map(c => location(c, "branch")).join("、")}，凑齐了${group}${name}。` });
    }
  }
  return result;
}
