import type { ReadingConclusion } from "./reading-explanation-index";
import type { LocalAnnualDayunSegment } from "./local-annual-outlook";

// Keep the producer's actual month and period identities outside the report
// format. A date, translated heading or public calendar month is not an ID.
export interface ReadingMonthMember {
  monthId: string;
  periodId: string;
  label: string;
  ganZhi: string;
  yearGanZhi: string | null;
  yearSegmentId: string;
  title: string;
}
const members = new WeakMap<ReadingConclusion, ReadingMonthMember>();
export function bindReadingMonthMember(item: ReadingConclusion, member: ReadingMonthMember) {
  members.set(item, { ...member });
}

interface Period {
  id: string;
  yearSegmentId?: string;
  luck?: string;
  start: string;
  end: string;
  items: ReadingConclusion[];
}
interface TermMonth {
  id: string;
  label: string;
  ganZhi: string;
  periods: Period[];
  handover: boolean;
}

export function readingMonthTitle(item: ReadingConclusion) {
  const title = members.get(item)?.title ?? item.label;
  return title === "事业" ? "工作" : title === "财运" ? "收入与开支" : title;
}

/** Group only the requested year's selected branch. A legacy/unbound row keeps
 * its original interval, without guessing its term month or a luck transition. */
export function readingMonthNavigation(items: ReadingConclusion[], activeId?: string,
  luck: readonly Pick<LocalAnnualDayunSegment, "direction" | "ganZhi" | "startInstant" | "endExclusiveInstant">[] = []) {
  const grouped = new Map<string, TermMonth>();
  const sorted = items.filter(item => item.scope.level === "month")
    .sort((a, b) => Date.parse(a.scope.startInstant!) - Date.parse(b.scope.startInstant!));
  for (const item of sorted) {
    const { year, branchId, startInstant, endExclusiveInstant } = item.scope;
    if (!startInstant || !endExclusiveInstant) continue;
    const member = members.get(item);
    const id = JSON.stringify([year, branchId, member?.monthId ?? [startInstant, endExclusiveInstant]]);
    let group = grouped.get(id);
    if (!group) {
      group = { id, label: member?.label ?? "月份原文", ganZhi: member?.ganZhi ?? "", periods: [], handover: false };
      grouped.set(id, group);
    }
    const periodId = JSON.stringify([member?.periodId, startInstant, endExclusiveInstant]);
    let part = group.periods.find(entry => entry.id === periodId);
    if (!part) {
      const segment = luck.find(row => row.direction === branchId && row.startInstant <= startInstant && endExclusiveInstant <= row.endExclusiveInstant);
      part = { id: periodId, yearSegmentId: member?.yearSegmentId, start: startInstant, end: endExclusiveInstant, items: [], luck: segment?.ganZhi };
      const previous = group.periods.at(-1);
      group.handover = !!previous && group.periods.length === 1 && previous.end === part.start
        && !!previous.yearSegmentId && !!part.yearSegmentId && previous.yearSegmentId !== part.yearSegmentId
        && !!previous.luck && !!part.luck && segment?.startInstant === part.start;
      group.periods.push(part);
    }
    part.items.push(item);
  }
  const months = [...grouped.values()];
  const active = (part: Period) => part.items.some(item => item.stableId === activeId);
  const month = months.find(group => group.periods.some(active)) ?? months[0];
  const period = month?.periods.find(active) ?? month?.periods[0];
  // Compare the same domain only across adjacent, complete producer windows.
  // Matching words do not imply the underlying evidence is identical.
  const periods = months.flatMap(group => group.periods);
  const previous = period ? periods[periods.indexOf(period) - 1] : undefined;
  const first = period?.items[0];
  const source = first && members.get(first);
  const repeated = previous && period && source && previous.end === period.start
    ? period.items.filter(item => item.origin !== "personal" && previous.items.some(other =>
      other.origin !== "personal" && other.domain === item.domain && other.scope.branchId === item.scope.branchId
      && other.scope.year === item.scope.year && other.text === item.text && members.get(other)?.title === members.get(item)?.title))
    : [];
  const sameMonth = !!previous && !!month?.periods.includes(previous);
  return { months, month, period, year: first?.scope.year, yearGanZhi: source?.yearGanZhi, repeated, sameMonth };
}
