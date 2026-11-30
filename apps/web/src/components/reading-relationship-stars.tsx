import type { RevisionRecord } from "@hakimi/contracts";
import { buildNatalRelationshipStars, natalRelationshipMethod, natalRelationshipSources } from "../lib/natal-relationship-stars";
import "./reading-relationship-stars.css";

export function ReadingRelationshipStars({ revision }: { revision: RevisionRecord }) {
  const { sections, chartNote } = buildNatalRelationshipStars(revision);
  return <div className="reading-relationship-stars">
    {sections.map(star => <section key={star.title} aria-label={`出生盘里的${star.title}`}>
      <h3>{star.title}</h3>
      {star.result && <p>{star.result}</p>}
      {star.matches.length > 0 && <ul>
        {star.matches.map(match => <li key={match.position}>
          <strong>{match.label}</strong>
          <p>{match.explanation}</p>
        </li>)}
      </ul>}
      {star.rule && <p>{star.rule}</p>}
    </section>)}
    <p>{chartNote}</p>
    <details>
      <summary>查看查法和出处</summary>
      {natalRelationshipMethod.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
      <div className="reading-relationship-sources">
        {natalRelationshipSources.map(({label, url}) => <a key={url} href={url} target="_blank" rel="noreferrer">{label}</a>)}
      </div>
    </details>
  </div>;
}
