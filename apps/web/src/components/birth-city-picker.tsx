import { useId, useMemo, useRef, type ReactNode, type Ref } from "react";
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
  locationLabel: string;
  timeZone: string;
  manualFields: ReactNode;
  inputRef: Ref<HTMLInputElement>;
  invalid: boolean;
  onType: (value: string) => void;
  onRegionChange: (region: string) => void;
  onSelect: (id: string, city: string, timeZone: string, region: string) => void;
};

export function BirthCityPicker({ region, cityId, locationLabel, timeZone, manualFields, inputRef, invalid, onType, onRegionChange, onSelect }: Props) {
  const id = useId();
  const firstMatch = useRef<HTMLButtonElement>(null);
  const rows = useMemo(() => cities[region] ?? [], [region]);
  const query = locationLabel.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!query || cityId) return [];
    return Object.entries(cities).flatMap(([code, entries]) => entries
      .filter(([, name, local]) => name?.toLowerCase().includes(query) || local?.toLowerCase().includes(query))
      .map(city => ({ code, city })))
      .sort((a, b) => Number(b.city.slice(1, 3).some(name => name.toLowerCase() === query))
        - Number(a.city.slice(1, 3).some(name => name.toLowerCase() === query)))
      .slice(0, 8);
  }, [cityId, query]);
  return <div className="field birth-city-search">
    <label htmlFor={id}>出生城市</label>
    <input id={id} ref={inputRef} type="search" value={locationLabel} placeholder="输入城市名，例如北京" autoComplete="off" maxLength={80}
      aria-invalid={invalid || undefined} aria-describedby={invalid ? "wizard-error" : undefined}
      onChange={event => onType(event.target.value)} onKeyDown={event => {
        if (!event.nativeEvent.isComposing && matches.length && (event.key === "ArrowDown" || event.key === "Enter")) {
          event.preventDefault(); firstMatch.current?.focus();
        }
      }} />
    {matches.length > 0 && <ul className="birth-city-matches" aria-label="选择匹配的城市">
      {matches.map(({ code, city }, index) => <li key={city[0]}><button type="button" ref={index === 0 ? firstMatch : undefined}
        onClick={() => {
          onSelect(city[0]!, city[1] || city[2]!, city[3]!, code);
          document.getElementById(id)?.focus();
        }}>
        {city[1] ? city[1] + " · " + city[2] : city[2]}（{regionNames.of(code)}）
      </button></li>)}
    </ul>}
    {query && !matches.length && !cityId && !timeZone && <small role="status">保留你填的地名。请在下面选择出生时使用的当地时间。</small>}
    <details className="wizard-city-manual"><summary>按地区选择或手动填时区</summary>
    <label className="field"><span>出生国家或地区</span>
      <select value={region} onChange={event => onRegionChange(event.target.value)}>
        <option value="">请选择</option>
        {regions.map(code => <option key={code} value={code}>{regionNames.of(code) || code}</option>)}
      </select>
    </label>
    <label className="field"><span>选择出生城市</span>
      <select value={cityId} onChange={event => {
        const city = rows.find(row => row[0] === event.target.value);
        if (city) onSelect(city[0]!, city[1] || city[2]!, city[3]!, region);
        else onSelect("", "", "", region);
      }}>
        <option value="">城市未列出或尚未选择</option>
        {rows.map(([id, name, local]) => <option key={id} value={id}>{name ? name + " · " + local : local}</option>)}
      </select>
      <small>选好城市后会带入当地时区。找不到城市时，可按出生地当时采用的时间手动选择。</small>
    </label>
    {manualFields}
    <details className="wizard-technical-details"><summary>城市资料来源</summary>
      <p>城市名称和当地时区取自 GeoNames cities15000。此离线节选整理了常用城市和中文名称。
        <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> ·
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
      </p>
    </details>
    </details>
  </div>;
}

export function regionalTimeZones(region: string) {
  const zones = new Map<string, string>();
  for (const [, name, local, zone] of cities[region] ?? []) {
    if (zone && !zones.has(zone)) zones.set(zone, (name || local) + "当地时间");
  }
  return zones;
}
