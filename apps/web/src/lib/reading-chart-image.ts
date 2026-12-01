import type { RevisionRecord } from "@hakimi/contracts";
import { readNatalPillarStars } from "./natal-pillar-stars";

export function chartImageContent(revision: RevisionRecord) {
  const known = readNatalPillarStars(revision);
  return (["year", "month", "day", "hour"] as const).map(key => {
    const p = revision.facts.pillars[key], starPillar = known.find(row => row.name === key);
    if (!starPillar) return { label: "时柱", stem: "待定", branch: "", god: "—", elements: "—", hidden: "—", stars: [] };
    return {
      label: p.label, stem: p.stem, branch: p.branch, god: key === "day" ? "日主" : p.stemTenGod,
      elements: [...p.wuXing].join(" · "), hidden: p.hiddenStems.join(" "), stars: starPillar.stars.map(star => star.name)
    };
  });
}

export async function drawChartImage(revision: RevisionRecord): Promise<Blob> {
  const columns = chartImageContent(revision);
  await document.fonts?.ready;
  const canvas = document.createElement("canvas");
  const starLines = Math.max(1, ...columns.map(column => Math.ceil(column.stars.length / 2)));
  canvas.width = 1080;
  canvas.height = 700 + 37 * starLines;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器无法生成图片。");
  const ctx: CanvasRenderingContext2D = context;
  const ink = "#243a35", muted = "#596b63", jade = "#20675c", line = "#d9dfd4";
  const serif = '"Songti SC", SimSun, "Noto Serif CJK SC", serif', sans = '"Microsoft YaHei", "PingFang SC", sans-serif';
  function write(value: string, x: number, y: number, font: string, color = ink, align: CanvasTextAlign = "center") {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  }
  function rule(y: number) {
    ctx.fillStyle = line;
    ctx.fillRect(56, y, 968, 2);
  }
  ctx.fillStyle = "#faf9f3";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  write("出生时的命盘", 56, 102, `bold 54px ${serif}`, ink, "left");
  write("哈基米八字", 1024, 98, `25px ${sans}`, muted, "right");
  rule(137);
  const x = (index: number) => 310 + index * 199;
  columns.forEach((column, i) => {
    write(column.label, x(i), 203, `30px ${sans}`, muted);
    write(column.stem, x(i), 292, `bold ${column.stem === "待定" ? 44 : 67}px ${serif}`, jade);
    write(column.branch, x(i), 375, `bold 67px ${serif}`, jade);
  });
  const left = (text: string, y: number) => write(text, 58, y, `27px ${sans}`, muted, "left");
  left("天干", 282);
  left("地支", 365);
  rule(410);
  left("天干十神", 465);
  left("干支五行", 518);
  left("地支藏干", 571);
  left("神煞", 624);
  columns.forEach((column, i) => {
    write(column.god, x(i), 465, `31px ${sans}`);
    write(column.elements, x(i), 518, `31px ${sans}`);
    write(column.hidden, x(i), 571, `30px ${sans}`);
    if (!column.stars.length) write(column.stem === "待定" ? "—" : "未见", x(i), 624, `27px ${sans}`, muted);
    for (let index = 0; index < column.stars.length; index += 2) {
      write(column.stars.slice(index, index + 2).join("、"), x(i), 624 + index / 2 * 37, `27px ${sans}`);
    }
  });
  rule(canvas.height - 82);
  const note = columns[3]?.stem === "待定" ? "出生时刻不详，时柱留空。" : "日柱的天干叫日主。";
  write(note + "这里的神煞按报告所列的六种查法标记。", 58, canvas.height - 31, `24px ${sans}`, muted, "left");
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob?.size && blob.type === "image/png") resolve(blob);
    else reject(new Error("浏览器没有生成完整的 PNG 图片。"));
  }, "image/png"));
}
