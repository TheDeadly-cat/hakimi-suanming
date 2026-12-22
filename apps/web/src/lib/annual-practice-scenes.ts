import { LunarUtil } from "lunar-typescript";
import type { RevisionRecord, TransitNodeRef } from "@hakimi/contracts";
import { strengthTenGodGroup, type TenGodGroup } from "../../../../packages/bazi-interpretation/src/strength-policy";
import type { AnnualBasisInput } from "./annual-reading-basis";
import type { AnnualWordPart } from "./annual-word-evidence";
import type { OutlookStemAction } from "./local-outlook-judgment";
import type { ReadingContextWork } from "./local-reading-context";

type Role = {
  position: "month" | "hour"; stem: string; god: string; group: TenGodGroup; place: string;
};
type Practice = { month: Role; hour?: Role; work?: ReadingContextWork };
const sameRef = (a: TransitNodeRef, b: TransitNodeRef) =>
  Object.keys(a).length === Object.keys(b).length && (Object.keys(a) as (keyof TransitNodeRef)[]).every(k => a[k] === b[k]);

// The year supplies the subject, the natal positions supply examples. Examples
// never promote a weak annual signal, change the verdict or create an event.
export function practiceFor(input: AnnualBasisInput, revision: RevisionRecord, work?: ReadingContextWork): Practice | undefined {
  const { judgment, timing, day } = input;
  const scope = timing.scope;
  const knownHour = !["unknown_hour", "date_only"].includes(revision.input.timePrecision);
  if (day.ganZhi !== revision.facts.pillars.day.ganZhi || day.stem !== revision.facts.pillars.day.stem || !knownHour
    || [timing.sourceBinding, judgment.sourceBinding].some(b => b.revisionId !== revision.id
      || b.chartResultHash !== revision.manifest.resultHash || b.includeHour !== knownHour)
    || !sameRef(scope.targetRef, judgment.targetRef) || scope.targetRef.nodeType !== "year"
    || scope.targetRef.revisionId !== revision.id || scope.targetRef.chartResultHash !== revision.manifest.resultHash
    || scope.backgroundRefs.length !== judgment.backgroundRefs.length
    || scope.backgroundRefs.some((ref, i) => !sameRef(ref, judgment.backgroundRefs[i]!))
    || scope.startInstant !== judgment.interval.startInstant || scope.endExclusiveInstant !== judgment.interval.endExclusiveInstant
    || scope.yearGanZhi !== LunarUtil.JIA_ZI[((scope.year - 4) % 60 + 60) % 60]
    || work && !["unspecified", "employed", "self_employed"].includes(work)) return;
  if (input.events.some(event => event.scope.year !== scope.year || event.scope.segmentId !== scope.segmentId
    || event.scope.branchId !== scope.branchId || event.scope.startInstant !== scope.startInstant
    || event.scope.endExclusiveInstant !== scope.endExclusiveInstant || work && event.workState !== work)) return;
  for (const action of judgment.axes.find(axis => axis.axis === "pattern")?.stemActions?.items ?? []) {
    const stem = action.visibility === "visible" ? scope.yearGanZhi[0] : LunarUtil.ZHI_HIDE_GAN[scope.yearGanZhi[1]!]?.[0];
    if (action.stem !== stem || action.tenGod !== LunarUtil.SHI_SHEN[day.stem + action.stem]) return;
  }
  function role(position: Role["position"]): Role | undefined {
    const p = revision.facts.pillars[position];
    const god = LunarUtil.SHI_SHEN[day.stem + p.stem];
    const group = god && strengthTenGodGroup(god);
    if (!god || !group || god !== p.stemTenGod || p.name !== position || p.stem !== p.ganZhi[0]) return;
    return { position, stem: p.stem, god, group, place: p.label[0] + "干" + p.stem };
  }
  const month = role("month");
  return month && { month, hour: role("hour"), work };
}

function roleWord(role: Role): AnnualWordPart {
  return { word: role.god, position: role.position, part: "stem", char: role.stem };
}

