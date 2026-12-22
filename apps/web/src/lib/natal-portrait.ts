import type { RevisionRecord } from "@hakimi/contracts";
import type { ReadingConclusion, ReadingExplanationIndex } from "./reading-explanation-index";
import { knownNatalPillars } from "./natal-chart-pillars";

/** A live, illustrative reading of the recorded path. It must not turn into a
 * new path, an extra recorded fact, or a regenerated paragraph in an old file. */
interface Portrait {
  lead: string;
  habit: string;
  career: string;
  question: string;
  title?: string;
  spending?: string;
  spendingTitle?: string;
}

interface Spot { role: string; label: string; visible: boolean }
type Scene = [lead: string, habit: string, example: string, question: string];

// The first two clauses are deliberately different. The short introduction
// describes a tendency. The chapter gives a way to recognize or reject it.
function sceneFor(path: string, spots: Spot[], blocks: string[], monthRole: string): Scene | undefined {
  const shown = (role: string) => spots.some(item => item.visible && item.role === role);
  const pressure = shown("七杀"), duty = shown("正官");
  const improvise = shown("伤官"), practice = shown("食神");
  const experiment = shown("偏印");
  const change = blocks.includes("primary/wealth-controls-key-resource");
  switch (path) {
    case "peer-output-wealth":
      if (improvise) return [
        "碰上费事的老办法，你可能很快就想动手改一处，看看能省下多少力气。",
        "你有时是从一句“这一步能省吗”开始的。把绕路的地方改掉，再让旁人也试得顺手，往往比争出谁的主意好更有意思。",
        "比如，几个人反复抄同一份清单。你会不会索性改一张，交给没听过解释的人试填？能看懂、少填错，才看得出这次改动值在哪儿。",
        "最近一次你主动改掉的步骤，后来还有谁一直在用？"
      ];
      if (practice) return [
        "一件拿手的事，你可能更愿意自己多做几遍，把每次的差别摸清楚。",
        "别人觉得“差不多就行”时，你可能还想再做一回。第二次能不能照样做好，哪一步稍微省事就会走样，你会记得很清楚。",
        "和人搭手时，前几次往往自己做得快。等别人也要接手，你才会发现，火候、顺序、什么时候算做完，这些习惯很难只靠口头交代。",
        "别人照着你的办法试，最容易在哪一步卡住？"
      ];
      return [
        "你可能更喜欢自己先试出个样子，再让大家一起拿主意。",
        "刚听到一个想法时，你可能先琢磨自己能做成哪部分。等手上有了实物，再听人说好用在哪儿、哪里得改，会更容易谈到一起。",
        "几个人合做一件东西，一人提想法、一人反复修改。最后是谁把成品交到使用者手里？这一段往往最能看出你的长处。",
        "合作时，你最愿意独立做完哪一段，又在哪一步想找人一起试？"
      ];
    case "official-resource":
      if (duty && pressure) return [
        "照常规要做的事和临时催来的事挤在一起，你可能会先找人问清哪件能等。",
        "你在意把答应的事办妥。难的是一边已经说好按原计划来，另一边又临时要改。有人帮你分清哪条必须守住，自己就能想出变通的做法。",
        "比如，本来要把一份材料核完再交，临时有人要先看。你会先确认对方缺的是一个数字、一个样子，还是要拿它直接作决定。问清这一步，往往能省下一轮返工。",
        "两个人同时催你时，你最想确认的是谁能定先后，还是哪一步绝不能省？"
      ];
      if (change && experiment) return [
        "越是催着要结果，你可能越想先拿一个小例子试出哪里容易出错。",
        "你可能有个习惯，听过一套做法，偏要挑个不太一样的例子验证。赶着交差时，最先被挤掉的常是这一次试错。",
        "接到一件陌生的事，如果只有一张做对了的样本，你可能还会想看一张退回来改过的。知道哪一步会出岔子，才敢照着往下做。",
        "上次赶时间跳过试做，后来在哪个环节补了功课？"
      ];
      if (change) return [
        "你可能习惯照着可靠的范例一步步来，赶进度时却容易把最后一次核对让出去。",
        "有一份可信的样本，你会比较快地摸到标准。难处在于，旁人看到样子已经做出来，可能就等着拿走，你自己还想对一遍细节。",
        "比如，别人说“先给我一份”，你会在意那是草稿还是定稿。要是草稿被直接拿去用，原本留给校对的时间就没了。",
        "你交出去的第一版，后来被当成草稿用，还是直接成了定稿？"
      ];
      if (experiment) return [
        "规矩越多，你可能越想找个例外，弄清这条规矩到底管什么。",
        "只看一份标准答案，你可能还不踏实。碰到两件看着差不多、处理方式却不同的事，追着问一句为什么，反而容易把要求记牢。",
        "接手陌生任务时，一份范例能让你开头。真正考验判断的是碰到例外时，你能不能说清哪些可以自己改，哪些需要先确认。",
        "最近有哪条例外，让你一下子明白原来的要求？"
      ];
      return [
        "有人带着做过一遍，你可能就想自己完整地接手下一次。",
        "你可能很留意熟手在哪一步停下来检查。轮到自己动手时，那些没人特意交代过的小动作，反倒容易留在你自己的做法里。",
        "比如，交接时有人演示了怎么做。等你自己能够把遗漏补上、把需要核对的地方讲给下一个人听，才算把这件事接稳。",
        "别人教过的步骤里，有哪一步现在成了你每次都会做的检查？"
      ];
    case "official-wealth":
      if (spots.filter(s => s.visible && s.role === "正官").length > 1) return [
        "几个人都来找你办同一件事，你可能会先对一对各自想要的结果。",
        "别人说“都交给你了”，你听见的可能是几个不同的承诺。一个人等着按时拿到，另一个人还想改细节，先把各自能定的事说清才好往下办。",
        "接一件需要几方配合的事，你也许更愿意先把验收的人凑到一起。否则一边说已经做好，另一边又拿出一套要求，原来做的就得重来。",
        "有几个人都能提要求时，最后由谁说一句“可以了”？"
      ];
      return [
        "手里多了能调动的人或东西，你可能先想到接下来要对谁负责。",
        "有人说“东西都备好了，你来安排吧”，你可能已经在想，答应了这一回，后面还有哪几件事得由自己收尾。能不能按约把事情办完，常比起头时有多顺利更让你挂心。",
        "比如，大家凑齐了东西，推你来安排一次活动。地点定下以后，临时改期谁通知、散场后东西谁归还，往往也会有人来找你。",
        "上回你接下安排时，后来多出来的哪件事最占精力？"
      ];
    case "resource-output":
      if (practice && improvise) return [
        "一件新学的事，你可能会先照着做熟，再忍不住换个办法试一遍。",
        "你可能既能耐着性子学细节，又会在熟悉以后冒出一句“换个顺序行不行”。两遍都亲手做过，才容易说清自己的办法好在哪里。",
        "比如把同一个难点讲给两个人听。第一个人照步骤就懂了，另一个人听到一半卡住，你会不会当场换个例子，直到对方也能自己做一遍？",
        "最近学到的哪个办法，你保留了基本步骤，又自己改了一处？"
      ];
      if (improvise) return [
        "遇到新说法，你可能最先想试试它在什么情况下行不通。",
        "你可能靠发问把东西学透。别人演示完一遍，你还想知道某一步换个做法会怎样。找到一个反例以后，反倒容易用自己的话解释清楚。",
        "遇到一份照着做却做不出来的说明，你也许会把自己卡住的那一步画出来，补上原来没写明的条件，给后来的人少绕一点弯路。",
        "你上次追问的那个细节，后来帮谁省了事？"
      ];
      return [
        "你可能在教别人做一遍的时候，才发现自己已经把一件事学得很细。",
        "熟悉一件事以后，你也许有本事把中间最容易弄混的几步拆开说。别人在哪儿跟不上，你往往还能想起自己起初是怎么弄懂的。",
        "比如，别人只看得懂最后的样子。你能把中间那个转折慢下来演一次，让对方接着做下去，这份耐心就有了具体用处。",
        "上次有人跟你学，哪一步你特意停下来多讲了一遍？"
      ];
    case "wealth-food":
      if (improvise) return [
        "别人只说想要什么，你可能已经在想，原来的做法能不能再省一步。",
        "你可能很会从一句抱怨里听出对方真正嫌麻烦的地方。有人开口要更多选择，你试过以后也许发现，他真正想要的是少来回确认几次。",
        "比如，有人请你重做一份东西。先请对方照旧的用一遍，你往往能看到卡住的那一步。有时改动很小，却正好省掉最费事的一趟。",
        "对方一开始提的要求，和你最后帮他解决的问题，有什么出入？"
      ];
      return [
        "有人把想要的东西说具体，你可能就很快知道该从哪一步做起。",
        "同一件东西给不同人用，尺寸、顺序、手感都可能要改。你或许喜欢先看清实际用法，再把拿手的部分慢慢做细。",
        "第一次把东西交出去，你也许还想知道，过了一星期，对方到底常用哪个部分。下一次怎么做，往往藏在这个回答里。",
        "上次有人回头再找你，指名想保留的是哪个细节？"
      ];
    case "food-wealth":
      return [
        "你可能更在意一件拿手的事，过一阵子还有没有人愿意再来找你。",
        "第一次把事情做得漂亮固然高兴，让人下次还能放心交给你，可能更有分量。你也许会留下一个样子，方便自己再做时照着比一比。",
        "同样的事情第二次做，少了初次的新鲜感，还肯不肯把容易省去的小步骤做完？这常是别人记得你手艺的地方。",
        "别人说“还是照上次那样”时，真正让他放心的是哪一点？"
      ];
    case "hurting-wealth":
      return [
        "你可能擅长把一句“太麻烦了”听成一个可以动手解决的问题。",
        "重复做一件事时，哪里总要等人、总要重来，你可能比旁人先觉得别扭。等你换过一种办法，才知道这份不耐烦能不能帮上忙。",
        "新办法第一次演给人看时，大家可能都说方便。隔几天再看，有没有人已经自己用上了，会更能说明你改到了哪儿。",
        "你不在旁边提醒时，别人还愿意沿用哪个改动？"
      ];
    case "food-killings":
      return [
        "事情突然变急，你可能反而先去找最熟悉、最有把握的一步。",
        "越乱的时候，越容易看出你平时练熟了什么。碰到突发变化，你可能先按熟悉的顺序稳住一件事，再腾出精力处理例外。",
        "如果经常有人请你救急，可以回想一下，哪一次你顺手把解决办法也教给了别人。下一次同样的问题还非得找你吗？",
        "上次情形最乱的时候，你最先做的是哪一步？"
      ];
    case "killings-resource":
      return [
        "遇到陌生又催得紧的事，你可能最需要有人先点出容易出错的地方。",
        "整套说明摆在面前，你也许来不及从头看完。要是有个做过的人指出最难的一关，你就能集中精力把这一关练过去。",
        "第一次独自承担难题，能拿到一份旧例子和能随时问到熟手，用处很不一样。回想哪一种帮助真的让你下次敢接手。",
        "从需要别人陪着做到敢自己做，哪一句提醒起了作用？"
      ];
    case "hurting-resource":
      return [
        "你可能很快看出哪里不妥，却想先找个让人信服的例子再说。",
        "一有不同意见，你或许就想把凭据找齐。这样说起来有底气，可要是非得把所有例外都想一遍，最初想改的地方反而迟迟没人听到。",
        "比如同一件事有两种做法。把它们放在同样的条件下各试一次，给人看看哪里省事、哪里仍要照旧，往往比从头讲道理快。",
        "有多少次你已经想到改法，还在等一个更合适的例子才开口？"
      ];
    case "resource-wealth": case "wealth_first":
      return [
        "准备得越多，你可能越需要一件真有人等着用的小事来帮你取舍。",
        "手边存了好几种办法时，你可能还想再找个更稳的。等有人说清自己缺什么、什么时候要用，哪些材料能留下，哪些可以先放着，就清楚多了。",
        "把学过的东西拿来解决一个具体问题，试到卡住的地方再回头查。哪份材料被你翻了好几遍，哪份一次也没用上，很容易分出来。",
        "最近一次动手时，原先花时间准备的东西，实际用上了几件？"
      ];
    case "resource-preservation": case "resource_first":
      return [
        "别人一开口请你帮忙，你可能先应下来，过后才发现自己的准备时间不够了。",
        "有人需要你的办法时，你也许愿意多做一点。接连几次以后，最先被挤掉的可能是自己用来学习、休息或核对的时间。",
        "一边要把眼前的事做完，一边还得为下一次预备。少了哪一份帮助，原本顺手的事就突然变得很费力？",
        "你上一次说“再帮一回”时，原本留给自己的什么安排往后挪了？"
      ];
    case "official_joint": case "rooted_peer_mixed_authority":
      return [
        "几件事一起落到手里，你可能会先分清哪些能自己定，哪些还得找人商量。",
        "有人把东西交给你，也有人交代一定要怎么做。你可能很想自己把事情办漂亮，最费力的却是弄清中途听谁的、最后由谁负责。",
        "比如，时间已经定了，手边的条件却变了。谁能同意改期，谁能帮你补上缺的部分？这两个人有时要分开找。",
        "临时又加了一项要求时，原来准备好的帮助还用得上吗？"
      ];
    default:
      // The producer only established the month background. Offer an
      // observation, never claim a working combination or a fixed character.
      return path.endsWith("-background") ? backgroundQuestions[monthRole] : undefined;
  }
}

