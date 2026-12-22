import type { ReadingConclusion } from "./reading-explanation-index";

// The live producer has already resolved age and the applicable years of the
// reader's background. Reuse its topic, never infer a role from the birth year.
const roles: Record<string, { task: string; limit: string }> = {
  "照料与活动": { task: "游戏和手工", limit: "按孩子愿意参与的时间安排，做完多少还要看当天的状态。" },
  "学习与活动": { task: "作业和小组活动", limit: "结合老师的要求、同学的分工和实际进度来读，不能据此判断成绩。" },
  "学习与生活安排": { task: "学习和生活安排", limit: "只看这一段的日常安排，不预设已经参加工作。" },
  "日常事务": { task: "日常事务", limit: "按这段时间确实要做的事情来读，不预设职业或身份。" },
  "学习与发展": { task: "课程作业和实践", limit: "先核对课程要求和提交期限，能否通过还要看实际评阅。" },
  "经验与日常活动": { task: "兴趣活动和经验分享", limit: "有实际参加或筹备的活动时再参考，也可以按自己的节奏调整。" },
  "求职与准备": { task: "简历和面试准备", limit: "招聘方的实际回复才是进展，不能凭这一段推断已经录用。" },
  "家庭照料与事务": { task: "照料和家务", limit: "以家人实际能分担的时间和照料需要为准。" }
};
const costs: Record<string, { items: string; limit: string }> = {
  "时间与用品": { items: "活动用品和材料", limit: "先看能否借用或共用现有物品，不一定需要添置。" },
  "学习投入与日常开支": { items: "课本和实践材料", limit: "按课程清单核对已经备好的材料，不一定要重新买一套。" },
  "日常开支": { items: "日用品和兴趣器材", limit: "按日常需要和已经安排的活动来算，不据此推断固定收入有变。" },
  "家庭开支": { items: "照料用品", limit: "只考虑实际需要的用品和家人约定分担的费用。" },
  "求职投入与日常开支": { items: "面试材料和交通", limit: "只看已有的面试或培训安排，暂时不能算作将来的收入。" }
};

/** A labelled, supplementary reading of a known producer headline. Keep the
 * actual heading and all of its evidence intact for the full-text action. */
