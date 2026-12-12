import type { RevisionRecord } from "@hakimi/contracts";
import { I18n, LunarUtil } from "lunar-typescript";
import { z } from "zod";
import type { ReadingConclusion, ReadingExplanationIndex } from "./reading-explanation-index";
import { tenGodDerivation } from "./annual-reading-basis";
import { readNatalStarLookup } from "./natal-relationship-stars";

const positions = ["year", "month", "day", "hour", "annual"] as const;
const stem = z.string().regex(/^[甲乙丙丁戊己庚辛壬癸]$/u);
const palacePair = /^[子丑寅卯辰巳午未申酉戌亥](?:[子丑寅卯辰巳午未申酉戌亥][合冲]|与[子丑寅卯辰巳午未申酉戌亥])$/u;
const stemPair = /^[甲乙丙丁戊己庚辛壬癸][合冲][甲乙丙丁戊己庚辛壬癸]$/u;
const ganZhi = z.string().length(2).refine(value => LunarUtil.getJiaZiIndex(value) >= 0);
export const wordPillarsSchema = z.object({
  year: ganZhi, month: ganZhi, day: ganZhi, hour: ganZhi.optional()
}).strict();
const anchorSchema = z.object({
  start: z.number().int().min(0).max(30_000),
  word: z.union([z.enum(["正官", "七杀", "正财", "偏财", "正印", "偏印", "比肩", "劫财", "食神", "伤官", "夫妻宫", "桃花", "红艳煞"]), z.string().regex(palacePair), z.string().regex(stemPair)]),
  dayun: ganZhi.optional(),
  position: z.enum(positions), part: z.enum(["stem", "hidden", "branch"]), char: z.string().length(1)
}).strict();
export const annualWordsSchema = z.object({
  scopeKey: z.string().max(500), yearGanZhi: ganZhi, anchors: z.array(anchorSchema).min(1).max(150)
}).strict();

type Position = typeof positions[number];
type Binding = z.infer<typeof anchorSchema>;
type WordPillars = z.infer<typeof wordPillarsSchema>;
export type AnnualWords = z.infer<typeof annualWordsSchema>;
export type AnnualWordPart = string | (Omit<Binding, "start" | "word"> & { word: string });
export interface AnnualWordEvidence {
  start: number; end: number; word: string; year: number; explanation: string;
  pillars: { position: Position | "dayun"; ganZhi: string }[];
  marks: { position: Position | "dayun"; part: Binding["part"]; char: string }[];
}
const labels = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱", annual: "流年" };

export function natalWordPillars(revision: RevisionRecord, includeHour: boolean): WordPillars {
  const { year, month, day, hour } = revision.facts.pillars;
  return { year: year.ganZhi, month: month.ganZhi, day: day.ganZhi, ...(includeHour ? { hour: hour.ganZhi } : {}) };
}

export function annualWordScopeKey(binding: { revisionId: string; chartResultHash: string; includeHour: boolean }, scope: {
  year: number | null; branchId: string | null; startInstant: string | null; endExclusiveInstant: string | null;
}, domain: string) {
  return [binding.revisionId, binding.chartResultHash, binding.includeHour, scope.year, scope.branchId, scope.startInstant, scope.endExclusiveInstant, domain].join("/");
}

/** Gather offsets as the sentence is written, before identical words at different positions are joined. */
export function finishAnnualExplanation(parts: AnnualWordPart[], yearGanZhi: string, scopeKey: string) {
  let text = "";
  const anchors: Binding[] = [];
  for (const part of parts) {
    if (typeof part === "string") text += part;
    else {
      const word = anchorSchema.shape.word.safeParse(part.word);
      if (word.success) anchors.push({ ...part, word: word.data, start: text.length });
      text += part.word;
    }
  }
  return { text, words: anchors.length ? { scopeKey, yearGanZhi, anchors } : undefined };
}