const backgroundQuestions: Record<string, Scene> = {
  比肩: ["两个人都能把一件事办好时，你喜欢分开做，还是坐下来一起商量？",
    "可以回想上次两个人各有主张，最后是各做一版再选，还是一开始就定好同一个办法？",
    "合作时，你会想独立负责其中一部分吗？别人在哪一步过问，让你觉得正好帮上忙？", "上一次你愿意让同伴接手，是因为什么？"],
  劫财: ["临时有人加入一起做事，你会先想怎么分工，还是先动手试一试？",
    "有人帮手时，哪些地方能省劲，哪些反倒多了来回商量？",
    "回想一次几个人合做的事。哪一部分大家一起动手更快，哪一部分交给一个人从头做到尾更省心？", "人多了以后，哪一步最容易重复做？"],
  食神: ["别人示范过一遍后，你愿意花多久把同一个动作练顺手？",
    "可以观察自己做第二遍时，是想做得更熟练，还是已经想试点别的？",
    "最近一次你耐心做完的小事，哪个细节是旁人没要求、你自己还想做得更好一点的？", "做到什么程度，你才觉得可以停手？"],
  伤官: ["碰到一件不顺手的事，你一般会提出来，还是先自己改一处？",
    "上回你觉得有个步骤多余时，你有没有试过把它去掉？结果怎样？",
    "别人不愿意接受一个新办法时，你更想问清他们在担心什么，还是先做个样子给他们看？", "你上次说服别人换个做法，靠的是什么？"],
  正财: ["手上的东西正好够用，你会照原计划用完，还是先匀一点留给下一次？",
    "可以想想，原本安排得好好的事临时变动，哪一部分你最想按原约定做完？",
    "同一件事天天做，有哪些看似很小的准备一旦省掉，往后就会多出一堆麻烦？", "最近一次你坚持按约完成的小事是什么？"],
  偏财: ["忽然有人需要你手上的东西，你会先帮一把，还是先看原有的安排？",
    "可以回想最近一次突然多出的选择。是什么让你愿意放下原先的事、腾出时间？",
    "接到临时邀请时，哪一种你乐意马上答应，哪一种会等到问清还要做几次再说？", "上次临时答应的事，后来占了多长时间？"],
  正官: ["答应别人一件事，你最先记住的是期限，还是对方说的标准？",
    "一件事有好几种做法时，你会先请对方定个样子，还是按自己熟悉的规矩来？",
    "回想第一次独立接手的事。交代清楚哪些细节以后，你就敢自己拿主意了？", "别人说“这样可以了”，你会再查一遍吗？"],
  七杀: ["几件急事撞在一起，你通常凭什么决定先处理哪一件？",
    "回想刚听见有人催促时，是先看看事情有多急，还是习惯马上接手？",
    "时间突然少了一半，你会保住哪一步？又有哪些事，你宁可先找人搭手？", "最近哪次催促真的改变了你的安排？"],
  正印: ["学一样新东西时，你会先看完整的示范，还是跟着做一步学一步？",
    "有人肯教时，哪一种讲法能让你下一回自己做出来？",
    "接手一件以前没做过的事，有一份写好的说明和有人带着做一次，哪种对你帮助更大？", "你最常翻回去看的那份材料解决了什么困难？"],
  偏印: ["遇到解释不通的细节，你会停下来追问，还是等做完一遍再查？",
    "一件事有个地方和别人教的不一样，你更想知道它为什么特殊，还是先照常做下去？",
    "你上次自己摸索出的办法，是从哪个别人没提到的小问题开始的？", "哪一次例外，让你重新理解了原来的做法？"]
};

