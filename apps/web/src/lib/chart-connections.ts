import { LunarUtil } from "lunar-typescript";
import type { RevisionRecord } from "@hakimi/contracts";
import { strengthElementForStem, strengthElementLabel, strengthElementRelation } from "../../../../packages/bazi-interpretation/src/strength-assessment-core";
import { strengthTenGodGroup } from "../../../../packages/bazi-interpretation/src/strength-policy";
import { knownNatalPillars } from "./natal-chart-pillars";
import { readChartStem, transitRelations, type TransitColumn } from "./reading-transit-chart";

export type ConnectionSpot = { id: string; at: "stem" | "branch" | `hidden:${number}` };
export type Connection = { title: string; text: string; targets: ConnectionSpot[] };

export function natalColumns(revision: RevisionRecord): TransitColumn[] {
  return knownNatalPillars(revision).map(p => ({
    id: p.name, label: p.label, pair: p.ganZhi, luck: false, stem: p.stem, branch: p.branch,
    hidden: [...p.hiddenStems], stars: []
  }));
}

const meanings: Record<string, string> = {
  天干五合: "“合”可以理解为两件事牵在一起。比如两个人合作，一方改时间，另一方也得调整安排。",
  天干相冲: "两边使力的方向相反，可以留意两种要求怎样取舍。",
  六合: "“合”常用来谈配合，比如两个人各自的计划要放到一起商量。",
  六冲: "两个地支在十二支中正好相对，可以想想两边的安排怎样协调。",
  六害: "传统上用“害”来讲暗中的掣肘，比如双方的期待有出入。",
  六破: "传统上用“破”来讲原来的配合中出现裂隙。",
  相刑: "这里的“刑”常用来谈双方对分寸的理解不同。",
  自刑: "同一个字在两处重现，这里可以从反复纠结一件事来理解。",
  三合: "三处放在一起，才构成这一组关系。",
  三会: "这三个地支属于同一季节，合在一起看这一季的五行。",
  三刑: "这三个地支相互牵制，读其中一处也要看另外两处。"
};

function combinations(columns: TransitColumn[], column: TransitColumn, at: "stem" | "branch"): Connection[] {
  return transitRelations(columns, column, at).map(hit => {
    const targets = hit.participants.filter(id => id !== column.id).map(id => ({ id, at }));
    const partner = columns.find(c => c.id === targets[0]?.id)!;
    const title = targets.length === 1 ? column[at] + partner[at] + hit.label.replace("天干", "") : hit.label;
    if (hit.label === "六合、六破") {
      const text = `${column.label}的“${column.branch}”与${partner.label}的“${partner.branch}”在六合、六破两张表里都成对。“合”看双方怎样凑到一起，“破”看原先谈好的安排哪里容易变动。`;
      return { title, text, targets };
    }
    if (hit.label === "六冲" && hit.participants.includes("year") && hit.participants.includes("day")) {
      return { title, targets, text: hit.text + "按传统读法，年支常用来看早年的家庭环境，日支也叫夫妻宫。比如过节时，家里的老习惯和伴侣的新安排怎样协调？" };
    }
    if (at === "stem" && hit.participants.includes("day")) {
      const [day, other] = column.id === "day" ? [column, partner] : [partner, column];
      const role = readChartStem(day.stem, other.stem)?.name;
      if (role === "正官" && hit.label === "天干五合") {
        return { title, targets, text: hit.text + "这里与日主合的是正官，传统上常拿它看职责。比如一件事原来由大家分担，后来需要自己牵头、跟进到底。" };
      }
      if ((role === "正财" || role === "偏财") && hit.label === "天干相冲") {
        return { title, targets, text: hit.text + `这里与日主相冲的是${role}。可以想想，眼前有一笔收入机会时，自己原先的时间安排要不要改？` };
      }
    }
    return { title, text: hit.text + (meanings[hit.label] ?? ""), targets };
  });
}

function position(column: TransitColumn, at: "stem" | "branch") {
  const name = at === "stem" ? "干" : "支";
  return column.label.endsWith("柱") ? column.label[0] + name : column.label + (at === "stem" ? "天干" : "地支");
}

function letter(column: TransitColumn, at: ConnectionSpot["at"], day: string) {
  const branch = at === "branch";
  const char = branch || at === "stem" ? column[at] : column.hidden[Number(at.slice(7))];
  // A branch's main hidden stem has its surface element. No ten-god name is assigned to the whole branch.
  const element = strengthElementForStem(branch ? LunarUtil.ZHI_HIDE_GAN[char]![0]! : char);
  const phase = strengthElementLabel(element);
  const god = branch ? "" : readChartStem(day, char, at === "stem" && column.id === "day")?.name ?? "";
  const where = branch || at === "stem" ? position(column, at) : position(column, "branch") + column.branch + "藏";
  const label = where + char + phase + (god ? `（${god}）` : "");
  return { column, spot: { id: column.id, at }, char, god, label, element, phase };
}
type Letter = ReturnType<typeof letter>;

function roots(selected: Letter, others: Letter[]): Connection[] {
  const same = others.filter(other => other.element === selected.element);
  if (!same.length) return [];
  const visible = selected.spot.at === "stem";
  // Only an exact match is 透出. A different stem of the same element can still supply a root.
  const groups = visible ? [same] : [same.filter(o => o.char === selected.char), same.filter(o => o.char !== selected.char)];
  return groups.filter(group => group.length).map(group => {
    const targets = group.map(other => other.spot);
    if (!visible && group[0]!.char === selected.char) {
      const places = group.map(other => other.column.label + "天干").join("、");
      return { title: selected.char + selected.phase + "透出", targets,
        text: `${places}也写着“${selected.char}”。${selected.label}，这个字从地支里透到了天干上。` };
    }
    const places = group.map(other => other.label).join("、");
    const above = visible ? selected.label : places;
    const below = visible ? places : selected.label;
    return { title: selected.phase + "在地支有根", targets, text: `${below}。同属${selected.phase}，${above}在地支里有了支撑，这叫通根。` };
  });
}

