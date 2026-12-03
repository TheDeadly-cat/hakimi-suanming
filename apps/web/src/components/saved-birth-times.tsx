import { useEffect, useState } from "react";
import { isCandidateSetRecord } from "@hakimi/contracts";
import { caseRepository, researchRepository, type ResearchSubjectPageCursor } from "@hakimi/storage";
import { AppLink } from "../lib/router";

type Entry = { id: string; alias: string; date: string; calendar: string };

export function SavedBirthTimes() {
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [pages, setPages] = useState<(ResearchSubjectPageCursor | null)[]>([null]);
  const [next, setNext] = useState<ResearchSubjectPageCursor | null>(null);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setEntries(null); setError(false); setNext(null);
    const options = { kind: "candidate_sets", lifecycle: "active", limit: 12, cursor: pages.at(-1) } as const;
    const fetch = query
      ? researchRepository.searchCasesAndNotesPage(query, options).then(page => ({ items: page.items.map(hit => hit.caseRecord), nextCursor: page.nextCursor }))
      : caseRepository.listResearchSubjectsPage(options);
    void fetch.then(page => {
      if (!current) return;
      setNext(page.nextCursor);
      setEntries(page.items.filter(isCandidateSetRecord).map(record => ({ id: record.id, alias: record.alias,
        date: record.candidateSet.input.date, calendar: record.candidateSet.input.calendarType === "lunar" ? "农历" : "公历" })));
    }).catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [pages, query, retry]);
  return <div className="page page--reading-reports"><AppLink href="/reports">← 我的报告</AppLink>
    <h1>出生时段资料</h1>
    <form className="button-row" onSubmit={event => { event.preventDefault(); setQuery(name.trim()); setPages([null]); }}>
      <label className="field"><span>按名字找资料</span><input type="search" value={name} maxLength={80} onChange={event => setName(event.target.value)} /></label>
      <button type="submit" className="secondary-action">查找</button>
    </form>
    {error ? <p role="alert">出生资料暂时打不开。 <button type="button" onClick={() => setRetry(n => n + 1)}>重新读取</button></p>
      : entries === null ? <p role="status">正在读取本机资料…</p>
      : entries.length ? <ul>{entries.map(entry => <li key={entry.id}>
          <AppLink className="report-library-entry" href={`/candidate-sets/${encodeURIComponent(entry.id)}?view=reading`}>
            <span>{entry.alias}</span><span>{entry.calendar} {entry.date}</span>
          </AppLink></li>)}</ul> : <p>{query ? "没找到这个名字。可以换个名字再试。" : "还没有保存出生时间待查的资料。"}</p>}
    {entries && (pages.length > 1 || next) && <div className="button-row">
      {pages.length > 1 && <button type="button" className="secondary-action" onClick={() => setPages(current => current.slice(0, -1))}>上一页</button>}
      {next && <button type="button" className="secondary-action" onClick={() => setPages(current => [...current, next])}>下一页</button>}
    </div>}
  </div>;
}
