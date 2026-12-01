import { useEffect, useState } from "react";
import type { RevisionRecord } from "@hakimi/contracts";
import { compareApparentSolarPillars } from "../lib/reading-solar-comparison";

const positions = ["year", "month", "day", "hour"] as const;

export function ReadingSolarComparison({ revision }: { revision: RevisionRecord }) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof compareApparentSolarPillars>>>();
  useEffect(() => {
    let active = true;
    setResult(undefined);
    void compareApparentSolarPillars(revision).then(value => { if (active) setResult(value); });
    return () => { active = false; };
  }, [revision]);
  if (result === undefined) return <p role="status">正在比较两个钟点…</p>;
  if (!result) {
    if (!["exact_minute", "exact_second"].includes(revision.input.timePrecision)) return <p>只记得大致时段时，靠近交界的几分钟可能落在两个时辰里。要做这个对照，需要出生的几点几分。</p>;
    return <p>这份资料缺少可以核对的出生地坐标或时间换算记录。填有经纬度的出生地点和当地钟表时间后，就能比较两张盘。</p>;
  }
  const { civil, apparent, variant } = result;
  const dayChanged = civil.day.ganZhi !== apparent.day.ganZhi;
  const hourChanged = civil.hour.ganZhi !== apparent.hour.ganZhi;
  const time = (value: string) => value.slice(11, revision.input.timePrecision === "exact_second" ? 19 : 16);
  const date = variant.sourceWallTime.slice(0, 10);
  const solarDate = variant.apparentSolarDateTime.slice(0, 10);
  return <div className="reading-natal-foundations reading-clock-comparison">
    <h4>{dayChanged ? "换算后，日柱变了" : hourChanged ? "换算后，出生时辰变了" : "两种时间排出的四柱相同"}</h4>
    <p>{date}，{revision.input.location.label}的钟表显示 {time(variant.sourceWallTime)}。
      {result.cityEstimate ? "按市区中心的位置估算" : "按填写的经纬度换算"}，当地的真太阳时约为 {solarDate !== date && solarDate + " "}{time(variant.apparentSolarDateTime)}。</p>
    {result.cityEstimate && <p>如果出生地离市区较远，又碰巧接近两个时辰的交界，时柱可能不同。</p>}
    <table><caption className="sr-only">同一出生瞬间按两种时间排出的四柱</caption>
      <thead><tr><th scope="col">时间</th>{positions.map(key => <th key={key} scope="col">{civil[key].label}</th>)}</tr></thead>
      <tbody>{([["钟表", civil], ["真太阳时", apparent]] as const).map(([label, pillars]) => <tr key={label}>
        <th scope="row">{label}</th>{positions.map(key => <td key={key}>{civil[key].ganZhi === apparent[key].ganZhi
          ? pillars[key].ganZhi : <strong>{pillars[key].ganZhi}</strong>}</td>)}</tr>)}</tbody>
    </table>
    {dayChanged && <p>日柱从{civil.day.ganZhi}变成{apparent.day.ganZhi}。比较十神要改用日干“{apparent.day.stem}”，看夫妻宫也要改看日支“{apparent.day.branch}”。</p>}
    {hourChanged && <p>时柱从{civil.hour.ganZhi}变成{apparent.hour.ganZhi}。原盘时干是{civil.hour.stem}（{civil.hour.stemTenGod}），按真太阳时要读{apparent.hour.stem}（{apparent.hour.stemTenGod}）。</p>}
    {!dayChanged && !hourChanged && <p>两个钟点落在同一个{civil.hour.branch}时，日主和时柱都照原盘读。</p>}
    <p>年柱和月柱都按出生那一刻的节气排。这里可以试读两种时间，原报告沿用钟表时间。</p>
  </div>;
}