const readings: Record<string, string> = {
  "peer-output": "比如有了一个主意，自己怎样把它做成一件作品？",
  "output-wealth": "可以把本领和报酬连起来看，比如一门手艺怎样换来订单。",
  "wealth-authority": "手里能调动的资源，怎样支持自己承担的责任？",
  "authority-resource": "有了具体的要求，才知道该学什么、向谁请教。",
  "resource-peer": "学过的经验、得到的照应，可以成为自己做事的底气。",
  "peer-wealth": "这里看谁来安排手头的钱和时间，怎样用才合适。",
  "wealth-resource": "花时间学习和尽快拿到回报，有时需要取舍。",
  "resource-output": "已有的办法会影响自己怎样发挥，比如按范例做，还是试试新方法？",
  "output-authority": "想按自己的办法做事时，可以看这套办法怎样回应外面的要求。",
  "authority-peer": "要求和期限摆在面前，自己能做主的部分在哪里？"
};

function explain(from: Letter, to: Letter, verb: string) {
  if (!from.god || !to.god) return { name: "", scene: verb === "生"
    ? `从五行看，${from.phase}给${to.phase}添了一份支持。` : `从五行看，${from.phase}对${to.phase}有约束作用。` };
  const group = (god: string) => god === "日主" ? "peer" : strengthTenGodGroup(god);
  const pair = group(from.god) + "-" + group(to.god);
  const name = pair === "output-wealth" ? from.god + "生财"
    : pair === "authority-resource" ? (from.god === "正官" ? "官印相生" : "杀印相生")
    : from.god === "食神" && to.god === "七杀" ? "食神制杀"
    : from.god + verb + to.god;
  return { name, scene: readings[pair] };
}

function interactions(selected: Letter, others: Letter[]): Connection[] {
  const grouped = new Map<string, { matches: Letter[]; inward: boolean; verb: string; scene: string }>();
  for (const other of others) {
    if (other.element === selected.element) continue;
    const relation = strengthElementRelation(selected.element, other.element);
    const verb = relation === "generated_by_day_master" || relation === "generates_day_master" ? "生" : "克";
    const inward = relation === "generates_day_master" || relation === "controls_day_master";
    const [from, to] = inward ? [other, selected] : [selected, other];
    const { name, scene } = explain(from, to, verb);
    const title = from.phase + verb + to.phase + (name ? " · " + name : "");
    const group = grouped.get(title);
    if (group) group.matches.push(other);
    else grouped.set(title, { matches: [other], inward, verb, scene });
  }
  return Array.from(grouped, ([title, { matches, inward, verb, scene }]) => {
    const places = matches.map(target => target.label).join("、");
    const detail = inward ? places + verb + selected.label : selected.label + verb + places;
    return { title, text: detail + "。" + scene, targets: matches.map(target => target.spot) };
  });
}

export function chartConnections(columns: TransitColumn[], spot: ConnectionSpot): Connection[] {
  const column = columns.find(c => c.id === spot.id);
  const day = columns.find(c => c.id === "day")?.stem;
  if (!column || !day || new Set(columns.map(c => c.id)).size !== columns.length
    || columns.some(c => !LunarUtil.JIA_ZI.includes(c.pair) || c.pair !== c.stem + c.branch
      || c.hidden.some((stem, n) => LunarUtil.ZHI_HIDE_GAN[c.branch]?.[n] !== stem))) return [];
  const { at } = spot;
  if (at !== "stem" && at !== "branch" && !column.hidden.some((_, n) => at === `hidden:${n}`)) return [];

  const selected = letter(column, at, day);
  const result = at === "branch" || at === "stem" ? combinations(columns, column, at) : [];
  // Keep natal roots and exposure separate from temporary matches and
  // never aggregate two successive luck pillars into a single link.
  const layers = [columns.filter(c => !c.luck && c.id !== "annual" && c.id !== "monthly"),
    columns.filter(c => c.id === "annual" || c.id === "monthly"),
    ...columns.filter(c => c.luck && (!column.luck || c === column)).map(c => [c])];
  // Never turn a hidden stem into one side of a formal clash or combination.
  // Read branch against branch, stem against the visible stems. A concealed
  // letter can also be traced up to a visible stem within its own pillar.
  if (at !== "branch") {
    for (const layer of layers) {
      const letters = layer.flatMap(c => at === "stem"
        ? c.hidden.map((_, i) => letter(c, `hidden:${i}`, day)) : [letter(c, "stem", day)]);
      result.push(...roots(selected, letters));
    }
  }
  for (const layer of layers) {
    const candidates = layer.filter(c => c !== column || at.startsWith("hidden:"));
    result.push(...interactions(selected, candidates.map(c => letter(c, at === "branch" ? at : "stem", day))));
  }
  // Each heading needs to identify the exact pair (or triple) it will highlight.
  return result.map(item => {
    if (!result.some(other => other !== item && other.title === item.title)) return item;
    const labels = item.targets.map(target => columns.find(c => c.id === target.id)!.label);
    return { ...item, title: item.title + " · " + labels.join("、") };
  });
}
