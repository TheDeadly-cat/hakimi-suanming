import { readingMonthTitle, type readingMonthNavigation } from "../lib/reading-month-navigation";
import "./reading-month-preview.css";

type MonthNavigation = ReturnType<typeof readingMonthNavigation>;
type Period = MonthNavigation["months"][number]["periods"][number];

const localTime = (instant: string) => new Date(Date.parse(instant) + 8 * 3_600_000)
  .toISOString().slice(0, 16).replace("T", " ");
function shortDate(instant: string, year?: number | null) {
  const local = localTime(instant);
  const next = year && Number(local.slice(0, 4)) === year + 1;
  return (next ? "次年" : "") + Number(local.slice(5, 7)) + "月" + Number(local.slice(8, 10)) + "日起";
}

export function ReadingMonthChooser({ navigation, topicId, openId, onChange }: {
  navigation: MonthNavigation;
  topicId?: string;
  openId?: string;
  onChange: (anchor?: string, topicId?: string) => void;
}) {
  const { months, month, period, year, yearGanZhi, sameMonth, repeated } = navigation;
  const open = period?.items.find(item => item.stableId === openId);
  const domain = open?.domain ?? period?.items.find(item => item.stableId === topicId)?.domain;
  const shared = repeated.filter(item => !domain || domain === item.domain);
  const show = (next: Period) => onChange(next.items[0]?.stableId, next.items.find(item => item.domain === domain)?.stableId);
  return <section className="reading-month-chooser" aria-label="按节令月和专题阅读">
    {month && period && <>
      <h3>{year} 年的节令月{yearGanZhi && <span>{yearGanZhi}年{period.luck && ` · ${period.luck}大运`}</span>}</h3>
      <p>从立春起算，每个月从交节时刻开始，和公历月份不完全重合。日期和时间均为北京时间。</p>
      <div className="reading-month-grid" role="group" aria-label="节令月">
        {months.map(entry => <button type="button" key={entry.id} aria-pressed={entry === month}
          onClick={() => show(entry === month ? period : entry.periods[0]!)}>
          <strong>{entry.label}</strong>
          <span>{shortDate(entry.periods[0]!.start, year)}</span>
          {entry.periods.length > 1 && <small>{entry.handover ? "交运" : "分段"}</small>}
        </button>)}
      </div>
      {month.periods.length > 1 && <div className="reading-month-parts" role="group" aria-label={month.label + "的时段"}>
        {month.periods.map((part, i) => <button type="button" key={part.id} aria-pressed={part === period}
          onClick={() => show(part)}>
          {month.handover ? i === 0 ? "交运前" : "交运后" : `第 ${i + 1} 段`}
          {part.luck && ` · ${part.luck}大运`}
          <span>{localTime(part.start)} 起</span>
        </button>)}
      </div>}
      <p className="reading-month-selection" role="status">
        <strong>{month.label} {month.ganZhi}</strong>
        <span>{localTime(period.start)} 起至 {localTime(period.end)} 前</span>
      </p>
    </>}
    <label>月份与领域
      <select value={topicId ?? ""} disabled={!period}
        onChange={event => onChange(period?.items[0]?.stableId, event.target.value || undefined)}>
        <option value="">{open ? `正在读${readingMonthTitle(open)}` : period ? "本段全部专题" : "暂无可选专题"}</option>
        {period?.items.map(item => <option key={item.stableId} value={item.stableId}>{readingMonthTitle(item)}</option>)}
      </select>
    </label>
    {!!shared.length && <p className="reading-month-continuity">
      {shared.map(readingMonthTitle).join("、")}的原文与{sameMonth ? "本月前一段" : "上一个节令月"}相同。
      {sameMonth ? "请按上方的时段分别核对依据，保存时只记录所选的那一段。" : "这是同一提醒的延续，不能据此断定事情又会发生一次。"}
    </p>}
  </section>;
}
