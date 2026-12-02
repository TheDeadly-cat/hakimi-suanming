import { lazy, Suspense, useId, useLayoutEffect, useMemo, useRef, useState, type ButtonHTMLAttributes } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import type { NatalUsefulGuidance } from "../../../../packages/bazi-interpretation/src/natal-useful-guidance";
import { AppLink } from "../lib/router";
import { ReadingChartImage } from "./reading-chart-image";
import { natalStarsScope, readNatalPillarStars, type NatalStarLocation } from "../lib/natal-pillar-stars";
import { readPillarNayin } from "../lib/pillar-nayin";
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
  { id: "gods", label: "本盘的十神" }, { id: "stars", label: "桃花与红艳煞" }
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

function PillarCharacters({ pillar, location, palaceButton }: {
  pillar: ReturnType<typeof readNatalPillarStars>[number]; location?: NatalStarLocation | null;
  palaceButton?: ButtonHTMLAttributes<HTMLButtonElement>;
}) {
  const origin = location?.fromPillar === pillar.name ? location.fromField : null;
  const match = location?.atPillar === pillar.name;
  return <>
    <strong>{(["stem", "branch"] as const).map(field => {
      const fromHere = origin === field;
      const foundHere = match && field === "branch";
      const character = fromHere || foundHere
        ? <mark data-star-origin={fromHere || undefined} data-star-match={foundHere || undefined}>{pillar[field]}</mark>
        : pillar[field];
      return field === "branch" && palaceButton
        ? <button key={field} type="button" className="reading-pillar-stars__palace" {...palaceButton}>{character}</button>
        : <span key={field}>{character}</span>;
    })}</strong>
    {location && <small className="reading-pillar-stars__location">
      {origin && <span>从{pillar[origin]}起查</span>}
      {match && <span>落在{pillar.branch}</span>}
    </small>}
  </>;
}

