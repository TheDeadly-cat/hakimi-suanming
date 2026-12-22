import type { BriefReadingYearDomain } from "./brief-reading-report";
import type { AnnualWords } from "./annual-word-evidence";

// These short readings apply to the adult career headings of the supported
// annual producer. Keep its original text for the evidence panel and exports.
const workHeadings: Readonly<Record<string, string>> = {
  "原有任务能否持续做完是重点": "接到连续任务时，重点是能否保持原有的质量。",
  "职责提升与工作变动都值得留意": "工作安排可能会变，也可能有更重要的事交给你。",
  "地位、授权或重要职责有发展机会": "工作上，有些更重要的事可能会交给你负责。",
  "工作环境、岗位或业务方式可能调整": "工作上，做的事或做事的方式可能会变。",
  "职责、考核与职业位置更突出": "工作上，要多留意自己负责什么、按什么标准交差。",
  "责任压力与发展空间需要重新平衡": "手头可能多出几件得赶着办的事。",
  "发展更受组织支持与成果认可制约": "工作能不能顺利往下做，还得看有没有人支持你。",
  "专业路线和工作方式需要取舍": "你拿手的办法，这次未必合用。",
  "自主承担与同业竞争更突出": "工作上可能得自己拿主意，也可能有人和你争同一件事。",
  "合作竞争与业务份额更突出": "跟人合作时，谁负责哪一块、做完怎么算，可能要谈清楚。",
  "稳住专业产出与现有业务": "这段时间，先把已经接下的活做好。",
  "能力表现与组织要求容易不一致": "你想换个做法，但对方要的可能还是原来那一套。",
  "已有业务兑现与职业落实是重点": "已经接下的活，做完还得等对方确认。",
  "外部机会与实际承接能力要匹配": "可能有人来找你合作，接不接得下，要看手头忙不忙。",
  "能力和成果另有辅助发挥空间": "之前做过的东西，这段时间也可能用得上。",
  "更利于凭能力和成果争取发展": "你做得好的事，这段时间可能有更多机会用上。",
  "外部需求和业务机会更突出": "这段时间可能有人来找你做事，或是谈一份新合作。",
  "已有业务的确认与落地更突出": "先前谈过的工作，这段时间有机会定下来。",
  "任务与必要支持有协调空间": "手头的工作有机会得到帮助，做起来可能会顺一些。",
  "发展关键在任务与必要支持能否衔接": "手头多了事，能用上的帮助可能跟不上。",
  "任务与必要支持的配合仍有取舍": "有些事有人能帮忙，有些还得自己取舍。",
  "任务与必要支持的衔接是当前议题": "手头的事怎么做，要看能得到哪些帮助。",
  "任务与必要支持能否衔接尚待条件": "手头这件事能不能做成，还得看需要的帮助能不能到位。",
  "专业资历与组织支持是重点": "这段时间会用到以往的经验，也要看身边的人能帮上什么忙。",
  "专业路线与工作适配是重点": "如果仍在工作，可以对照任务的新要求，看看原来的方法是否合适。",
  "职责、考核与正式安排是重点": "工作上，要留意分到哪些事、做完由谁来确认。",
  "集中任务与责任要求是重点": "工作上，要先理清哪些事需要你负责。",
};
export function annualWorkHeading(domain: BriefReadingYearDomain, words?: AnnualWords): string | undefined {
  if (domain.domain !== "career" || domain.title !== "事业" || domain.origin === "personal") return undefined;
  // The producer selects the same heading for two distinct kinds of work.
  // Use only the role actually cited in this interval's work explanation.
  const visible = words?.anchors.find(a => a.position === "annual" && a.part === "stem")?.word;
  const month = words?.anchors.find(a => a.position === "month" && a.part === "stem")?.word;
  if (domain.headline === "专业路线和工作方式需要取舍" && visible === "偏印") {
    if (month === "七杀") return "事情催得紧，老办法也得先试一遍。";
    if (month === "正财") return "想把活按时交出去，得先看手头缺哪一步。";
    if (month === "劫财") return "别人用得顺的办法，到你手里可能得改。";
  }
  if (domain.headline === "更利于凭能力和成果争取发展") {
    if (visible === "伤官") return "你提出的新办法，有机会被采纳。";
    if (visible === "食神") return "熟悉的活做得好，可能还会有人请你接着做。";
  }
  if (domain.headline === "能力和成果另有辅助发挥空间" && visible === "比肩"
    && words?.anchors.some(a => a.position === "annual" && a.part === "hidden" && a.word === "伤官")) {
    return "跟人分工时，你想出的办法也许能帮上忙。";
  }
  if (domain.headline === "职责、考核与职业位置更突出" && domain.verdict.direction === "pressured") {
    return "这段时间要担的责任可能更多，做事也更费劲。";
  }
  return Object.hasOwn(workHeadings, domain.headline) ? workHeadings[domain.headline] : undefined;
}
