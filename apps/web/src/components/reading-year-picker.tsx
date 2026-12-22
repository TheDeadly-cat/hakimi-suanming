import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { MainRouteRange } from "../lib/main-route-reading";

const calendarYears = Array.from({length: 201}, (_, n) => 1900 + n);

export function yearOptions(years: number[], canLoad?: boolean) {
  return canLoad && years.length ? calendarYears : years;
}

export type ChooseWindow = (year: number, range: MainRouteRange) => void;

export function ReadingWindowPicker({ onChoose }: { onChoose: ChooseWindow }) {
  const now = new Date().getFullYear();
  const shortcuts = [
    { label: "过去三年", start: now - 3, end: now - 1, range: "three_years" },
    { label: "今年", start: now, end: now, range: "year" },
    { label: "未来三年", start: now + 1, end: now + 3, range: "three_years" },
    { label: "未来十年", start: now + 1, end: now + 10, range: "ten_years" }
  ] as const;
  return <label className="reading-window-picker">
    <select aria-label="快捷范围" value="" onChange={event => {
      const selected = shortcuts.find(row => row.label === event.target.value);
      if (selected) onChoose(selected.start, selected.range);
    }}>
      <option value="" disabled>过去、今年和未来</option>
      {shortcuts.map(({ label, start, end }) =>
        <option key={label} value={label} disabled={start < 1900 || end > 2100}>
          {label} · {start}{end !== start && `—${end}`}年
        </option>)}
    </select>
  </label>;
}

interface Props {
  year: number | undefined;
  years: number[];
  label: string;
  onChange: (year: number | undefined) => void;
  includeNatal?: boolean;
  canLoadYear?: boolean;
  compact?: boolean;
}

export function ReadingYearPicker({ year, years, label, onChange, includeNatal = false, canLoadYear = false, compact = false }: Props) {
  const choices = yearOptions(years, canLoadYear);
  const available = (value: number) => choices.includes(value);
  return <div className="reading-year-picker" role="group" aria-label="切换年份">
    <button type="button" aria-label="上一年" disabled={year === undefined || !available(year - 1)}
      onClick={() => year !== undefined && onChange(year - 1)}><ChevronLeft size={14} aria-hidden="true" />上一年</button>
    <label className={compact ? "reading-year-jump" : undefined}>
      {compact && <span aria-hidden="true">自选年份<ChevronDown size={13} /></span>}
      <select aria-label={label} value={year ?? ""} disabled={!years.length} onChange={event => onChange(event.target.value ? Number(event.target.value) : undefined)}>
        {includeNatal && <option value="">本命整体</option>}
        {!includeNatal && !years.length && <option value="">暂无年度结果</option>}
        {year !== undefined && !available(year) && <option value={year}>{year}年</option>}
        {choices.map(value => <option key={value} value={value}>{value}年</option>)}
      </select>
    </label>
    <button type="button" aria-label="下一年" disabled={year === undefined || !available(year + 1)}
      onClick={() => year !== undefined && onChange(year + 1)}>下一年<ChevronRight size={14} aria-hidden="true" /></button>
  </div>;
}