// Called only for a job-change event already linked to the monthly branch.
// A clash need not mean a change of employer. Illustrate what could move.
export function changedWorkExample({ month, work }: Practice): AnnualWordPart[] {
  const changes: Record<TenGodGroup, string> = {
    resource: "比如带你的人换了，同一件事从前照着样稿做就行，现在得自己判断哪些地方能改。",
    authority: "比如做的事没变，最后点头的人换了。原先当面说好就能办的事，现在得先把细节写下来。",
    peer: "比如常搭档的人调去做别的事，原来两人各管一半的活，谁先接手空下来的那一半？",
    output: "比如你原来只管把东西做出来，后来还得教新来的人。自己做得快，和让别人也学得会，费的是两种心思。",
    wealth: "比如同一份活，以前按月交一次，后来分成几次验收。总量没变，你安排时间的办法可能得改。"
  };
  return [month.place + "是", roleWord(month), "。", work === "self_employed"
    ? "比如长期合作的客户换了经手人，原来一通电话就能定下来的事，哪些得重新谈？" : changes[month.group]];
}

// Rows describe the work habit suggested by the month stem. Columns describe
// what the selected actor asks of it this year. Never infer an occupation.
const workScenes: Record<TenGodGroup, Record<TenGodGroup, string>> = {
  output: {
    authority: "试出一个更快的做法后，照旧验收能不能过？可能得先做一份样品，让对方确认哪些步骤能省。",
    resource: "手上已有一套做法，再遇到一份新教程，值得比的是哪一步真能少返工。",
    wealth: "有人喜欢你做的东西，接下来要谈的往往是能否照样再做一批，期限和价钱都得重新算。",
    peer: "你做出第一版，换个人接手还能做出同样的效果吗？分工的难点可能就在交接那一步。",
    output: "第一次做得好和每次都做得稳，难点不一样。把上一次返工的地方单独拎出来，最容易看出差别。"
  },
  wealth: {
    authority: "原本只说好交一份成品，如果对方临时要你连后续也管起来，谁能确认这件事算做完了？",
    resource: "答应了交付时间，才发现还缺一份资料。是能自己先做下去，还是得等别人把资料补齐？",
    wealth: "手上有一件快收尾的事，又有人问能不能接新的。两件事若赶在同一天交，哪一件能先定下来？",
    peer: "和人合做一件有报酬的事，最容易忽略的是最后谁来改、改几次才算交完。",
    output: "对方已经说好了要什么。你愿意再多做一步，得看这一步会让对方更满意，还是让交付往后拖。"
  },
  authority: {
    authority: "碰到两个人同时交代事情，若两边的期限撞在一起，谁有权决定哪一件先做？",
    resource: "遇到一件催得紧、又没做过的事，最管用的帮助可能是一份以前通过验收的样稿。",
    output: "交差的标准已经定了。想改做法时，拿新旧两版给验收的人看，比从头解释一遍更容易看出分歧。",
    wealth: "手上的责任有明确时限，新来的机会却也要马上答复。答应前，得先看哪件事只有你能收尾。",
    peer: "举个例子，两个人都能接手，但出问题时只找其中一个。分工和最后谁负责，得放在一起谈。"
  },
  resource: {
    authority: "以前有人在旁边示范，现在轮到自己签字确认。碰到例外时，哪些能自己定，哪些还得请教？",
    resource: "同一件事有两套现成的做法。拿手头最棘手的一步试一遍，就知道哪套经验更合用。",
    output: "懂得一套方法后，试着给刚接手的人讲一遍。对方停在哪一步，往往就是还需要补个例子的地方。",
    wealth: "原先花时间学的一门本事，如果有人愿意付费，先问清楚对方要的是一次讲解，还是替他把事情做完。",
    peer: "大家都看过同一份材料，做出来却不一样。可以各做一小段，先找出理解从哪一步开始分岔。"
  },
  peer: {
    authority: "几个人习惯商量着做的事，如果改成由一个人拍板，原先能自行决定的部分还剩多少？",
    resource: "同伴带来一套新办法。别人用得顺，轮到你接手时，是否还少了一个只有他才知道的步骤？",
    output: "同一件事各有各的做法，先各做一个样子，再定哪些部分一起用，哪些各自保留。",
    wealth: "两个人一起谈成的事，后面由谁继续跟对方打交道？这会影响下一回谁先听到新消息。",
    peer: "一起做事时，两个人都想负责最拿手的一段，剩下那段反而没人接。你会自己补上，还是重新分工？"
  }
};