function matchesPillar(anchor: Binding, pillar: string, chart: WordPillars, conclusion: ReadingConclusion, year: string) {
  const { day } = chart;
  const { domain } = conclusion;
  if (stemPair.test(anchor.word)) {
    if (domain !== "relationship" || anchor.part !== "stem" || anchor.position === "annual" || anchor.char !== pillar[0]) return false;
    const origin = anchor.dayun ?? year;
    const operation = anchor.word[1]!;
    const index = LunarUtil.GAN.indexOf(origin[0]!) - 1;
    const raw = (operation === "冲" ? LunarUtil.CHONG_GAN_4 : LunarUtil.HE_GAN_5)[index];
    // CHONG_GAN_4 can contain untranslated {tg.*} entries, as in relations-core.
    const matching = raw?.replace(/^\{([^}]+)\}$/u, (_, token: string) => I18n.getMessage(token));
    if (matching !== anchor.char || anchor.word !== origin[0] + operation + anchor.char) return false;
    const from = anchor.dayun ? `同段${origin}大运背景` : `本年${year}`;
    const expected = `${from}干${origin[0]}与原局${labels[anchor.position]}明透${anchor.char}`;
    return conclusion.evidence.facts.some(line => line.includes(expected));
  }
  if (anchor.dayun) return false;
  if (anchor.word === "夫妻宫") return anchor.position === "day" && anchor.part === "branch" && anchor.char === pillar[1];
  if (anchor.word === "桃花") return domain === "relationship" && anchor.position === "year" && anchor.part === "branch" && anchor.char === pillar[1];
  if (anchor.word === "红艳煞") return domain === "relationship" && anchor.position === "day" && anchor.part === "stem" && anchor.char === day[0];
  if (palacePair.test(anchor.word)) {
    if (domain === "career") {
      const branch = chart.month[1]!;
      return anchor.position === "annual" && anchor.part === "branch" && anchor.char === year[1]
        && anchor.word === anchor.char + branch + "冲" && LunarUtil.CHONG[LunarUtil.ZHI.indexOf(branch) - 1] === anchor.char
        && conclusion.evidence.facts.some(line => line.includes(`本年${year}与本命月柱${chart.month}构成地支六冲`));
    }
    if (domain !== "relationship" || anchor.position === "day" || anchor.part !== "branch" || anchor.char !== pillar[1]) return false;
    // The relationship engine uses these same two audited lunar-typescript partner tables.
    const dayBranch = day[1]!, index = LunarUtil.ZHI.indexOf(dayBranch) - 1;
    if (LunarUtil.HE_ZHI_6[index] === anchor.char) return anchor.word === dayBranch + anchor.char + "合";
    if (LunarUtil.CHONG[index] === anchor.char) return anchor.word === dayBranch + anchor.char + "冲";
    return anchor.position === "annual" && anchor.word === dayBranch + "与" + anchor.char;
  }
  if (anchor.part === "branch" || !stem.safeParse(anchor.char).success) return false;
  const present = anchor.part === "stem" ? anchor.char === pillar[0] : LunarUtil.ZHI_HIDE_GAN[pillar[1]!]?.includes(anchor.char);
  return present && LunarUtil.SHI_SHEN[day[0]! + anchor.char] === anchor.word;
}

export function validAnnualWords(snapshot: ReadingExplanationIndex["sourceSnapshot"], conclusion: ReadingConclusion) {
  const words = conclusion.evidence.annualWords;
  if (!words) return true;
  const pillars = snapshot.wordPillars;
  const text = conclusion.evidence.annualExplanation, year = conclusion.scope.year;
  if (!pillars || !text || (pillars.hour !== undefined) !== snapshot.includeHour || conclusion.scope.level !== "year" || year === null
    || words.scopeKey !== annualWordScopeKey(snapshot, conclusion.scope, conclusion.domain)
    || conclusion.origin === "personal" || !["career", "wealth", "relationship"].includes(conclusion.domain)) return false;
  // The parent index uses Li Chun years. Each year row is named for the calendar year of that Li Chun.
  if (LunarUtil.JIA_ZI[((year - 4) % 60 + 60) % 60] !== words.yearGanZhi) return false;
  let end = 0;
  for (const anchor of words.anchors) {
    const pillar = anchor.position === "annual" ? words.yearGanZhi : pillars[anchor.position];
    if (!pillar || anchor.start < end || !text.startsWith(anchor.word, anchor.start)
      || !matchesPillar(anchor, pillar, pillars, conclusion, words.yearGanZhi)) return false;
    end = anchor.start + anchor.word.length;
  }
  return true;
}

