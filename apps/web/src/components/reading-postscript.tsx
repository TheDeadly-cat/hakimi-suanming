import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import type { ResearchNoteRecord } from "@hakimi/contracts";
import { liveQuery } from "dexie";
import { caseRepository, researchRepository } from "@hakimi/storage";
import type { ReadingConclusion } from "../lib/reading-explanation-index";
import { caseReviewNoteReference, CASE_REVIEW_EVALUATIONS, emptyReadingCaseReviewDraft, LOCAL_READING_CASE_REVIEW_TAG,
  parseReadingCaseReview, readReadingCaseReviewThread, resolveReadingCaseReviewTarget, sameCaseReviewReference,
  type ReadingCaseReviewDocument, type ReadingCaseReviewTarget, type ReadingCaseReviewThread } from "../lib/reading-case-review";
import { appendReadingCaseReview } from "../lib/reading-case-review-storage";
import { formatDateTime } from "../lib/format";
import { AppLink, useAppLocation } from "../lib/router";
import { safeVisibleErrorMessage, safeVisibleText } from "../lib/visible-text";

type Fact = ReadingCaseReviewDocument["fact"];
type Link = { id: string; conclusion: string };
interface Notes {
  report: ResearchNoteRecord;
  links: Link[];
  selected?: Link;
  drafts: Map<string, Fact>;
  saving: boolean;
  setSaving: (value: boolean) => void;
}
const PostscriptContext = createContext<Notes | null>(null);
export const useLinkedConclusion = () => useContext(PostscriptContext)?.selected?.conclusion;
export const useSavingPostscript = () => useContext(PostscriptContext)?.saving ?? false;

export function postscriptLabel({ label, scope }: ReadingConclusion) {
  const year = scope.level === "month" && scope.year ? scope.year + "年 · " : "";
  const start = scope.startInstant && Date.parse(scope.startInstant);
  const since = typeof start === "number" && Number.isFinite(start)
    ? " · " + new Date(start + 8 * 3600000).toISOString().slice(0, 16).replace("T", " ") + " 起" : "";
  return year + safeVisibleText(label, "当时的解读") + since;
}

export function LinkedPostscript({ conclusions }: { conclusions: ReadingConclusion[] }) {
  const linked = useLinkedConclusion();
  const item = linked && conclusions.find(c => c.stableId === linked);
  return item ? <Postscript conclusion={item.stableId} label={postscriptLabel(item)} /> : null;
}

// Only list references for this exact snapshot. Recheck the full chain on open and at write time.
export function ReadingPostscripts({ report, children }: { report: ResearchNoteRecord; children: ReactNode }) {
  const review = new URLSearchParams(useAppLocation().search).get("review");
  const [links, setLinks] = useState<Link[]>([]);
  const [saving, setSaving] = useState(false);
  const [warning, setWarning] = useState("");
  const drafts = useMemo(() => new Map<string, Fact>(), [report.id, report.editVersion]);
  useEffect(() => {
    // The tag index avoids reading every large report when opening just one.
    const subscription = liveQuery(async () => {
      const notes = await caseRepository.database.researchNotes.where("tags").equals(LOCAL_READING_CASE_REVIEW_TAG)
        .and(r => r.lifecycle === "active" && r.caseId === report.caseId && r.anchor.kind === "revision"
          && report.anchor.kind === "revision" && r.anchor.revisionId === report.anchor.revisionId
          && r.editVersion === 1 && r.createdAt === r.updatedAt).toArray();
      if (!notes.length) return [];
      const ref = await caseReviewNoteReference(report);
      return notes.flatMap(r => {
        const parsed = parseReadingCaseReview(r.body);
        return parsed.kind === "entry" && matchesReview(r, parsed.value) && sameCaseReviewReference(parsed.value.target.reportRef, ref)
          ? [{ id: r.id, conclusion: parsed.value.target.conclusion.stableId }] : [];
      });
    }).subscribe({
      next: saved => {
        setLinks(saved);
        setWarning(review && !saved.some(link => link.id === review) ? "没有找到这条后记，请从个人档案核对。原文仍可阅读。" : "");
      },
      error: () => { setLinks([]); setWarning("后记列表暂未读到。展开原句旁的后记可重新读取。"); }
    });
    return () => subscription.unsubscribe();
  }, [report, review]);
  return <PostscriptContext.Provider value={{ report, links, drafts, saving, setSaving, selected: links.find(link => link.id === review) }}>
    {warning && <p role="status">{warning}</p>}
    {children}
  </PostscriptContext.Provider>;
}

