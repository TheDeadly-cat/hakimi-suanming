import { Fragment, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ReadingHandoverTime } from "./reading-handover-time";
import { readChartBranch, readChartNayin, readChartStage, readChartStem, readTransitChart, transitRelations,
  type TransitChartInput, type TransitColumn } from "../lib/reading-transit-chart";
import { referenceSources } from "../lib/pillar-reference-reading";
import { hiddenStemLocation } from "../lib/hidden-stem-location";
import "./reading-transit-chart.css";

type Mark = { id: string; at: "stem" | "branch" | "ganZhi" };
type Explanation = { key: string; title: string; lines: string[]; marks: Mark[]; sources?: { title: string; url: string }[] };
type Row = { name: string; cell: (column: TransitColumn) => ReactNode };
const date = (value: string) => new Date(Date.parse(value) + 8 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");

export function ReadingTransitChart(props: TransitChartInput & { branchId?: string }) {
  const { revision, year, month, luck } = props;
  const columns = useMemo(() => readTransitChart({ revision, year, month, luck }), [revision, year, month, luck]);
  if (!columns.length) return <p role="status">这段时间的干支还没核对好，暂时无法对照。</p>;
  const identity = [revision.id, revision.manifest.resultHash, ...columns.map(c => c.id + c.pair)].join("/");
  return <Chart key={identity} columns={columns} revision={revision} branchId={props.branchId} />;
}

function Chart({ columns, revision, branchId }: { columns: TransitColumn[]; revision: TransitChartInput["revision"]; branchId?: string }) {
  const [selected, setSelected] = useState<Explanation | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);
  const id = useId();
  const day = columns.find(c => c.id === "day")!.stem;
  const natal = columns.filter(c => ["year", "month", "day", "hour"].includes(c.id));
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
  function word(c: TransitColumn, part: string, label: string, child: ReactNode, explain: () => Omit<Explanation, "key" | "title">) {
    const key = c.id + "/" + part;
    const title = c.label + c.pair + " · " + label;
    const marked = selected?.marks.some(mark => mark.id === c.id && (mark.at === part || mark.at === "ganZhi" && (part === "branch" || part === "stem")));
    return <button type="button" key={key} aria-label={title} aria-expanded={selected?.key === key}
      data-chart-mark={marked || undefined} aria-controls={selected?.key === key ? id : undefined} onClick={event => {
        if (selected?.key === key) { close(); return; }
        trigger.current = event.currentTarget;
        setSelected({ key, title, ...explain() });
      }}>{child}</button>;
  }
  function relations(c: TransitColumn, at: "stem" | "branch") {
    const hits = transitRelations(columns, c, at);
    return { lines: hits.map(hit => hit.text), marks: [...new Set([c.id, ...hits.flatMap(hit => hit.participants)])].map(id => ({ id, at })) };
  }
  const rows: Row[] = [
    { name: "天干", cell: c => {
      const god = readChartStem(day, c.stem, c.id === "day");
      return word(c, "stem", `天干${c.stem} ${god?.name ?? ""}`, <><b>{c.stem}</b><small>{god?.name}</small></>, () => {
        const links = relations(c, "stem");
        return { lines: [god?.text ?? "", ...links.lines], marks: [...links.marks, { id: "day", at: "stem" }] };
      });
    } },
    { name: "地支", cell: c => word(c, "branch", "地支" + c.branch, <b>{c.branch}</b>, () => {
      const links = relations(c, "branch");
      return { lines: [readChartBranch(c), ...links.lines], marks: links.marks };
    }) },
    { name: "藏干", cell: c => c.hidden.map((stem, n) => {
      const god = readChartStem(day, stem);
      return word(c, "hidden:" + n, `藏干${stem} ${god?.name ?? ""}`, <>{stem}<small>{god?.name}</small></>, () => ({
        lines: [`${c.label}的${c.branch}里藏着${c.hidden.join("、")}。${stem}排在第${n + 1}位${n === 0 ? "，叫本气" : ""}。`,
          ...(natal.includes(c) ? [hiddenStemLocation(stem, natal)] : []), god?.text ?? ""],
        marks: [{ id: "day", at: "stem" }, { id: c.id, at: "branch" },
          ...natal.filter(p => p.stem === stem).map(p => ({ id: p.id, at: "stem" as const }))]
      }));
    }) },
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
      marks: star.traces.flatMap(t => [{ id: t.from, at: t.origin }, { id: c.id, at: t.at }]),
      sources: [...new Map(star.traces.map(t => [t.source.url, t.source])).values()]
    }))) : "—" }
  ];
  return <section className="reading-transit-chart" aria-label="出生盘与岁运细盘" onKeyDown={e => {
    if (selected && e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); close(); }
  }}>
    <p>点干支看它跟哪些字有关系，点神煞看从哪里查到。大运、流年和流月都从出生盘起查，其中桃花和驿马同时看年支与日支。</p>
    {columns.filter(c => c.luck).length > 1 &&
      <p>{columns.filter(c => c.luck).map((c,i) => i === 0 ? `先走${c.pair}大运` : <Fragment key={c.id}>，
        <ReadingHandoverTime revision={revision} branchId={branchId} instant={c.startInstant!} ganZhi={c.pair}>{date(c.startInstant!)}</ReadingHandoverTime> 起走{c.pair}大运</Fragment>)}。交运前后分开看。</p>}
    {selected && <div className="reading-transit-note" id={id} role="region" aria-labelledby={id + "-title"}>
      <h4 tabIndex={-1} id={id + "-title"} ref={heading}>{selected.title}</h4>
      {selected.lines.filter(Boolean).map((line,i) => <p key={i}>{line}</p>)}
      {selected.sources?.map(source => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.title}</a>)}
      <button type="button" onClick={close}>回到这个字</button>
    </div>}
    <div className="reading-transit-scroll">
      <table aria-label="原盘、大运和所选年月的干支与神煞">
        <thead><tr><th scope="col">柱位</th>{columns.map(c => <th scope="col" key={c.id}>{c.label}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.name}>
          <th scope="row">{row.name}</th>{columns.map(c => <td key={c.id} data-chart-position={c.id}>{row.cell(c)}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    <p>三合、三会、三刑要凑齐三个字才列出。十恶大败只查出生日，词馆只查出生盘。单看这些字，不能断定会发生什么事。</p>
  </section>;
}
