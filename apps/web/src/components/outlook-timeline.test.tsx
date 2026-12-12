import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { buildBaziPreliminaryAssessment } from "../../../../packages/bazi-interpretation/src/preliminary-assessment";
import { buildLocalAnnualOutlook } from "../lib/local-annual-outlook";
import { buildAnnualDomainReading } from "../lib/local-annual-domain-reading";
import { buildLocalLifeOutlook, buildLocalMonthlyOutlook } from "../lib/local-detailed-outlook";
import { buildMonthlyDomainReadings } from "../lib/local-monthly-domain-reading";
import { buildAnnualEventReading } from "../lib/local-annual-event-reading";
import { buildAnnualMonthStory } from "../lib/local-annual-month-story";
import { DetailedOutlookPanel } from "./detailed-outlook-panel";

afterEach(cleanup);

it("keeps all three timelines together and shows both exact luck stages for a handover month", async () => {
  const chart = await calculateChart({ schemaVersion: "1.0.0", calendarType: "gregorian", date: "1995-08-18", time: "08:26", timePrecision: "exact_minute",
    timeZone: "Asia/Shanghai", sex: "male", lunarLeapMonth: false, location: {label: "Synthetic timeline", latitude: null, longitude: null, precision: "unknown"}, sourceNote: "synthetic"}, WORKING_DEFAULT_RULE_PROFILE);
  const revision = storedRevisionRecordSchema.parse({ ...chart, schemaVersion: "1.0.0", id: crypto.randomUUID(),
    caseId: crypto.randomUUID(), revisionNumber: 1, createdAt: "2026-10-15T00:00:00.000Z" });
  const assessment = buildBaziPreliminaryAssessment(revision);
  const [life, outlook, monthly] = await Promise.all([buildLocalLifeOutlook(revision, assessment, 2026),
    buildLocalAnnualOutlook(revision, assessment, 2026), buildLocalMonthlyOutlook(revision, assessment, 2028)]);
  const year = outlook.years.find(item => item.year === 2028)!;
  const annualDomains = buildAnnualDomainReading({ revision, assessment, year });
  const monthlyDomains = buildMonthlyDomainReadings({ revision, assessment, monthly });
  const annualEvents = buildAnnualEventReading({ revision, assessment, year, domains: annualDomains });
  const annualMonthStory = buildAnnualMonthStory({ revision, assessment, year, annualDomains, annualEvents, monthly, monthlyDomains });
  const props = { revision, assessment, life, monthly, annualYears: outlook.years, annualYear: year, annualDomainReading: annualDomains,
    annualEventReading: annualEvents, monthlyDomains, annualMonthStory, year: 2028, onYearChange: vi.fn(), onSelectDecade: vi.fn(),
    lifeLoading: false, monthlyLoading: false, lifeError: null, monthlyError: null };
  const view = render(<DetailedOutlookPanel {...props} />);
  const stages = screen.getByRole("group", { name: "人生大运总览" });
  const years = screen.getByRole("group", { name: "十年流年总览" });
  const months = screen.getByRole("group", { name: "2028年节令月份" });
  const timeline = stages.closest(".outlook-timeline")!;
  expect(timeline.getAttribute("data-focus")).toBe("year");
  expect(view.container.querySelector(".annual-full-reading")).toBeTruthy();
  expect(timeline.contains(years) && timeline.contains(months)).toBe(true);
  expect(within(months).getAllByRole("button")).toHaveLength(12);
  expect(within(months).getByText("次年 01/05")).toBeTruthy();
  const annual = within(years).getByRole("button", { name: /2028/u });
  fireEvent.click(annual);
  expect(props.onYearChange).toHaveBeenLastCalledWith(2028);
  expect(view.container.querySelector(".annual-full-reading")).toBeTruthy();
  const winter = within(months).getByRole("button", { name: /大雪月/u });
  expect(within(winter).getByText("甲子")).toBeTruthy();
  fireEvent.click(winter);
  expect(view.container.querySelector(".annual-full-reading")).toBeNull();
  expect(winter.getAttribute("aria-pressed")).toBe("true");
  expect(within(stages).getAllByRole("button", { pressed: true }).map(item => item.querySelector("strong")!.textContent)).toEqual(["辛巳", "庚辰"]);
  const dates = view.container.querySelectorAll("#reading-life-stage .life-stage-period .reading-handover-time");
  expect(dates).toHaveLength(2);
  expect(dates[1]!.textContent).toContain("2028/12/21");
  const compare = screen.getByText("把 2028 年大雪月和出生盘放在一起看");
  expect(view.container.querySelector("#reading-monthly-detail")!.contains(compare)).toBe(true);
  fireEvent.click(within(months).getByRole("button", { name: /立冬月/u }));
  expect(within(stages).getAllByRole("button", { pressed: true })).toHaveLength(1);
  expect(compare.isConnected).toBe(false);
  const narrow = screen.getByLabelText("选择人生阶段") as HTMLSelectElement;
  expect(narrow.value).toBe("");
  const sameStage = life.decades.find(item => item.ganZhi === "辛巳")!;
  fireEvent.change(narrow, { target: { value: sameStage.id } });
  expect(props.onSelectDecade).toHaveBeenLastCalledWith(sameStage.id);
  expect(narrow.value).toBe(sameStage.id);
  fireEvent.focus(view.container.querySelector("#reading-yearly")!);
  expect(view.container.querySelector(".annual-full-reading")).toBeTruthy();
  fireEvent.click(within(stages).getByRole("button", { name: /庚辰/u }));
  expect(props.onSelectDecade).toHaveBeenCalledWith(life.decades.find(item => item.ganZhi === "庚辰")!.id);
  expect(view.container.querySelector("#reading-monthly-detail")).toBeNull();
  expect(view.container.querySelector("#reading-life-stage")!.textContent).toContain("庚辰");
});
