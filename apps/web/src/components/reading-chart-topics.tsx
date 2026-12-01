import { lazy, Suspense, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import type { NatalUsefulGuidance } from "../../../../packages/bazi-interpretation/src/natal-useful-guidance";
import { AppLink } from "../lib/router";
import { natalStarsScope, readNatalPillarStars } from "../lib/natal-pillar-stars";
import "./reading-chart-topics.css";

const RelationshipStars = lazy(() => import("./reading-relationship-stars").then(module => ({ default: module.ReadingRelationshipStars })));
const TenGods = lazy(() => import("./ten-god-chart-reading").then(module => ({ default: module.TenGodChartReading })));
const Pillars = lazy(() => import("./reading-natal-foundations").then(module => ({ default: module.ReadingNatalPillars })));
const Relations = lazy(() => import("./reading-natal-foundations").then(module => ({ default: module.ReadingNatalRelations })));

const topics = [
  { id: "pillars", label: "四柱、阴阳与五行" }, { id: "relations", label: "干支的合冲刑害" },
  { id: "gods", label: "本盘的十神" }, { id: "stars", label: "桃花与红艳煞" }
] as const;
interface ChartTopicsProps {
  revision: RevisionRecord; guidance?: NatalUsefulGuidance; sample?: "intro" | "day-stars"; canSave?: boolean;
}

export function ReadingChartTopics(props: ChartTopicsProps) {
  return <ChartTopicsForRevision key={`${props.revision.id}/${props.revision.manifest.resultHash}/${props.revision.input.timePrecision}/${props.sample ?? ""}`} {...props} />;
}

function ChartTopicsForRevision({ revision, guidance, sample, canSave }: ChartTopicsProps) {
  const id = useId();
  const [open, setOpen] = useState<string | null>(sample === "day-stars" ? "stars" : null);
  const pillars = useMemo(() => readNatalPillarStars(revision), [revision]);
  const star = pillars.flatMap(pillar => pillar.stars).find(item => item.key === open);
  const starHeading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (star) starHeading.current?.focus();
  }, [star]);
  const choose = (key: string) => setOpen(current => current === key ? null : key);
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
        <strong>{pillar.ganZhi}</strong>
        {pillar.stars.length ? pillar.stars.map(item => <button type="button" key={item.key}
          id={`${id}-${item.key}`} aria-label={pillar.label + pillar.ganZhi + "的" + item.name}
          aria-expanded={open === item.key} aria-controls={`${id}-star-reading`} onClick={() => choose(item.key)}>{item.name}</button>)
          : <span>未见</span>}
      </dd>
    </div>)}</dl>
    {pillars.length === 3 && <p>出生时刻不详，时柱留空。</p>}
    <div id={`${id}-star-reading`} hidden={!star} aria-labelledby={star ? `${id}-${star.key}` : undefined}
      role="region" className="reading-pillar-stars__explanation">
      {star && <><h4 ref={starHeading} tabIndex={-1}>{star.title}</h4><p>{star.meaning}</p><p>{star.example}</p>
        <p>{star.basis}</p><a className="reading-chart-example-link" href={star.source.url} target="_blank" rel="noreferrer">{star.source.title}</a>
        <button className="reading-pillar-stars__close" type="button" onClick={closeStar}>收起讲解</button>
      </>}
    </div>
    <p className="reading-chart-topics__scope">{natalStarsScope}</p>
    <div className="reading-chart-topics__buttons">{topics.map(topic =>
      <button key={topic.id} type="button" id={`${id}-${topic.id}-button`} aria-expanded={open === topic.id}
        aria-controls={`${id}-${topic.id}`} onClick={() => choose(topic.id)}>
        {topic.label}<span aria-hidden="true">{open === topic.id ? "−" : "+"}</span>
      </button>)}
      {open && canSave && <a className="reading-chart-example-link" href="#reading-complete-save">去保存完整报告</a>}
    </div>
    {topics.map(topic => <div key={topic.id} id={`${id}-${topic.id}`} hidden={open !== topic.id}
      role="region" aria-labelledby={`${id}-${topic.id}-button`}>
      {open === topic.id && <Suspense fallback={<p role="status">正在打开解读…</p>}>
        {topic.id === "pillars" && <Pillars revision={revision} guidance={guidance} />}
        {topic.id === "relations" && <Relations revision={revision} />}
        {topic.id === "gods" && <TenGods revision={revision} guidance={guidance} />}
        {topic.id === "stars" && <RelationshipStars revision={revision} />}
        {topic.id === "stars" && sample !== "day-stars" && <AppLink className="reading-chart-example-link" href="/example?sample=day-stars">看一个桃花和红艳都落在日柱的例子 →</AppLink>}
      </Suspense>}
    </div>)}
    {sample === "day-stars" && <AppLink className="reading-chart-example-link" href="/example">← 回到小林的示例</AppLink>}
  </section>;
}
