import type { RevisionRecord } from "@hakimi/contracts";
import { buildNatalRelationshipStars, natalRelationshipMethod, natalRelationshipSources } from "../lib/natal-relationship-stars";
import "./reading-relationship-stars.css";

export function ReadingRelationshipStars({ revision }: { revision: RevisionRecord }) {
  const { sections, chartNote, branches, palace } = buildNatalRelationshipStars(revision);
  return <div className="reading-relationship-stars">
    <p>{palace}</p>
    <table className="reading-relationship-branches">
      <caption>查桃花和红艳煞时，对照每柱下面的字</caption>
      <thead><tr>{branches.map(({ position, label }) => <th scope="col" key={position}>{label}</th>)}</tr></thead>
      <tbody><tr>{branches.map(({ position, char, stars }) => <td key={position}>
        <b>{char}</b>
        {position === "day" && <small>夫妻宫</small>}
        {stars.map(star => <small key={star}>{star}</small>)}
      </td>)}</tr></tbody>
    </table>
    {sections.map(star => <section key={star.title} aria-label={`出生盘里的${star.title}`}>
      <h3>{star.title}</h3>
      <p>{star.rule}</p>
      {star.result && <p>{star.result}</p>}
      {star.matches.length > 0 && <ul>
        {star.matches.map(match => <li key={match.position}>
          <strong>{match.label}</strong>
          <p>{match.explanation}</p>
        </li>)}
      </ul>}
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
