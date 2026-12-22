import type { ResearchNoteRecord } from "@hakimi/contracts";
import { buildLocalAnnualOutlookRange } from "./local-annual-outlook";
import { ANNUAL_DOMAIN_READING_VERSION, buildAnnualDomainReading } from "./local-annual-domain-reading";
import type { LocalReadingAnnualDomains } from "./local-annual-domain-record";
import { buildContextualReadingBundle } from "./local-contextual-reading-record";
import type { ResolvedReadingContextLatest } from "./local-reading-context";
import { buildReadingAnnualEvents } from "./local-annual-event-record";
import { buildReadingAnnualLifeStories } from "./annual-life-story";
import { prepareKeyMonthYear } from "./key-month-event-source";
import { legacyAnnualInputFromExtras } from "./local-personal-reading-legacy";
import { buildReadingSynthesis, type LocalReadingSynthesisInput } from "./local-reading-synthesis";
import { buildBriefReadingReport } from "./brief-reading-report";
import { buildReadingExplanationIndex } from "./reading-explanation-index";
import { buildMainRouteReading } from "./main-route-reading";
import { yearPassages } from "./reading-years-passages";

type Source = Pick<LocalReadingSynthesisInput, "revision" | "assessment" | "comprehensive"> & {
  context: ResolvedReadingContextLatest | null;
  referenceYear: number;
  records: readonly ResearchNoteRecord[];
};

// Live only. January and early February can start before the entire ten-year
// window. Prepare the preceding Lichun year without shifting or extending the
// report being read/saved. Include its successor to validate the transition.
export async function readPreviousYear(source: Source, year: number, branchId: "locked" | "forward" | "backward") {
  const { revision, assessment, comprehensive, context, referenceYear, records } = source;
  const annual = await buildLocalAnnualOutlookRange(revision, assessment, year - 1, year);
  const annualDomains: LocalReadingAnnualDomains = { version: ANNUAL_DOMAIN_READING_VERSION, revisionId: revision.id,
    chartResultHash: revision.manifest.resultHash, includeHour: assessment.sourceBinding.includeHour,
    startYear: annual.startYear, endYear: annual.endYear,
    years: annual.years.map(entry => buildAnnualDomainReading({ revision, assessment, year: entry })) };
  const contextual = buildContextualReadingBundle({ revision, assessment, comprehensive, annualDomains, context, referenceYear });
  const input = { revision, assessment, annual, annualDomains, contextual };
  const annualEvents = buildReadingAnnualEvents(input);
  const annualLifeStories = buildReadingAnnualLifeStories({ ...input, annualEvents });
  const extras = { sourceRevision: revision, comprehensive, annualDomains, annualEvents, annualLifeStories, contextual };
  const legacySource = legacyAnnualInputFromExtras(assessment, annual, extras);
  const previous = await prepareKeyMonthYear({ ...input, annualEvents, annualLifeStories, legacySource }, year - 1, records);
  const synthesis = buildReadingSynthesis({ revision, assessment, comprehensive, annual, contextual });
  const report = buildBriefReadingReport(assessment, annual, { ...extras, synthesis, keyMonthYears: [previous] });
  if (!report) throw new Error("暂时不能整理上一年的解读。");
  const index = buildReadingExplanationIndex({ revision, assessment, report, synthesis,
    context: contextual?.contextSource ?? null, generatedAt: new Date().toISOString() });
  const model = buildMainRouteReading({ revision, annual, explanationIndex: index, selectedYear: year - 1,
    range: "three_years", branchId });
  const [prior, current] = yearPassages(model, index);
  if (prior?.year !== year - 1 || current?.year !== year) throw new Error("上一年与本年解读的来源需要核对。");
  const boundary = prior.segments.at(-1)?.end;
  return { prior, boundaryTurn: current.turns.find(turn => turn.at === boundary) };
}

export type PreviousYearReader = (year: number, branchId: "locked" | "forward" | "backward") => ReturnType<typeof readPreviousYear>;
