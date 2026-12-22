import { Fragment, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LunarUtil } from "lunar-typescript";
import { ReadingHandoverTime } from "./reading-handover-time";
import { readChartBranch, readChartNayin, readChartStage, readChartStem, readTransitChart,
  type TransitChartInput, type TransitColumn } from "../lib/reading-transit-chart";
import { referenceSources } from "../lib/pillar-reference-reading";
import { chartConnections, type Connection } from "../lib/chart-connections";
import { ReadingConnections } from "./reading-connections";
import "./reading-pillar-ink.css";
import "./reading-transit-chart.css";

type Mark = { id: string; at: "stem" | "branch" | "ganZhi"; trace?: "from" | "to" };
type Explanation = { key: string; title: string; lines: string[]; marks: Mark[]; connections?: Connection[]; sources?: { title: string; url: string }[] };
type Row = { name: string; cell: (column: TransitColumn) => ReactNode };
const date = (value: string) => new Date(Date.parse(value) + 8 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");

function traceText(columns: TransitColumn[], marks: Mark[], side: Mark["trace"]) {
  const labels = marks.filter(mark => mark.trace === side).map(mark => {
    const column = columns.find(c => c.id === mark.id)!;
    return column.label + (mark.at === "ganZhi" ? column.pair : column[mark.at]);
  });
  return [...new Set(labels)].join("、");
}

export function ReadingTransitChart(props: TransitChartInput & { branchId?: string }) {
  const { revision, year, month, luck } = props;
  const columns = useMemo(() => readTransitChart({ revision, year, month, luck }), [revision, year, month, luck]);
  if (!columns.length) return <p role="status">这段时间的干支还没核对好，暂时无法对照。</p>;
  const identity = [revision.id, revision.manifest.resultHash, ...columns.map(c => c.id + c.pair)].join("/");
  return <Chart key={identity} columns={columns} revision={revision} branchId={props.branchId} />;
}

function Chart({ columns, revision, branchId }: { columns: TransitColumn[]; revision: TransitChartInput["revision"]; branchId?: string }) {
  const [selected, setSelected] = useState<Explanation | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const active = selected?.connections?.[activeIndex];
  const trigger = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);
  const id = useId();
  const day = columns.find(c => c.id === "day")!.stem;
  const origin = selected && traceText(columns, selected.marks, "from");
  const target = selected && traceText(columns, selected.marks, "to");
  const current = columns.at(-1)!;
  useLayoutEffect(() => {
    if (selected) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView?.({ block: "nearest" });
    } else if (trigger.current) {
      trigger.current.focus({ preventScroll: true });
      trigger.current.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      trigger.current = null;
    }
  }, [selected]);
  function close() {
    setSelected(null);
  }
  function word(c: TransitColumn, part: string, label: string, child: ReactNode, explain: () => Omit<Explanation, "key" | "title">, element?: string) {
    const key = c.id + "/" + part;
    const title = c.label + c.pair + " · " + label;
    const marks = selected?.marks.filter(mark => mark.id === c.id && (mark.at === part || mark.at === "ganZhi" && (part === "branch" || part === "stem")));
    const partner = active?.targets.some(spot => spot.id === c.id && spot.at === part);
    return <button type="button" key={key} data-chart-part={part} aria-label={title} aria-expanded={selected?.key === key}
      aria-description={element && `属${element}${partner ? "，与所选的字有关" : ""}`}
      data-chart-mark={marks?.length || partner ? true : undefined}
      data-connection-target={partner || undefined}
      data-chart-origin={marks?.some(mark => mark.trace === "from") || undefined}
      data-chart-target={marks?.some(mark => mark.trace === "to") || undefined}
      aria-controls={selected?.key === key ? id : undefined} onClick={event => {
        if (selected?.key === key) { close(); return; }
        trigger.current = event.currentTarget;
        setActiveIndex(0);
        setSelected({ key, title, ...explain() });
      }}>{child}</button>;
  }
  function stemWord(c: TransitColumn, stem: string, n?: number) {
    const at = n === undefined ? "stem" : `hidden:${n}` as const;
    const god = readChartStem(day, stem, c.id === "day" && n === undefined);
    const element = LunarUtil.WU_XING_GAN[stem];
    const label = `${n === undefined ? "天干" : "藏干"}${stem} ${god?.name ?? ""}`;
    return word(c, at, label, <><b data-pillar-element={element}>{stem}</b><small>{god?.name}</small></>, () => ({
      lines: [
        ...(n === undefined ? [] : [`${c.label}的${c.branch}里藏着${c.hidden.join("、")}。${stem}排在第${n + 1}位${n === 0 ? "，叫本气" : ""}。`]),
        god?.text ?? ""
      ],
      marks: [],
      connections: chartConnections(columns, { id: c.id, at })
    }), element);
  }
  const rows: Row[] = [
    { name: "天干", cell: c => stemWord(c, c.stem) },
    { name: "地支", cell: c => {
      const element = LunarUtil.WU_XING_ZHI[c.branch];
      return word(c, "branch", "地支" + c.branch, <b data-pillar-element={element}>{c.branch}</b>, () => ({
        lines: [readChartBranch(c)], marks: [], connections: chartConnections(columns, { id: c.id, at: "branch" })
      }), element);
    } },
    { name: "藏干", cell: c => c.hidden.map((stem, n) => stemWord(c, stem, n)) },
    ...(["星运", "自坐", "旬空"] as const).map(name => ({ name, cell: (c: TransitColumn) => {
      const stage = readChartStage(day, c, name);
      const source = name === "旬空" ? referenceSources.voidness : referenceSources.growth;
      return word(c, name, name + stage.value, stage.value, () => ({
        lines: [stage.text], sources: [{ title: source.label, url: source.href }],
        marks: name === "星运" ? [{ id: "day", at: "stem" }, { id: c.id, at: "branch" }] : [{ id: c.id, at: "ganZhi" }]
      }));
    } })),
    { name: "纳音", cell: c => {
      const nayin = readChartNayin(c.pair);
      return nayin ? word(c, "nayin", "纳音" + nayin.name, nayin.name, () => ({
        lines: [nayin.text], marks: [{ id: c.id, at: "ganZhi" }], sources: [{ title: "《三命通会》卷一", url: nayin.sourceUrl }]
      })) : "—";
    } },
    { name: "神煞", cell: c => c.stars.length ? c.stars.map(star => word(c, "star:" + star.name, star.name, star.name, () => ({
      lines: [...star.traces.map(t => t.basis), star.meaning],
      marks: star.traces.flatMap<Mark>(t => [{ id: t.from, at: t.origin, trace: "from" }, { id: c.id, at: t.at, trace: "to" }]),
      sources: [...new Map(star.traces.map(t => [t.source.url, t.source])).values()]
    }))) : "—" }
  ];
  return <section className="reading-transit-chart" aria-label="出生盘与岁运细盘" onKeyDown={e => {
    if (selected && e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); close(); }
  }}>
    <div className="reading-transit-layout">
    <div className="reading-transit-rail">
    {selected && <div className="reading-transit-note" id={id} role="region" aria-labelledby={id + "-title"}>
      <h4 tabIndex={-1} id={id + "-title"} ref={heading}>{selected.title}</h4>
      {origin && target && <div className="reading-transit-trace">
        <span data-trace="from">从{origin}起查</span><span aria-hidden="true"> → </span><span data-trace="to">落在{target}</span>
      </div>}
      {selected.lines.filter(Boolean).map((line,i) => <p key={i}>{line}</p>)}
      {selected.connections && <ReadingConnections key={selected.key} connections={selected.connections}
        activeIndex={activeIndex} onChange={setActiveIndex} />}
      {selected.sources?.map(source => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.title}</a>)}
      <button type="button" onClick={close}>回到这个字</button>
    </div>}
    {!selected && <div className="reading-transit-guide">
      <h4>对照{current.label}的“{current.pair}”</h4>
      <p>左边是出生盘，最右边是{current.label}。点五行或十神，看看这个字与盘上哪些字相连。点神煞能查起点和落点。</p>
      <p>大运、流年和流月都从出生盘起查，其中桃花和驿马同时看年支与日支。</p>
    </div>}
    {columns.filter(c => c.luck).length > 1 &&
      <p className="reading-transit-boundary">{columns.filter(c => c.luck).map((c,i) => i === 0 ? `先走${c.pair}大运` : <Fragment key={c.id}>，
        <ReadingHandoverTime revision={revision} branchId={branchId} instant={c.startInstant!} ganZhi={c.pair}>{date(c.startInstant!)}</ReadingHandoverTime> 起走{c.pair}大运</Fragment>)}。交运前后分开看。</p>}
    </div>
    <div className="reading-transit-scroll">
      <table aria-label="原盘、大运和所选年月的干支与神煞">
        <thead><tr><th scope="col">柱位</th>{columns.map(c => <th scope="col" key={c.id}>{c.label}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.name}>
          <th scope="row">{row.name}</th>{columns.map(c => <td key={c.id} data-chart-position={c.id}>{row.cell(c)}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    </div>
    <p>三合、三会、三刑要凑齐三个字才列出。十恶大败只查出生日，词馆只查出生盘。单看这些字，不能断定会发生什么事。</p>
  </section>;
}
