import type { RevisionRecord } from "@hakimi/contracts";
import { calculatePillarRelations, RelationsCoreError, type RelationType } from "@hakimi/relations-core";
import { knownNatalPillars } from "./natal-chart-pillars";

const labels: Record<RelationType, string> = {
  stem_five_combination: "天干五合", stem_clash: "天干相冲",
  branch_six_combination: "地支六合", branch_six_clash: "地支六冲",
  branch_three_harmony: "地支三合", branch_three_meeting: "地支三会",
  branch_three_punishment: "地支三刑", branch_binary_punishment: "子卯相刑",
  branch_self_punishment: "地支自刑", branch_six_harm: "地支六害", branch_six_break: "地支六破"
};

export const natalRelationsChapter = "出生盘里的干支关系";
export const natalRelationScope = "出生时排出的干支叫原局。大运看一个十年阶段，流年看其中一年。读某一年时，还要把大运和当年的干支放进来对照。";

export function readNatalRelations(revision: RevisionRecord) {
  const known = knownNatalPillars(revision);
  let result;
  try {
    result = calculatePillarRelations(revision.facts);
  } catch (error) {
    if (error instanceof RelationsCoreError) return null;
    throw error;
  }
  return result.facts.flatMap(fact => {
    const participants = fact.participants.filter(part => known.some(pillar => pillar.name === part.position));
    if (participants.length < 2) return [];
    const values = new Set(participants.map(part => part.value));
    // A stored representative hour can complete a three-member set. Recheck
    // the known members, including repeated branches, before describing it.
    if (fact.completeness !== "binary" && values.size < 2) return [];
    const missing = fact.requiredMembers.filter(member => !values.has(member));
    const locations = participants.map(part => {
      const pillar = revision.facts.pillars[part.position];
      return pillar.label[0] + (part.component === "stem" ? "干" : "支") + part.value;
    });
    return [{
      key: fact.id, label: labels[fact.relationType], locations: locations.join("、"),
      joinsYearAndDay: participants.some(part => part.position === "year") && participants.some(part => part.position === "day"),
      missing: missing.join("、"), sourceRefs: fact.sourceRefs.filter(ref => ref.startsWith("https://")),
      table: fact.verificationStatus === "upstream_public_constant_audited" ? "干支对照表" : "本项目的传统关系表"
    }];
  });
}

export function natalRelationExample(rows: NonNullable<ReturnType<typeof readNatalRelations>>) {
  const clash = rows.find(row => row.label === labels.branch_six_clash && !row.missing);
  if (clash) {
    const scene = clash.joinsYearAndDay
      ? "年柱传统上常用来谈家里的早年环境，日支常用来谈伴侣。拿过节举个例子，一边想按家里的老习惯过，一边想和伴侣另作安排，要怎样商量？出生时就有的这组冲，单凭它说不出哪年会吵架或分开。"
      : "日常可以拿两种安排相互牵扯来理解“冲”。比如刚约好见面，另一件事又要改期，便得重新商量。要谈具体是哪一年，还得核对那一年的字。";
    return `比如${clash.locations}。把十二地支依次排成一圈，这两个字正好相对，传统上叫“冲”。${scene}`;
  }
  const pair = rows.find(row => row.label === labels.branch_six_combination || row.label === labels.stem_five_combination);
  if (pair) return `比如${pair.locations}，在${pair.label}的对照表里配成了一对，所以这里写作“合”。传统读盘会留意两边怎样牵在一起。日常拿合作打比方，两个人接了同一件事，能彼此帮忙，有时也得等对方做完才能往下走。实际合不合得来，还得看两个人怎样相处。`;
  const trio = rows.find(row => row.label === labels.branch_three_harmony && !row.missing);
  return trio ? `这张盘的${trio.locations}凑齐了三合表里的一组。传统上会把这三处放在一起看，好比三个人的办法刚好能凑成一件事。能否按“合化”来解，还要看出生月份和盘里其余的字。` : null;
}

export function natalRelationsMarkdown(revision: RevisionRecord) {
  const rows = readNatalRelations(revision);
  const heading = `## ${natalRelationsChapter}`;
  if (!rows) return heading + "\n\n暂时无法核对这份资料的干支关系。";
  const sources = [...new Set(rows.flatMap(row => row.sourceRefs))];
  return [heading, natalRelationScope, natalRelationExample(rows), ...rows.map(row => row.missing
    ? `${row.locations}。按${row.label}对照，已知的字里还少“${row.missing}”。`
    : `${row.locations}：${row.label}。`),
    ...(!rows.length ? ["已知各柱里没有查到这套关系表列出的组合。"] : []),
    ...sources.map(href => "干支关系对照表：" + href)].filter(Boolean).join("\n\n");
}
