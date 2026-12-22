import type { AnnualEventTendency } from "./annual-event-tendencies";
import type { AnnualRelationshipTiming, AnnualRelationshipTimingLens } from "./annual-relationship-timing";
import type { BriefReadingYearDomain } from "./brief-reading-report";
import type { ConditionalContentAssessment } from "./conditional-content-rules";
import type { LocalAnnualYear } from "./local-annual-outlook";
import type { ReadingContextRelationship } from "./local-reading-context";

type Scope = { year: number | null; branchId: string | null; startInstant: string | null; endExclusiveInstant: string | null };
type Signals = { meeting: boolean; sharedPlans: boolean; changeOfPlans: boolean; closeContact: boolean; sharedCosts: boolean; friction: boolean };

// Only the live producer has the annual target, full-year bounds and relationship
// timing together. Reading a saved report must continue to use its original text.
const headings = new WeakMap<BriefReadingYearDomain, { scope: Scope; text: string; heading: string }>();

function signalsFor(lens: AnnualRelationshipTimingLens, romance: AnnualEventTendency | undefined): Signals {
  const active = lens.signals.filter(signal => signal.source === "year" && lens.triggerSignalIds.includes(signal.id));
  const meeting = active.some(signal => signal.relevance === "primary_star"
    && (signal.kind === "star_entry" || signal.kind === "hidden_to_visible")
    && romance?.evidence.some(e => e.kind === "relationship_signal" && e.origin === "year" && e.lensId === lens.id
      && e.signalId === signal.id && romance.supportEvidenceIds.includes(e.id)));
  return {
    meeting,
    sharedPlans: active.some(signal => signal.kind === "palace_contact" && signal.relationType === "branch_six_combination"),
    changeOfPlans: active.some(signal => signal.kind === "palace_contact" && signal.relationType === "branch_six_clash"),
    closeContact: active.some(signal => signal.kind === "star_stem_contact" && signal.relevance === "primary_star" && signal.relationType === "stem_five_combination"),
    sharedCosts: active.some(signal => signal.kind === "star_stem_contact" && signal.relevance === "related_wealth" && signal.relationType === "stem_five_combination"),
    friction: active.some(signal => signal.kind === "star_stem_contact" && signal.relationType === "stem_clash")
      || Boolean(romance?.evidence.some(e => e.origin === "dayun" && e.lensId === lens.id && romance.counterEvidenceIds.includes(e.id))),
  };
}

function relationshipLine(period: string, state: ReadingContextRelationship, signals: Signals): string | undefined {
  const { meeting, sharedPlans, changeOfPlans, closeContact, sharedCosts, friction } = signals;
  const hasPartner = state === "married" || state === "partnered";
  const subject = hasPartner ? "你和伴侣" : state === "single" || state === "separated" ? "如果正和谁来往，你们" : "如果有伴，两个人";
  if (meeting) {
    const introduction = hasPartner ? `${period}你和伴侣可能会更亲近`
      : state === "unspecified" ? `${period}如果单身，有机会认识聊得来的人` : `${period}有机会认识聊得来的人`;
    if (changeOfPlans && state === "unspecified") return introduction + "。有伴的话，两个人原先的安排可能要再商量。";
    if (changeOfPlans || friction) return introduction + (hasPartner ? "，有些事还需要磨合。" : "，相处起来可能要花点时间磨合。");
    if (sharedPlans && hasPartner) return introduction + "，也可能谈到今后一起生活的安排。";
    if (sharedPlans && state === "unspecified") return introduction + "。有伴的话，两个人可能会商量接下来的安排。";
    return introduction + "。";
  }
  if (!sharedPlans && !changeOfPlans && !closeContact && !sharedCosts && !friction) return undefined;
  if (state === "separated" && (changeOfPlans || friction)) return `${period}如果和对方还有事情要交接，原先的安排可能要再商量。`;
  if (changeOfPlans) return `${period}${subject}原先的安排可能要再商量。`;
  if (sharedPlans) return `${period}${subject}可能会谈到今后的安排${friction ? "，有些事还得磨合" : ""}。`;
  if (closeContact && friction) return `${period}${subject}来往可能更密切，碰到要一起拿主意的事，想法却未必一致。`;
  if (sharedCosts && !closeContact) return `${period}${subject}可能要商量共同的开销${friction ? "，怎么分担还得磨合" : ""}。`;
  if (friction) return `${period}${subject}在相处上可能有些不合拍。`;
  return `${period}${subject}可能会走得更近。`;
}

