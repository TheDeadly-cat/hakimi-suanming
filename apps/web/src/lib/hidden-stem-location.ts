/** Keep the birth stems separate from letters brought in by the current period. */
export function hiddenStemLocation(stem: string, natal: readonly { stem: string; label: string }[]) {
  const places = natal.filter(p => p.stem === stem).map(p => p.label + "天干");
  const scope = natal.length === 3 ? "已知三柱" : "出生四柱";
  return places.length
    ? `在${scope}里，${places.join("、")}也写着“${stem}”。地支里藏的字也出现在天干上，就叫透出。`
    : `${scope}的天干上没有“${stem}”，这个字藏在地支里，没有透出。`;
}
