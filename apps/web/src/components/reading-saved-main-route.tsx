import { useState, type ReactNode } from "react";
import type { MainRouteReadingReport } from "../lib/main-route-reading-report";
import type { ReadingConclusion, ReadingExplanationIndex } from "../lib/reading-explanation-index";
import { formatDateTime } from "../lib/format";
import { annualDomainSegments, ReadingAnnualDomainBasis } from "./reading-annual-basis";
import { LinkedPostscript, Postscript } from "./reading-postscript";
import { ReadingYearsReview } from "./reading-years-review";
import { readingContextPeriod } from "../lib/local-reading-context";
import "./reading-saved-main-route.css";

const time = (value: string) => new Date(Date.parse(value) + 8 * 3_600_000).toISOString().slice(0, 19).replace("T", " ");
const interval = (start: string, end: string) => `${time(start)}起至${time(end)}前（北京时间）`;
const lines = (values: readonly string[]) => values.length ? <ul>{values.map((value, index) => <li key={index}>{value}</li>)}</ul> : null;
const axisNames = { balance: "承接与负荷", pattern: "结构作用", seasonal: "寒暖燥湿" } as const;
// Both yearly snapshot formats (0.2.3 and 0.2.4) freeze the same three slots.
// The caption belongs to the saved text. It can vary by age and context.
const savedAnnualDomains = ["career", "wealth", "relationship"] as const;

function SavedAnnualYear({ year }: { year: MainRouteReadingReport["evidence"]["years"][number] }) {
  return <details className="reading-saved-main-route-evidence"><summary>{year.year}年 · 保存时的各段原判断</summary>
    {year.judgmentSegments.map(segment => <section key={segment.id}>
      <h5>{segment.branchLabel} · {interval(segment.startInstant, segment.endExclusiveInstant)}</h5>
      <p>{segment.judgment.headline}</p><p>{segment.judgment.summary}</p>
      <p>原判断：{segment.judgment.label}</p>
      {lines(segment.judgment.conditions)}{lines(segment.judgment.conflicts)}{lines(segment.judgment.coverageGaps)}
      {segment.judgment.axes.map(axis => <details key={axis.id}><summary>{axisNames[axis.axis]} · 保存时的原依据</summary>
        <p>{axis.summary}</p>{lines(axis.evidence)}
        <h5>原条件与限制</h5>{lines(axis.satisfiedConditions)}{lines(axis.unresolvedConditions)}{lines(axis.blockers)}{lines(axis.rescues)}
        <p>保存时规则：{axis.ruleId}；路径：{axis.pathId}</p><p>来源编号：{axis.sourceIds.join("、")}</p>
      </details>)}
      <p>原判断版本：{segment.judgment.version}；规则版本：{segment.judgment.policyVersion}</p>
    </section>)}
  </details>;
}

/** Saved rule sentences are literal: this reader never applies current prose mappings. */
function SavedConclusion({ conclusion, index }: { conclusion: ReadingConclusion; index: ReadingExplanationIndex }) {
  const sourceIds = [...new Set([...conclusion.evidence.citations, ...conclusion.evidence.ruleApplications.flatMap(rule => rule.sourceIds)])];
  return <details className="reading-saved-main-route-evidence">
    <summary>保存时的原结论与依据 · {conclusion.label}</summary>
    {conclusion.scope.startInstant && conclusion.scope.endExclusiveInstant
      ? <p>{interval(conclusion.scope.startInstant, conclusion.scope.endExclusiveInstant)}</p> : null}
    <p className="reading-saved-main-route-original">{conclusion.text}</p>
    <h5>本盘事实与支持</h5>{lines(conclusion.evidence.facts)}{lines(conclusion.evidence.support)}
    <h5>原条件、限制与未确定项</h5>{lines(conclusion.evidence.limits)}{lines(conclusion.evidence.unknowns)}
    {conclusion.evidence.ruleApplications.map((rule, n) => <section key={`${rule.ruleId}:${n}`}>
      <h5>{rule.title}</h5><p>{rule.decision}</p>{lines(rule.support)}{lines(rule.limitations)}
      <p>保存时规则：{rule.ruleId}</p>
    </section>)}
    {sourceIds.map(id => {
      const source = index.sources.find(item => item.id === id);
      return source ? <blockquote key={id}><p>{source.excerpt}</p><cite>{source.title} · {source.locator}</cite><p>{source.interpretation}</p></blockquote>
        : <p key={id}>保存时只有来源编号 {id}，未保存对应原文；没有用当前材料补写。</p>;
    })}
    <details><summary>保存时的来源编号与版本</summary>{lines(conclusion.sourceSubjects)}{lines(conclusion.sourceVersions)}
      <p>原结论编号：{conclusion.stableId}</p>
    </details>
  </details>;
}

