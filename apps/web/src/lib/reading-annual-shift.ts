import type { ReadingConclusion } from "./reading-explanation-index";
import type { ComparisonYear, YearDomain } from "./reading-year-comparison";

const quiet = (item: ReadingConclusion) => item.evidence.support.includes("no annual trigger; monthly triggers remain independent");
const noPayment = (item: ReadingConclusion) => item.evidence.support.includes("no specific income event or applicable financial actor");
const focus: Record<YearDomain, Record<string, string>> = {
  career: { 正官:"职责和验收要求", 七杀:"紧急任务", 正印:"指导和支持", 偏印:"方法是否合用", 食神:"稳定交付", 伤官:"试用新办法", 比肩:"分工与自主决定", 劫财:"合作交接", 正财:"约定的成果", 偏财:"临时合作" },
  wealth: { 正官:"责任和计酬", 七杀:"赶工的代价", 正印:"前期投入", 偏印:"工具和准备费用", 食神:"制作成本", 伤官:"修改成本", 比肩:"分工和报酬", 劫财:"合作分账", 正财:"约定的款项", 偏财:"额外合作" },
  relationship: {}
};

function subject(item: ReadingConclusion, domain: YearDomain) {
  if (domain === "relationship" && quiet(item)) return;
  if (domain === "wealth" && noPayment(item)) return;
  if (domain !== "relationship" && !["事业", "财运"].includes(item.label.split(" · ")[1] ?? "")) return;
  const current = item.evidence.annualWords?.anchors.filter(a => a.position === "annual");
  if (!current?.length) return;
  const pair = current.find(a => a.part === "branch" && /[合冲]$/u.test(a.word));
  if (domain === "relationship") return pair ? pair.word.endsWith("合") ? "共同打算" : "调整相处安排" : undefined;
  if (domain === "career" && pair) return "工作安排的调整";
  const actor = current.find(a => a.part !== "branch");
  if (!actor || item.evidence.ruleApplications.some(rule =>
    ["wealth-moderates-resource", "wealth-protects-resource", "authority-resource-funding", "food-killing-cost"].includes(rule.ruleId))) return;
  if (domain === "wealth" && actor.part === "hidden") {
    if (actor.word === "比肩") return "共同开销";
    if (actor.word === "劫财") return "先行垫付";
  }
  return focus[domain][actor.word];
}

// Both years come from comparisonYears, after checking the case, revision,
// branch and period boundaries. Do not infer a change from missing evidence.
export function annualShift(years: ComparisonYear[], year: number, domain: YearDomain) {
  const before = years.find(y => y.year === year - 1);
  const after = years.find(y => y.year === year);
  if (!before || !after) return;
  const a = before.segments.at(-1), b = after.segments[0];
  const old = a?.passages[domain]?.item, now = b?.passages[domain]?.item;
  if (!a || !b || !old || !now || a.end !== b.start || old.scope.branchId !== now.scope.branchId
    || old.label.split(" · ")[1] !== now.label.split(" · ")[1] || old.origin !== now.origin
    || now.origin === "personal" || old.personalTextIds.length || now.personalTextIds.length) return;
  const period = (before.segments.length > 1 ? "上年末" : "上年") + (after.segments.length > 1 ? "到本年首段" : "到本年");
  const previous = subject(old, domain), current = subject(now, domain);
  if (domain === "relationship") {
    if (quiet(now)) {
      if (!quiet(old)) return `${period}，${previous ? "关于" + previous + "的" : ""}年度线索没有延续，不能据此推断关系转淡。`;
      const changed = before.segments.length > 1 && before.segments.at(-1)?.luck !== before.segments[0]?.luck;
      return changed ? "上年虽换了大运，仍缺少能单独说明本年关系转折的依据。"
        : "和上年一样，没看到新的关系转折依据。相处中的实际变化仍要看两个人的经历。";
    }
    if (quiet(old) && current) return `相比上年，本年${after.segments.length > 1 ? "首段" : ""}多了一条关于${current}的线索。`;
  }
  if (domain === "wealth" && noPayment(now) && previous) return `上年有关${previous}的提示，不能直接沿用到这一段。`;
  if (previous && current && previous !== current) return `${period}，关注点从${previous}转到${current}。`;
  if (previous && current && a.luck && a.luck === b.luck && previous === current)
    return `仍在${a.luck}大运，和上年一样侧重${current}，不代表同一件事会再发生。`;
}

/** Do not promote a single part of a handover to an annual verdict. */
export function annualLead(current: ComparisonYear) {
  const topics: string[] = [];
  for (const domain of ["career", "wealth", "relationship"] as const) {
    const parts = current.segments.map(segment => segment.passages[domain]?.item);
    const first = parts[0];
    if (!first || parts.some(item => !item || item.origin === "personal" || item.personalTextIds.length)) continue;
    const point = subject(first, domain);
    if (!point || !parts.every(item => subject(item!, domain) === point)) continue;
    topics.push(point);
  }
  if (!topics.length) return;
  return topics.length === 1 ? `这一年可以先看${topics[0]}。` : `这一年值得留意的有${topics.join("、")}。`;
}
