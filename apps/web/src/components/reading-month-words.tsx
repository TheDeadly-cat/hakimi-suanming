import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import { tenGodDerivation } from "../lib/annual-reading-basis";
import { knownNatalPillars } from "../lib/natal-chart-pillars";
import type { RelationshipMonthReading, RelationshipYearReading } from "../lib/reading-relationship-year";
import { ReadingPillarEvidence, type PillarEvidence } from "./reading-pillar-evidence";

type Mark = PillarEvidence["marks"][number];
interface Props {
  revision: RevisionRecord;
  reading: RelationshipYearReading;
  month: RelationshipMonthReading;
  period: RelationshipMonthReading["periods"][number];
}

/** Only the linked month and verified natal facts can supply highlights.
 * Personal notes never get automatic word bindings. */
export function MonthWords({ revision, reading, month, period }: Props) {
  const [active, setActive] = useState<PillarEvidence | null>(null);
  const origin = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!active) origin.current?.focus({ preventScroll: true });
  }, [active]);
  const natal = knownNatalPillars(revision);
  const day = revision.facts.pillars.day;
  const [monthStem, monthBranch] = month.ganZhi;
  const pillars: PillarEvidence["pillars"] = natal.map(item => ({ position: item.name, ganZhi: item.ganZhi }));
  if (period.dayunGanZhi) pillars.push({ position: "dayun", ganZhi: period.dayunGanZhi });
  pillars.push({ position: "annual", ganZhi: reading.ganZhi }, { position: "monthly", ganZhi: month.ganZhi });

  function link(word: string, explanation: string, ...marks: Mark[]) {
    return <button type="button" className="reading-month-word" aria-haspopup="dialog"
      onClick={event => {
        origin.current = event.currentTarget;
        setActive({ word, year: reading.year, pillars, marks, explanation });
      }}>{word}</button>;
  }
  function stemWord(god: string, stem: string, position: Mark["position"], label: string) {
    const derivation = tenGodDerivation(day.stem, stem, god);
    if (!derivation) return god;
    const { dayNature, stemNature, relation, yinYang } = derivation;
    return link(god, `日干${day.stem}属${dayNature}，${label}的${stem}属${stemNature}。${relation}，阴阳${yinYang}，所以这里的${stem}叫${god}。`,
      { position: "day", part: "stem", char: day.stem }, { position, part: "stem", char: stem });
  }
  function readSupport(line: string): ReactNode {
    if (period.personal) return line;
    const god = month.stemTenGod;
    const prefix = `月干${monthStem}对日干${day.stem}叫`;
    if (monthStem && line.startsWith(prefix + god)) {
      return <>{prefix}{stemWord(god, monthStem, "monthly", "流月")}{line.slice(prefix.length + god.length)}</>;
    }
    const match = /^出生盘([年月日时])干的(.)是(正财|正官|七杀)，这份读法用它看伴侣。月干((.)与(.)相(合|冲))。$/u.exec(line);
    if (!match || match[5] !== monthStem || match[6] !== match[2]) return line;
    const pillar = natal.find(item => item.label === match[1] + "柱" && item.stem === match[2]);
    if (!pillar) return line;
    const relation = match[7] === "合" ? "天干五合" : "天干相冲";
    const meaning = match[7] === "合" ? "这里用它来讲彼此有了更多联系。" : "这里用它来讲两个人的想法可能不一致。";
    const reason = `出生盘${pillar.label}上面的字是${pillar.stem}，流月${month.ganZhi}上面的字是${monthStem}。${match[4]}，叫作${relation}。${meaning}`;
    return <>出生盘{match[1]}干的{pillar.stem}是{stemWord(match[3]!, pillar.stem, pillar.name, pillar.label)}，这份读法用它看伴侣。月干{link(match[4]!, reason,
      { position: pillar.name, part: "stem", char: pillar.stem }, { position: "monthly", part: "stem", char: monthStem! })}。</>;
  }
  function readBasis() {
    const line = period.basis;
    const first = `月支是${monthBranch}，日柱${day.ganZhi}下面的${day.branch}是`;
    if (period.personal || !monthBranch || !line.startsWith(first + "夫妻宫")) return line;
    const mark: Mark = { position: "day", part: "branch", char: day.branch };
    const rest = line.slice(first.length + "夫妻宫".length);
    const why = `看日柱${day.ganZhi}下面的“${day.branch}”。传统上把这个位置叫作夫妻宫，用来谈两个人的日常相处。`;
    const contact = rest.endsWith("是六合。") ? "六合" : rest.endsWith("是六冲。") ? "六冲" : "";
    const explanation = contact === "六合" ? "这里说的是两个人比较容易凑到一起。" : "这里说的是原先的安排可能要改动。";
    return <>{first}{link("夫妻宫", why, mark)}{contact
      ? <>{rest.slice(0, -3)}{link(contact, `流月的“${monthBranch}”和日柱的“${day.branch}”是${contact}中的一对。${explanation}`,
        mark, { position: "monthly", part: "branch", char: monthBranch })}。</>
      : rest}</>;
  }
  return <>
    {period.personal && <p className="reading-period-note">这段采用了保存的个人原文。</p>}
    <p className="reading-month-meaning">{period.text}</p>
    {period.support?.map(reason => <p key={reason}>{readSupport(reason)}</p>)}
    <p>{readBasis()}</p>
    {active && <ReadingPillarEvidence evidence={active} onReturn={() => setActive(null)} />}
  </>;
}
