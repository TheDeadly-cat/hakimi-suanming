import { createContext, useContext, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { PenLine } from "lucide-react";
import { eventRecordSchema } from "@hakimi/contracts";
import { researchRepository, type CreateEventInput } from "@hakimi/storage";
import { safeVisibleText } from "../lib/visible-text";
import { acquireResearchJournalMutation, getResearchJournalMutationSnapshot, isCurrentResearchJournalMutation,
  lockResearchJournalMutationUnknown, releaseResearchJournalMutation, subscribeResearchJournalMutation } from "./research-journal-mutation-coordinator";
import "./reading-year-event.css";

type Props = { caseId: string; revisionId: string; branchId?: string | null; year: number; initialMonth?: number; onSaved?: () => void };
type Draft = { month: string; day: string; body: string };

function useDrafts() {
  return useState(() => new Map<string, Draft>());
}
const DraftContext = createContext<ReturnType<typeof useDrafts> | null>(null);

// The overview can disappear during month loading. Keep drafts only for this
// reading, outside the range switcher and outside persisted navigation state.
export function YearEventDrafts({ children }: { children: ReactNode }) {
  const drafts = useDrafts();
  return <DraftContext.Provider value={drafts}>{children}</DraftContext.Provider>;
}

export function ReadingYearEvent(props: Props) {
  const local = useDrafts();
  const [drafts, setDrafts] = useContext(DraftContext) ?? local;
  // The place the user started writing stays fixed even when the date changes.
  const key = JSON.stringify([props.caseId, props.revisionId, props.branchId, props.year, props.initialMonth]);
  const draft = drafts.get(key);
  function change(next: Draft | null) {
    setDrafts(previous => {
      // The user may have returned and continued writing during the readback.
      if (!next && previous.get(key) !== draft) return previous;
      const updated = new Map(previous);
      if (next) updated.set(key, next);
      else updated.delete(key);
      return updated;
    });
  }
  return <YearEventForm key={key} {...props} draft={draft} change={change} />;
}

function YearEventForm({ caseId, revisionId, year, initialMonth, onSaved, draft, change }: Props & {
  draft?: Draft; change: (next: Draft | null) => void;
}) {
  const id = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const mounted = useRef(false);
  const [open, setOpen] = useState(!!draft);
  const selectedMonth = initialMonth && Number.isInteger(initialMonth) && initialMonth > 0 && initialMonth <= 12
    ? String(initialMonth).padStart(2, "0") : "";
  const { month, day, body } = draft ?? { month: selectedMonth, day: "", body: "" };
  function edit(next: Draft) {
    change(next.body || next.day || next.month !== selectedMonth ? next : null);
  }
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const journal = useSyncExternalStore(subscribeResearchJournalMutation, getResearchJournalMutationSnapshot);
  const days = month ? new Date(Date.UTC(year, Number(month), 0)).getUTCDate() : 0;
  const title = safeVisibleText(body, "", 42);
  useLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  function close() {
    setOpen(false);
    opener.current?.focus({ preventScroll: true });
  }

  async function save() {
    if (!mounted.current || saving || !title || !open) return;
    const startDate = [year, month, day].filter(Boolean).join("-");
    const input: CreateEventInput = {
      caseId, revisionId, title, body, startDate, endDate: null,
      datePrecision: day ? "day" : month ? "month" : "year",
      feedback: "unreviewed", transitNodeRef: null, tags: [], sourceRefs: []
    };
    const operation = acquireResearchJournalMutation("event-save", caseId);
    if (!operation) return;
    setSaving(true);
    let returnedId: string | null = null;
    try {
      const response = await researchRepository.createEvent(input);
      const saved = eventRecordSchema.parse(response);
      if (saved.caseId !== caseId || saved.revisionId !== revisionId || saved.startDate !== startDate
        || saved.datePrecision !== input.datePrecision || saved.endDate !== null || saved.timeContext.kind !== "calendar_date"
        || saved.feedback !== "unreviewed" || saved.transitNodeRef || saved.deletedAt || saved.createdAt !== saved.updatedAt
        || saved.tags.length || saved.sourceRefs.length || saved.title !== title || saved.body !== body) {
        throw new Error("保存结果和填写的经历不一致。");
      }
      returnedId = saved.id;
      const stored = eventRecordSchema.parse(await researchRepository.getEvent(saved.id));
      if (JSON.stringify(stored) !== JSON.stringify(saved)) throw new Error("重新读取的经历和保存结果不一致。");
      if (!isCurrentResearchJournalMutation(operation)) return;
      change(null);
      if (!mounted.current) return;
    } catch {
      lockResearchJournalMutationUnknown(operation, {
        targetKind: "event", targetId: returnedId, action: "记录真实经历",
        expectedState: "在当前命盘新增一条经历", draftIdentity: startDate
      }, "这条经历是否保存成功仍需核对。", returnedId ? "returned_unreconciled" : "call_unknown");
      return;
    } finally {
      releaseResearchJournalMutation(operation);
      if (mounted.current) setSaving(false);
    }
    setMessage(`${year} 年的经历已保存。`);
    close();
    onSaved?.();
  }

  return <div className="reading-year-event">
    <button type="button" className="reading-text-button" ref={opener} aria-controls={id} aria-expanded={open}
      disabled={saving} onClick={() => { setOpen(!open); setMessage(""); }}>
      <PenLine aria-hidden="true" size={16} />{open ? "收起" : "记一件事"}
    </button>
    {message && <span role="status">{message}</span>}
    {draft && <span>草稿仅留在本页，回到 {year} 年{initialMonth ? ` ${initialMonth} 月` : "「全年」"}可继续写。</span>}
    <div id={id} hidden={!open}>
      {open && <form aria-label={`记录 ${year} 年的经历`} onSubmit={event => { event.preventDefault(); void save(); }}
        onKeyDown={event => {
          if (event.key !== "Escape" || saving || event.defaultPrevented || event.nativeEvent.isComposing) return;
          event.preventDefault();
          close();
        }}>
        <div className="reading-year-event-date">
          <strong>{year} 年</strong>
          <select aria-label="发生月份" value={month} disabled={saving} onChange={event => edit({ month: event.target.value, day: "", body })}>
            <option value="">只记年份</option>
            {Array.from({ length: 12 }, (_, n) => <option key={n} value={String(n + 1).padStart(2, "0")}>{n + 1} 月</option>)}
          </select>
          {month && <select aria-label="发生日" value={day} disabled={saving} onChange={event => edit({ month, day: event.target.value, body })}>
            <option value="">只记到月</option>
            {Array.from({ length: days }, (_, n) => <option key={n} value={String(n + 1).padStart(2, "0")}>{n + 1} 日</option>)}
          </select>}
        </div>
        <label htmlFor={id + "-body"}>发生了什么？</label>
        <textarea id={id + "-body"} rows={3} maxLength={8000} required disabled={saving} value={body}
          onChange={event => edit({ month, day, body: event.target.value })} />
        {journal.status === "call_unknown" && <p role="alert">有一条记录的保存结果未确认，请先到研究日志核对，避免重复保存。</p>}
        {journal.status === "writing" && !saving && <p role="status">另一条记录正在保存，请稍候。</p>}
        <button type="submit" className="primary-action" disabled={saving || !title || journal.status !== "idle"}>
          {saving ? "正在保存…" : "保存经历"}
        </button>
      </form>}
    </div>
  </div>;
}
