import type { RevisionRecord } from "@hakimi/contracts";
import { LunarUtil } from "lunar-typescript";
import { z } from "zod";
import type { ReadingConclusion, ReadingExplanationIndex } from "./reading-explanation-index";
import { tenGodDerivation } from "./annual-reading-basis";

const positions = ["year", "month", "day", "hour", "annual"] as const;
const stem = z.string().regex(/^[甲乙丙丁戊己庚辛壬癸]$/u);
const ganZhi = z.string().length(2).refine(value => LunarUtil.getJiaZiIndex(value) >= 0);
export const wordPillarsSchema = z.object({
  year: ganZhi, month: ganZhi, day: ganZhi, hour: ganZhi.optional()
}).strict();
const anchorSchema = z.object({
  start: z.number().int().min(0).max(30_000),
  word: z.enum(["正官", "七杀", "正财", "偏财", "正印", "偏印", "比肩", "劫财", "食神", "伤官", "夫妻宫"]),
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
  pillars: { position: Position; ganZhi: string }[];
  marks: Pick<Binding, "position" | "part" | "char">[];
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

function matchesPillar(anchor: Binding, pillar: string, dayStem: string) {
  if (anchor.word === "夫妻宫") return anchor.position === "day" && anchor.part === "branch" && anchor.char === pillar[1];
  if (anchor.part === "branch" || !stem.safeParse(anchor.char).success) return false;
  const present = anchor.part === "stem" ? anchor.char === pillar[0] : LunarUtil.ZHI_HIDE_GAN[pillar[1]!]?.includes(anchor.char);
  return present && LunarUtil.SHI_SHEN[dayStem + anchor.char] === anchor.word;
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
      || !matchesPillar(anchor, pillar, pillars.day[0]!)) return false;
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
  return words.anchors.map(({ start, word, position, part, char }) => {
    const value = position === "annual" ? words.yearGanZhi : chart[position]!;
    const source = position === "annual" ? `${year}年流年${value}` : `${labels[position]}${value}`;
    const place = part === "hidden" ? `${source}的地支“${value[1]}”里藏着${char}` : `${source}上面的字是${char}`;
    const marks: AnnualWordEvidence["marks"] = [{ position, part, char }];
    let explanation: string;
    if (word === "夫妻宫") {
      explanation = `日柱是${chart.day}。下面的“${char}”就是日支，传统上把这个位置叫夫妻宫。`;
    } else {
      const basis = tenGodDerivation(day, char, word)!;
      explanation = `${place}，属${basis.stemNature}。日柱${chart.day}的日干${day}属${basis.dayNature}。${basis.relation}，两字阴阳${basis.yinYang}，所以${char}对${day}叫${word}。`;
      marks.unshift({ position: "day", part: "stem", char: day });
    }
    return { start, end: start + word.length, word, year, pillars, marks, explanation };
  });
}
