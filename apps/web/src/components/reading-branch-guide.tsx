import type { ReadingExplanationIndex } from "../lib/reading-explanation-index";

export function readingBranchLabel(branch: string) {
  return branch === "forward" ? "结果一（顺行）" : branch === "backward" ? "结果二（逆行）" : "其他计算结果";
}

/** Uses only the report's recorded input and rule, including when reopened. */
export function ReadingBranchGuide({ index, branches, selected, onChange, needed = false }: {
  index: ReadingExplanationIndex; branches: string[]; selected?: string;
  onChange: (branch: string | undefined) => void; needed?: boolean;
}) {
  if (branches.length < 2) return null;
  const rule = index.sourceSnapshot.ruleProfile.luckCycle as Record<string, unknown> | undefined;
  const knownRule = rule?.directionRule === "year_stem_yinyang_and_gender"
    && rule.unknownValuePolicy === "require_manual_direction";
  const unspecified = index.sourceSnapshot.input.sex === "unspecified";
  const source = index.sourceSnapshot;
  return <aside className="reading-explanation-limit" aria-label="两套结果的原因与查看方式">
    <strong>{selected ? `目前按${readingBranchLabel(selected)}阅读` : "还需要核对出生资料"}</strong>
    <p>{knownRule && unspecified
      ? "这份报告的性别未填写。补充出生性别，就能按当前规则确定各阶段的先后顺序。"
      : "现有资料和规则不足以确认哪套路径适用。请核对出生资料与排盘规则。"}
      {needed && !selected ? "资料补齐后可以继续看这一项。" : null}</p>
    <a className="primary-action" href={`/cases/${encodeURIComponent(source.caseId)}/revisions/${encodeURIComponent(source.revisionId)}/revise${knownRule && unspecified ? "?focus=sex" : ""}`}>补充资料</a>
    <details open={Boolean(selected) || undefined}>
      <summary>专业查看 · 比较两种假设</summary>
      {knownRule ? <p>本报告采用的成立条件：出生年天干为阳且性别为男，或年干为阴且性别为女，对应结果一（顺行）；年干为阴且性别为男，或年干为阳且性别为女，对应结果二（逆行）。年干阴阳以排盘规则为准，不能用公历年份的单双数判断。</p>
        : <p>这份报告未记录可说明的顺逆规则，不能替它补猜成立条件；两套原结论仍分别保留。</p>}
      <label>分别查看结果<select value={selected ?? ""} onChange={event => onChange(event.target.value || undefined)}>
        <option value="">请选择要查看的一套，不是判定哪套正确</option>
        {branches.map(branch => <option key={branch} value={branch}>{readingBranchLabel(branch)}</option>)}
      </select></label>
      <p>查看某一套不代表已确认它正确。补充资料会创建一份新的解读，已保存的报告可照常查看。</p>
    </details>
  </aside>;
}