// Show the actual positions supporting the example. A concealed stem stays
// explicitly concealed. The order is relevant to the selected route only.
function readPositions(path: string, day: string, spots: Spot[], blocks: string[]) {
  const pick = (...roles: string[]) => spots.find(s => roles.includes(s.role));
  const skill = pick("伤官", "食神"), money = pick("正财", "偏财");
  const teacher = pick("正印", "偏印"), duty = pick("正官"), demand = pick("七杀");
  const label = (s: Spot) => `${s.label}是${s.role}`;
  switch (path) {
    case "peer-output-wealth": case "food-wealth": case "hurting-wealth": case "wealth-food":
      if (skill && money) return path === "wealth-food"
        ? `从日干${day}看，${label(money)}，${label(skill)}。这里先看对方需要什么，再看自己怎么把它做出来。`
        : `以日干${day}来看，${label(skill)}，${label(money)}。一个看怎么做，一个看做出来给谁用。`;
      break;
    case "official-resource": case "killings-resource":
      if (path === "official-resource" && duty?.visible && demand?.visible) {
        return `${label(duty)}，${label(demand)}。对日干${day}来说，可以把前者理解成长久的规矩，后者理解成眼前的急事。`;
      }
      if (money && teacher && blocks.includes("primary/wealth-controls-key-resource")) {
        return `对日干${day}来说，${label(money)}，${label(teacher)}。财克印，在这里可以理解成眼前的交付挤占了准备的时间。`;
      }
      if (teacher && (demand || duty)) {
        const requirement = path === "official-resource" ? duty : demand;
        if (requirement) return `${label(requirement)}，${label(teacher)}。以日干${day}为准，这里连着看的是要求和学会做事的途径。`;
      }
      break;
    case "official-wealth": case "official_joint": case "rooted_peer_mixed_authority":
      if (money && duty) {
        const duties = spots.filter(s => s.visible && s.role === "正官");
        const where = duties.length > 1 ? duties.map(s => s.label).join("、") + "都是正官" : label(duty);
        return `日干是${day}。${label(money)}，${where}。手里可以用的东西和要负的责任，需要放在一起看。`;
      }
      break;
    case "resource-output": case "hurting-resource": case "resource-preservation":
      if (skill && teacher) {
        const pair = spots.filter(s => s.visible && (s.role === "食神" || s.role === "伤官"));
        if (path === "resource-output" && new Set(pair.map(s => s.role)).size > 1)
          return `从日干${day}看，${label(pick("食神")!)}，${label(pick("伤官")!)}。前者看耐心打磨，后者看主动改法。`;
        return `对日干${day}而言，${label(teacher)}，${label(skill)}。把学进来的东西转成自己的表达，是这里的重点。`;
      }
      break;
    case "resource-wealth": case "resource_first": case "wealth_first":
      if (money && teacher) return `从日干${day}看，${label(teacher)}，${label(money)}。这里看的是准备和实际用途之间的取舍。`;
      break;
    case "food-killings":
      if (skill && demand) return `${label(skill)}，${label(demand)}。对日干${day}而言，前者看熟练的本领，后者看事情有多紧迫。`;
  }
  return "";
}