export function workExample(practice: Practice, actor: OutlookStemAction): { basis: AnnualWordPart[]; scene: string } | undefined {
  const { month, hour, work } = practice;
  const role = strengthTenGodGroup(actor.tenGod);
  if (!role) return;
  const emphasis: Record<TenGodGroup, string> = {
    output: "看手上能做出什么", resource: "看已有的经验和帮手", wealth: "看谈好的条件能否兑现",
    authority: month.god === "七杀" ? "常用来讲有时限的急事" : "常用来看分工和责任",
    peer: month.god === "比肩" ? "看自己能拿主意的那一部分" : "看同伴加入以后，活怎么分"
  };
  const basis: AnnualWordPart[] = [month.place + "是", roleWord(month), "，" + emphasis[month.group] + "。"];
  let scene = workScenes[month.group][role];
  if (work === "self_employed" && role === "authority") {
    scene = "比如客户临时多提一项要求，原先谈好的交付范围、交付时间，哪一项得跟着改？";
  } else if (work === "employed" && role === "authority") {
    scene = "比如同事把最后审核交给你，碰到不合格的地方，你能直接退回去，还是仍要等主管拍板？";
  } else if (hour && month.stem === hour.stem && month.group === "authority" && role === "resource") {
    basis.push(`时干也是${hour.stem}。`);
    scene = "比如同一件事要过两道审核，头一道要细节，下一道只要结论。一份旧样稿能帮你应付哪一关？";
  } else if (role === "resource" && month.group === "authority" && month.god === "正官" && hour?.god === "偏印") {
    basis.push(hour.place + "是", roleWord(hour), "。");
    scene = "熟悉的规程碰上一个例外，你可能想自己先试一遍。哪一步可以试，哪一步必须等人确认？";
  } else if (hour && actor.visibility === "visible" && actor.stem === hour.stem && role !== month.group) {
    basis.push(`流年的${actor.stem}，在时干也能找到。`);
    // A repeated stem adds familiarity to this year's task. Keep the month's
    // specific constraint instead of replacing every case with the same story.
    if (role === "authority" && month.group === "wealth") {
      scene = "比如两个人分别交了自己的那份，最后却由你点头才算交齐。碰上其中一份要返工，你能直接请对方重做，还是只能自己补上？";
    } else if (role === "authority" && month.group === "resource") {
      scene = "熟悉流程的人常会被请来把最后一道关。要是中途改了要求，哪些你能直接确认，哪些得回头问清楚？";
    } else if (role === "resource" && month.group === "authority") {
      scene = "赶时间时，你可能先想到上回救急的办法。要是这次验收的条件变了，哪一步还可以照搬？";
    } else if (role === "resource" && month.group === "wealth") {
      scene = "手里有份旧样稿，接到相似的活时，你可能很快就能估出工期。对方想改的那一处，算进去了没有？";
    } else if (role === "output" && month.group === "peer") {
      scene = "原先自己摸索出来的窍门，如果这回要交给别人用，哪一步最难说清楚？";
    }
  } else if (role === "resource" && month.group === "authority" && hour?.group === "peer") {
    basis.push(hour.place + "是", roleWord(hour), "。");
    scene = "碰到急活，找人分担和请人教你做，省下的是两种工夫。若下次还遇到同样的事，你更想留下哪种帮助？";
  } else if (role === "resource" && month.group === "wealth" && hour?.group === "output") {
    basis.push(hour.place + "是", roleWord(hour), "。");
    scene = "动手做样品，你可能已经有把握。更费时间的，反倒是等人确认哪一个版本可以照着做下去。";
  } else if (hour && month.group === "peer" && hour.group === "authority") {
    // A shared task with a distinct approval step. The hour describes
    // the example only and cannot change the underlying annual direction.
    basis.push(hour.place + "是", roleWord(hour), "，这里再看最后由谁负责。");
    const checks: Record<TenGodGroup, string> = {
      output: "例如两个人各做一半，交付前还得有人统一检查。先约好共同标准，比最后再拼起来返工省力。",
      peer: "几个人分头处理时，最好约定由谁接手例外情况，免得大家都做完了自己的部分，整件事却没人收尾。",
      authority: "一起做事的人可以轮换，最后签字确认的人却未必能换。先看清哪些责任需要正式交接。",
      resource: "同伴能提供参考做法，能否照着做还要看负责确认的人认可哪一版。",
      wealth: "共同接下任务前，先分清谁能对外承诺交期。若每一步都要等人确认，就要把等待时间也算进去。"
    };
    scene = checks[role];
  } else if (role === "output" && month.group === role && actor.stem === month.stem) {
    basis.splice(0, basis.length, `月干也是${actor.stem}。同一种本领，要经得起反复用。`);
    scene = "第一次做出好东西，靠的是手感还是有一套能重复的步骤？换一批材料再做一次，差别就显出来了。";
  }
  return { basis, scene };
}

