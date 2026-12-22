import { lazy, Suspense, useId, useLayoutEffect, useMemo, useRef, useState, type ButtonHTMLAttributes } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import type { NatalUsefulGuidance } from "../../../../packages/bazi-interpretation/src/natal-useful-guidance";
import { AppLink } from "../lib/router";
import { ReadingChartImage } from "./reading-chart-image";
import { ReadingClassicalTexts } from "./reading-classical-texts";
import { ReadingPillarReferences } from "./reading-pillar-references";
import { natalStarsScope, readNatalPillarStars, type NatalStarLocation } from "../lib/natal-pillar-stars";
import { readPillarNayin } from "../lib/pillar-nayin";
import { buildTenGodChartReading } from "../lib/ten-god-chart-reading";
import { chartConnections, natalColumns, type ConnectionSpot } from "../lib/chart-connections";
import { readChartStem } from "../lib/reading-transit-chart";
import { ReadingConnections } from "./reading-connections";
import "./reading-pillar-ink.css";
import "./reading-chart-topics.css";

const RelationshipStars = lazy(() => import("./reading-relationship-stars").then(module => ({ default: module.ReadingRelationshipStars })));
const TenGods = lazy(() => import("./ten-god-chart-reading").then(module => ({ default: module.TenGodChartReading })));
const Pillars = lazy(() => import("./reading-natal-foundations").then(module => ({ default: module.ReadingNatalPillars })));
const Relations = lazy(() => import("./reading-natal-foundations").then(module => ({ default: module.ReadingNatalRelations })));
const HourTrial = lazy(() => import("./reading-hour-trial").then(module => ({ default: module.ReadingHourTrial })));
const ClassicalCases = lazy(() => import("./reading-classical-cases").then(module => ({ default: module.ReadingClassicalCases })));
const SolarComparison = lazy(() => import("./reading-solar-comparison").then(module => ({ default: module.ReadingSolarComparison })));

const topics = [
  { id: "pillars", label: "四柱、阴阳与五行" }, { id: "relations", label: "干支的合冲刑害" },
  { id: "stars", label: "桃花与红艳煞" }
] as const;
const comparisons = [
  { id: "hour", label: "试另一个时辰" }, { id: "solar", label: "钟表与真太阳时" },
  { id: "cases", label: "找个相似古例" }
] as const;
const allTopics = [...topics, ...comparisons];
interface ChartTopicsProps {
  revision: RevisionRecord; guidance?: NatalUsefulGuidance; sample?: "intro" | "day-stars"; canSave?: boolean;
}

export function ReadingChartTopics(props: ChartTopicsProps) {
  return <ChartTopicsForRevision key={`${props.revision.id}/${props.revision.manifest.resultHash}/${props.revision.input.timePrecision}/${props.sample ?? ""}`} {...props} />;
}

