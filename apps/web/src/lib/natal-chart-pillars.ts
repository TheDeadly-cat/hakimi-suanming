import type { RevisionRecord } from "@hakimi/contracts";
import type { NatalUsefulGuidance } from "../../../../packages/bazi-interpretation/src/natal-useful-guidance";
import { strengthElementForStem, strengthElementLabel, strengthElementRelation } from "../../../../packages/bazi-interpretation/src/strength-assessment-core";
import { tenGodRoleWords } from "./ten-god-role-words";

const positions = ["year", "month", "day", "hour"] as const;
const stems = "甲乙丙丁戊己庚辛壬癸";
const branches = "子丑寅卯辰巳午未申酉戌亥";
const elements = ["木", "火", "土", "金", "水"] as const;

export function knownNatalPillars(revision: RevisionRecord) {
  const unknownHour = revision.input.timePrecision === "unknown_hour" || revision.input.timePrecision === "date_only";
  return positions.filter(position => !unknownHour || position !== "hour").map(position => revision.facts.pillars[position]);
}

export function natalPillarLine(revision: RevisionRecord) {
  const pillars = knownNatalPillars(revision);
  return pillars.map(pillar => pillar.label + pillar.ganZhi).join("、") + (pillars.length === 3 ? "。出生时刻不详，时柱留空。" : "。");
}

function polarity(index: number) {
  return index % 2 === 0 ? "阳" : "阴";
}

export function readNatalPillars(revision: RevisionRecord, guidance?: NatalUsefulGuidance | null) {
  const pillars = knownNatalPillars(revision);
  if (!pillars.every(pillar => stems.includes(pillar.stem) && branches.includes(pillar.branch)
    && pillar.ganZhi === pillar.stem + pillar.branch && /^[木火土金水]{2}$/u.test(pillar.wuXing))) return null;

  const day = revision.facts.pillars.day;
  const month = revision.facts.pillars.month;
  const dayElement = strengthElementForStem(day.stem);
  const monthElement = strengthElementForStem(month.stem);
  const dayName = day.stem + strengthElementLabel(dayElement);
  const monthName = month.stem + strengthElementLabel(monthElement);
  const dayPolarity = polarity(stems.indexOf(day.stem));
  const monthPolarity = polarity(stems.indexOf(month.stem));
  const relation = strengthElementRelation(dayElement, monthElement);
  const verbs = {
    same_element: "两个字同属" + strengthElementLabel(dayElement),
    generates_day_master: monthName + "生" + dayName,
    generated_by_day_master: dayName + "生" + monthName,
    controls_day_master: monthName + "克" + dayName,
    controlled_by_day_master: dayName + "克" + monthName,
    day_master_self: "两个字同属" + strengthElementLabel(dayElement)
  };
  const rows = pillars.map(pillar => ({
    label: pillar.label, ganZhi: pillar.ganZhi,
    stem: pillar.stem + "属" + polarity(stems.indexOf(pillar.stem)) + pillar.wuXing[0],
    branch: pillar.branch + "属" + polarity(branches.indexOf(pillar.branch)) + pillar.wuXing[1],
    hidden: pillar.hiddenStems.join("、")
  }));
  const counts = elements.map(element => element + pillars.flatMap(pillar => [...pillar.wuXing]).filter(value => value === element).length);
  const monthRole = Object.hasOwn(tenGodRoleWords, month.stemTenGod) ? tenGodRoleWords[month.stemTenGod as keyof typeof tenGodRoleWords] : undefined;
  const mainStem = month.hiddenStems[0];
  let season;
  if (mainStem && stems.includes(mainStem)) {
    const monthQi = strengthElementForStem(mainStem);
    const influence = {
      same_element: "和日主同属一个五行，读强弱时要算上一份同类支持",
      generates_day_master: "能生日主，读强弱时要考虑这一份支持",
      generated_by_day_master: "由日主所生，读强弱时要考虑日主在这里也有消耗",
      controls_day_master: "克日主，读强弱时要考虑这个季节给它的约束",
      controlled_by_day_master: "受日主所克，读强弱时要看日主有没有余力承受这种消耗",
      day_master_self: "和日主同属一个五行，读强弱时要算上一份同类支持"
    }[strengthElementRelation(dayElement, monthQi)];
    season = `“${month.branch}”里排在首位的藏干是${mainStem}，属${strengthElementLabel(monthQi)}，${influence}。另外几柱还可能生它、耗它或克它，所以只数五行个数还定不下强弱。`;
  }
  const binding = guidance?.sourceBinding;
  const bound = binding?.revisionId === revision.id && binding.chartResultHash === revision.manifest.resultHash
    && binding.includeHour === (pillars.length === 4) ? guidance : undefined;
  const primary = bound?.answer.primaryStems.map(stem => bound.entries.find(entry => entry.stem === stem && entry.presence !== "absent")).filter(entry => entry !== undefined);
  const useful = primary?.length ? `这张盘取用时先看${primary.map(entry => entry.stem + "（" + entry.tenGod + "）").join("、")}。“取用”问的是这些字能帮上什么忙，还要看它写在天干还是藏在地支，以及旁边的字怎样配合。` : null;
  return {
    day: `日柱是${day.ganZhi}，第一个字“${day.stem}”就是日主，五行属${strengthElementLabel(dayElement)}，属${dayPolarity}。读十神时，其他字都和它比较。`,
    month: `出生月的月柱是${month.ganZhi}。“${month.branch}”是月支，读盘时也叫月令。看日主在这个季节得不得力，要参考这个字。`,
    example: `拿月柱的“${month.stem}”来比：${verbs[relation]}，${dayPolarity === monthPolarity ? "两字阴阳相同" : "两字一阴一阳"}，所以月干在这张盘里叫“${month.stemTenGod}”。`,
    scene: monthRole?.scenes.month, season, useful, guidance: bound,
    counts: `只数${pillars.length === 4 ? "四柱表面的八个字" : "已知三柱表面的六个字"}，${counts.join("、")}。藏干另列。看五行强弱，还要看出生的月份和藏干。`,
    rows
  };
}

export const natalPillarsChapter = "四柱、阴阳与五行";

export function natalPillarsMarkdown(revision: RevisionRecord, guidance?: NatalUsefulGuidance | null) {
  const reading = readNatalPillars(revision, guidance);
  const heading = `## ${natalPillarsChapter}`;
  if (!reading) return heading + "\n\n这份资料的四柱与五行暂时无法核对。";
  return [heading, natalPillarLine(revision), reading.day, reading.example, reading.scene, reading.month, reading.season, reading.counts,
    ...reading.rows.map(row => `${row.label}${row.ganZhi}：${row.stem}，${row.branch}，藏干${row.hidden}。`),
    reading.useful, reading.guidance?.answer.summary, reading.guidance?.balanceText, reading.guidance?.seasonalText].filter(Boolean).join("\n\n");
}
