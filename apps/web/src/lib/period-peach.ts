import type { RevisionRecord } from "@hakimi/contracts";
import { knownNatalPillars } from "./natal-chart-pillars";
import { peachLookup } from "./natal-relationship-stars";

export const periodPeachSource = {
  label: "对照年支和日支查桃花",
  url: "https://www.iwzbz.com/artical/pcbook/v2/3_1_0_29.html"
};

// The birth chart's own reading starts at the year branch. For the period
// comparison, also check the day branch and keep the two origins identifiable.
export function peachComparison(revision: RevisionRecord) {
  const natal = knownNatalPillars(revision);
  const origins = (["year", "day"] as const).flatMap(position => {
    const pillar = revision.facts.pillars[position];
    const lookup = peachLookup(pillar.branch);
    return lookup ? [{ position, label: position === "year" ? "年支" : "日支", branch: pillar.branch, ...lookup }] : [];
  });
  if (origins.length !== 2) return null;
  const targets = [...new Set(origins.map(origin => origin.target))];
  const natalHits = natal.filter(pillar => targets.includes(pillar.branch));
  const known = natal.length === 3 ? "已知的三柱" : "出生四柱";
  const dayOnly = natalHits.length > 0 && natalHits.every(hit => hit.branch !== origins[0]!.target);
  const birth = natalHits.length
    ? `${dayOnly ? "按日支另查，" : ""}${natalHits.map(p => p.label + "的“" + p.branch + "”").join("、")}能查到桃花`
    : `${known}里没见桃花`;
  const rules = origins.map(origin => `${origin.label}${origin.branch}属${origin.group}这一组，要找“${origin.target}”。`).join("");
  const checked = natal.map(pillar => pillar.branch).join("、");
  const result = natalHits.length ? "其中有" + [...new Set(natalHits.map(p => p.branch))].join("、")
    : targets.length === 1 ? `没有${targets[0]}` : `没有${targets.join("，也没有")}`;
  const scope = natal.length === 3 ? "出生时辰不详，时柱还不能查。" : "";
  const extraMethod = natalHits.some(hit => hit.branch !== origins[0]!.target)
    ? "出生盘的桃花栏按年支查。这里也把日支的查法列出来。" : "";
  const explanation = `${rules}${known}下面的字依次是${checked}，${result}。${scope}${extraMethod}`;
  return { natal, origins, targets, birth, explanation };
}

export function describePeach(chart: NonNullable<ReturnType<typeof peachComparison>>, label: string, ganZhi: string) {
  const branch = ganZhi[1];
  const matched = chart.origins.filter(origin => origin.target === branch);
  if (!matched.length) return null;
  const from = matched.map(origin => origin.label + "“" + origin.branch + "”").join("和");
  const start = label === "流月" ? `${chart.birth}。这个月是${ganZhi}月，` : "";
  return { matched, summary: `${start}从${from}查，桃花就落在${label}的“${branch}”上。` };
}

export function peachTiming(chart: NonNullable<ReturnType<typeof peachComparison>>, year: string, luck: string[]) {
  const levels = [...luck.map(pair => ({ pair, label: "大运" })), { pair: year, label: "流年" }];
  const matched = levels.filter(level => chart.targets.includes(level.pair[1] ?? ""));
  if (matched.length) return matched.map(level => level.pair + level.label).join("、") + "也能查到桃花。";
  const luckBranches = luck.map(pair => pair[1]).join("、");
  const compared = luck.length ? `大运的${luckBranches}和流年的${year[1]}都` : `流年的${year[1]}`;
  return compared + "没有对上。" + (luck.length > 1 ? "交运前后，桃花都在流月。" : "");
}

export function readPeriodPeach(revision: RevisionRecord, year: string, month: string, luck: string | null) {
  const chart = peachComparison(revision);
  if (!chart || !year[1]) return null;
  const hit = describePeach(chart, "流月", month);
  if (!hit) return null;
  const timing = peachTiming(chart, year, luck ? [luck] : []);
  return { summary: hit.summary, explanation: chart.explanation, timing };
}