type Pillar = ReturnType<typeof readNatalPillarStars>[number];
function PillarCharacters({ pillar, elements, hidden, locations, stemButton, palaceButton, selection, targets, linkButton }: {
  pillar: Pillar; elements: string; locations: NatalStarLocation[];
  hidden: readonly string[];
  stemButton: ButtonHTMLAttributes<HTMLButtonElement>;
  palaceButton: ButtonHTMLAttributes<HTMLButtonElement>;
  selection?: ConnectionSpot;
  targets: ConnectionSpot[];
  linkButton: (field: "stem" | "branch" | "god") => ButtonHTMLAttributes<HTMLButtonElement>;
}) {
  const origin = locations.find(location => location.fromPillar === pillar.name)?.fromField;
  const matchedLocation = locations.find(location => location.atPillar === pillar.name);
  const match = matchedLocation ? matchedLocation.atField ?? "branch" : null;
  const wholePillar = origin === "ganZhi" && match === "ganZhi";
  return <>
    <strong>{(["stem", "branch"] as const).map((field, index) => {
      const fromHere = origin === "ganZhi" || origin === field;
      const foundHere = match === "ganZhi" || match === field;
      const character = fromHere || foundHere
        ? <mark data-star-origin={fromHere || undefined} data-star-match={foundHere || undefined}>{pillar[field]}</mark>
        : pillar[field];
      const button = field === "stem" ? stemButton : palaceButton;
      return <span className="reading-pillar-pair" key={field}
        data-link-origin={selection?.id === pillar.name && selection.at === field || undefined}
        data-link-target={targets.some(t => t.at === field) || undefined}>
        <button type="button" data-pillar-element={elements[index]} className="reading-pillar-stars__character" {...button}>{character}</button>
        <button type="button" className="reading-pillar-element" {...linkButton(field)}>{elements[index]}</button>
      </span>;
    })}</strong>
    <small className="reading-pillar-stars__location">
      {origin && <span data-trace="from">{wholePillar ? "整柱对照" : `从${pillar[origin]}起查`}</span>}
      {match && !wholePillar && <span data-trace="to">落在{pillar[match]}</span>}
      {targets.filter(t => t.at.startsWith("hidden:")).map(t =>
        <span data-trace="to" key={t.at}>{pillar.branch}藏{hidden[Number(t.at.slice(7))]}</span>)}
    </small>
  </>;
}

