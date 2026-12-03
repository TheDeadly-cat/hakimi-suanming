import type { RevisionRecord } from "@hakimi/contracts";
import type { NatalUsefulGuidance } from "../../../../packages/bazi-interpretation/src/natal-useful-guidance";
import { strengthElementForStem, strengthElementLabel, strengthElementRelation } from "../../../../packages/bazi-interpretation/src/strength-assessment-core";
import { tenGodRoleWords } from "./ten-god-role-words";
import { readPillarNayin } from "./pillar-nayin";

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

// Beginning of each solar-term month, starting with the month of 寅.
const monthOpenings = ["立春", "惊蛰", "清明", "立夏", "芒种", "小暑", "立秋", "白露", "寒露", "立冬", "大雪", "小寒"];

function monthFromBirthday(revision: RevisionRecord) {
  const { calendar, pillars } = revision.facts;
  const monthIndex = "寅卯辰巳午未申酉戌亥子丑".indexOf(pillars.month.branch);
  const yearStem = stems.indexOf(pillars.year.stem);
  if (yearStem < 0 || monthIndex < 0) return;
  const first = (yearStem % 5 * 2 + 2) % 10;
  const opening = monthOpenings[monthIndex];
  const next = monthOpenings[(monthIndex + 1) % 12];
  if (!calendar.previousJie?.startsWith(opening + " · ") || !calendar.nextJie?.startsWith(next + " · ")
    || stems[(first + monthIndex) % 10] !== pillars.month.stem) return;
  const birthday = calendar.solarText.split(/[ T]/)[0];
  if (!["exact_minute", "exact_second"].includes(revision.input.timePrecision)) {
    return `从${opening}起到${next}前是${pillars.month.branch}月。这份资料只记到日期或时段，如果出生在交节附近，月柱还要用更准确的钟点核对。`;
  }
  return `按这张盘的公历日期 ${birthday} 排，出生时已到${opening}，还没到${next}，这一段叫${pillars.month.branch}月。${pillars.year.stem}年从${stems[first]}寅月起，${monthIndex === 0 ? "当月就是寅月" : `顺着数到${pillars.month.branch}月，月干轮到${pillars.month.stem}`}，所以月柱写作${pillars.month.ganZhi}。`;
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
    label: pillar.label, ganZhi: pillar.ganZhi, nayin: pillar.nayin,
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
    scene: monthRole?.scenes.month, monthFromBirthday: monthFromBirthday(revision), season, useful, guidance: bound,
    counts: `只数${pillars.length === 4 ? "四柱表面的八个字" : "已知三柱表面的六个字"}，${counts.join("、")}。藏干另列。看五行强弱，还要看出生的月份和藏干。`,
    rows
  };
}

export const natalPillarsChapter = "四柱、阴阳与五行";

export function natalPillarsMarkdown(revision: RevisionRecord, guidance?: NatalUsefulGuidance | null) {
  const reading = readNatalPillars(revision, guidance);
  const heading = `## ${natalPillarsChapter}`;
  if (!reading) return heading + "\n\n这份资料的四柱与五行暂时无法核对。";
  const pillarLines = reading.rows.map(row => {
    const nayin = readPillarNayin(row.ganZhi, row.nayin);
    const meaning = nayin ? `纳音“${nayin.name}”说的是${nayin.image}。` : "";
    return `${row.label}${row.ganZhi}：${row.stem}，${row.branch}，藏干${row.hidden}。${meaning}`;
  });
  return [heading, natalPillarLine(revision), reading.day, reading.example, reading.scene, reading.monthFromBirthday, reading.month, reading.season, reading.counts,
    ...pillarLines,
    reading.useful, reading.guidance?.answer.summary, reading.guidance?.balanceText, reading.guidance?.seasonalText].filter(Boolean).join("\n\n");
}
