import { useEffect, useState } from "react";
import { isCandidateSetRecord } from "@hakimi/contracts";
import { caseRepository, type ResearchSubjectPageCursor } from "@hakimi/storage";
import { formatReportedWindow, timeWindowChoices, verifyTimeObservation } from "../lib/reported-time-window";
import { AppLink } from "../lib/router";
import { safeVisibleText } from "../lib/visible-text";

type Entry = { id: string; alias: string; birthday: string; precision: string };
type Page = { query: string; cursor: ResearchSubjectPageCursor | null; entries: Entry[]; next: ResearchSubjectPageCursor | null; error: boolean };

export function useBirthTimePage(query: string, enabled = true, refresh = 0) {
  const [position, setPosition] = useState<{ query: string; cursors: (ResearchSubjectPageCursor | null)[] }>({ query, cursors: [null] });
  const cursors = position.query === query ? position.cursors : [null];
  const cursor = cursors.at(-1) ?? null;
  const [page, setPage] = useState<Page | null>(null);
  const [retry, setRetry] = useState(0);
  const [complete, setComplete] = useState<{ refresh: number; retry: number; page: Page } | null>(null);
  const local = complete?.refresh === refresh && complete.retry === retry ? complete.page : null;
  useEffect(() => {
    if (!enabled || local) return;
    let current = true;
    setPage(null);
    const load = async () => {
      const result = await caseRepository.listResearchSubjectsPage({
        kind: "candidate_sets", lifecycle: "active", aliasContains: query, limit: 12, cursor
      });
      if (!current) return;
      const entries = await Promise.all(result.items.filter(isCandidateSetRecord).map(async record => {
        const input = record.candidateSet.input;
        const calendar = input.calendarType === "lunar" ? input.lunarLeapMonth ? "农历闰月" : "农历" : "公历";
        let precision = "出生时间待确认";
        try {
          const bound = await verifyTimeObservation(record);
          if (bound) {
            const range = formatReportedWindow(bound.observation.range);
            const choice = timeWindowChoices.find(item => formatReportedWindow(item.window) === range);
            precision = bound.observation.minute ? bound.observation.minute.time + "（交节，秒数待确认）" : `约 ${range}${choice ? "（" + choice.label + "）" : ""}`;
          }
        } catch {
          precision = "出生时段需要核对";
        }
        return { id: record.id, alias: safeVisibleText(record.alias, "未命名", 80), birthday: calendar + " " + input.date, precision };
      }));
      if (!current) return;
      const loaded = { query, cursor, entries, next: result.nextCursor, error: false };
      // A small library needs just one verification pass as the reader types.
      if (!query && !cursor && !result.nextCursor) setComplete({ refresh, retry, page: loaded });
      setPage(loaded);
    };
    const read = () => void load().catch(() => {
      if (current) setPage({ query, cursor, entries: [], next: null, error: true });
    });
    const timer = query && !cursor ? window.setTimeout(read, 120) : undefined;
    if (timer === undefined) read();
    return () => { current = false; if (timer !== undefined) window.clearTimeout(timer); };
  }, [enabled, query, cursor, refresh, retry, local]);
  const result = !enabled ? null : local ?? (page?.query === query && page.cursor === cursor ? page : null);
  const search = query.normalize("NFKC").toLocaleLowerCase("zh-CN");
  return {
    loading: enabled && result === null, error: result?.error ?? false,
    entries: local && enabled ? local.entries.filter(entry => entry.alias.normalize("NFKC").toLocaleLowerCase("zh-CN").includes(search)) : result?.entries ?? [],
    retry: () => { setPosition({ query, cursors: [null] }); setRetry(n => n + 1); },
    previous: !local && cursors.length > 1 ? () => setPosition({ query, cursors: cursors.slice(0, -1) }) : null,
    next: result?.next ? () => setPosition({ query, cursors: [...cursors, result.next] }) : null
  };
}

export function BirthTimeResults({ page }: { page: ReturnType<typeof useBirthTimePage> }) {
  if (page.error) return <p role="alert">出生时段资料暂时打不开。 <button type="button" className="text-button" onClick={page.retry}>重新读取</button></p>;
  if (page.loading) return <p role="status">正在查找出生时段资料…</p>;
  return <>
    {page.entries.map(entry =>
      <AppLink className="report-library-entry" key={entry.id} href={`/candidate-sets/${encodeURIComponent(entry.id)}?view=reading`}>
        <span>{entry.alias}</span><span>{entry.birthday} · {entry.precision}</span>
      </AppLink>)}
    {(page.previous || page.next) && <div className="button-row">
      {page.previous && <button type="button" className="secondary-action" onClick={page.previous}>上一页</button>}
      {page.next && <button type="button" className="secondary-action" onClick={page.next}>下一页</button>}
    </div>}
  </>;
}

export function SavedBirthTimes() {
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const page = useBirthTimePage(query);
  return <div className="page page--reading-reports"><AppLink href="/reports">← 我的报告</AppLink>
    <h1>出生时段资料</h1>
    <form className="button-row" onSubmit={event => { event.preventDefault(); if (name.trim() === query) page.retry(); else setQuery(name.trim()); }}>
      <label className="field"><span>按名字找资料</span><input type="search" value={name} maxLength={80} onChange={event => setName(event.target.value)} /></label>
      <button type="submit" className="secondary-action">查找</button>
    </form>
    <BirthTimeResults page={page} />
    {!page.error && !page.loading && !page.entries.length && <p>{query ? "没找到这个名字。可以换个名字再试。" : "还没有保存出生时间待查的资料。"}</p>}
  </div>;
}