const settings: Record<string, [string, string, string, string]> = {
  young_child: ["玩耍和尝试", "搭积木时，孩子是想自己先搭一遍，还是喜欢跟着大人学一步、试一步？也可以观察积木倒了以后，孩子会换个搭法，还是拉着人再来一次。", "时间和用品", "给一小盒熟悉的材料，留一段能玩完整的时间。看看孩子会不会想出第二种玩法。"],
  youth: ["学习和同伴", "小组一起做展示，哪一段你最想自己试？有人喜欢把步骤做给大家看，有人喜欢琢磨听众会在哪里听不懂。", "时间和用品", "回想最近一次小组活动。准备材料、试做和给同伴看，哪一步最需要替自己多留一点时间？"],
  student: ["学习和实践", "学会一个新方法，合上书还能不能自己做出来？也可以试着给同学讲一遍，看看被追问时哪里还要翻回去查。", "学习投入", "可以回头看自己反复用的那份材料。它帮你解决的是理解、练习，还是动手时的具体困难？"],
  caregiving: ["照料和交接", "照料家人时，别人要接一会儿手，最需要你说清的往往是自己已经做习惯的细节。哪些事写下来就够，哪些得一起做一次？", "时间和用品", "留意一天里哪些时候最难抽身。一件省事的工具和有人能替你一会儿，解决的往往是两件事。"],
  retired: ["兴趣和日常", "有一件自己一直想做的事，连续做几回以后，还想不想再钻研一点，或是找个人一起试？", "活动投入", "兴趣刚起时想到的用品很多。做过几回再看，常用的是哪几样，最难凑齐的是工具还是时间？"],
  unknown: ["做事和配合", "回想一件和别人一起做完的小事。哪些环节你想自己作主，做到哪里又愿意请人搭把手？", "时间和精力", "做同一件事，哪一步比原先想的多花时间？下次有人能帮一把，你想让对方从哪里接手？"]
};

