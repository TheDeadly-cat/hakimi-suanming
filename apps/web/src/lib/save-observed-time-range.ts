import type { CandidateSetRecord } from "@hakimi/contracts";
import type { CaseRepository, SaveCandidateSetInput } from "@hakimi/storage";
import { bindObservationNotes, createTimeObservation, reportedWindowFromInput, verifyTimeObservation } from "./reported-time-window";

// createCandidateSet allocates the ID and snapshot digest. Add their binding in
// that insert's own transaction; do not publish an intermediate unbound record.
export async function saveObservedTimeRange(repo: CaseRepository, input: SaveCandidateSetInput,
  observation: Awaited<ReturnType<typeof createTimeObservation>>["observation"]) {
  const sourceNote = input.candidateSet.input.sourceNote;
  if (!reportedWindowFromInput(input.candidateSet.input)) throw new Error("缺少出生时段的原始资料。");
  const attachToOwnInsert = (_key: string, row: CandidateSetRecord) => {
    if (row.candidateSet.input.sourceNote === sourceNote) {
      row.notes = bindObservationNotes(row, observation, row.notes);
    }
  };
  const hook = repo.database.candidateSets.hook("creating");
  hook.subscribe(attachToOwnInsert);
  try {
    const receipt = await repo.createCandidateSet(input);
    const saved = await repo.getCandidateSet(receipt.id);
    if (!saved || !await verifyTimeObservation(saved)) throw new Error("出生时段记录未能从本机核对。");
    return saved;
  } finally {
    hook.unsubscribe(attachToOwnInsert);
  }
}