function NoteText({ note }: { note: ReadingCaseReviewDocument }) {
  return <>
    {note.fact.occurredAt && <strong>{safeVisibleText(note.fact.occurredAt, "", 300)}</strong>}
    {note.fact.description && <p>{safeVisibleText(note.fact.description, "", 8000)}</p>}
    {note.evaluation.category !== "not_evaluated" && <p>{CASE_REVIEW_EVALUATIONS[note.evaluation.category]}</p>}
    {note.evaluation.notes && <p>{safeVisibleText(note.evaluation.notes, "", 8000)}</p>}
    {note.correctionReason && <p>更正说明　{safeVisibleText(note.correctionReason, "", 2000)}</p>}
  </>;
}

export function matchesReview(record: ResearchNoteRecord, { target }: ReadingCaseReviewDocument) {
  return record.caseId === target.sourceSnapshot.caseId && record.anchor.kind === "revision"
    && record.anchor.revisionId === target.sourceSnapshot.revisionId && record.editVersion === 1 && record.createdAt === record.updatedAt
    && record.lifecycle === "active" && record.tags.includes(LOCAL_READING_CASE_REVIEW_TAG);
}

export function ProfilePostscript({ record, note }: { record: ResearchNoteRecord; note: ReadingCaseReviewDocument }) {
  const { target } = note;
  if (!matchesReview(record, note)) return <p role="alert">后记和报告的关联需要核对。</p>;
  const search = new URLSearchParams({ case: record.caseId, report: target.reportRef.noteId, review: record.id });
  return <div className="reading-postscript">
    <blockquote>{safeVisibleText(target.conclusion.text, "原句见保存原文", 800)}</blockquote>
    <NoteText note={note} />
    <AppLink className="text-link" href={`/reports?${search}`} navigationOptions={{ focus: false, scroll: false }}>回到这条后记的原句</AppLink>
  </div>;
}

export function Postscript({ conclusion, label }: { conclusion: string; label?: string }) {
  const notes = useContext(PostscriptContext);
  if (!notes) return null;
  return <PostscriptEditor key={conclusion} notes={notes} conclusion={conclusion} label={label} />;
}