// A receipt for materials, payment for a finished piece, and compensation
// for continued support are not interchangeable. Only adults whose financial
// paragraph explicitly records this path and this presence get the example.
function spendingScene(path: string, spots: Spot[], presence: string) {
  const visible = (role: string) => spots.some(s => s.visible && s.role === role);
  const money = spots.filter(s => s.role === "偏财" || s.role === "正财");
  const expected = money.some(s => s.visible) ? "visible" : money.length ? "hidden_only" : "absent";
  if (presence !== expected || !money.length) return;
  switch (path) {
    case "peer-output-wealth": case "hurting-wealth":
      return visible("伤官")
        ? "一份清单从抄三遍改成填一遍，省下的时间很好认。要是有人愿意付费，约好的是改好这一次，还是往后每次变动都帮着改？两种做法花的工夫差得很远。"
        : "一件手艺做熟了，做一份要多久，你心里可能已有数。几个人合作时，备料、返工和教别人上手的时间也算进去，才知道每个人实际付出了多少。";
    case "official-wealth":
      return spots.filter(s => s.visible && s.role === "正官").length > 1
        ? "假如两边都请你做事，一方临时要改，另一方还按原价结算，补做那一遍的工夫由谁承担？把两份约定放到一起，才容易看清。"
        : "替大家安排一件事，经手的可能有预付款、垫出去的钱和自己应得的报酬。活动结束时，哪一笔还得退回去，哪一笔能留下？";
    case "official-resource": case "killings-resource":
      if (presence === "visible") return visible("偏印")
        ? "试做一份要花的材料和时间，很容易被算进“顺手帮个忙”。如果后来接着做，这一份试做会不会又原样来一遍，值得先问清。"
        : "赶着交第一版，原先留给核对的工夫就挪到了后面。如果按件算报酬，来回修改几次和只改一次，最后每小时换回来的很不一样。";
      return visible("七杀")
        ? "临时来一件急事，有人帮你找齐了资料，也有人愿意代做一步。可以分开看，哪一项省下了实际花费，哪一项只是让你赶得上时间。"
        : "跟着熟手做一遍，往往能少报废一份材料。经验先帮你省掉了什么，通常比它将来能带来多少收入更容易看清。";
    case "resource-output":
      return visible("食神") && visible("伤官")
        ? "把同一件事讲给不同的人听，原稿可以沿用，例子却可能要重新准备。若有报酬，最容易漏算的是每次为对方另外准备的时间。"
        : "自己学会一件事花了一段时间，把它整理成别人也能照着做的步骤，还要再花一段。若有人请你教一遍，备好这一遍需要什么？";
    case "wealth-food": case "food-wealth":
      return visible("伤官")
        ? "别人说想再多一种用法，可能只要把原来最费事的一步改掉。先问清会用几次、由谁来用，才知道值不值得另做一套。"
        : "一件东西初次做好和往后一直好用，花费不一样。要是对方还会再来，哪些材料只需备一次，哪些每次都得重买？";
  }
}