/** This view has no live revision or model-builder dependency. */
export function ReadingSavedMainRoute({ report, exportActions }: { report: MainRouteReadingReport; exportActions?: ReactNode }) {
  const model = report.model;
  const contextual = model.version === "hakimi.main-route-reading/0.2.4";
  const plainFirst = (contextual || model.version === "hakimi.main-route-reading/0.2.3" || model.version === "hakimi.main-route-reading/0.2.2" || model.version === "hakimi.main-route-reading/0.2.1") && model.summary.length > 0;
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [rawOpen, setRawOpen] = useState(false);
  const topics = model.range.mode === "year" && model.summary.length === savedAnnualDomains.length
    && model.summary.every(line => line.indexOf("：") > 0) ? savedAnnualDomains.map((domain, i) => {
      const line = model.summary[i]!;
      return { domain, caption: line.slice(0, line.indexOf("：")) };
    }) : [];
  // A linked postscript gets one editor. Leave unrendered IDs (including
  // aliases of a grouped conclusion) available through the original deep link.
  const inlineIds = new Set(topics.flatMap(({ domain }) =>
    annualDomainSegments(model, domain, report.index).map(segment => segment.conclusion?.stableId)));
  const stages = <ol className="reading-saved-main-route-stages" aria-label="保存时的全部阶段">
      {model.stages.map(stage => <li key={stage.id} data-state={stage.state}><details>
        <summary><span>{time(stage.startInstant).slice(0, 10)}—{time(stage.endExclusiveInstant).slice(0, 10)}前</span><strong>{stage.caption}</strong></summary>
        <p>{stage.headline}</p><p>{stage.summary}</p><p>{stage.topic}</p>
        {lines(stage.conditions)}
        <details><summary>这一阶段保存的完整年度范围与依据</summary>
          <p>{interval(stage.startInstant, stage.endExclusiveInstant)}</p>
          {stage.yearLinks.map(link => <p key={`${link.year}:${link.startInstant}`}>{link.year}年 · {interval(link.startInstant, link.endExclusiveInstant)}</p>)}
          {lines(stage.evidence)}<p>来源编号：{stage.sourceIds.join("、")}</p><p>版本：{stage.sourceVersions.join("、")}</p>
        </details>
      </details></li>)}
    </ol>;
  return <section className="reading-saved-main-route" aria-label="保存时的主走势快照" data-main-route-version={model.version}>
    <LinkedPostscript conclusions={report.index.conclusions.filter(item => !inlineIds.has(item.stableId))} />
    {contextual && <p className="reading-main-route-note">{readingContextPeriod(report.index.sourceSnapshot)}</p>}
    {model.range.mode !== "year" && <h3>{plainFirst ? model.summary[0] : model.headline}</h3>}
    {(model.range.mode !== "year" && plainFirst ? model.summary.slice(1) : model.summary).map((line, index) => {
      const topic = topics[index];
      if (!topic) return <p key={index}>{line}</p>;
      const { domain, caption } = topic;
      return <div key={domain} className="reading-saved-year-topic" data-reading-domain={domain}>
        <p>{line}</p>
        <ReadingAnnualDomainBasis saved model={model} index={report.index} domain={domain} topicLabel={caption} label={`当时的${caption}依据`}
          afterPeriod={(id, label) => <Postscript key={id} conclusion={id} label={label} />} />
      </div>;
    })}
    {model.assumption ? <p>{model.assumption}</p> : null}
    {model.range.coverageNote ? <p>{model.range.coverageNote}</p> : null}
    {model.gaps.some(gap => gap.kind !== "missing_background") ? <p>有些时段没有可读的解读，具体日期见下方“更多”。</p> : null}
    {model.range.mode !== "year" ? <>
      <ReadingYearsReview model={model} index={report.index} savedAt={report.createdAt} reportId={report.reportId} />
      {stages}
    </> : null}
    <details className="reading-saved-more"><summary>更多</summary>
    {exportActions}
    <p>{formatDateTime(report.createdAt)} 保存。以下是当时的解读，不会按当前规则重算。</p>
    {model.keyCondition ? <div className="reading-saved-main-route-condition"><p><strong>保存时的关键条件：</strong>{model.keyConditionPlain ?? model.keyCondition}</p>
      {model.keyConditionPlain !== null && model.keyConditionPlain !== model.keyCondition
        ? <details><summary>查看保存时的关键条件原句</summary><p>{model.keyCondition}</p></details> : null}
    </div> : null}

    {plainFirst ? <details><summary>{model.range.label}的综合判断</summary><p>{model.headline}</p></details> : null}
    {model.range.mode === "year" ? stages : null}

    <h4>保存时的转折</h4>
    {model.nextTurningPoint ? <p><strong>下一转折：</strong>{time(model.nextTurningPoint.atInstant)}（北京时间） · {model.nextTurningPoint.headline}</p>
      : <p>保存时在所选范围内没有记录进一步的判断转折。</p>}
    {model.turningPoints.map(point => <details key={point.id} className="reading-saved-main-route-turn">
      <summary>{time(point.atInstant)}（北京时间） · {point.headline}</summary>
      <p>{point.summary}</p>
      <h5>转折前</h5><p>{interval(point.before.startInstant, point.before.endExclusiveInstant)}</p><p>{point.before.caption}</p><p>{point.before.reason}</p><p>{point.before.lifeTheme}</p>
      {lines(point.before.conditions)}{lines(point.before.evidence)}
      <h5>转折后</h5><p>{interval(point.after.startInstant, point.after.endExclusiveInstant)}</p><p>{point.after.caption}</p><p>{point.after.reason}</p><p>{point.after.lifeTheme}</p>
      {lines(point.after.conditions)}{lines(point.after.evidence)}
      <h5>转折的原条件与依据</h5>{lines(point.conditions)}{lines(point.evidence)}
    </details>)}

    <h4>保存时的结果缺口</h4>
    {model.gaps.length ? model.gaps.map((gap, index) => <section className="reading-saved-main-route-gap" key={`${gap.year}:${gap.startInstant}:${index}`}>
      <h5>{gap.year}年 · {gap.kind === "missing_background" ? "背景缺口" : "结果缺口"}</h5>
      {gap.startInstant && gap.endExclusiveInstant ? <p>{interval(gap.startInstant, gap.endExclusiveInstant)}</p> : null}
      <p>{gap.message}</p>{lines(gap.conditions)}
    </section>) : <p>保存时在所选范围内未单列结果缺口；原有条件与限制仍适用。</p>}

    <details><summary>保存时的全部条件与限制</summary>{lines(model.conditions)}{lines(model.limitations)}</details>
    {model.domainNotes.length ? <details><summary>保存时的各专题原文与条件</summary>{model.domainNotes.map(note => <section key={note.conclusionId}>
      <h5>{note.target.year}年 · {topics.find(topic => topic.domain === note.domain)?.caption ?? note.domainLabel} · {note.directionLabel}</h5>
      <p>{interval(note.target.startInstant, note.target.endExclusiveInstant)}</p><p>{note.text}</p>{lines(note.conditions)}
      <p>来源编号：{note.sourceSubjects.join("、")}</p><p>版本：{note.sourceVersions.join("、")}</p>
    </section>)}</details> : <p>保存时未包含独立的领域原结论，不从其他范围补写。</p>}
    <details onToggle={event => setEvidenceOpen(event.currentTarget.open)}><summary>保存时的原年度与领域依据</summary>
      {evidenceOpen ? <><p>这里只显示本快照保存的原句与来源；来源关联不表示现实事件已经证实。</p>
      {report.evidence.years.map(year => <SavedAnnualYear key={year.year} year={year} />)}
      {report.index.conclusions.map(conclusion => <SavedConclusion key={conclusion.stableId} conclusion={conclusion} index={report.index} />)}
      <details><summary>保存时的年度来源原文</summary>{report.evidence.sources.map(source => <blockquote key={source.id}>
        <p>{source.excerpt}</p><cite>{source.title} · {source.locator}</cite><p>{source.interpretation}</p>
      </blockquote>)}</details>
      <details onToggle={event => setRawOpen(event.currentTarget.open)}><summary>查看保存时的完整年度依据记录</summary>
        {rawOpen ? <pre tabIndex={0} aria-label="保存时的完整年度依据记录">{JSON.stringify(report.evidence, null, 2)}</pre> : null}
      </details></> : null}
    </details>
    <details><summary>保存时的展示版本与范围记录</summary>
      <p>展示版本：{report.source.presentationVersion}</p><p>快照格式：{report.format}</p>
      <p>原报告版本：{report.index.sourceSnapshot.reportVersion}</p><p>原始来源版本：{model.sourceVersions.join("、")}</p>
      <p>所选范围：{report.scope.requestedStartYear}—{report.scope.requestedEndYear}年；实际覆盖：{report.scope.startYear}—{report.scope.endYear}年。</p>
      <p>分支：{report.scope.branchLabel}；修订：{report.source.revisionId}；快照：{report.reportId}。</p>
      <p>保存成功不改变当时的来源权限或专家审阅状态。</p>
    </details></details>
  </section>;
}