function PostscriptEditor({ notes, conclusion, label }: { notes: Notes; conclusion: string; label?: string }) {
  const { report, links, selected, drafts } = notes;
  const count = links.filter(item => item.conclusion === conclusion).length;
  const linked = selected?.conclusion === conclusion ? selected.id : undefined;
  const id = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const linkedEntry = useRef<HTMLElement>(null);
  const focusedLink = useRef<string | null>(null);
  const saving = useRef(false);
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const [confirmed, setConfirmed] = useState<ReadingCaseReviewThread | null>(null);
  const [state, setState] = useState<{ target: ReadingCaseReviewTarget; thread: ReadingCaseReviewThread } | null>(null);
  const [fact, setFact] = useState<Fact>(() => drafts.get(conclusion) ?? { description: "", occurredAt: "" });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    focusedLink.current = null;
    if (!linked) return;
    setOpen(true);
    opener.current?.focus({ preventScroll: true });
    opener.current?.scrollIntoView?.({ block: "center" });
  }, [linked]);
  useEffect(() => {
    if (!open) return;
    let active = true;
    setError("");
    setState(null);
    void (async () => {
      const [target, records] = await Promise.all([resolveReadingCaseReviewTarget(report, conclusion),
        researchRepository.listResearchNotesByCase(report.caseId, { includeArchived: true })]);
      const thread = await readReadingCaseReviewThread(target, records);
      if (linked && !thread.entries.some(e => e.record.id === linked && e.record.lifecycle === "active"))
        throw new Error("这条后记与保存的原句无法核对，请到个人档案查看。");
      if (active) setState({ target, thread });
    })().catch(reason => { if (active) setError(safeVisibleErrorMessage(reason, "暂时读不到这句的后记。")); });
    return () => { active = false; };
  }, [report, conclusion, open, retry, linked]);
  function edit(next: Fact) {
    drafts.set(conclusion, next);
    setFact(next);
    setMessage("");
  }
  async function save() {
    if (!state || (!state.thread.canAppend && !(state.thread.parallel && confirmed === state.thread))
      || notes.saving || saving.current || !safeVisibleText(fact.description, "")) return;
    saving.current = true;
    notes.setSaving(true);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await appendReadingCaseReview({ target: state.target, expectedLatest: state.thread.latest?.ref ?? null,
        confirmedParallel: state.thread.parallel,
        draft: { ...emptyReadingCaseReviewDraft(), fact } });
      drafts.delete(conclusion);
      setFact({ occurredAt: "", description: "" });
      setMessage("后记已保存，报告原文保留。");
      setRetry(value => value + 1);
    } catch (reason) {
      setError(safeVisibleErrorMessage(reason, "未能保存后记，请重新读取。"));
    } finally {
      saving.current = false;
      notes.setSaving(false);
      setBusy(false);
    }
  }
  const thread = state?.thread;
  const visible = thread?.entries.filter(e => e.record.lifecycle === "active") ?? [];
  useEffect(() => {
    if (!open || !linked || focusedLink.current === linked || !linkedEntry.current) return;
    focusedLink.current = linked;
    if (visible.length > 1) {
      linkedEntry.current.focus({ preventScroll: true });
      linkedEntry.current.scrollIntoView?.({ block: "center" });
    }
  }, [open, linked, thread, visible.length]);
  return <div className="reading-postscript">
    <button type="button" className="reading-text-button" ref={opener} aria-expanded={open} aria-controls={id}
      disabled={busy} onClick={() => { setOpen(!open); setMessage(""); }}>
      {label && <>{label} · </>}{open ? "收起后记" : count ? `查看后记（${count}）` : "写后记"}
    </button>
    <div id={id} hidden={!open} onKeyDown={event => {
      if (event.key !== "Escape" || busy || event.defaultPrevented || event.nativeEvent.isComposing) return;
      event.preventDefault();
      setOpen(false);
      opener.current?.focus();
    }}>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error} <button type="button" className="text-button" onClick={() => setRetry(value => value + 1)}>重新读取后记</button></p>}
      {!state && !error && open && <p role="status">正在核对原句…</p>}
      {open && state && thread && <>
        <blockquote><strong>保存时的原句　</strong>{safeVisibleText(state.target.conclusion.text, "保存时的原句", 1000)}</blockquote>
        {thread.issues.map(issue => <p key={issue} role="alert">{issue}</p>)}
        {visible.map(e => <section key={e.record.id} aria-label="已保存的后记"
          ref={e.record.id === linked ? linkedEntry : undefined} tabIndex={e.record.id === linked ? -1 : undefined}
          aria-current={e.record.id === linked ? "true" : undefined}>
          {e.record.id === linked && visible.length > 1 && <small className="postscript-locator">从个人档案打开的这条后记</small>}
          {thread.parallel?.some(ref => ref.noteId === e.record.id) && <strong>待核对的并行后记</strong>}
          {e.value.parallelPrevious && <strong>已核对并接续此前的并行后记</strong>}
          <NoteText note={e.value} />
          <small>记于 {formatDateTime(e.record.createdAt)}</small>
        </section>)}
        {thread.parallel && <label><input type="checkbox" disabled={busy} checked={confirmed === thread}
          onChange={event => setConfirmed(event.target.checked ? thread : null)} /> 我已核对以上并行后记，全部保留并接着写</label>}
        {(thread.canAppend || thread.parallel) && <form className="reading-review-form" onSubmit={event => { event.preventDefault(); void save(); }}>
          <label htmlFor={id + "-date"}>发生日期（选填）</label>
          <input id={id + "-date"} type="date" disabled={busy} value={fact.occurredAt}
            onChange={event => edit({ ...fact, occurredAt: event.target.value })} />
          <label htmlFor={id + "-text"}>后来发生了什么？</label>
          <textarea id={id + "-text"} rows={3} required maxLength={8000} disabled={busy} value={fact.description}
            onChange={event => edit({ ...fact, description: event.target.value })} />
          <button type="submit" className="primary-action" disabled={notes.saving || !safeVisibleText(fact.description, "") || (!thread.canAppend && confirmed !== thread)}>{busy ? "保存中…" : "保存后记"}</button>
        </form>}
      </>}
    </div>
  </div>;
}
