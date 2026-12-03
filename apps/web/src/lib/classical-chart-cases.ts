import type { RevisionRecord } from "@hakimi/contracts";
import { NATAL_WEALTH_RESOURCE_SOURCES } from "../../../../packages/bazi-interpretation/src/natal-wealth-resource-sources";
import { knownNatalPillars } from "./natal-chart-pillars";

const positions = ["year", "month", "day", "hour"] as const;
const labels = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" } as const;
type FourPillars = readonly [string, string, string, string];
type CaseSource = { title: string; url: string; note?: string };
type ClassicalCase = { name: string; pillars: FourPillars; source: CaseSource };

// In this edition some lists repeat the day and hour only at the start of the paragraph.
function collection(volume: 615 | 617, heading: string, day: string, abbreviated = false): CaseSource {
  return {
    title: `《钦定古今图书集成·艺术典》卷${volume}，${day}`,
    url: `https://zh.wikisource.org/wiki/欽定古今圖書集成/博物彙編/藝術典/第${volume}卷#${heading}`,
    note: abbreviated ? `原书在人名后列年柱和月柱，日柱和时柱见本段开头的“${day}”。` : undefined
  };
}

function ziPingSource(id: string, chapter: string, pages: string): CaseSource {
  const entry = NATAL_WEALTH_RESOURCE_SOURCES.find(source => source.id === id);
  if (!entry) throw new Error(`缺少古例出处 ${id}`);
  return { title: `沈孝瞻《子平真诠·${chapter}》，影印本第${pages}页`, url: entry.url };
}

export const classicalChartCases: readonly ClassicalCase[] = [
  { name: "姜应熊", pillars: ["乙酉", "甲申", "辛巳", "丙申"], source: collection(617, "六辛日申時斷", "辛巳日丙申时", true) },
  { name: "姜金和", pillars: ["乙亥", "甲申", "戊子", "丙辰"], source: collection(615, "六戊日丙辰時斷", "戊子日丙辰时", true) },
  { name: "王良桂", pillars: ["辛酉", "庚子", "戊子", "丙辰"], source: collection(615, "六戊日丙辰時斷", "戊子日丙辰时") },
  { name: "魏国公", pillars: ["丁巳", "丁未", "戊寅", "丙辰"], source: collection(615, "六戊日丙辰時斷", "戊寅日丙辰时") },
  { name: "徐仁", pillars: ["己巳", "戊辰", "戊辰", "丙辰"], source: collection(615, "六戊日丙辰時斷", "戊辰日丙辰时") },
  { name: "薛侍郎", pillars: ["戊戌", "甲子", "辛巳", "丙申"], source: collection(617, "六辛日申時斷", "辛巳日丙申时") },
  { name: "丘茂英", pillars: ["丙申", "乙未", "辛卯", "丙申"], source: collection(617, "六辛日申時斷", "辛卯日丙申时") },
  { name: "陆树声", pillars: ["己巳", "丁卯", "辛未", "丙申"], source: collection(617, "六辛日申時斷", "辛未日丙申时") },
  { name: "薛相公", pillars: ["甲申", "壬申", "乙巳", "戊寅"], source: ziPingSource("natal-zq-official-wealth-resource-separated", "论正官", "65") },
  { name: "《论正官》无名例", pillars: ["壬戌", "丁未", "戊申", "乙卯"], source: ziPingSource("natal-zq-official-wealth-resource-combined", "论正官", "65–66") },
  { name: "和都统制", pillars: ["丁酉", "己酉", "戊子", "壬子"], source: ziPingSource("natal-zq-hurting-wealth-heavy", "论伤官", "83–84") },
  { name: "都御史", pillars: ["壬戌", "己酉", "戊午", "丁巳"], source: ziPingSource("natal-zq-hurting-resource-heavy", "论伤官", "84") }
];

export function matchingClassicalCases(revision: RevisionRecord) {
  const known = new Map(knownNatalPillars(revision).map(pillar => [pillar.name, pillar.ganZhi]));
  return classicalChartCases.map(example => {
    const rows = positions.map((position, index) => {
      const current = known.get(position);
      const historical = example.pillars[index]!;
      return { position, label: labels[position], current, historical, same: current === historical };
    });
    return { example, rows, same: rows.filter(row => row.same) };
  }).filter(match => match.same.length >= 2).sort((first, second) => second.same.length - first.same.length);
}