function ChartTopicsForRevision({ revision, guidance, sample, canSave }: ChartTopicsProps) {
  const id = useId();
  const [open, setOpen] = useState<string | null>(sample === "day-stars" ? "stars" : null);
  const pillars = useMemo(() => readNatalPillarStars(revision).map(pillar => {
    const nayin = readPillarNayin(pillar.ganZhi, revision.facts.pillars[pillar.name].nayin);
    const terms = nayin ? [{ key: pillar.name + "-nayin", name: "纳音" + nayin.name, title: pillar.label + "的" + nayin.name,
      meaning: nayin.text, example: "", basis: "", location: null, source: { title: "读《三命通会》卷一的纳音取象", url: nayin.sourceUrl } }, ...pillar.stars] : pillar.stars;
    return { ...pillar, terms };
  }), [revision]);
  const day = revision.facts.pillars.day;
  const star = open === "day-palace" ? {
    key: open, title: `${day.branch}是这张盘的夫妻宫`, basis: `看日柱${day.ganZhi}。上面的“${day.stem}”是日干，下面的“${day.branch}”是日支，夫妻宫就在这里。`,
    meaning: "传统上，看两个人怎样相处会看这个位置。要看某一年感情有没有变化，再把那一年的地支和它对照。", example: "", source: null, location: null
  } : pillars.flatMap(pillar => pillar.terms).find(item => item.key === open);
  const selectedKey = star?.key;
  const starHeading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (selectedKey) starHeading.current?.focus();
  }, [selectedKey]);
  const choose = (key: string) => setOpen(current => current === key ? null : key);
  const returnFromTrial = () => {
    setOpen(null);
    document.getElementById(`${id}-hour-button`)?.focus();
  };
  const closeStar = () => {
    if (!star) return;
    setOpen(null);
    document.getElementById(`${id}-${star.key}`)?.focus();
  };
  return <section className="reading-chart-topics" aria-labelledby={id} onKeyDown={event => {
    if (event.key === "Escape" && star) {
      event.preventDefault();
      event.stopPropagation();
      closeStar();
    }
  }}>
    <h3 id={id}>出生时的命盘</h3>
    <dl className="reading-pillar-stars" aria-label="四柱与神煞">{pillars.map(pillar => <div key={pillar.name}>
      <dt>{pillar.label}</dt><dd>
        <PillarCharacters pillar={pillar} location={star?.location} palaceButton={pillar.name === "day" ? {
          id: `${id}-day-palace`, "aria-label": `日柱${day.ganZhi}的${day.branch}，查看夫妻宫`,
          "aria-controls": `${id}-star-reading`, "aria-expanded": open === "day-palace", onClick: () => choose("day-palace")
        } : undefined} />
        {pillar.terms.map(item => <button type="button" key={item.key}
          id={`${id}-${item.key}`} aria-label={pillar.label + pillar.ganZhi + "的" + item.name}
          aria-expanded={open === item.key} aria-controls={`${id}-star-reading`} onClick={() => choose(item.key)}>
          {item.key.endsWith("-nayin") ? <><small>纳音 </small>{item.name.slice(2)}</> : item.name}</button>)}
        {!pillar.stars.length && <small className="reading-pillar-stars__empty">六种神煞均未见</small>}
      </dd>
    </div>)}</dl>
    {pillars.length === 3 && <p>出生时刻不详，时柱留空。</p>}
    <div id={`${id}-star-reading`} hidden={!star} aria-labelledby={star ? `${id}-${star.key}` : undefined}
      role="region" className="reading-pillar-stars__explanation">
      {star && <><h4 ref={starHeading} tabIndex={-1}>{star.title}</h4>{star.basis && <p>{star.basis}</p>}
        <p>{star.meaning}</p>{star.example && <p>{star.example}</p>}
        {star.source && <a className="reading-chart-example-link" href={star.source.url} target="_blank" rel="noreferrer">{star.source.title}</a>}
        <button className="reading-pillar-stars__close" type="button" onClick={closeStar}>收起讲解</button>
      </>}
    </div>
    <p className="reading-chart-topics__scope">{natalStarsScope}</p>
    <ReadingChartImage revision={revision} />
    {[topics, comparisons].map((group, index) => <div key={index} className="reading-chart-topics__buttons">{group.map(topic =>
      <button key={topic.id} type="button" id={`${id}-${topic.id}-button`} aria-expanded={open === topic.id}
        aria-controls={`${id}-${topic.id}`} onClick={() => choose(topic.id)}>
        {topic.label}<span aria-hidden="true">{open === topic.id ? "−" : "+"}</span>
      </button>)}
      {index === 0 && open && canSave && !comparisons.some(topic => topic.id === open) && <a className="reading-chart-example-link" href="#reading-complete-save">去保存完整报告</a>}
    </div>)}
    {allTopics.map(topic => <div key={topic.id} id={`${id}-${topic.id}`} hidden={open !== topic.id}
      role="region" aria-labelledby={`${id}-${topic.id}-button`}>
      {open === topic.id && <Suspense fallback={<p role="status">正在打开解读…</p>}>
        {topic.id === "pillars" && <Pillars revision={revision} guidance={guidance} />}
        {topic.id === "relations" && <Relations revision={revision} />}
        {topic.id === "gods" && <TenGods revision={revision} guidance={guidance} />}
        {topic.id === "stars" && <RelationshipStars revision={revision} />}
        {topic.id === "hour" && <HourTrial revision={revision} onReturn={returnFromTrial} />}
        {topic.id === "solar" && <SolarComparison revision={revision} />}
        {topic.id === "cases" && <ClassicalCases revision={revision} />}
        {topic.id === "stars" && sample !== "day-stars" && <AppLink className="reading-chart-example-link" href="/example?sample=day-stars">看一个桃花和红艳都落在日柱的例子 →</AppLink>}
      </Suspense>}
    </div>)}
    {sample === "day-stars" && <AppLink className="reading-chart-example-link" href="/example">← 回到小林的示例</AppLink>}
  </section>;
}
