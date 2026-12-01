import { lazy, Suspense, useId, useState } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import type { NatalUsefulGuidance } from "../../../../packages/bazi-interpretation/src/natal-useful-guidance";
import { AppLink } from "../lib/router";
import { natalPillarLine } from "../lib/natal-chart-pillars";
import "./reading-chart-topics.css";

const RelationshipStars = lazy(() => import("./reading-relationship-stars").then(module => ({ default: module.ReadingRelationshipStars })));
const TenGods = lazy(() => import("./ten-god-chart-reading").then(module => ({ default: module.TenGodChartReading })));
const Pillars = lazy(() => import("./reading-natal-foundations").then(module => ({ default: module.ReadingNatalPillars })));
const Relations = lazy(() => import("./reading-natal-foundations").then(module => ({ default: module.ReadingNatalRelations })));

const topics = [
  { id: "pillars", label: "四柱、阴阳与五行" }, { id: "relations", label: "干支的合冲刑害" },
  { id: "gods", label: "本盘的十神" }, { id: "stars", label: "桃花与红艳煞" }
] as const;
type Topic = typeof topics[number]["id"];

export function ReadingChartTopics({ revision, guidance, sample, canSave }: {
  revision: RevisionRecord; guidance?: NatalUsefulGuidance; sample?: "intro" | "day-stars"; canSave?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState<Topic | null>(sample === "day-stars" ? "stars" : null);
  return <section className="reading-chart-topics" aria-labelledby={id}>
    <h3 id={id}>出生时的命盘</h3>
    <p className="reading-chart-topics__pillars">{natalPillarLine(revision)}</p>
    <div className="reading-chart-topics__buttons">{topics.map(topic =>
      <button key={topic.id} type="button" id={`${id}-${topic.id}-button`} aria-expanded={open === topic.id}
        aria-controls={`${id}-${topic.id}`} onClick={() => setOpen(active => active === topic.id ? null : topic.id)}>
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
