import type { ScopedReadingScope } from "../lib/scoped-reading-report";
import { ReadingSelectionSave, type SelectionSaveProps } from "./reading-selection-save";

export function ReadingScopedSave({ scope, ...props }: SelectionSaveProps & { scope: ScopedReadingScope | null }) {
  const selected = scope?.selection;
  const subject = selected?.kind === "calendar" ? scope!.title
    : selected?.kind === "domain" ? `${selected.year ? `${selected.year}年` : ""}${{ career: "工作", wealth: "收支", relationship: "感情" }[selected.domain]}解读`
    : selected?.kind === "month" ? "这个月的解读" : selected?.kind === "summary" ? "这份摘要" : "这段解读";
  const branch = selected && selected.kind !== "summary" ? selected.branchId : null;
  const included = selected?.kind === "calendar" ? selected.range === "year" ? `包含这一年的感情原文和${selected.months.length}个节令月的解读与依据。`
    : selected.months[0]!.periods.length > 1 ? "这个月跨了大运，前后两段会一起保存。" : "包含这个月的原文和命盘依据。"
    : selected?.kind === "month" ? `只保存「${scope!.title}」这一段的专题原文和依据。其他时段和专题需另选。`
    : selected?.kind === "domain" && selected.year ? "只保存这个专题的年度原文和依据，不含月份。" : "";
  const path = branch === "forward" || branch === "backward" ? `按${branch === "forward" ? "顺行" : "逆行"}假设保存。` : "";
  return <ReadingSelectionSave {...props} className="reading-scoped-save" label={`保存${subject}`} available={!!scope}
    assumption={included + path} />;
}