// An already selected inflow can be a previous agreement or a separate offer.
// Its visibility and counter-evidence stay with the annual source.
export function inflowExample({ month, work }: Practice, actor: OutlookStemAction): { scene: string; link: AnnualWordPart[] } | undefined {
  if (work === "employed" && actor.tenGod === "正财") {
    return { link: [], scene: "比如原先说好的绩效款，到考核结束才结算。它和固定工资有没有调整，要分开看。" };
  }
  if (work === "self_employed" && actor.tenGod === "正财") {
    return { link: [], scene: "比如客户验收后付清了尾款。把本来就该收的钱和新增的订单分开，才知道这次多了什么。" };
  }
  const agreed: Record<TenGodGroup, string> = {
    authority: "约好的报酬要等审核。比如活已经交完，只有对方在验收单上签字，才轮到结账。",
    resource: "若一份工作要凭完整的记录结算，可以看资料补齐以后，原先搁着的那笔款能不能付下来。",
    output: "比如已经交出几件成品，对方只按确认过的件数结账。要把做完的和已经结清的分开数。",
    wealth: "比如上个月做完的活，这个月验收后才结账。钱到账了，原来谈好的价钱可以一点没变。",
    peer: "若一件事由几个人合做，对方付清总款以后，还要看自己约好的那一份什么时候能拿到。"
  };
  const extra: Record<TenGodGroup, string> = {
    authority: "比如有人想另请你盯一段进度。先分清这件事算原来的职责，还是另外谈报酬。",
    resource: "比如有人看中你过去整理的资料，想请你单独讲一次。有人来问，离谈好报酬还有一步。",
    output: "比如旁人看了你做的样品，也想订一件。得等数量、交期和价钱都谈妥，才算一笔额外的活。",
    wealth: "比如老主顾又介绍来一件临时的活。问价、下单、付钱是三个不同的时点。",
    peer: "比如同伴有一件临时的活想找你搭手。先看对方是请你帮忙，还是愿意分一份报酬。"
  };
  const scene = actor.tenGod === "正财" ? agreed[month.group] : actor.tenGod === "偏财" ? extra[month.group] : null;
  if (!scene) return;
  const link: AnnualWordPart[] = month.god === actor.tenGod
    ? [`出生时的月干也是${month.stem}。`]
    : [month.place + "是", roleWord(month), "。"];
  return { link, scene };
}

