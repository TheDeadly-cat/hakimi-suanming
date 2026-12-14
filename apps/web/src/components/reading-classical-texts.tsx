import { lazy, Suspense, useId, useState } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import { knownNatalPillars } from "../lib/natal-chart-pillars";
import "./reading-classical-texts.css";

const SeasonalReading = lazy(() => import("./reading-classical-seasonal").then(module => ({ default: module.ReadingClassicalSeasonal })));
const texts = ["穷通宝鉴", "滴天髓阐微"] as const;
type Book = typeof texts[number];
const ditiansui = "https://zh.wikisource.org/w/index.php?title=%E6%BB%B4%E5%A4%A9%E9%AB%93%E9%97%A1%E5%BE%AE&oldid=2600158";

function MonthReading({ revision }: { revision: RevisionRecord }) {
  const month = revision.facts.pillars.month;
  const visible = knownNatalPillars(revision).filter(pillar => month.hiddenStems.includes(pillar.stem));
  return <>
    <p>《滴天髓阐微》讲“月令”，从出生月的地支读起。月柱是{month.ganZhi}，第二个字“{month.branch}”就是这张盘的月令。</p>
    <p>{month.branch}里藏着{month.hiddenStems.join("、")}。{visible.length
      ? `再看各柱的第一个字，${visible.map(pillar => pillar.label + "的“" + pillar.stem + "”").join("、")}也能在这些藏干里找到。`
      : "再看已知各柱的第一个字，这些藏干都没有出现在那里。"}判断日主得不得力，还要合看其他柱。</p>
    <p>读《滴天髓阐微·通神论》（维基文库）<br />
      <a className="reading-chart-example-link" href={ditiansui + "#十五、月令"} target="_blank" rel="noreferrer"
        aria-label="读《滴天髓阐微·通神论》十五〈月令〉">十五〈月令〉</a>　
      <a className="reading-chart-example-link" href={ditiansui + "#十七、衰旺"} target="_blank" rel="noreferrer">十七〈衰旺〉</a>
    </p>
  </>;
}

function FindCharacter({ revision, book }: { revision: RevisionRecord; book: Book }) {
  const [choice, setChoice] = useState<string | null>(null);
  const day = book === "穷通宝鉴";
  const pillar = day ? revision.facts.pillars.day : revision.facts.pillars.month;
  const term = day ? "日主" : "月令";
  const right = day ? pillar.stem : pillar.branch;
  return <fieldset className="classical-texts__exercise">
    <legend>点一点：{pillar.label}“{pillar.ganZhi}”里，哪个字是{term}？</legend>
    {[pillar.stem, pillar.branch].map(character => <button key={character} type="button" aria-pressed={choice === character}
      onClick={() => setChoice(character)}>{character}</button>)}
    <p role="status">{choice && (choice === right ? `对，这张盘的${term}就是“${right}”。` :
      `“${choice}”是${day ? "日支" : "月干"}。${term}看${day ? "第一个" : "第二个"}字，再点一次试试。`)}</p>
  </fieldset>;
}

export function ReadingClassicalTexts({ revision, atMonth = false }: { revision: RevisionRecord; atMonth?: boolean }) {
  const [book, setBook] = useState<Book | null>(null);
  const id = useId();
  const { day, month } = revision.facts.pillars;
  return <section className="classical-texts" aria-labelledby={id} onKeyDown={event => {
    if (!book || event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    setBook(null);
    document.getElementById(`${id}-${book}`)?.focus();
  }}>
    {atMonth ? <h5 id={id}>{day.stem}日{month.branch}月，古书怎么说？</h5> : <h4 id={id}>跟着古书读这张盘</h4>}
    <div className="classical-texts__books" role="group" aria-label="选一本古书">{texts.map(name =>
      <button type="button" key={name} id={`${id}-${name}`} aria-expanded={book === name} aria-controls={id + "-text"}
        aria-labelledby={`${id}-${name}-title`} aria-describedby={`${id}-${name}-kind`}
        onClick={() => setBook(current => current === name ? null : name)}>
        <span id={`${id}-${name}-title`}>《{name}》</span><small id={`${id}-${name}-kind`}>{name === "穷通宝鉴" ? "节选" : "解说"}</small>
      </button>)}</div>
    <div id={id + "-text"}>{book && <>
      {book === "穷通宝鉴" ? <Suspense fallback={<p role="status">正在翻到这张盘对应的篇章…</p>}>
        <SeasonalReading revision={revision} />
      </Suspense> : <MonthReading revision={revision} />}
      <FindCharacter key={book + revision.id + revision.manifest.resultHash} revision={revision} book={book} />
    </>}</div>
  </section>;
}
