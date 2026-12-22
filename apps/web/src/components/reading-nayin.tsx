import { readPillarNayin } from "../lib/pillar-nayin";

export function ReadingNayin({ ganZhi, name, label }: { ganZhi: string; name: string; label: string }) {
  const reading = readPillarNayin(ganZhi, name);
  if (!reading) return <>{name || "—"}</>;
  return <details className="reading-nayin"><summary aria-label={`${label}${ganZhi}的纳音${name}`}>纳音 · {name}</summary>
    <p>{reading.text}</p><a href={reading.sourceUrl} target="_blank" rel="noreferrer">读《三命通会》卷一的纳音取象</a>
  </details>;
}