export function readAnnualWordEvidence(index: ReadingExplanationIndex, conclusion: ReadingConclusion): AnnualWordEvidence[] {
  const chart = index.sourceSnapshot.wordPillars, words = conclusion.evidence.annualWords;
  if (!chart || !words || !index.conclusions.includes(conclusion)
    || !conclusion.stableId.startsWith(index.sourceSnapshot.revisionId + "/")
    || !validAnnualWords(index.sourceSnapshot, conclusion)) return [];
  const pillars: AnnualWordEvidence["pillars"] = positions.flatMap(position => {
    const value = position === "annual" ? words.yearGanZhi : chart[position];
    return value ? [{ position, ganZhi: value }] : [];
  });
  const year = conclusion.scope.year!, day = chart.day[0]!;
  return words.anchors.map(({ start, word, position, part, char, dayun }) => {
    const value = position === "annual" ? words.yearGanZhi : chart[position]!;
    const source = position === "annual" ? `${year}年流年${value}` : `${labels[position]}${value}`;
    const place = part === "hidden" ? `${source}的地支“${value[1]}”里藏着${char}` : `${source}上面的字是${char}`;
    const marks: AnnualWordEvidence["marks"] = [{ position, part, char }];
    let explanation: string;
    if (word === "夫妻宫") {
      explanation = `日柱是${chart.day}。下面的“${char}”就是日支，传统上把这个位置叫夫妻宫，用来看两个人平常怎么相处。要读某一年，再看那一年的地支跟它有什么关系。`;
    } else if (word === "桃花" || word === "红艳煞") {
      const lookup = readNatalStarLookup(word, chart);
      for (const match of lookup.matches) marks.push({ position: match.position, part: "branch", char: match.char });
      explanation = lookup.explanation;
    } else if (stemPair.test(word)) {
      const transit = dayun ?? words.yearGanZhi;
      const where = dayun ? `这段大运${transit}` : `${year}年的流年${transit}`;
      const relation = word[1] === "合" ? "合" : "冲";
      marks.push({ position: dayun ? "dayun" : "annual", part: "stem", char: transit[0]! });
      explanation = `${source}上面是${char}，${where}上面是${transit[0]}。按天干${relation === "合" ? "五合" : "相冲"}的查法，${word}。`
        + (relation === "合" ? "这里用合来讲两个人有了共同的打算。" : "这里用冲来讲两个人的想法或时间安排可能有出入。")
        + (dayun ? "这是这几年都在的影响。" : "这里看的是这一年带来的变化。");
    } else if (part === "branch" && conclusion.domain === "career") {
      marks.unshift({ position: "month", part: "branch", char: chart.month[1]! });
      explanation = `出生时的月柱是${chart.month}，下面是${chart.month[1]}。${year}年是${value}年，下面是${char}。地支六冲里，${char}和${chart.month[1]}正好是一对。这份读法用月柱看工作环境，冲表示原有安排可能要调整，单凭它判断不了是否会离职。`;
    } else if (part === "branch") {
      const palace = chart.day[1]!;
      marks.unshift({ position: "day", part: "branch", char: palace });
      const pair = `日柱${chart.day}下面的“${palace}”是夫妻宫。${source}下面的字是“${char}”。`;
      const index = LunarUtil.ZHI.indexOf(palace) - 1;
      const matched = word.endsWith("合") ? "六合" : word.endsWith("冲") ? "六冲" : null;
      explanation = matched
        ? pair + `查地支${matched}表，${palace}对应的正是${char}，所以叫“${word}”。`
          + (position === "annual" ? `这里看的是${year}年带来的关系。` : "这两个字都在出生盘里，每年都在。")
          + (matched === "六合" ? "传统上用合来看两个人的联系，能不能走到一起还得看两个人。" : "传统上用冲来看相处时需要磨合的地方，单凭这一对字看不出会不会分开。")
        : pair + `按这份报告用的查法，${palace}与${LunarUtil.HE_ZHI_6[index]}合，与${LunarUtil.CHONG[index]}冲。${year}年来的是${char}，所以这一年没有给夫妻宫添上这两种关系。`;
    } else {
      const basis = tenGodDerivation(day, char, word)!;
      explanation = `${place}，属${basis.stemNature}。日柱${chart.day}的日干${day}属${basis.dayNature}。${basis.relation}，两字阴阳${basis.yinYang}，所以${char}对${day}叫${word}。`;
      marks.unshift({ position: "day", part: "stem", char: day });
    }
    const columns = dayun ? [...pillars.slice(0, -1), { position: "dayun" as const, ganZhi: dayun }, ...pillars.slice(-1)] : pillars;
    return { start, end: start + word.length, word, year, pillars: columns, marks, explanation };
  });
}