export const insufficientRelationship = "感情是否有转折，线索还不够。";

export function attachAnnualRelationshipHeading(domain: BriefReadingYearDomain, year: LocalAnnualYear, timing: AnnualRelationshipTiming,
  events: readonly AnnualEventTendency[], rules: ConditionalContentAssessment): void {
  if (domain.domain !== "relationship" || domain.origin === "personal" || !rules.adultScenes || !year.startInstant || !year.endExclusiveInstant
    || !timing.lenses.length || year.year !== timing.scope.year) return;
  const scope = timing.scope;
  if (scope.startInstant < year.startInstant || scope.startInstant >= scope.endExclusiveInstant || scope.endExclusiveInstant > year.endExclusiveInstant) return;
  const period = scope.startInstant === year.startInstant && scope.endExclusiveInstant === year.endExclusiveInstant ? "今年" : "这段时间";
  const relationshipEvents = events.filter(event => event.domain === "relationship"
    && event.scope.year === scope.year && event.scope.branchId === scope.branchId && event.scope.segmentId === scope.segmentId
    && event.scope.startInstant === scope.startInstant && event.scope.endExclusiveInstant === scope.endExclusiveInstant);
  if (!["romance", "commitment", "separation"].every(category => relationshipEvents.some(event => event.category === category))) return;

  const state = relationshipEvents[0]!.relationshipState;
  if (state !== rules.scope.relationshipState || relationshipEvents.some(event => event.relationshipState !== state)) return;
  const romance = relationshipEvents.find(event => event.category === "romance" && rules.eventPolicies.some(policy => policy.allowed && policy.eventId === event.id));
  const views = timing.lenses.map(lens => signalsFor(lens, romance));
  const common = relationshipLine(period, state, {
    meeting: views.every(view => view.meeting), sharedPlans: views.every(view => view.sharedPlans),
    changeOfPlans: views.every(view => view.changeOfPlans), closeContact: views.every(view => view.closeContact),
    sharedCosts: views.every(view => view.sharedCosts),
    friction: views.some(view => view.friction),
  });
  let heading: string | undefined;
  if (!timing.triggered && timing.coverage === "selected_four_pillars" && scope.backgroundRefs.length
    && timing.lenses.every(lens => !lens.triggerSignalIds.length)
    && relationshipEvents.every(event => event.level === "none" || event.level === "not_applicable")) {
    const longTerm = timing.lenses.every(lens => lens.signals.some(signal =>
      signal.source === "dayun" && signal.kind === "star_stem_contact" && signal.relevance === "primary_star"));
    const emphasis = state === "single" ? "不能仅凭来往次数判断关系会确定下来。"
      : state === "separated" ? "即使还有联络，也缺少判断会复合的依据。"
      : state === "married" || state === "partnered" ? "可以留意两人的日常安排，暂看不出明确的关系转折。"
      : longTerm ? "仍要看长期的相处方式，不能把大运的影响当成本年转折。"
      : insufficientRelationship;
    heading = period + emphasis;
  } else if (views.length === 1 || views.every(view => view.friction === views[0]!.friction)) {
    heading = common;
  }
  if (!heading && timing.triggered && views.length > 1) {
    const readings = [...new Set(views.map(view => relationshipLine(period, state, view)).filter(Boolean))];
    if (readings.length === 1) heading = `按其中一种看法，${readings[0]}`;
    if (readings.length > 1) heading = `一种看法是，${readings[0]}另一种看法是，${readings[1]}`;
  }
  if (heading) headings.set(domain, { scope, text: domain.text, heading });
}

export function readAnnualRelationshipHeading(domain: BriefReadingYearDomain, scope: Scope, generatedAt?: string): string | undefined {
  const entry = headings.get(domain);
  if (!entry || domain.domain !== "relationship" || domain.origin === "personal" || entry.text !== domain.text
    || entry.scope.year !== scope.year || entry.scope.branchId !== scope.branchId
    || entry.scope.startInstant !== scope.startInstant || entry.scope.endExclusiveInstant !== scope.endExclusiveInstant) return undefined;
  const reportYear = generatedAt ? new Date(Date.parse(generatedAt) + 8 * 3_600_000).getUTCFullYear() : null;
  return reportYear === scope.year ? entry.heading : entry.heading.replaceAll("今年", `${scope.year}年`);
}