const live = new WeakMap<ReadingExplanationIndex, { value: Portrait; signature: string }>();

function binding(index: ReadingExplanationIndex) {
  const s = index.sourceSnapshot;
  return JSON.stringify([s.caseId, s.revisionId, s.chartResultHash, s.includeHour, s.wordPillars, s.sourceVersions,
    index.conclusions.filter(c => c.scope.level === "natal").map(c => [c.stableId, c.domain, c.origin, c.sourceVersions,
      c.evidence.ruleApplications.map(r => [r.ruleId, r.title, r.provenance?.selector, r.provenance?.selection, r.provenance?.producerVersion])])]);
}

function selection(index: ReadingExplanationIndex, conclusion: ReadingConclusion, selector: string, ruleId: string, producer: string) {
  const matches = conclusion.evidence.ruleApplications.filter(r => r.provenance?.selector === selector);
  const rule = matches[0], source = rule?.provenance;
  if (matches.length !== 1 || rule?.ruleId !== ruleId || !source || source.producerVersion !== producer
    || source.version !== "hakimi.natal-reading-rule-applications/0.1.0") return;
  if (![producer, source.version].every(version => conclusion.sourceVersions.includes(version)
    && index.sourceSnapshot.sourceVersions.includes(version))) return;
  return source.selection.split("/");
}

