import { useMemo } from "react";
import cityRows from "../lib/birth-cities.json";

// GeoNames cities15000, accessed 2026-11-30. Rows contain place ID, a Chinese name (when
// available), local name and IANA zone. Coordinates of a city centre are not birth coordinates.
export function findStoredBirthCity(label: string, timeZone: string) {
  if (!label) return undefined;
  for (const [region, rows] of Object.entries(cities)) {
    const matches = rows.filter(([, name, local, zone]) => (name === label || local === label) && zone === timeZone);
    if (matches.length === 1) return { region, cityId: matches[0]![0]! };
  }
  return undefined;
}

const cities: Record<string, string[][]> = cityRows;
const regionNames = new Intl.DisplayNames(["zh-CN"], { type: "region" });
const regions = Object.keys(cities).sort((a, b) => (regionNames.of(a) ?? a).localeCompare(regionNames.of(b) ?? b, "zh-CN"));

type Props = {
  region: string;
  cityId: string;
  onRegionChange: (region: string) => void;
  onSelect: (id: string, city: string, timeZone: string) => void;
};

export function BirthCityPicker({ region, cityId, onRegionChange, onSelect }: Props) {
  const rows = useMemo(() => cities[region] ?? [], [region]);
  return <>
    <label className="field"><span>出生国家或地区</span>
      <select value={region} onChange={event => onRegionChange(event.target.value)}>
        <option value="">请选择</option>
        {regions.map(code => <option key={code} value={code}>{regionNames.of(code) || code}</option>)}
      </select>
    </label>
    <label className="field"><span>选择出生城市</span>
      <select value={cityId} onChange={event => {
        const city = rows.find(row => row[0] === event.target.value);
        if (city) onSelect(city[0]!, city[1] || city[2]!, city[3]!);
        else onSelect("", "", "");
      }}>
        <option value="">城市未列出或尚未选择</option>
        {rows.map(([id, name, local]) => <option key={id} value={id}>{name ? name + " · " + local : local}</option>)}
      </select>
      <small>选好城市后会带入当地时区。找不到城市时，可按出生地当时采用的时间手动选择。</small>
    </label>
    <details className="wizard-technical-details"><summary>城市资料来源</summary>
      <p>城市名称和当地时区取自 GeoNames cities15000。此离线节选整理了常用城市和中文名称。
        <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> ·
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
      </p>
    </details>
  </>;
}

export function regionalTimeZones(region: string) {
  const zones = new Map<string, string>();
  for (const [, name, local, zone] of cities[region] ?? []) {
    if (zone && !zones.has(zone)) zones.set(zone, (name || local) + "当地时间");
  }
  return zones;
}
