import type { RevisionRecord } from "@hakimi/contracts";
import { z } from "zod";
import { setPageHistoryDetail } from "./router";

const key = "__hakimiRelationshipPeriod";
const year = z.number().int().min(1900).max(2100);
const intervalStart = z.string().datetime();
const base = z.object({
  originYear: year.nullable(), year, branch: z.enum(["forward", "backward", "locked"])
});
const trail = z.discriminatedUnion("view", [
  base.extend({ view: z.literal("overview") }),
  base.extend({ view: z.literal("year"), segmentStart: intervalStart.optional() }),
  base.extend({ view: z.literal("month"), segmentStart: intervalStart, monthStart: intervalStart })
]);
export type ReadingPeriodStep = z.infer<typeof trail>;

export function periodHistoryIdentity(revision: RevisionRecord, example: boolean) {
  // Examples are recalculated with ephemeral record IDs each time the page opens.
  return JSON.stringify([example ? "example" : [revision.caseId, revision.id], revision.manifest.resultHash,
    revision.manifest.ruleProfileDigest, revision.input.timePrecision]);
}

export function readPeriodStep(identity: string): ReadingPeriodStep | null {
  const value = window.history.state?.[key];
  if (!value || value.identity !== identity) return null;
  const result = trail.safeParse(value.step);
  return result.success ? result.data : null;
}

export function writePeriodStep(identity: string, step: ReadingPeriodStep | null, mode: "push" | "replace"): boolean {
  try {
    setPageHistoryDetail(key, step ? { identity, step } : null, mode);
    return true;
  } catch {
    // Reading and the explicit return buttons also work when history writes are blocked.
    return false;
  }
}