export function bindNatalPortrait(index: ReadingExplanationIndex, revision: RevisionRecord) {
  const source = index.sourceSnapshot;
  const known = knownNatalPillars(revision);
  if (source.revisionId !== revision.id || source.caseId !== revision.caseId || source.chartResultHash !== revision.manifest.resultHash
    || source.includeHour !== (known.length === 4) || known.some(p => source.wordPillars && source.wordPillars[p.name] !== p.ganZhi)) return;
  const natal = index.conclusions.filter(c => c.scope.level === "natal");
  if (natal.some(c => c.origin === "personal" && (c.domain === "natal" || c.domain === "career"))) return;
  const pattern = natal.find(c => c.stableId === source.revisionId + "/natal:pattern" && c.domain === "natal");
  const career = natal.find(c => c.stableId === source.revisionId + "/natal:career" && c.domain === "career");
  const adopted = pattern?.evidence.ruleApplications[0];
  const version = "hakimi.natal-adopted-conclusion/0.2.1";
  if (!career || !adopted || adopted.provenance || pattern?.evidence.ruleApplications.length !== 1
    || !pattern.sourceVersions.includes(version) || !source.sourceVersions.includes(version)) return;
  const path = adopted.ruleId;
  const fromCareer = career.evidence.ruleApplications.filter(r => r.provenance?.selector === "selectNatalPatternPath");
  if (fromCareer.length !== 1 || fromCareer[0]?.ruleId !== path || fromCareer[0].provenance?.selection !== path
    || fromCareer[0].provenance.producerVersion !== "hakimi.natal-pattern-path/0.3.0") return;
  const route = selection(index, career, "buildConcreteNatalProse.route", "buildConcreteNatalProse.route", "hakimi.concrete-natal-prose/0.2.0");
  const life = selection(index, career, "buildNatalLifeStory.workWealthParagraphs", "natal-life-domain-projection", "hakimi.natal-life-story/0.3.0");
  if (route ? route[0] !== "career" || route.length !== 2 || life : !life || life[0] !== "career" || life[1] !== path || life.length !== 4) return;
  const selected = route?.[1] ?? path;
  const blocks = career.evidence.ruleApplications.flatMap(r => r.provenance?.selector === "buildNatalPatternDiagnosis.blocker"
    && r.provenance.selection === "primary/" + r.ruleId ? [r.provenance.selection] : []);
  // Prefer a visible match, then the month's main hidden stem to a more
  // distant incidental one. Never borrow a stored representative hour.
  const ordered = [revision.facts.pillars.month, ...known.filter(p => p.name !== "month")];
  const visible = ordered.filter(p => p.name !== "day").map(p => ({
    role: p.stemTenGod, label: p.label[0] + "干" + p.stem, visible: true
  }));
  const concealed = ordered.flatMap(p => p.hiddenStems.map((stem, n) => ({
    role: p.branchTenGods[n]!, label: p.label[0] + "支" + p.branch + "里藏的" + stem, visible: false
  })));
  const spots = [...visible, ...concealed];
  const scene = sceneFor(selected, spots, blocks, revision.facts.pillars.month.branchTenGods[0]!);
  if (!scene) return;
  const background = selected.endsWith("-background");
  const [lead, habit, example, question] = scene;
  const proof = readPositions(selected, revision.facts.pillars.day.stem, spots, blocks);
  const portrait: Portrait = { lead, question, habit: habit + proof, career: example };
  const wealth = natal.find(c => c.stableId === source.revisionId + "/natal:wealth" && c.domain === "wealth" && c.origin === "calculated");
  if (route && wealth && source.includeHour) {
    const sourceVersion = "hakimi.concrete-natal-prose/0.2.0";
    const routeId = "buildConcreteNatalProse.route", visibilityId = "buildConcreteNatalProse.wealthPresence";
    const moneyRoute = selection(index, wealth, routeId, routeId, sourceVersion);
    const presence = selection(index, wealth, visibilityId, visibilityId, sourceVersion);
    if (moneyRoute?.join("/") === "wealth/" + selected && presence?.length === 1) {
      const spending = spendingScene(selected, spots, presence[0]!);
      if (spending) portrait.spending = spending;
    }
  }
  if (life) {
    const [, , age, work] = life;
    if (!age || age === "before_birth") return;
    const setting = settings[age === "adult" ? work! : age];
    if (setting) {
      const [title, activity, spendingTitle, spending] = setting;
      Object.assign(portrait, { title, career: activity, spendingTitle, spending });
    } else if (age !== "adult") return;
    if (age === "young_child" || age === "youth") {
      const young = age === "young_child";
      const tries = ["resource-output", "food-wealth", "hurting-wealth", "peer-output-wealth", "wealth-food"].includes(selected);
      const underPressure = ["official-wealth", "official-resource", "official_joint", "killings-resource", "food-killings", "rooted_peer_mixed_authority"].includes(selected);
      if (!background) {
        portrait.lead = tries ? (young ? "孩子看过一次示范，再自己动手时，会悄悄换掉哪一步？" : "学会一个办法以后，你可能还想自己改一次，看看能不能用得更顺。")
          : underPressure ? (young ? "大人一下子说了几件事，孩子最先回应的是哪一件？" : "任务一多，你可能最需要有人先讲清楚，哪一件要先完成。")
            : young ? "孩子自己试到哪一步，才想请大人帮忙？" : "有人带着做时，你最想自己试一试的是哪个环节？";
        const theme = revision.facts.pillars.month.branchTenGods[0];
        portrait.habit = (tries ? "可以留意第二次动手时的变化。照着做熟、换个顺序、讲给别人听，哪一种最能让兴趣延续下去？"
          : underPressure ? "碰到要赶着做完的事，可以观察一下，什么时候需要有人做个示范，什么时候只要把先后顺序讲清楚，就能接着做下去？"
            : "可以留意自己尝试和请人帮忙的分界。大人只做开头，余下的留给孩子，进展会有什么不同？")
          + `日干是${revision.facts.pillars.day.stem}，月支${revision.facts.pillars.month.branch}的本气对应${theme}。在成长阶段，这里只拿日常学习和玩耍来对照。`;
        portrait.question = portrait.lead;
      }
    }
  }
  if (background) {
    const month = revision.facts.pillars.month;
    const theme = month.branchTenGods[0];
    portrait.habit = `月支${month.branch}里排在首位的是${month.hiddenStems[0]}，对日干${revision.facts.pillars.day.stem}来说叫${theme}。单凭这个月令背景，暂时说不准平时更习惯哪种做事方式。` + habit;
    if (!portrait.title) portrait.career = "单看已有的解读，还说不准哪种工作更适合。" + portrait.career;
  }
  live.set(index, { value: Object.freeze(portrait), signature: binding(index) });
}

export function natalPortrait(index: ReadingExplanationIndex): Readonly<Portrait> | null {
  const record = live.get(index);
  return record && record.signature === binding(index) ? record.value : null;
}
