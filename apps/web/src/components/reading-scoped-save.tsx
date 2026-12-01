import type { ScopedReadingScope } from "../lib/scoped-reading-report";
import { ReadingSelectionSave, type SelectionSaveProps } from "./reading-selection-save";

export function ReadingScopedSave({ scope, ...props }: SelectionSaveProps & { scope: ScopedReadingScope | null }) {
  const selected = scope?.selection;
  const subject = selected?.kind === "domain" ? `${selected.year ? `${selected.year}年` : ""}${{ career: "工作", wealth: "收支", relationship: "感情" }[selected.domain]}解读`
    : selected?.kind === "month" ? "这个月的解读" : selected?.kind === "summary" ? "这份摘要" : "这段解读";
  const branch = selected && selected.kind !== "summary" ? selected.branchId : null;
  return <ReadingSelectionSave {...props} className="reading-scoped-save" label={`保存${subject}`} available={!!scope}
    assumption={branch === "forward" || branch === "backward" ? `保存当前所选的${branch === "forward" ? "顺行" : "逆行"}假设。` : undefined} />;
}