type Focus = { heading: string; example: string; guide?: string };
// When there is no separate money event, look at the distinction the reader
// can actually check. No prediction of a gain or a loss is implied.
const spending: Record<"resource" | "authority" | "output", Record<TenGodGroup, Focus>> = {
  resource: {
    authority: { heading: "达到要求所花的工夫，也要算进实际投入。", guide: "即使只交一份材料，也要把反复核对的时间算进去。", example: "比如一份材料要反复核对，约好的价钱是只算最后交的那份，还是把核对也算进去？" },
    output: { heading: "省下工时能否多挣钱，取决于计费单位。", guide: "按天计费时，做得更多不一定多拿钱。按件计费还要看验收件数。", example: "原来一天能做两件，学会新办法后能做三件。对方是按天付，还是按件付？" },
    peer: { heading: "合用工具时，要把出钱和出力分开算。", guide: "先垫工具费的人和出工的人，需要分别核对费用与劳动。", example: "比如两个人合用一套工具，一个人先买，另一个人出工。最后怎么算才知道各自花了多少？" },
    wealth: { heading: "比较两份报酬，要把准备时间也算进去。", guide: "报价一样时，能否沿用旧资料会改变实际投入。", example: "同样的报价，一次能沿用旧资料，另一次要从头搜集。到账金额一样，花的工夫却不同。" },
    resource: { heading: "学习费用是否值得，取决于能否反复使用。", guide: "能在下一次继续使用的资料，可以分几次计算成本。", example: "一份资料只解决眼下这一次，还是下回遇到同类问题也能直接用？两种花法的分量不同。" }
  },
  authority: {
    output: { heading: "做得更快，按件和按总价结算的结果可能不同。", guide: "改进做法能省工夫，只有计价方式也考虑件数时，多做才可能多得。", example: "改好做法以后，可能多接一份活，报酬还照旧。要分清对方按件付钱，还是按原来约好的总数付。" },
    authority: { heading: "多管一道手续，可能影响结账时间。", guide: "临时赶工后仍可能要等验收，结算日期与报酬金额要分开看。", example: "比如以前交完货就能结账，现在还得等整批验收。多等的这几天，下一件活还能照常接吗？" },
    wealth: { heading: "谈好的款项还要看验收和付款条件。", guide: "交付、验收和付款可能落在不同日期。只看交付日容易高估已收到的钱。", example: "事情做完、对方验收、款项到账可能是三个日期。只看第一个，容易把还没结的钱算进去。" },
    peer: { heading: "责任增加，分成未必跟着增加。", guide: "先前约好的分工如果没包括收尾，就得再核实后续劳动算不算在内。", example: "几个人一起完成的活，收尾的人还得负责后续。原先说好的分法，有没有算上这部分时间？" },
    resource: { heading: "指定用品由谁付钱，会影响实际结余。", guide: "对方提供、凭单报销和自己购买，三种安排下实际负担不同。", example: "比如对方指定一种工具。由对方提供、事后报销和自己买下来，最后留下的钱并不一样。" }
  },
  output: {
    wealth: { heading: "做出成品后，还要看对方是否确认订单。", guide: "对样品感兴趣，和同意按报价正式下单，是两件不同的事。", example: "对方看中样品，和愿意按这个价钱再订一批，是两件事。" },
    resource: { heading: "准备工作也占用工时，别只算制作时间。", guide: "把查资料、改样和制作的工时分开记，才知道报酬覆盖了多少工作。", example: "把查资料、改样和实际制作的时间分开看，同样一份报酬才好比较。" },
    output: { heading: "省下工时，未必会多一份报酬。", guide: "总价不变时，做得快会省下时间，但收入未必增加。", example: "比如同样一件活能提早交差，但仍按原价结。要看省下的时间是否真的另有用处。" },
    peer: { heading: "共同完成的成果，要按约定分账。", guide: "一起完成的成果，按工时算还是按件数算，会改变各自的份额。", example: "有人出主意，有人做成品。按工时还是按交付的件数算，两边分到的可能不同。" },
    authority: { heading: "修改次数是否另计，取决于原先的约定。", guide: "先看约定中已经包括几次修改，再判断能否另外计费。", example: "若验收前又改了一次，先看最初谈好的范围里包不包括这次修改。" }
  }
};

// Match the complete printed example so a different scope or customized
// example cannot inherit a default scenario from the same annual role.
export function incomeSceneGuide(text: string) {
  return Object.values(spending).flatMap(group => Object.values(group)).find(scene => text.includes(scene.example))?.guide;
}

