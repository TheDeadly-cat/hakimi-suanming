import { useEffect, useId, useRef, useState } from "react";
import type { RuleProfile } from "@hakimi/contracts";
import { findBirthDatesByPillars, type ReverseBirthCandidate } from "../lib/reverse-birth-lookup";
import { formatReportedWindow } from "../lib/reported-time-window";
import "./reverse-birth-lookup.css";

type Props = {
  timeZone: string;
  zoneLabel: string;
  profile: RuleProfile;
  onChoose: (candidate: ReverseBirthCandidate) => void;
};

export function ReverseBirthLookup({ timeZone, zoneLabel, profile, onChoose }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [fromYear, setFromYear] = useState("1900");
  const [toYear, setToYear] = useState(String(Math.min(2100, new Date().getFullYear())));
  const [busy, setBusy] = useState(false);
  const [matches, setMatches] = useState<ReverseBirthCandidate[] | null>(null);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const bodyId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setMatches(null);
    setError("");
    setBusy(false);
    return () => active.current?.abort();
  }, [timeZone, profile]);

  function clearResults() {
    active.current?.abort();
    active.current = null;
    setBusy(false);
    setMatches(null);
    setError("");
  }

  function close() {
    clearResults();
    setOpen(false);
    toggle.current?.focus();
  }

  async function search() {
    clearResults();
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    try {
      const result = await findBirthDatesByPillars({ text, fromYear: Number(fromYear),
        toYear: Number(toYear), timeZone, profile, signal: controller.signal });
      if (!controller.signal.aborted) setMatches(result);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "这次没有查完，请再试一次。");
    } finally {
      if (active.current === controller) setBusy(false);
    }
  }

  return <div className="reverse-birth-lookup">
    <button ref={toggle} type="button" className="reverse-birth-toggle" aria-expanded={open} aria-controls={bodyId}
      onClick={() => open ? close() : setOpen(true)}>只有旧纸盘？用四柱找生日</button>
    {open && <div id={bodyId} className="reverse-birth-body" onKeyDown={event => {
      if (event.key === "Enter" && !event.nativeEvent.isComposing && event.target instanceof HTMLInputElement) {
        event.preventDefault();
        if (!busy) void search();
      }
    }}>
      <label className="field"><span>纸盘上的四柱</span><input value={text} maxLength={60} autoComplete="off"
        placeholder="例如：乙亥 甲申 辛巳 壬辰" onChange={event => { clearResults(); setText(event.target.value); }} />
        <small>照年柱、月柱、日柱、时柱的顺序抄。老纸盘有从右往左写的，先看柱名。</small></label>
      <div className="reverse-birth-years">
        <label className="field"><span>从哪一年找</span><input type="number" min="1900" max="2100" value={fromYear}
          onChange={event => { clearResults(); setFromYear(event.target.value); }} /></label>
        <label className="field"><span>找到哪一年</span><input type="number" min="1900" max="2100" value={toYear}
          onChange={event => { clearResults(); setToYear(event.target.value); }} /></label>
      </div>
      <p>{timeZone ? "按出生地的当地钟表查找（" + zoneLabel + "）。" : "请先选好出生地。"}{profile.calendar.dayBoundary === "zi_start_23" ? "晚上 11 点" : "午夜 0 点"}起算新的一天。年柱从立春起算，月柱按交节时刻换月。可查公历 1900 年 1 月 31 日至 2100 年 12 月 31 日。</p>
      <div className="button-row"><button className="secondary-action" type="button" disabled={busy || !timeZone} onClick={() => void search()}>{busy ? "正在找日期…" : "查找可能的生日"}</button>
        <button className="reverse-birth-toggle" type="button" onClick={close}>收起</button></div>
      {error && <p role="alert">{error}</p>}
      {matches && <div aria-live="polite"><p>{matches.length ? "找到 " + matches.length + " 个可能的日期和时段。请按你知道的年代选。" : "这段年份里没有找到。可以扩大年份范围，或对照纸盘核对四柱顺序和出生地。"}</p>
        {matches.length > 0 && <ul>{matches.map(match => <li key={match.date + match.window.startInclusive}>
          <button className="reverse-birth-result" type="button" onClick={() => { onChoose(match); close(); }}>
            <span><strong>{match.date}</strong>　{match.branch}时（{formatReportedWindow(match.window)}）</span><span>填入资料</span>
          </button>
          {match.partial && <small>交节或调钟后，符合纸盘的时段为 {match.matchingRanges.map(range => range.startInclusive + "—" + range.endExclusive +
            (range.choice === "unique" ? "" : range.choice === "earlier" ? "（较早）" : "（较晚）")).join("、")}，不含结束时刻。</small>}
        </li>)}</ul>}
      </div>}
    </div>}
  </div>;
}
