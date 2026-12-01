import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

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
  const available = (value: number) => years.includes(value) || (canLoadYear && value >= 1900 && value <= 2100);
  return <div className="reading-year-picker" role="group" aria-label="切换年份">
    <button type="button" aria-label="上一年" disabled={year === undefined || !available(year - 1)}
      onClick={() => year !== undefined && onChange(year - 1)}><ChevronLeft size={14} aria-hidden="true" />上一年</button>
    <label className={compact ? "reading-year-jump" : undefined}>
      {compact && <span aria-hidden="true">换年份 <ChevronDown size={13} /></span>}
      <select aria-label={label} value={year ?? ""} disabled={!years.length} onChange={event => onChange(event.target.value ? Number(event.target.value) : undefined)}>
        {includeNatal && <option value="">本命整体</option>}
        {!includeNatal && !years.length && <option value="">暂无年度结果</option>}
        {year !== undefined && !years.includes(year) && <option value={year}>{year}年</option>}
        {years.map(value => <option key={value} value={value}>{value}年</option>)}
      </select>
    </label>
    <button type="button" aria-label="下一年" disabled={year === undefined || !available(year + 1)}
      onClick={() => year !== undefined && onChange(year + 1)}>下一年<ChevronRight size={14} aria-hidden="true" /></button>
  </div>;
}
