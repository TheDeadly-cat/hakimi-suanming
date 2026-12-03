import type { MainRouteReading, MainRouteStage } from "./main-route-reading";

/** A card may cover several original stages. The stored model stays unchanged. */
export function groupReadingStages(model: MainRouteReading): MainRouteStage[][] {
  const groups: MainRouteStage[][] = [];
  let lastMeaning = "";
  for (const stage of model.stages) {
    const domains = stage.yearLinks.map(link => model.domainNotes
      .filter(note => note.target.year === link.year && note.target.startInstant === link.startInstant
        && note.target.endExclusiveInstant === link.endExclusiveInstant && note.target.branchId === stage.branchId)
      .map(note => [note.domain, note.direction, note.text]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
    const periodMeanings = new Set(domains.map(values => JSON.stringify(values)));
    const headline = stage.headline.replace(/^(?:\d{4}|[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])年：/u, "");
    const conditions = stage.conditions.filter(text => !/^判断区间 .*（不含终点）；目标.+，背景.+。$/u.test(text)).sort();
    const meaning = JSON.stringify([stage.branchId, stage.state, stage.caption, stage.topic, headline,
      stage.summary, stage.primaryAxis, conditions, [...periodMeanings]]);
    const previous = groups.at(-1);
    if (previous && periodMeanings.size === 1 && lastMeaning === meaning && previous.at(-1)!.endExclusiveInstant === stage.startInstant) previous.push(stage);
    else groups.push([stage]);
    lastMeaning = meaning;
  }
  return groups;
}

export function matchesReadingStage(model: MainRouteReading, periods: readonly { year: number; startInstant: string; endExclusiveInstant: string }[] | undefined) {
  if (!periods?.length) return false;
  const same = (entry: typeof periods[number], link: MainRouteStage["yearLinks"][number]) =>
    entry.year === link.year && entry.startInstant === link.startInstant && entry.endExclusiveInstant === link.endExclusiveInstant;
  // A saved reading position may still point to a single original stage.
  if (model.stages.some(stage => periods.every(entry => stage.yearLinks.some(link => same(entry, link))))) return true;
  return groupReadingStages(model).some(group => {
    if (group.length < 2) return false;
    const links = group.flatMap(stage => stage.yearLinks);
    return periods.length === links.length && periods.every((entry, n) => same(entry, links[n]!));
  });
}
