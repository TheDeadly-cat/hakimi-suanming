import { LunarUtil } from "lunar-typescript";
import type { RevisionRecord } from "@hakimi/contracts";
import type { AnnualEventTendency } from "./annual-event-tendencies";
import type { AnnualRelationshipTiming } from "./annual-relationship-timing";
import type { ConcreteLifeSentence } from "./concrete-period-prose";
import type { LocalOutlookJudgment, OutlookStemAction } from "./local-outlook-judgment";
import type { OutlookRescueRef, OutlookRescueTraceBundle } from "./outlook-rescue-trace";

type Domain = AnnualEventTendency["domain"];
export interface AnnualBasisInput {
  day: RevisionRecord["facts"]["pillars"]["day"];
  timing: AnnualRelationshipTiming;
  judgment: LocalOutlookJudgment;
  events: readonly AnnualEventTendency[];
  rescues: OutlookRescueTraceBundle;
  domain: Domain;
  sentences: readonly ConcreteLifeSentence[];
}

const phases = LunarUtil.WU_XING_GAN as Record<string, string>;
const polarity = (stem: string) => "甲丙戊庚壬".includes(stem) ? "阳" : "阴";
export function tenGodDerivation(dayStem: string, stem: string, tenGod: string) {
  const from = phases[stem], self = phases[dayStem];
  const relation = {
    正官: `${from}克${self}`, 七杀: `${from}克${self}`, 正财: `${self}克${from}`, 偏财: `${self}克${from}`,
    正印: `${from}生${self}`, 偏印: `${from}生${self}`, 食神: `${self}生${from}`, 伤官: `${self}生${from}`,
    比肩: "五行相同", 劫财: "五行相同"
  }[tenGod];
  if (!relation || !from || !self) return null;
  return { dayNature: polarity(dayStem) + self, stemNature: polarity(stem) + from,
    relation, yinYang: polarity(dayStem) === polarity(stem) ? "相同" : "不同" };
}
function tenGodFact(day: AnnualBasisInput["day"], year: string, action: OutlookStemAction) {
  const { stem, tenGod } = action;
  const basis = tenGodDerivation(day.stem, stem, tenGod);
  if (!basis) return null;
  const source = action.visibility === "visible" ? `流年${year}的天干${stem}` : `流年${year}的地支${year.slice(1)}中，本气${stem}`;
  return `日主${day.stem}属${basis.dayNature}，${source}属${basis.stemNature}。${basis.relation}，阴阳${basis.yinYang}，所以这里的${stem}是${tenGod}。`;
}

/** Resolve only the references actually used by this segment's domain prose.
 * In particular, the overall pattern verdict is not the income or relationship verdict. */
export function annualReadingBasis({ day, timing, judgment, events, rescues, domain, sentences }: AnnualBasisInput): string[] {
  const facts = new Set<string>();
  const addReferences = (refs: readonly OutlookRescueRef[]) => {
    for (const ref of refs) {
      const line = judgment.axes.find(item => item.id === ref.axisId)?.[ref.field][ref.index];
      if (line) facts.add(line);
    }
  };
  const year = timing.scope.yearGanZhi;
  const axis = judgment.axes.find(item => item.axis === "pattern");
  for (const sentence of sentences) {
    for (const ref of sentence.sources) {
      if (ref.kind === "action" && axis) {
        const action = axis.stemActions?.items.find((_, n) => ref.id === `${axis.id}:${n}`);
        if (!action) continue;
        const description = tenGodFact(day, year, action);
        if (description) facts.add(description);
        if (domain === "career" && action.tenGod === "正官" && action.effect === "obstructs" && sentence.kind === "caution"
          && sentence.ruleIds?.includes("role-official")) {
          facts.add("这条读法用正官看工作里的职责和考核。本段把它读作多了一层要求，所以才说做事可能更费劲。");
        }
        const references = [...action.evidenceIndexes.map(n => axis.evidence[n]), ...action.blockerIndexes.map(n => axis.blockers[n]),
          ...action.satisfiedConditionIndexes.map(n => axis.satisfiedConditions[n])];
        for (const line of references) if (line) facts.add(line);
      } else if (ref.kind === "task_relation" && axis) {
        for (const link of axis.taskLinks?.items ?? []) {
          const edge = link.relations.find((_, n) => ref.id === `${axis.id}:${link.id}:${n}`);
          if (edge) {
            facts.add(`${edge.from.label}${edge.operation === "combine" ? "合" : "克"}${edge.to.label}。`);
            addReferences(edge.refs);
          }
        }
      } else if (ref.kind === "rescue") {
        const trace = rescues.items.find(item => item.id === ref.id);
        if (trace) {
          facts.add(sentence.text);
          addReferences([...trace.rescueRefs, ...trace.conditionRefs, ...trace.blockerRefs]);
        }
      } else if (ref.kind === "event") {
        const event = events.find(item => item.domain === domain && item.id === ref.id);
        if (!event) continue;
        for (const evidence of event.evidence) {
          const counter = event.counterEvidenceIds.includes(evidence.id);
          if (!counter && !event.supportEvidenceIds.includes(evidence.id)) continue;
          if (evidence.original) facts.add(`${counter ? "同时有牵制" : "这条判断用到"}：${evidence.original}`);
        }
      } else if (ref.kind === "relationship_signal" && domain === "relationship") {
        for (const lens of timing.lenses) {
          const signal = lens.signals.find(item => ref.id === `${lens.id}:${item.id}` && lens.triggerSignalIds.includes(item.id));
          if (signal) facts.add(signal.text);
        }
      } else if (ref.kind === "scope" && domain === "wealth" && ref.id === "income-events") {
        const actors = axis?.stemActions?.items.map(action => `${action.visibility === "visible" ? "天干" : "地支本气"}${action.stem}是${action.tenGod}`) ?? [];
        if (actors.length) facts.add(`这段是${year}年，${actors.join("，")}。这些字本身没有给出进账或花钱的结论。`);
        facts.add("本段还分别查了进账和额外开销，两项都没有足够的线索，所以没有写成收入会涨、会跌或开销会增加。");
      } else if (ref.kind === "scope" && domain === "relationship" && ref.id === `relationship:${timing.scope.segmentId}`) {
        for (const lens of timing.lenses) {
          const annualPalace = lens.signals.some(signal => signal.source === "year" && signal.kind === "palace_contact");
          facts.add(`日柱是${day.ganZhi}，八字里把日支${day.branch}称作夫妻宫。${annualPalace ? "" : `这条规则核对流年与夫妻宫的六合、六冲；本段没有记到${year}年的${year.slice(1)}与${day.branch}有这两种关系。`}`);
          facts.add(`按${lens.label}也核对了配偶星。${lens.traditionalRole}。这段的线索不足以判断今年感情会变。`);
          for (const signal of lens.signals.filter(item => item.source === "dayun")) facts.add(`较长时期的背景：${signal.text}`);
        }
      }
    }
  }
  return [...facts];
}
