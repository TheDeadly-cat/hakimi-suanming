import { useEffect, useState } from "react";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { LocalReadingContainer } from "../components/local-reading-container";
import { PageHeading } from "../components/page-heading";
import { exampleBirthInput } from "../lib/example-birth-input";
import { AppLink } from "../lib/router";

async function calculateExample(): Promise<RevisionRecord> {
  const chart = await calculateChart(exampleBirthInput, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({
    ...chart, schemaVersion: "1.0.0", id: crypto.randomUUID(), caseId: crypto.randomUUID(),
    revisionNumber: 1, createdAt: new Date().toISOString()
  });
}

export default function ExampleReadingPage() {
  const [revision, setRevision] = useState<RevisionRecord | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    calculateExample().then(result => { if (current) setRevision(result); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [attempt]);

  return <div className="page">
    <PageHeading title="示例解读" description="这份解读使用小林的虚构出生资料。"
      actions={<AppLink href="/new" className="secondary-action">用我的出生资料</AppLink>} />
    {revision ? <LocalReadingContainer example readOnly revision={revision} caseName="小林（示例）" />
      : failed ? <div role="alert"><p>这份示例暂时打不开。</p>
        <button className="secondary-action" onClick={() => { setFailed(false); setAttempt(value => value + 1); }}>重试</button></div>
        : <p role="status">正在打开示例解读…</p>}
  </div>;
}
