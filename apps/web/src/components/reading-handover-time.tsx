import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { RevisionRecord } from "@hakimi/contracts";
import { explainLuckHandover, type LuckHandoverExplanation } from "../lib/luck-handover-explanation";
import "./reading-pillar-evidence.css";
import "./reading-handover-time.css";

type Props = {
  revision?: RevisionRecord;
  instant: string;
  ganZhi?: string | null;
  branchId?: string | null;
  children: string;
};

function HandoverNote({ explanation, onClose }: { explanation: LuckHandoverExplanation; onClose: () => void }) {
  const title = useId();
  const box = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const dialog = box.current!;
    dialog.showModal();
    heading.current?.focus({ preventScroll: true });
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return createPortal(<dialog ref={box} className="reading-pillar-evidence reading-handover-note" aria-labelledby={title}
    onKeyDown={event => { if (event.key === "Escape") event.stopPropagation(); }}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}>
    <h2 id={title} tabIndex={-1} ref={heading}>{explanation.title}</h2>
    {explanation.comparison && <p className="reading-handover-difference">{explanation.comparison}</p>}
    <ol>{explanation.lines.map(line => <li key={line}>{line}</li>)}</ol>
    <button type="button" className="reading-pillar-evidence__return" onClick={onClose}>回到原句</button>
  </dialog>, document.body);
}

/** A clipped month/year boundary cannot be substituted for a real decade start. */
export function ReadingHandoverTime({ revision, instant, ganZhi, branchId, children }: Props) {
  const explanation = useMemo(() => revision
    ? explainLuckHandover(revision, instant, ganZhi ?? undefined, branchId ?? "locked") : null,
  [revision, instant, ganZhi, branchId]);
  const [open, setOpen] = useState<LuckHandoverExplanation | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const time = <time dateTime={instant}>{children}</time>;
  if (!explanation) return time;
  const close = () => {
    setOpen(null);
    trigger.current?.focus({ preventScroll: true });
  };
  return <>
    <button type="button" className="reading-handover-time" ref={trigger} aria-haspopup="dialog"
      aria-label={children + "，查看" + explanation.ganZhi + "大运的交运日期怎么算"} onClick={() => setOpen(explanation)}>
      {time}
    </button>
    {open === explanation && <HandoverNote explanation={explanation} onClose={close} />}
  </>;
}
