import { useEffect, useState } from "react";
import { calculateChart } from "@hakimi/bazi-core";
import { storedRevisionRecordSchema, type RevisionRecord } from "@hakimi/contracts";
import { WORKING_DEFAULT_RULE_PROFILE } from "@hakimi/rule-profiles";
import { LocalReadingContainer } from "../components/local-reading-container";
import { PageHeading } from "../components/page-heading";
import { exampleBirthInput } from "../lib/example-birth-input";
import { AppLink, useAppLocation } from "../lib/router";

async function calculateExample(dayStars: boolean): Promise<RevisionRecord> {
  const input = dayStars ? { ...exampleBirthInput, date: "1995-08-25" } : exampleBirthInput;
  const chart = await calculateChart(input, WORKING_DEFAULT_RULE_PROFILE);
  return storedRevisionRecordSchema.parse({
    ...chart, schemaVersion: "1.0.0", id: crypto.randomUUID(), caseId: crypto.randomUUID(),
    revisionNumber: 1, createdAt: new Date().toISOString()
  });
}

export default function ExampleReadingPage() {
  const { search } = useAppLocation();
  const dayStars = new URLSearchParams(search).get("sample") === "day-stars";
  return <ExampleReading key={dayStars ? "day-stars" : "intro"} dayStars={dayStars} />;
}

function ExampleReading({ dayStars }: { dayStars: boolean }) {
  const [revision, setRevision] = useState<RevisionRecord | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    calculateExample(dayStars).then(result => { if (current) setRevision(result); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [attempt, dayStars]);

  return <div className="page">
    <PageHeading title={dayStars ? "日柱带桃花和红艳的例子" : "示例解读"}
      description={dayStars ? "小禾是虚构人物，出生于1995年8月25日早上8点26分，北京。" : "这份解读使用小林的虚构出生资料。"}
      actions={<AppLink href="/new" className="secondary-action">用我的出生资料</AppLink>} />
    {revision ? <LocalReadingContainer example readOnly dayStarsExample={dayStars} revision={revision} caseName={dayStars ? "小禾（示例）" : "小林（示例）"} />
      : failed ? <div role="alert"><p>这份示例暂时打不开。</p>
        <button className="secondary-action" onClick={() => { setFailed(false); setAttempt(value => value + 1); }}>重试</button></div>
        : <p role="status">正在打开示例解读…</p>}
  </div>;
}