export function monthGuidance(domain: ReadingConclusion["domain"], title: string, heading: string, original = ""): { opening?: string; condition: string } {
  const role = domain === "career" ? roles[title] : undefined;
  if (role) {
    const task = role.task;
    if (title === "求职与准备") {
      const cases: Record<string, string> = {
        "职责、审核和完成期限是重点": "投简历前，先对照岗位要求，看看哪些材料有明确的提交期限。",
        "交付、验收和收尾是重点": "简历或面试作业交出后，先确认对方是否收齐，有没有需要补交的内容。",
        "协作参与和任务分工可能调整": "如果有人帮忙推荐，先说好由谁转交材料、之后由谁跟进。",
        "独立负责与合作交接需要说清楚": "如果请人帮忙修改简历，最后的经历和时间仍要自己核对。",
        "新活动和临时任务是重点": "如果临时收到面试邀请，先和已有安排对一下时间。",
        "原有任务能否持续做完是重点": "先看已开始的申请还差哪一步，别漏掉待提交的材料。"
      };
      if (cases[heading]) return { opening: cases[heading], condition: role.limit };
    }
    const scene: Record<string, string> = {
      "方案表达与改法试用是重点": `${task}可以换个做法，先把自己的想法讲清楚。`,
      "方案或改法有被试用的机会": `${task}有机会试试自己提出的新做法。`,
      "方案容易遇到标准或修改上的分歧": `${task}可能需要修改，先和大家商量好要求。`,
      "交付、验收和收尾是重点": `${task}到了收尾时，留意哪些还要请人确认。`,
      "必要指导和协助能否跟上任务是关键": `${task}遇到困难时，看看需要谁示范或帮忙。`,
      "原有任务能否持续做完是重点": `先给正在做的${task}留足时间，看看能否按原计划完成。`,
      "职责、审核和完成期限是重点": `${task}要先说清谁负责哪一部分、什么时候完成。`,
      "急任务、集中要求与赶工是重点": `${task}可能集中到几天里，先排好顺序。`,
      "独立负责与合作交接需要说清楚": `如果和别人一起做${task}，先说好各自负责什么。`,
      "协作参与和任务分工可能调整": `${task}的分工可能有变化，要给彼此留出时间。`
    };
    const condition = /工具|新做法|改法|换办法/u.test(heading) ? "先试一小部分，看看原来的要求能否同时满足。"
      : /学习|指导|准备/u.test(heading) ? "先找出卡住的那一步，请人讲一遍后再自己试，能否完成还要看实际进度。"
      : /分工|交接|合作/u.test(heading) ? "开始前说好各自负责的部分，避免两个人重复做同一件事。"
      : /集中|急任务/u.test(heading) ? "先处理有明确期限的事，时间赶在一起并不代表件件都要当天做完。"
      : role.limit;
    return { opening: scene[heading], condition };
  }
  const cost = domain === "wealth" ? costs[title] : undefined;
  if (cost) {
    const scene: Record<string, string> = {
      "试做、改版和追加材料的花费是重点": `如果原来的安排有改动，留意${cost.items}是否会多花一笔钱。`,
      "履行约定所需的费用不能漏算": `先把已经约好要付的${cost.items}费用算进去。`,
      "几项急用费用可能集中出现": `${cost.items}的几笔费用可能赶在一起，要留意各自的日期。`,
      "必要工具、课程和协助的钱要留出来": `先留出${cost.items}中必需的那部分费用。`
    };
    const condition = /分担|分摊/u.test(heading) ? "如果几个人共用，先确认谁来准备、什么时候归还，再算各自要负担多少。"
      : /换工具|旧用品|专项工具/u.test(heading) ? "若原来的东西还能用，先比较修理、借用和重新添置的实际花费。"
      : /集中|约定/u.test(heading) ? "分清哪些已经确定要付、哪些只是打算添置，别把两者都当成必须花的钱。"
      : cost.limit;
    return { opening: scene[heading], condition };
  }
  if (domain === "relationship") {
    const condition = title === "家人与同伴" ? "留意一起活动时怎样分配时间、轮流使用物品，不能只凭这段话认定有矛盾。"
      : title === "相处与关系" ? "按这段时间实际来往的人和事理解，不预设关系状态。"
      : title === "旧事交接与新的联系" && /改动|调整|事要办|交接|后续联系/u.test(heading)
        ? "有旧事要办时，先确认交接时间。恢复联系不等于双方愿意复合。"
      : /桃花|没什么特别|没看出|未见|暂无/u.test(heading) ? "这个月缺少能说明关系转折的新线索，原有关系仍要看实际相处。"
      : /改期|不合拍|分歧|未必|调整/u.test(heading) ? "先区分时间凑不齐和想法不同，单次改约不能说明关系走向。"
      : /更多时间|多些时间/u.test(heading) ? "能约到一起，还要看两个人各自的安排。多见几次不能说明关系已改变。"
      : /认识|单身|相识/u.test(heading) ? "认识和来往只是开始，是否继续还要看双方的意愿。"
      : "愿意讨论以后的事，还需要双方确认具体安排。";
    return { condition };
  }
  if (domain === "wealth") {
    const condition = /回款|原约定|结算|已有报酬/u.test(heading) ? "先有约定的款项，才谈得上何时到账。收到原来的款项不等于收入增加。"
      : /新增合作|额外收入|进账/u.test(heading) ? "先核对有没有新增约定和实际进账，再扣除相应花费。"
      : original.includes("重点是收益份额") ? "如果是共同承接的事情，按约定的比例核对自己能分到多少，别把总额当成个人所得。"
      : original.includes("时间、支持成本与最终回报") ? "先算这笔必要花费在哪个月付，回报能否赶在同一个月落实要另看。"
      : original.includes("成本、返工或后续服务") ? "已经交付的事情，若还要修改或维护，也要把后续成本计入。"
      : original.includes("原约定款项的兑现容易拖延") ? "原计划收款和实际到账之间可能有间隔，先分清应收和手头可用的钱。"
      : /支出|费用|投入|结余|承担/u.test(heading) ? "先分清哪些是临时垫付、哪些最终由自己承担，不能把两者都算成多花的钱。"
      : "单看这段时间的收支线索，无法判断全年能多留多少钱。";
    return { condition };
  }
  const condition = /变动|调整/u.test(heading) ? "先看手头的分工或要求有没有变，不能据此断定要换岗位。"
    : /原有业务|已有业务/u.test(heading) ? "若手头还有没收尾的事，先看谁来确认完成，之后有没有新安排要另看。"
    : /业务份额|同业竞争/u.test(heading) ? "共同做事时，分清自己要负责的部分和有权决定的部分，不能据此推断会与人争执。"
    : /成果争取/u.test(heading) ? "已有成果被采用和获得新职责是两件事，先看对方有没有给出具体反馈。"
    : /考核|职责|授权|组织|认可/u.test(heading) ? "有明确的职责或考核安排时再参考，承担更多事情并不保证升职。"
    : /外部|需求|业务|合作/u.test(heading) ? "有实际接洽再看分工和条件，沟通中的机会还不等于确定的合作。"
    : "把具体要求和目前进度放在一起看，单凭这个月的线索不能判断最终结果。";
  return { condition };
}