function ChartTopicsForRevision({ revision, guidance, sample, canSave }: ChartTopicsProps) {
  const id = useId();
  const columns = useMemo(() => natalColumns(revision), [revision]);
  // Looking up a historical case keeps the selected word, book and exercise mounted.
  const [{ open, comparing }, setView] = useState<{ open: string | null; comparing: boolean }>({
    open: sample === "day-stars" ? "stars" : null, comparing: false
  });
  const setOpen = (next: string | null) => setView({ open: next, comparing: false });
  const activeTopic = comparing ? "cases" : open;
  const caseRegion = useRef<HTMLDivElement>(null);
  const [initialPosition, setInitialPosition] = useState<Pillar["name"]>();
  const [initialHidden, setInitialHidden] = useState<number>();
  const tenGodEntry = useRef<{ trigger: string; previousTopic: string | null } | null>(null);
  const showingGods = open === "gods";
  function openGods(position?: Pillar["name"], hiddenIndex?: number) {
    tenGodEntry.current = { trigger: hiddenIndex !== undefined ? `${id}-${position}-hidden-${hiddenIndex}`
      : position ? `${id}-${position}-stem` : `${id}-gods-button`, previousTopic: open };
    setInitialPosition(position);
    setInitialHidden(hiddenIndex);
    setOpen("gods");
  }
  const closeGods = () => setOpen(tenGodEntry.current?.previousTopic ?? null);
  const pillars = useMemo(() => readNatalPillarStars(revision).map(pillar => {
    const nayin = readPillarNayin(pillar.ganZhi, revision.facts.pillars[pillar.name].nayin);
    const terms = nayin ? [{ key: pillar.name + "-nayin", name: "纳音" + nayin.name, title: pillar.label + "的" + nayin.name,
      meaning: "", example: "", traces: [{ basis: nayin.text, location: null, source: { title: "读《三命通会》卷一的纳音取象", url: nayin.sourceUrl } }] }, ...pillar.stars] : pillar.stars;
    return { ...pillar, terms };
  }), [revision]);
  const day = revision.facts.pillars.day;
  const [entryKey, navigation, previousKey] = open?.split("/") ?? [];
  const selectedBranch = pillars.find(p => entryKey === (p.name === "day" ? "day-palace" : p.name + "-branch"));
  const selectedPillar = entryKey === "connect" ? pillars.find(p => p.name === navigation) : undefined;
  const [activeIndex, setActiveIndex] = useState(0);
  const selection: ConnectionSpot | undefined = selectedPillar
    ? { id: selectedPillar.name, at: previousKey === "branch" ? "branch" : "stem" }
    : selectedBranch ? { id: selectedBranch.name, at: "branch" } : undefined;
  const originId = selection?.id, originPart = selection?.at;
  const connections = useMemo(() => originId && originPart
    ? chartConnections(columns, { id: originId, at: originPart }) : [], [columns, originId, originPart]);
  const targetSpots = connections[activeIndex]?.targets ?? [];
  const selectedLabel = selectedPillar && (previousKey === "branch" ? "地支" : "天干");
  const selectedName = selectedPillar && previousKey !== "branch"
    ? readChartStem(day.stem, selectedPillar.stem, selectedPillar.name === "day") : undefined;
  const branchWords = useMemo(() => {
    if (!selectedBranch) return null;
    try { return buildTenGodChartReading(revision, guidance).pillars.find(p => p.position === selectedBranch.name); }
    catch { return null; }
  }, [selectedBranch, revision, guidance]);
  const terms = pillars.flatMap(pillar => pillar.terms);
  const previousTerm = navigation === "from" ? terms.find(item => item.key === previousKey) : undefined;
  const star = selectedPillar ? {
    key: open!, title: `${selectedPillar.label} · ${previousKey === "branch"
      ? selectedPillar.branch + revision.facts.pillars[selectedPillar.name].wuXing[1]
      : selectedPillar.stem + revision.facts.pillars[selectedPillar.name].wuXing[0]}${selectedName ? " · " + selectedName.name : ""}`,
    traces: [], meaning: "", example: ""
  } : open === "day-palace" ? {
    key: open, title: `${day.branch}是这张盘的夫妻宫`,
    traces: [{ basis: `看日柱${day.ganZhi}。上面的“${day.stem}”是日干，下面的“${day.branch}”是日支，夫妻宫就在这里。`, location: null, source: null }],
    meaning: "传统上，看两个人怎样相处会看这个位置。要看某一年感情有没有变化，再把那一年的地支和它对照。", example: ""
  } : selectedBranch ? {
    key: selectedBranch.name + "-branch", title: `${selectedBranch.label}${selectedBranch.ganZhi}下面的“${selectedBranch.branch}”`,
    traces: [{ basis: `这是${selectedBranch.label}的地支。${selectedBranch.name === "month" ? "出生月份的地支也叫月令。" : ""}`, location: null, source: null }],
    meaning: "", example: ""
  } : terms.find(item => item.key === entryKey);
  const voidEntry = star && "voidPillar" in star && star.voidPillar ? star : null;
  const voidCell = voidEntry ? `references/${voidEntry.voidPillar}/voidHit` : null;
  const referenceOpen = voidEntry ? open?.slice(voidEntry.key.length + 1) || voidCell : open;
  const selectedKey = star?.key;
  const locations = voidEntry && referenceOpen !== voidCell ? [] : star?.traces.flatMap(trace => trace.location ? [trace.location] : []) ?? [];
  const firstSource = star?.traces[0]?.source;
  const sharedSource = star?.traces.every(trace => trace.source?.url === firstSource?.url) ? firstSource : null;
  const chartWithExplanation = useRef<HTMLDivElement>(null);
  const starHeading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (!showingGods && tenGodEntry.current) {
      document.getElementById(tenGodEntry.current.trigger)?.focus();
      tenGodEntry.current = null;
    } else if (selectedKey && starHeading.current) {
      const chart = chartWithExplanation.current;
      if (chart?.offsetHeight && chart.offsetHeight + 100 <= window.innerHeight) {
        starHeading.current.focus({ preventScroll: true });
        chart.scrollIntoView({ block: "nearest" });
      } else {
        starHeading.current.focus({ preventScroll: true });
        starHeading.current.scrollIntoView?.({ block: "nearest" });
      }
    }
  }, [selectedKey, showingGods]);
  useLayoutEffect(() => {
    if (comparing) caseRegion.current?.focus();
  }, [comparing]);
  const previousTopic = allTopics.find(topic => topic.id === open);
  const returnLabel = selectedBranch ? `${selectedBranch.label}${selectedBranch.ganZhi}的“${selectedBranch.branch}”`
    : star?.title ?? previousTopic?.label ?? (open?.startsWith("references") ? "星运、自坐和空亡" : "出生盘");
  const closeCases = () => {
    setOpen(open);
    const references = open?.startsWith("references") ? document.getElementById(`${id}-references`) : null;
    const trigger = references?.querySelector<HTMLElement>('button[aria-expanded="true"]') ?? references?.querySelector("summary")
      ?? document.getElementById(`${id}-${selectedKey ?? (previousTopic?.id ?? "cases") + "-button"}`);
    trigger?.focus();
  };
  const choose = (key: string) => {
    if (key !== open && key !== "cases") setActiveIndex(0);
    if (key !== "cases") setOpen(activeTopic === key ? null : key);
    else if (comparing) closeCases();
    else setView({ open, comparing: true });
  };
  const returnFromTrial = () => {
    setOpen(null);
    document.getElementById(`${id}-hour-button`)?.focus();
  };
  const closeStar = () => {
    if (!star) return;
    if (previousTerm) {
      setOpen(previousTerm.key);
      return;
    }
    setOpen(null);
    document.getElementById(`${id}-${star.key}`)?.focus();
  };
  return <section className="reading-chart-topics" aria-label="出生时的命盘" onKeyDown={event => {
    if (event.key === "Escape" && !event.defaultPrevented && (star || showingGods || comparing)) {
      event.preventDefault();
      event.stopPropagation();
      if (comparing) closeCases();
      else if (showingGods) closeGods();
      else closeStar();
    }
  }}>
    <div className="reading-chart-topics__heading">
      <h3>{showingGods ? "本盘的十神" : "出生时的命盘"}</h3>
      <button type="button" id={`${id}-gods-button`} aria-expanded={showingGods} aria-controls={`${id}-gods`}
        onClick={() => showingGods ? closeGods() : openGods()}>{showingGods ? "返回出生盘" : "本盘的十神"}</button>
    </div>
    <div id={`${id}-gods`} hidden={!showingGods}>{showingGods && <Suspense fallback={<p role="status">正在打开十神…</p>}>
      <TenGods revision={revision} guidance={guidance} initialPosition={initialPosition} initialHidden={initialHidden} onClose={closeGods} />
      {canSave && <a className="reading-chart-example-link" href="#reading-complete-save">去保存完整报告</a>}
    </Suspense>}</div>
    {!showingGods && <>
    <div ref={chartWithExplanation} className="reading-pillar-lookup">
    <div className="reading-pillar-lookup__chart">
    <dl className="reading-pillar-stars" aria-label="四柱与神煞">{pillars.map(pillar => {
      const god = readChartStem(day.stem, pillar.stem, pillar.name === "day")?.name;
      const elements = revision.facts.pillars[pillar.name].wuXing;
      function linkButton(field: "stem" | "branch" | "god") {
        const key = `connect/${pillar.name}/${field}`;
        const word = field === "god" ? god : field === "stem" ? pillar.stem + elements[0] : pillar.branch + elements[1];
        return {
          id: id + "-" + key, "aria-label": `${pillar.label}${word}，看盘中关系`,
          "aria-expanded": open === key, "aria-controls": id + "-star-reading", onClick: () => choose(key)
        };
      }
      return <div key={pillar.name}>
      <dt>{pillar.label}</dt><dd>
        {god && <span className="reading-pillar-god"><button type="button" {...linkButton("god")}>{god}</button></span>}
        <PillarCharacters pillar={pillar} elements={elements} locations={locations} hidden={revision.facts.pillars[pillar.name].hiddenStems}
          selection={selection} targets={targetSpots.filter(t => t.id === pillar.name)} linkButton={linkButton} stemButton={{
          id: `${id}-${pillar.name}-stem`, "aria-label": `${pillar.label}${pillar.ganZhi}的${pillar.stem}，查看${pillar.name === "day" ? "日主" : "十神"}`,
          "aria-controls": `${id}-gods`, onClick: () => openGods(pillar.name)
        }} palaceButton={pillar.name === "day" ? {
          id: `${id}-day-palace`, "aria-label": `日柱${day.ganZhi}的${day.branch}，查看夫妻宫`,
          "aria-controls": `${id}-star-reading`, "aria-expanded": open === "day-palace", onClick: () => choose("day-palace")
        } : {
          id: `${id}-${pillar.name}-branch`, "aria-label": `${pillar.label}${pillar.ganZhi}的${pillar.branch}，查看藏干`,
          "aria-controls": `${id}-star-reading`, "aria-expanded": open === pillar.name + "-branch", onClick: () => choose(pillar.name + "-branch")
        }} />
        {pillar.terms.map(item => {
          const nayin = item.key.endsWith("-nayin") ? item.name.slice(2) : null;
          const fromNayin = nayin && locations.some(location =>
            location.fromPillar === pillar.name && location.fromNayin === nayin);
          return <button type="button" key={item.key} className={nayin ? "reading-pillar-stars__nayin" : undefined}
            id={`${id}-${item.key}`} aria-label={pillar.label + pillar.ganZhi + "的" + item.name}
            aria-expanded={selectedKey === item.key} aria-controls={"voidPillar" in item && item.voidPillar ? `${id}-references` : `${id}-star-reading`}
            onClick={() => {
              if (selectedKey === item.key) closeStar();
              else setOpen(fromNayin ? `${item.key}/from/${selectedKey}` : item.key);
            }}>
            {nayin ? <><small>纳音 </small>{fromNayin ? <mark data-star-nayin>{nayin}</mark> : nayin}</> : item.name}
          </button>;
        })}
        {!pillar.stars.length && <small className="reading-pillar-stars__empty">这柱未见所列神煞</small>}
      </dd>
    </div>})}{pillars.length === 3 && <div><dt>时柱</dt><dd className="reading-pillar-stars__unknown">时刻不详</dd></div>}</dl>
    <p className="reading-chart-topics__scope">{natalStarsScope(revision)}点柱下的名字，可以对照起查的字和落点。</p>
    </div>
    <div className="reading-pillar-lookup__notes">
    {!star && !referenceOpen?.startsWith("references") && <div className="reading-pillar-guide">
      <h4>先看日柱的“{day.stem}”</h4>
      <p>点五行或十神，看它和盘里哪些字有联系。换一条关系，盘上会标出对应的字。</p>
      <p>左起第三列“{day.ganZhi}”对应出生那天。上面的“{day.stem}”属{day.wuXing[0]}，叫日主。看十神时，其他天干都和它比较。</p>
      <p>下面的“{day.branch}”属{day.wuXing[1]}，这个位置也叫夫妻宫。点“{day.branch}”，就能看它在感情里怎么读。</p>
    </div>}
    <div id={`${id}-star-reading`} hidden={!star || !!voidEntry} aria-labelledby={star && !voidEntry ? `${id}-${star.key}` : undefined}
      role="region" className="reading-pillar-stars__explanation">
      {star && !voidEntry && <><h4 ref={starHeading} tabIndex={-1}>{star.title}</h4>
        {selectedPillar && selectedLabel && <p className="reading-link-caption">{selectedPillar.label}的{selectedLabel}“{previousKey === "branch" ? selectedPillar.branch : selectedPillar.stem}”{selectedName && selectedName.name !== "日主" ? `，对日主${day.stem}来说是${selectedName.name}` : ""}。</p>}
        <ReadingConnections connections={connections} activeIndex={activeIndex} onChange={setActiveIndex} />
        {selectedName && <details className="reading-link-meaning"><summary>怎么看出是{selectedName.name}？</summary><p>{selectedName.text}</p></details>}
        {star.traces.map(trace => <div key={trace.location?.fromPillar ?? star.key}>
          <p>{trace.basis}</p>
          {!sharedSource && trace.source && <a className="reading-chart-example-link" href={trace.source.url} target="_blank" rel="noreferrer">{trace.source.title}</a>}
        </div>)}
        {star.meaning && <p>{star.meaning}</p>}{star.example && <p>{star.example}</p>}
        {branchWords && !!branchWords.hidden.length && <p className="reading-branch-hidden">
          {branchWords.branch}里藏着{branchWords.hidden.map((spot, i) => <span key={spot.key}>
            {i > 0 && "、"}<button type="button" id={`${id}-${branchWords.position}-hidden-${i}`}
              className="reading-evidence-word" onClick={() => openGods(branchWords.position, i)}>{spot.stem}（{spot.name}）</button>
          </span>)}。排在第一位的{branchWords.hidden[0]!.stem}叫本气。点字就能看它和日主{day.stem}的关系。
        </p>}
        {selectedBranch?.name === "month" && <ReadingClassicalTexts revision={revision} atMonth />}
        {sharedSource && <a className="reading-chart-example-link" href={sharedSource.url} target="_blank" rel="noreferrer">{sharedSource.title}</a>}
        <button className="reading-pillar-stars__close" type="button" onClick={closeStar}>{previousTerm ? `回到${previousTerm.title}` : "收起讲解"}</button>
      </>}
    </div>
    <ReadingPillarReferences id={`${id}-references`} revision={revision} open={referenceOpen}
      voidEntry={voidEntry} onReturn={closeStar} onChange={next => {
        if (!voidEntry) setOpen(next);
        else if (next) setOpen(`${voidEntry.key}/${next}`);
        else closeStar();
      }} />
    </div>
    </div>
    <div className="reading-chart-topics__tools">
    {[topics, comparisons].map((group, index) => <div key={index} className="reading-chart-topics__buttons">{group.map(topic =>
      <button key={topic.id} type="button" id={`${id}-${topic.id}-button`} aria-expanded={activeTopic === topic.id}
        aria-controls={`${id}-${topic.id}`} onClick={() => choose(topic.id)}>
        {topic.label}<span aria-hidden="true">{activeTopic === topic.id ? "−" : "+"}</span>
      </button>)}
      {index === 0 && activeTopic && canSave && !comparisons.some(topic => topic.id === activeTopic) && <a className="reading-chart-example-link" href="#reading-complete-save">去保存完整报告</a>}
    </div>)}
    </div>
    {allTopics.map(topic => <div key={topic.id} id={`${id}-${topic.id}`} hidden={activeTopic !== topic.id}
      ref={topic.id === "cases" ? caseRegion : undefined} tabIndex={topic.id === "cases" ? -1 : undefined}
      role="region" aria-labelledby={`${id}-${topic.id}-button`}>
      {(open === topic.id || activeTopic === topic.id) && <Suspense fallback={<p role="status">正在打开解读…</p>}>
        {topic.id === "pillars" && <Pillars revision={revision} guidance={guidance} />}
        {topic.id === "relations" && <Relations revision={revision} />}
        {topic.id === "stars" && <RelationshipStars revision={revision} />}
        {topic.id === "hour" && <HourTrial revision={revision} onReturn={returnFromTrial} />}
        {topic.id === "solar" && <SolarComparison revision={revision} />}
        {topic.id === "cases" && <><ClassicalCases revision={revision} />
          <button className="reading-pillar-stars__close" type="button" onClick={closeCases}>回到{returnLabel}</button>
        </>}
        {topic.id === "stars" && sample !== "day-stars" && <AppLink className="reading-chart-example-link" href="/example?sample=day-stars">看一个桃花和红艳都落在日柱的例子 →</AppLink>}
      </Suspense>}
    </div>)}
    <ReadingChartImage revision={revision} />
    </>}
    {sample === "day-stars" && <AppLink className="reading-chart-example-link" href="/example">← 回到小林的示例</AppLink>}
  </section>;
}