export function incomeQuestion(practice: Practice, actions: readonly OutlookStemAction[]) {
  const visible = actions.find(a => a.visibility === "visible");
  const family = visible && strengthTenGodGroup(visible.tenGod);
  if (!family || (family !== "resource" && family !== "authority" && family !== "output")
    || !actions.every(a => strengthTenGodGroup(a.tenGod) === family)) return;
  const { month, hour } = practice;
  const point = hour && (hour.group !== family || family === "authority" && month.group === "wealth") ? hour : month;
  let focus = spending[family][point.group];
  const basis: AnnualWordPart[] = [];
  if (point.group !== "wealth") {
    const emphasis = {
      authority: point.god === "七杀" ? "要留意临时赶工" : "说的是约好的职责",
      output: point.god === "伤官" ? "可以从改进做法看" : "看一门手艺能做出什么",
      resource: "常用来看准备工作", peer: "看几个人怎么分担"
    }[point.group];
    basis.push(point.place + "是", roleWord(point), "，" + emphasis + "。");
  }
  if (hour?.stem === month.stem && month.group === "authority" && family === "resource") {
    focus = { heading: "两次验收的工时，要看是否都包含在原价里。", example: "比如头一次验收只看结果，第二次还要你补一整套记录。原来谈妥的价钱，包不包括后面这次整理？" };
    basis.splice(0, basis.length, `月干和时干都写着${month.stem}，都是`, roleWord(month), "。");
  } else if (family === "resource" && point.god === "七杀") {
    focus = { heading: "赶着学新技能，时间和课程费都要算进去。", example: "比如临时接到一件难活，自己摸索要腾出两个晚上，请人带一次又要付费。赶时间的代价可能落在这两头。" };
  } else if (family === "resource" && point.group === "peer" && month.group === "peer") {
    focus = { heading: "有人教做法，后续的工具费用仍需自己核对。", example: "比如朋友免费教你一套新做法，等你自己动手，才发现还得配齐他手里的那套工具。" };
  } else if (family === "authority" && point !== month && point.group === "output" && month.group === "output") {
    basis.splice(0, basis.length, month.place + "是", roleWord(month), "，" + point.place + "是", roleWord(point), "。");
    focus = { heading: "交成品和教做法，可能需要分别计费。", example: "熟练后，别人可能还想知道你怎么做。交一件成品需要多久，把做法教给别人又要多久？" };
  }
  if (practice.work === "employed" && family === "authority") {
    focus = { heading: "职责有变化，先确认计薪条件是否同时改变。", example: "替同事复核和正式接管一项工作，工资单上可能完全一样。要看新职责是否进入考核或另有津贴。" };
  } else if (practice.work === "self_employed" && family === "authority") {
    focus = { heading: "客户追加的要求，可能影响原报价能覆盖的范围。", example: "如果交付后还要代为维护，把一次性收的费用摊到后续每一次上门，才看得出这单活实际值多少。" };
  }
  let boundary: string | undefined;
  if (family === "authority") {
    boundary = visible.tenGod === "七杀" ? "事情有多急，和收入有多少，是两回事。"
      : point.group === "authority" ? "结账的时间变了，金额未必变。"
        : "责任多了多少，不能直接换算成报酬。";
    if (practice.work === "employed" || practice.work === "self_employed") {
      boundary = "职责有变化，还看不出这笔钱会多还是少。";
    }
  } else if (family === "resource") {
    // Keep the uncertainty tied to the expense in the example. An offer of
    // help, a shorter task and a shared purchase have different trade-offs.
    const limits: Record<TenGodGroup, string> = {
      peer: "有人搭手，自己掏的钱未必就少。",
      output: "手上做得多，最后到手的未必多。",
      resource: "学会了新办法，单凭这一点还看不出收支会怎样变。",
      wealth: "准备得快慢，不能用来推算这次能赚多少。",
      authority: point.god === "七杀" ? "花了时间，不一定还要额外掏钱。" : "多花的工夫，未必能单独计费。"
    };
    boundary = limits[point.group];
  }
  return { ...focus, basis, boundary };
}
